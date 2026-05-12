const dateInput = document.getElementById('ref-date');
const btnToday = document.getElementById('btn-today');
const runButton = document.getElementById('btn-run');
const errorArea = document.getElementById('error-area');
const resultsDiv = document.getElementById('results');
const resultsBody = document.getElementById('results-body');
const refDateDisplay = document.getElementById('ref-date-display');
const countBadge = document.getElementById('count-badge');
const copyBtn = document.getElementById('copy-btn');

let workbooks = { am: null, eu: null };

function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

function getRefDate() {
  const [y, m, d] = dateInput.value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setHours(0, 0, 0, 0);
  return dt;
}

function formatDateLabel(dt) {
  const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return `${days[dt.getDay()]} ${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}

dateInput.value = todayStr();
btnToday.addEventListener('click', () => { dateInput.value = todayStr(); });

function setupZone(inputId, zoneId, labelId, key) {
  const input = document.getElementById(inputId);
  const zone = document.getElementById(zoneId);
  const label = document.getElementById(labelId);

  input.addEventListener('change', event => {
    const file = event.target.files[0];
    if (file) loadFile(file, key, zone, label);
  });

  zone.addEventListener('dragover', event => {
    event.preventDefault();
    zone.classList.add('drag-over');
  });

  zone.addEventListener('dragleave', () => {
    zone.classList.remove('drag-over');
  });

  zone.addEventListener('drop', event => {
    event.preventDefault();
    zone.classList.remove('drag-over');
    const file = event.dataTransfer.files[0];
    if (file) loadFile(file, key, zone, label);
  });
}

function loadFile(file, key, zone, label) {
  const reader = new FileReader();
  reader.onload = event => {
    try {
      workbooks[key] = XLSX.read(event.target.result, { type: 'array', cellDates: true });
      zone.classList.add('loaded');
      label.textContent = file.name;
      checkReady();
    } catch (err) {
      showError('Erro ao ler o arquivo: ' + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
}

function checkReady() {
  runButton.disabled = !(workbooks.am && workbooks.eu);
}

function isSameDay(val, refDate) {
  if (!val) return false;
  let d;
  if (val instanceof Date) {
    d = new Date(val);
    d.setHours(0, 0, 0, 0);
  } else if (typeof val === 'number') {
    d = new Date(new Date(1899, 11, 30).getTime() + val * 86400000);
    d.setHours(0, 0, 0, 0);
  } else {
    return false;
  }
  return d.getTime() === refDate.getTime();
}

function formatTime(val) {
  let d;
  if (val instanceof Date) {
    d = val;
  } else if (typeof val === 'number') {
    d = new Date(new Date(1899, 11, 30).getTime() + val * 86400000);
  } else {
    return '';
  }
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function processSheet(ws, sheetName, refDate) {
  const results = [];
  if (!ws['!ref']) return results;

  const range = XLSX.utils.decode_range(ws['!ref']);
  const maxRow = range.e.r;
  const maxCol = range.e.c;

  const cell = (r, c) => {
    const address = XLSX.utils.encode_cell({ r, c });
    return ws[address] ? ws[address].v : null;
  };

  const cellRaw = (r, c) => {
    const address = XLSX.utils.encode_cell({ r, c });
    return ws[address] || null;
  };

  const sections = [];
  for (let r = 0; r <= maxRow; r++) {
    const value = cell(r, 0);
    if (value && typeof value === 'string' && value.trim().toUpperCase() === 'VESSEL') {
      const vesselCols = [];
      for (let c = 1; c <= maxCol; c++) {
        const colValue = cell(r, c);
        if (colValue && typeof colValue === 'string' && colValue.trim()) {
          vesselCols.push(c);
        }
      }
      sections.push({ vesselRow: r, voyageRow: r + 1, vesselCols });
    }
  }

  for (let si = 0; si < sections.length; si++) {
    const section = sections[si];
    const next = si + 1 < sections.length ? sections[si + 1].vesselRow : maxRow + 1;
    const vessels = {};

    for (const c of section.vesselCols) {
      const vesselName = cell(section.vesselRow, c);
      const voyage = cell(section.voyageRow, c);
      if (vesselName && typeof vesselName === 'string') {
        vessels[c] = {
          vessel: vesselName.trim(),
          voyage: voyage ? String(voyage).trim() : ''
        };
      }
    }

    for (let r = section.vesselRow; r < next && r <= maxRow; r++) {
      const label = cell(r, 1);
      if (!label || typeof label !== 'string' || label.trim() !== 'Draft DL') continue;

      let port = '';
      for (let rr = r; rr >= Math.max(section.vesselRow, r - 8); rr--) {
        const colLabel = cell(rr, 1);
        const portValue = cell(rr, 0);
        if (colLabel && typeof colLabel === 'string' && colLabel.toLowerCase().includes('live eta') && portValue && typeof portValue === 'string') {
          port = portValue.trim();
          break;
        }
      }

      if (!port) {
        for (let rr = r; rr >= Math.max(section.vesselRow, r - 10); rr--) {
          const portValue = cell(rr, 0);
          if (portValue && typeof portValue === 'string' && portValue.trim()) {
            port = portValue.trim();
            break;
          }
        }
      }

      for (const [colKey, vesselInfo] of Object.entries(vessels)) {
        const rawCell = cellRaw(r, parseInt(colKey, 10));
        if (!rawCell) continue;
        const rawValue = rawCell.t === 'd' ? rawCell.v : rawCell.t === 'n' ? rawCell.v : null;
        if (rawValue === null) continue;
        if (isSameDay(rawValue, refDate)) {
          results.push({
            vessel: vesselInfo.vessel,
            voyage: vesselInfo.voyage,
            port,
            sheet: sheetName,
            time: formatTime(rawValue)
          });
        }
      }
    }
  }

  return results;
}

function runAnalysis() {
  errorArea.innerHTML = '';
  const refDate = getRefDate();
  const allResults = [];

  Object.entries(workbooks).forEach(([key, wb]) => {
    if (!wb) return;
    wb.SheetNames.forEach(sheetName => {
      try {
        allResults.push(...processSheet(wb.Sheets[sheetName], sheetName, refDate));
      } catch (error) {
        console.warn('Erro na aba', sheetName, error);
      }
    });
  });

  renderResults(allResults, refDate);
}

function showError(message) {
  errorArea.innerHTML = `<div class="error-msg">${message}</div>`;
}

function renderResults(results, refDate) {
  refDateDisplay.textContent = formatDateLabel(refDate);
  countBadge.textContent = `${results.length} navio${results.length !== 1 ? 's' : ''}`;
  resultsDiv.style.display = 'block';

  if (results.length === 0) {
    resultsBody.innerHTML = '<div class="no-results">Nenhum navio com Draft DL para esta data.</div>';
    window._lastResults = [];
    return;
  }

  const groups = results.reduce((acc, item) => {
    if (!acc[item.sheet]) acc[item.sheet] = [];
    acc[item.sheet].push(item);
    return acc;
  }, {});

  resultsBody.innerHTML = '';
  let delay = 0;

  Object.entries(groups).forEach(([sheet, items]) => {
    const groupElement = document.createElement('div');
    groupElement.className = 'service-group';
    groupElement.innerHTML = `<div class="service-label">${sheet}</div>`;

    items.forEach(item => {
      const card = document.createElement('div');
      card.className = 'vessel-card';
      card.style.animationDelay = `${delay}ms`;
      delay += 60;
      card.innerHTML = `
        <div>
          <div class="vessel-name">${item.vessel}</div>
          <div class="vessel-meta">
            <span class="voyage">${item.voyage}</span>
            <span style="color:var(--border)"> · </span>
            <span class="port">${item.port}</span>
          </div>
        </div>
        <div class="vessel-time">${item.time}</div>`;
      groupElement.appendChild(card);
    });

    resultsBody.appendChild(groupElement);
  });

  window._lastResults = results;
}

runButton.addEventListener('click', runAnalysis);
copyBtn.addEventListener('click', () => {
  if (!window._lastResults || window._lastResults.length === 0) return;
  const lines = window._lastResults.map(r => `${r.vessel} / ${r.voyage} / ${r.port} — ${r.time}`);
  navigator.clipboard.writeText(lines.join('\n')).then(() => {
    copyBtn.textContent = '✓ copiado!';
    setTimeout(() => { copyBtn.textContent = '⎘ copiar lista'; }, 2000);
  });
});

setupZone('file-am', 'zone-am', 'label-am', 'am');
setupZone('file-eu', 'zone-eu', 'label-eu', 'eu');
