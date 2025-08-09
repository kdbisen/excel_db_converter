require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));
app.use(express.static(path.join(__dirname, '..', 'src', 'public')));
// Serve React build in production if available
const clientDist = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDist));

// MongoDB connect
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/excel_db_converter';
mongoose.connect(MONGO_URI).then(() => {
  console.log('MongoDB connected');
}).catch((err) => {
  console.error('MongoDB connection error:', err.message);
});

// Model
const recordSchema = new mongoose.Schema({
  // Optional classic fields for simple mode (backward compatible)
  code: { type: String, index: true, sparse: true },
  name: { type: String, index: true },
  value: { type: Number },
  // Dynamic ingestion metadata
  dataset: { type: String, index: true },
  sheet: { type: String, index: true },
  uniqueKeyField: { type: String },
  uniqueKeyValue: { type: String, index: true },
  // Flexible payload for any columns
  data: { type: mongoose.Schema.Types.Mixed },
  // Versioning and sync metadata
  version: { type: Number, default: 1 },
  lastFileSyncAt: { type: Date },
  updatedAt: { type: Date, default: Date.now },
}, { timestamps: true, strict: true });

// Unique composite index to support dynamic upsert regardless of sheet structure
recordSchema.index({ dataset: 1, sheet: 1, uniqueKeyField: 1, uniqueKeyValue: 1 }, { unique: true, sparse: true });

const Record = mongoose.model('Record', recordSchema);

// Caching (optional)
const Redis = require('ioredis');
let redis = null;
try {
  if (process.env.REDIS_URL) {
    redis = new Redis(process.env.REDIS_URL);
    redis.on('error', (e) => console.warn('Redis error (non-fatal):', e.message));
  }
} catch (e) {
  console.warn('Redis not configured:', e.message);
}
const CACHE_KEYS_SET = 'cache:records:keys';
async function cacheGet(key) {
  if (!redis) return null;
  try { return await redis.get(key); } catch { return null; }
}
async function cacheSet(key, value, ttlSec = 30) {
  if (!redis) return;
  try {
    await redis.set(key, value, 'EX', ttlSec);
    await redis.sadd(CACHE_KEYS_SET, key);
  } catch {}
}
async function cacheInvalidateRecords() {
  if (!redis) return;
  try {
    const keys = await redis.smembers(CACHE_KEYS_SET);
    if (keys && keys.length) await redis.del(keys);
    await redis.del(CACHE_KEYS_SET);
  } catch {}
}

// File upload + Excel/CSV/ODS parse
const multer = require('multer');
const xlsx = require('xlsx');
const upload = multer({ storage: multer.memoryStorage() });

// Validation
const Joi = require('joi');

function parseFileToJsonBySheet(buffer, filename) {
  // Returns { sheetName -> rows[] }
  const lower = (filename || '').toLowerCase();
  if (lower.endsWith('.csv')) {
    const text = buffer.toString('utf8');
    const wb = xlsx.read(text, { type: 'string' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    return { [wb.SheetNames[0]]: xlsx.utils.sheet_to_json(sheet, { defval: null }) };
  }
  const wb = xlsx.read(buffer, { type: 'buffer' });
  const out = {};
  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    out[sheetName] = xlsx.utils.sheet_to_json(sheet, { defval: null });
  }
  return out;
}

function buildValidationSchema(mode) {
  if (mode === 'qa') {
    return Joi.object({
      question: Joi.string().min(1).required(),
      answer: Joi.string().min(1).required(),
      options: Joi.alternatives().try(
        Joi.array().items(Joi.string().allow('')).min(2),
        Joi.string().custom((val) => {
          // allow comma-separated options in a single cell
          return val;
        })
      ).required(),
      // additional optional fields allowed
    }).unknown(true);
  }
  // default simple mode
  return Joi.object({
    code: Joi.string().min(1).required(),
    name: Joi.string().allow('', null),
    value: Joi.alternatives(Joi.number(), Joi.string().allow('', null)).allow(null),
  }).unknown(true);
}

function applyMapping(row, mapping) {
  const entries = Object.entries(mapping || {});
  if (!entries.length) {
    // No mapping provided: keep full row as-is (fully dynamic ingest)
    return { ...row };
  }
  const out = {};
  for (const [target, source] of entries) {
    if (!source) continue;
    out[target] = row[source];
  }
  return out;
}

function normalizeQa(mapped) {
  const result = { ...mapped };
  if (typeof result.options === 'string') {
    result.options = result.options
      .split(',')
      .map((s) => String(s).trim())
      .filter((s) => s.length > 0);
  }
  return result;
}

// Preview endpoint
app.post('/api/upload/preview', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const bySheet = parseFileToJsonBySheet(req.file.buffer, req.file.originalname);
    const sheets = Object.keys(bySheet);
    const payload = { filename: req.file.originalname, sheets: [] };
    for (const sheet of sheets) {
      const rows = bySheet[sheet] || [];
      const headers = rows[0] ? Object.keys(rows[0]) : [];
      payload.sheets.push({
        sheet,
        headers,
        totalRows: rows.length,
        previewRows: rows.slice(0, 20),
        suggestions: { uniqueKeyCandidates: headers.slice(0, 3) },
      });
    }
    return res.json(payload);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Failed to generate preview', error: err.message });
  }
});

