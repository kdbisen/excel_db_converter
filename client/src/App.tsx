import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useDropzone } from 'react-dropzone';
import { Table, Button, Input, Select, Checkbox, Pagination, Tabs, Typography, Space, message, Steps, Divider, Tag } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import './App.css';

const { Title, Text } = Typography;

type PreviewSheet = {
  sheet: string;
  headers: string[];
  totalRows: number;
  previewRows: Record<string, any>[];
};

type PreviewResponse = {
  filename: string;
  sheets: PreviewSheet[];
};

type RecordDoc = {
  _id: string;
  dataset?: string;
  sheet?: string;
  uniqueKeyValue?: string;
  code?: string;
  name?: string;
  value?: number;
  data?: any;
};

type RecordsResponse = {
  items: RecordDoc[];
  total: number;
  page: number;
  pages: number;
};

const API_BASE: string = (import.meta as any).env?.VITE_API_BASE || 'http://localhost:8080';
const http = axios.create({ baseURL: API_BASE });

function useApi() {
  const list = useCallback(async (q: string, page: number, limit: number) => {
    const { data } = await http.get<RecordsResponse>('/api/records', { params: { q, page, limit } });
    return data;
  }, []);

  const remove = useCallback(async (id: string) => {
    await http.delete(`/api/records/${id}`);
  }, []);

  const update = useCallback(async (id: string, payload: Partial<RecordDoc>) => {
    const { data } = await http.put(`/api/records/${id}`, payload);
    return data as RecordDoc;
  }, []);

  const preview = useCallback(async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const { data } = await http.post<PreviewResponse>('/api/upload/preview', fd);
    return data;
  }, []);

  const commit = useCallback(async (params: {
    file: File;
    mapping: any;
    uniqueKey: string;
    mode: 'simple' | 'qa';
    conflictStrategy: 'overwrite' | 'skip' | 'report';
    deleteMissing: boolean;
    dataset?: string;
  }) => {
    const { file, mapping, uniqueKey, mode, conflictStrategy, deleteMissing, dataset } = params;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mapping', JSON.stringify(mapping));
    fd.append('uniqueKey', uniqueKey);
    fd.append('mode', mode);
    fd.append('conflictStrategy', conflictStrategy);
    fd.append('deleteMissing', deleteMissing ? 'true' : 'false');
    if (dataset) fd.append('dataset', dataset);
    const { data } = await http.post('/api/upload/commit', fd);
    return data;
  }, []);

  return { list, remove, update, preview, commit };
}

