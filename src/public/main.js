const $ = (sel) => document.querySelector(sel);
const API = {
  list: async (q, page = 1, limit = 20) => fetch(`/api/records${q ? `?q=${encodeURIComponent(q)}&` : '?'}page=${page}&limit=${limit}`).then(r => r.json()),
  create: async (payload) => fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json()),
  update: async (id, payload) => fetch(`/api/records/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json()),
  remove: async (id) => fetch(`/api/records/${id}`, { method: 'DELETE' }).then(r => r.json()),
  preview: async (file) => {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/upload/preview', { method: 'POST', body: fd });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },
  commit: async ({ file, mapping, uniqueKey, mode, conflictStrategy, deleteMissing, dataset }) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mapping', JSON.stringify(mapping));
    fd.append('uniqueKey', uniqueKey);
    fd.append('mode', mode);
    fd.append('conflictStrategy', conflictStrategy);
    fd.append('deleteMissing', deleteMissing ? 'true' : 'false');
    if (dataset) fd.append('dataset', dataset);
    const res = await fetch('/api/upload/commit', { method: 'POST', body: fd });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },
};

function rowTemplate(item) {
  return `
    <tr data-id="${item._id}">
      <td class="dataset">${item.dataset ?? ''}</td>
      <td class="sheet">${item.sheet ?? ''}</td>
      <td class="key">${item.uniqueKeyValue ?? item.code ?? ''}</td>
      <td class="data">${item.data ? JSON.stringify(item.data) : JSON.stringify({ code: item.code, name: item.name, value: item.value })}</td>
      <td>
        <button class="button edit">Edit</button>
        <button class="button danger delete">Delete</button>
      </td>
    </tr>
  `;
}

function rowEditTemplate(item) {
  return `
    <tr data-id="${item._id}" class="edit-row">
      <td>${item.dataset ?? ''}</td>
      <td>${item.sheet ?? ''}</td>
      <td>${item.uniqueKeyValue ?? item.code ?? ''}</td>
      <td><input type="text" name="data" value='${item.data ? JSON.stringify(item.data) : JSON.stringify({ code: item.code, name: item.name, value: item.value })}' /></td>
      <td>
        <button class="button save">Save</button>
        <button class="button cancel">Cancel</button>
      </td>
    </tr>
  `;
}

let state = { page: 1, pages: 1, limit: 20 };
async function refreshTable() {
  const q = $('#search').value.trim();
  const data = await API.list(q, state.page, state.limit);
  const tbody = $('#records-table tbody');
  const items = data.items || data; // backward compat
  tbody.innerHTML = items.map(rowTemplate).join('');
  state.page = data.page || 1;
  state.pages = data.pages || 1;
  $('#pageInfo').textContent = `Page ${state.page} / ${state.pages}`;
}

function wireEvents() {
  // Drag-and-drop
  const dz = document.getElementById('dropzone');
  dz.addEventListener('click', () => document.getElementById('file').click());
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault(); dz.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      document.getElementById('file').files = e.dataTransfer.files;
      autoPreview();
    }
  });

  // Auto-preview when file selected via picker
  document.getElementById('file').addEventListener('change', () => {
    if (document.getElementById('file').files[0]) autoPreview();
  });

  // Preview
  document.getElementById('btn-preview').addEventListener('click', async () => {
    const file = document.getElementById('file').files[0];
    if (!file) return alert('Select a file');
    $('#upload-result').textContent = 'Generating preview...';
    try {
      const res = await API.preview(file);
      renderPreview(res);
      $('#upload-result').textContent = '';
    } catch (e) {
      $('#upload-result').textContent = e.message;
    }
  });

  // Commit
  document.getElementById('btn-commit').addEventListener('click', async () => {
    const file = document.getElementById('file').files[0];
    if (!file) return alert('Select a file');
    const mapping = collectSheetMappings();
    const uniqueKey = document.getElementById('uniqueKey').value.trim() || 'code';
    const mode = document.getElementById('mode').value;
    const conflictStrategy = document.getElementById('conflictStrategy').value;
    const deleteMissing = document.getElementById('deleteMissing').checked;
    const dataset = file.name;
    $('#upload-result').textContent = 'Committing...';
    try {
      const res = await API.commit({ file, mapping, uniqueKey, mode, conflictStrategy, deleteMissing, dataset });
      if (res.conflicts && res.conflicts.length) {
        renderConflicts(res.conflicts);
      } else {
        $('#upload-result').textContent = JSON.stringify(res.result || res, null, 2);
      }
      await refreshTable();
    } catch (e) {
      $('#upload-result').textContent = e.message;
    }
  });

  // Create form
  $('#create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      code: $('#create-code').value.trim(),
      name: $('#create-name').value.trim(),
      value: $('#create-value').value ? Number($('#create-value').value) : null,
    };
    if (!payload.code) return alert('code required');
    await API.create(payload);
    e.target.reset();
    await refreshTable();
  });

  // Search/refresh
  $('#refresh').addEventListener('click', () => { state.page = 1; refreshTable(); });
  $('#search').addEventListener('input', () => {
    clearTimeout(window.__t);
    window.__t = setTimeout(() => { state.page = 1; refreshTable(); }, 300);
  });

  // Pagination
  document.getElementById('prevPage').addEventListener('click', () => {
    if (state.page > 1) { state.page--; refreshTable(); }
  });
  document.getElementById('nextPage').addEventListener('click', () => {
    if (state.page < state.pages) { state.page++; refreshTable(); }
  });

  // Table events
  $('#records-table').addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const tr = btn.closest('tr');
    const id = tr.dataset.id;

    if (btn.classList.contains('delete')) {
      if (confirm('Delete this record?')) {
        await API.remove(id);
        await refreshTable();
      }
      return;
    }

    if (btn.classList.contains('edit')) {
      const item = {
        _id: id,
        dataset: tr.querySelector('.dataset').textContent,
        sheet: tr.querySelector('.sheet').textContent,
        uniqueKeyValue: tr.querySelector('.key').textContent,
        data: JSON.parse(tr.querySelector('.data').textContent || '{}'),
      };
      tr.outerHTML = rowEditTemplate(item);
      return;
    }

    if (btn.classList.contains('cancel')) {
      await refreshTable();
      return;
    }

    if (btn.classList.contains('save')) {
      const trEdit = btn.closest('tr');
      let data;
      try { data = JSON.parse(trEdit.querySelector('input[name="data"]').value || '{}'); } catch { data = {}; }
      const payload = { data };
      await API.update(id, payload);
      await refreshTable();
      return;
    }
  });
}

window.addEventListener('DOMContentLoaded', async () => {
  wireEvents();
  await refreshTable();
});

function renderPreview(data) {
  const tabs = document.getElementById('preview');
  const tabHeaders = document.getElementById('tab-headers');
  const tabContents = document.getElementById('tab-contents');
  const mapContainer = document.getElementById('sheet-mapping-container');
  tabHeaders.innerHTML = '';
  tabContents.innerHTML = '';
  mapContainer.innerHTML = '';
  mapContainer.style.display = 'none';
  const mode = document.getElementById('mode').value;
  const targets = mode === 'qa' ? ['question', 'answer', 'options'] : ['code', 'name', 'value'];

  (data.sheets || []).forEach((sheet, idx) => {
    // Header button
    const btn = document.createElement('button');
    btn.textContent = sheet.sheet;
    btn.className = idx === 0 ? 'active' : '';
    btn.dataset.tab = sheet.sheet;
    tabHeaders.appendChild(btn);

    // Content pane
    const pane = document.createElement('div');
    pane.className = 'tab-content' + (idx === 0 ? ' active' : '');
    pane.dataset.tab = sheet.sheet;

    // Mapping controls inside the pane
    const row = document.createElement('div');
    row.className = 'mapping';
    row.dataset.sheet = sheet.sheet;
    targets.forEach(t => {
      const col = document.createElement('div');
      col.innerHTML = `<label>${t}</label>`;
      const sel = document.createElement('select');
      sel.dataset.target = t;
      sel.dataset.sheet = sheet.sheet;
      sel.innerHTML = `<option value="">--</option>` + sheet.headers.map(h => `<option value="${h}">${h}</option>`).join('');
      const found = sheet.headers.find(h => h.toLowerCase() === t.toLowerCase());
      if (found) sel.value = found;
      col.appendChild(sel);
      row.appendChild(col);
    });
    pane.appendChild(row);

    // Preview table per sheet
    const table = document.createElement('table');
    table.className = 'card';
    table.innerHTML = `
      <thead><tr>${sheet.headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${(sheet.previewRows || []).map(r => `<tr>${sheet.headers.map(h => `<td>${r[h] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody>
    `;
    pane.appendChild(table);

    tabContents.appendChild(pane);
  });

  // Tab switching
  tabHeaders.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-headers button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-content').forEach(p => p.classList.toggle('active', p.dataset.tab === tab));
  });
}

async function autoPreview() {
  const file = document.getElementById('file').files[0];
  if (!file) return;
  document.getElementById('upload-result').textContent = 'Generating preview...';
  try {
    const res = await API.preview(file);
    renderPreview(res);
    document.getElementById('upload-result').textContent = '';
  } catch (e) {
    document.getElementById('upload-result').textContent = e.message;
  }
}

function collectSheetMappings() {
  const map = {};
  document.querySelectorAll('#sheet-mapping-container .mapping').forEach((row) => {
    const sheet = row.dataset.sheet;
    if (!sheet) return;
    const m = {};
    row.querySelectorAll('select').forEach(sel => {
      const target = sel.dataset.target;
      if (sel.value) m[target] = sel.value;
    });
    map[sheet] = m;
  });
  // fallback to global mapping if per-sheet container is empty
  if (Object.keys(map).length === 0) {
    document.querySelectorAll('.mapping select').forEach((sel) => {
      const target = sel.dataset.target;
      if (!target) return;
      if (sel.value) map[target] = sel.value;
    });
  }
  return map;
}

function renderConflicts(conflicts) {
  const wrap = document.createElement('div');
  wrap.className = 'card';
  wrap.innerHTML = `<h3>Conflicts (${conflicts.length})</h3>`;
  conflicts.slice(0, 50).forEach((c) => {
    const div = document.createElement('div');
    div.style.marginBottom = '8px';
    div.innerHTML = `<pre>${JSON.stringify(c, null, 2)}</pre>`;
    wrap.appendChild(div);
  });
  document.getElementById('preview').appendChild(wrap);
}