// Commit endpoint with mapping, validation, conflict strategy and deleteMissing
// Body fields via multipart/form-data:
// - file: the file
// - mapping: JSON string mapping { targetField -> sourceColumn }
// - uniqueKey: target field used as unique key (e.g., 'code' or 'question')
// - mode: 'simple' | 'qa'
// - conflictStrategy: 'overwrite' | 'skip' | 'report'
// - deleteMissing: 'true' | 'false'
app.post('/api/upload/commit', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    // mapping can be either a single mapping (applied to all sheets) or per-sheet mapping { sheetName: { target->source } }
    const mapping = req.body.mapping ? JSON.parse(req.body.mapping) : {};
    const uniqueKey = req.body.uniqueKey || 'code';
    const mode = req.body.mode === 'qa' ? 'qa' : 'simple';
    const conflictStrategy = ['overwrite', 'skip', 'report'].includes(req.body.conflictStrategy) ? req.body.conflictStrategy : 'overwrite';
    const deleteMissing = String(req.body.deleteMissing || 'false') === 'true';

    const validator = buildValidationSchema(mode);
    const now = new Date();
    const bySheet = parseFileToJsonBySheet(req.file.buffer, req.file.originalname);
    const dataset = req.body.dataset || req.file.originalname;

    // Map and validate
    const conflicts = [];
    const operations = [];
    let totalRows = 0;
    let deletedCount = 0;

    for (const [sheetName, rows] of Object.entries(bySheet)) {
      const sheetMapping = mapping[sheetName] || mapping; // allow per-sheet or global mapping
      const mappedRows = [];
      const errors = [];
      for (let i = 0; i < rows.length; i++) {
        let mapped = applyMapping(rows[i], sheetMapping);
        if (mode === 'qa') mapped = normalizeQa(mapped);
        const { error, value } = validator.validate(mapped, { abortEarly: false });
        if (error) {
          errors.push({ sheet: sheetName, index: i, message: error.message, row: rows[i] });
          continue;
        }
        mappedRows.push(value);
      }
      if (errors.length) {
        return res.status(400).json({ message: 'Validation failed', errors });
      }

      const keySet = new Set();
      const docsByKey = new Map();
      for (const r of mappedRows) {
        const key = String(r[uniqueKey] ?? '').trim();
        if (!key) continue;
        keySet.add(key);
        docsByKey.set(key, r);
      }

      const existing = await Record.find({ dataset, sheet: sheetName, uniqueKeyField: uniqueKey, uniqueKeyValue: { $in: Array.from(keySet) } });
      const existingByKey = new Map(existing.map((doc) => [String(doc.uniqueKeyValue), doc]));

      for (const key of keySet) {
        const incoming = docsByKey.get(key);
        const current = existingByKey.get(key);
        const updateDoc = {
          dataset,
          sheet: sheetName,
          uniqueKeyField: uniqueKey,
          uniqueKeyValue: key,
          data: incoming,
          version: (current?.version || 0) + 1,
          lastFileSyncAt: now,
        };

        const isDifferent = current ? JSON.stringify(current.data || {}) !== JSON.stringify(incoming) : true;
        if (current && isDifferent && conflictStrategy === 'report') {
          conflicts.push({ sheet: sheetName, key, current: current.data || {}, incoming, id: current._id });
          continue;
        }
        if (current && isDifferent && conflictStrategy === 'skip') {
          continue;
        }

        operations.push({
          updateOne: {
            filter: { dataset, sheet: sheetName, uniqueKeyField: uniqueKey, uniqueKeyValue: key },
            update: { $set: updateDoc, $currentDate: { updatedAt: true } },
            upsert: true,
          },
        });
      }

      if (deleteMissing) {
        const delRes = await Record.deleteMany({ dataset, sheet: sheetName, uniqueKeyField: uniqueKey, uniqueKeyValue: { $nin: Array.from(keySet) } });
        deletedCount += delRes.deletedCount || 0;
      }

      totalRows += rows.length;
    }

    let bulkResult = null;
    if (operations.length) {
      bulkResult = await Record.bulkWrite(operations, { ordered: false });
    }
    await cacheInvalidateRecords();

    const summary = {
      upsertedCount: bulkResult?.upsertedCount ?? bulkResult?.nUpserted ?? 0,
      modifiedCount: bulkResult?.modifiedCount ?? bulkResult?.nModified ?? 0,
      matchedCount: bulkResult?.matchedCount ?? bulkResult?.nMatched ?? undefined,
      deletedCount,
      totalRows,
    };
    return res.json({ success: true, message: 'Commit processed', summary, result: bulkResult, conflicts });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Failed to commit upload', error: err.message });
  }
});