function UploadAndPreview({ onCommitted }: { onCommitted: () => void }) {
  const { preview, commit } = useApi();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'simple' | 'qa'>('simple');
  const [uniqueKey, setUniqueKey] = useState<string>('code');
  const [conflictStrategy, setConflictStrategy] = useState<'overwrite'|'skip'|'report'>('overwrite');
  const [deleteMissing, setDeleteMissing] = useState<boolean>(false);
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [sheetMappings, setSheetMappings] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [commitResult, setCommitResult] = useState<any>(null);

  const onDrop = useCallback(async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setPreviewData(null);
    setSheetMappings({});
    setLoading(true);
    try {
      const p = await preview(f);
      setPreviewData(p);
      setCurrentStep(1);
      const initial: Record<string, Record<string, string>> = {};
      p.sheets.forEach(s => {
        const targets = mode === 'qa' ? ['question', 'answer', 'options'] : ['code', 'name', 'value'];
        initial[s.sheet] = {} as Record<string, string>;
        targets.forEach(t => {
          const found = s.headers.find(h => h.toLowerCase() === t.toLowerCase());
          if (found) initial[s.sheet][t] = found;
        });
      });
      setSheetMappings(initial);
    } catch (e: any) {
      message.error(e?.message || 'Failed to preview');
    } finally {
      setLoading(false);
    }
  }, [preview, mode]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, multiple: false });

  const onChangeMapping = (sheet: string, target: string, source: string) => {
    setSheetMappings((prev) => ({ ...prev, [sheet]: { ...(prev[sheet] || {}), [target]: source } }));
  };

  const onPreviewClick = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const p = await preview(file);
      setPreviewData(p);
      setCurrentStep(1);
    } catch (e: any) {
      message.error(e?.message || 'Failed to preview');
    } finally {
      setLoading(false);
    }
  };

  const onCommit = async () => {
    if (!file) return message.warning('Select a file');
    setLoading(true);
    try {
      const res = await commit({
        file,
        mapping: sheetMappings,
        uniqueKey,
        mode,
        conflictStrategy,
        deleteMissing,
        dataset: file.name,
      });
      setCommitResult(res);
      if (res?.conflicts?.length) {
        message.warning(`Conflicts: ${res.conflicts.length}. Showing in console.`);
        console.warn('Conflicts', res.conflicts);
      } else {
        const sum = res?.summary ? ` (upserted: ${res.summary.upsertedCount || 0}, modified: ${res.summary.modifiedCount || 0}, deleted: ${res.summary.deletedCount || 0})` : '';
        message.success(`Saved to MongoDB${sum}`);
      }
      setCurrentStep(2);
      onCommitted();
    } catch (e: any) {
      message.error(e?.message || 'Commit failed');
    } finally {
      setLoading(false);
    }
  };

  const mappedPreview: Record<string, any[]> = useMemo(() => {
    if (!previewData) return {};
    const bySheet: Record<string, any[]> = {};
    const targets = mode === 'qa' ? ['question', 'answer', 'options'] : ['code', 'name', 'value'];
    for (const s of previewData.sheets) {
      const map = sheetMappings[s.sheet] || {};
      const rows = (s.previewRows || []).slice(0, 10).map((r) => {
        // If no mapping, keep full row
        const out: any = {};
        if (!Object.keys(map).length) {
          return r;
        }
        for (const t of targets) {
          const source = map[t];
          if (source) out[t] = r[source];
        }
        if (mode === 'qa' && typeof out.options === 'string') {
          out.options = out.options.split(',').map((x: string) => x.trim()).filter((x: string) => x.length > 0);
        }
        return out;
      });
      bySheet[s.sheet] = rows;
    }
    return bySheet;
  }, [previewData, sheetMappings, mode]);

  const downloadJson = (data: any, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <Title level={3}>Upload, Review, Save</Title>
      <Steps current={currentStep} items={[{ title: 'Upload' }, { title: 'Review & Map' }, { title: 'Save' }]} style={{ marginBottom: 12 }} />

      {/* Step 1: Upload - remains visible always */}
      <Title level={4} style={{ marginTop: 0 }}>Step 1: Upload</Title>
      <Space wrap style={{ marginBottom: 12 }}>
        <Select value={mode} onChange={setMode} options={[{ value: 'simple', label: 'Simple' }, { value: 'qa', label: 'Q&A' }]} />
        <Input placeholder="Unique Key" value={uniqueKey} onChange={(e) => setUniqueKey(e.target.value)} style={{ width: 200 }} />
        <Select value={conflictStrategy} onChange={v => setConflictStrategy(v)} options={[{ value: 'overwrite', label: 'Overwrite' }, { value: 'skip', label: 'Skip' }, { value: 'report', label: 'Report' }]} />
        <Checkbox checked={deleteMissing} onChange={(e) => setDeleteMissing(e.target.checked)}>Delete Missing</Checkbox>
      </Space>

      <div {...getRootProps()} style={{ border: '2px dashed #ccc', padding: 16, borderRadius: 12, textAlign: 'center', cursor: 'pointer', marginBottom: 10 }}>
        <input {...getInputProps()} />
        <Text>{isDragActive ? 'Drop file here...' : 'Drag & drop .csv, .xlsx, .xls, .ods here or click to select'}</Text>
      </div>

      <Space>
        <Button onClick={onPreviewClick} loading={loading}>Preview</Button>
        <Button type="primary" onClick={() => setCurrentStep(1)} disabled={!previewData}>Next: Review</Button>
      </Space>

      {/* Step 2: Review & Map */}
      {currentStep >= 1 && previewData && (
        <div style={{ marginTop: 16 }}>
          <Divider>Step 2: Review & Map</Divider>
          <Tabs
            tabPosition="top"
            items={previewData.sheets.map((s) => ({
              key: s.sheet,
              label: s.sheet,
              children: (
                <div>
                  <Space wrap style={{ marginBottom: 12 }}>
                    {(mode === 'qa' ? ['question','answer','options'] : ['code','name','value']).map((t) => (
                      <div key={`${s.sheet}-${t}`}>
                        <Text type="secondary">{t}</Text>
                        <Select
                          value={sheetMappings[s.sheet]?.[t] || ''}
                          onChange={(v) => onChangeMapping(s.sheet, t, v)}
                          placeholder="--"
                          style={{ width: 200, marginLeft: 8 }}
                          options={[{ value: '', label: '--' }, ...s.headers.map(h => ({ value: h, label: h }))]}
                        />
                      </div>
                    ))}
                  </Space>
                  <Table
                    size="small"
                    pagination={false}
                    rowKey={(_, idx) => `${s.sheet}-${idx}`}
                    columns={s.headers.map((h) => ({ title: h, dataIndex: h })) as ColumnsType<any>}
                    dataSource={s.previewRows}
                  />
                  <div style={{ marginTop: 12 }}>
                    <Text strong>Mapped JSON</Text>
                    <div style={{ marginTop: 8 }}>
                      <Button onClick={() => downloadJson(mappedPreview[s.sheet] || [], `${(previewData?.filename || 'data')}-${s.sheet}.json`)}>
                        Download JSON
                      </Button>
                    </div>
                  </div>
                </div>
              )
            }))}
          />
          <Space>
            <Button onClick={() => setCurrentStep(0)}>Back</Button>
            <Button type="primary" onClick={() => setCurrentStep(2)}>Next: Save</Button>
          </Space>
        </div>
      )}

      {/* Step 3: Save */}
      {currentStep >= 2 && previewData && (
        <div style={{ marginTop: 16 }}>
          <Divider>Step 3: Save to MongoDB</Divider>
          <Space>
            <Button onClick={() => setCurrentStep(1)}>Back</Button>
            <Button type="primary" onClick={onCommit} loading={loading}>Save to DB</Button>
          </Space>
          {commitResult && (
            <div style={{ marginTop: 12 }}>
              <Text strong>Server response</Text>
              <pre style={{ background: '#0f1428', padding: 12, borderRadius: 8, overflow: 'auto' }}>{JSON.stringify(commitResult, null, 2)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RecordsTable() {
  const { list, remove } = useApi();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [data, setData] = useState<RecordsResponse>({ items: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await list(q, page, limit);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [q, page, limit, list]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const columns = useMemo<ColumnsType<RecordDoc>>(() => [
    { title: 'dataset', dataIndex: 'dataset' },
    { title: 'sheet', dataIndex: 'sheet' },
    { title: 'key', dataIndex: 'uniqueKeyValue' },
    { title: 'data', render: (_, r) => <pre style={{ margin: 0 }}>{JSON.stringify(r.data ?? { code: r.code, name: r.name, value: r.value }, null, 0)}</pre> },
    {
      title: 'actions',
      render: (_, r) => (
        <Space>
          <Button danger size="small" onClick={async () => { await remove(r._id); fetchData(); }}>Delete</Button>
        </Space>
      )
    }
  ], [remove, fetchData]);

  return (
    <div className="card">
      <Title level={3}>Manage Records</Title>
      <Space style={{ marginBottom: 10 }}>
        <Input placeholder="Search" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} />
        <Button onClick={() => { setPage(1); fetchData(); }}>Refresh</Button>
      </Space>
      <Table<RecordDoc>
        loading={loading}
        dataSource={data.items}
        columns={columns}
        rowKey="_id"
        pagination={false}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
        <Pagination current={data.page} total={data.total} pageSize={limit} onChange={(p) => setPage(p)} />
      </div>
    </div>
  );
}

export default function App() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [status, setStatus] = useState<{ mongo?: { connected: boolean; state: string }; redis?: string } | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await http.get('/api/status');
        setStatus(data);
      } catch {}
    };
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: 24 }}>
      <h3>Excel → MongoDB Manager</h3>
      <div style={{ marginBottom: 12 }}>
        {status && (
          <Space>
            <Tag color={status.mongo?.connected ? 'green' : 'red'}>MongoDB: {status.mongo?.state}</Tag>
            <Tag>Redis: {status.redis}</Tag>
          </Space>
        )}
      </div>
      <UploadAndPreview onCommitted={() => setRefreshKey(k => k + 1)} />
      <RecordsTable key={refreshKey} />
    </div>
  );
}