// Status endpoint for frontend health display
app.get('/api/status', (req, res) => {
  const stateMap = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  const readyState = mongoose.connection.readyState;
  const mongo = {
    connected: readyState === 1,
    state: stateMap[readyState] || String(readyState),
  };
  const redisStatus = redis ? 'enabled' : 'disabled';
  res.json({ mongo, redis: redisStatus, uptimeSec: Math.floor(process.uptime()) });
});

// Resolve conflicts endpoint: apply user choices
// body: { resolutions: [{ id, key, accept: 'incoming'|'current', incoming }] }
app.post('/api/upload/resolve', express.json({ limit: '2mb' }), async (req, res) => {
  try {
    const { resolutions = [], uniqueKey = 'code', mode = 'simple' } = req.body || {};
    const ops = [];
    for (const r of resolutions) {
      if (r.accept === 'incoming') {
        const updateDoc = (mode === 'qa') ? { data: r.incoming } : r.incoming;
        ops.push({
          updateOne: {
            filter: r.id ? { _id: r.id } : { [uniqueKey]: r.key },
            update: { $set: { ...updateDoc }, $currentDate: { updatedAt: true } },
            upsert: !!r.key,
          },
        });
      }
      // if 'current', no-op
    }
    let result = null;
    if (ops.length) {
      result = await Record.bulkWrite(ops, { ordered: false });
      await cacheInvalidateRecords();
    }
    res.json({ message: 'Conflicts resolved', result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to resolve conflicts', error: err.message });
  }
});

// CRUD endpoints
app.get('/api/records', async (req, res) => {
  const { q, page = 1, limit = 20 } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));
  const filter = q ? { $or: [
    { dataset: new RegExp(q, 'i') },
    { sheet: new RegExp(q, 'i') },
    { uniqueKeyValue: new RegExp(q, 'i') },
    { code: new RegExp(q, 'i') },
    { name: new RegExp(q, 'i') },
    { 'data.question': new RegExp(q, 'i') },
  ] } : {};

  const cacheKey = redis ? `records:q=${q || ''}:p=${pageNum}:l=${limitNum}` : null;
  if (cacheKey) {
    const cached = await cacheGet(cacheKey);
    if (cached) return res.json(JSON.parse(cached));
  }

  const [items, total] = await Promise.all([
    Record.find(filter)
      .sort({ updatedAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Record.countDocuments(filter),
  ]);
  const payload = { items, total, page: pageNum, pages: Math.ceil(total / limitNum) };
  if (cacheKey) await cacheSet(cacheKey, JSON.stringify(payload));
  res.json(payload);
});

app.post('/api/records', async (req, res) => {
  try {
    const { code, name, value } = req.body;
    if (!code) return res.status(400).json({ message: 'code is required' });
    const created = await Record.create({ code, name, value });
    await cacheInvalidateRecords();
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/records/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await Record.findByIdAndUpdate(id, req.body, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ message: 'Not found' });
    await cacheInvalidateRecords();
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/records/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Record.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ message: 'Not found' });
    await cacheInvalidateRecords();
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Serve index.html for root
app.get('/', (req, res) => {
  const reactIndex = path.join(__dirname, '..', 'client', 'dist', 'index.html');
  const staticIndex = path.join(__dirname, '..', 'src', 'public', 'index.html');
  res.sendFile(reactIndex, (err) => {
    if (err) res.sendFile(staticIndex);
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
