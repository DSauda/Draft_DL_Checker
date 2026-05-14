// ═══════════════════════════════════════════════
//  DATE HELPERS
// ═══════════════════════════════════════════════
const dateInput = document.getElementById('ref-date');
const btnToday = document.getElementById('btn-today');
const runButton = document.getElementById('btn-run');
const errorArea = document.getElementById('error-area');
const resultsDiv = document.getElementById('results');
const resultsBody = document.getElementById('results-body');
const countPill = document.getElementById('count-pill');
const copyBtn = document.getElementById('copy-btn');

let workbooks = { am: null, eu: null, ex: null };
let dlType = 'draft';
let vgmActive = false;

function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}-${String(t.getDate()).padStart(2,'0')}`;
}
function getRefDate() {
  const v = dateInput.value;
  if (!v) { const t = new Date(); t.setHours(0,0,0,0); return t; }
  const [y,m,d] = v.split('-').map(Number);
  const dt = new Date(y,m-1,d);
  dt.setHours(0,0,0,0);
  return dt;
}
function fmtDateTime(dt) {
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  return `${DAYS[dt.getDay()]} ${String(dt.getDate()).padStart(2,'0')}.${String(dt.getMonth()+1).padStart(2,'0')} (${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')})`;
}
function fmtDateLabel(dt) {
  const DAYS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
  return `${DAYS[dt.getDay()]} ${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}/${dt.getFullYear()}`;
}

dateInput.value = todayStr();
btnToday.addEventListener('click', () => { dateInput.value = todayStr(); });
// VGM starts disabled (only usable in Cargo mode)
document.getElementById('btn-vgm').style.opacity = '0.35';
document.getElementById('btn-vgm').style.pointerEvents = 'none';

// ═══════════════════════════════════════════════
//  DL TYPE TOGGLE
// ═══════════════════════════════════════════════
function setDLType(t) {
  dlType = t;
  document.getElementById('btn-draft').classList.toggle('active', t==='draft');
  document.getElementById('btn-cargo').classList.toggle('active', t==='cargo');
  const btnSpecial = document.getElementById('btn-special');
  btnSpecial.classList.toggle('active', t==='special');
  btnSpecial.classList.toggle('special-active', t==='special');
  if (t !== 'cargo' && vgmActive) {
    vgmActive = false;
    document.getElementById('btn-vgm').classList.remove('vgm-active');
  }
  const btnVgm = document.getElementById('btn-vgm');
  btnVgm.style.opacity = (t === 'cargo') ? '1' : '0.35';
  btnVgm.style.pointerEvents = (t === 'cargo') ? 'auto' : 'none';
}

document.getElementById('btn-draft').addEventListener('click', () => setDLType('draft'));
document.getElementById('btn-cargo').addEventListener('click', () => setDLType('cargo'));
document.getElementById('btn-special').addEventListener('click', () => setDLType('special'));

// ═══════════════════════════════════════════════
//  VGM DL TOGGLE  (Cargo DL − 2 hours)
// ═══════════════════════════════════════════════
const btnVgm = document.getElementById('btn-vgm');
btnVgm.addEventListener('click', () => {
  if (dlType !== 'cargo') return;
  vgmActive = !vgmActive;
  btnVgm.classList.toggle('vgm-active', vgmActive);
});

// ═══════════════════════════════════════════════
//  SPECIAL DL: subtract 24 business hours from a datetime
// ═══════════════════════════════════════════════
function subtractBusinessHours(dt, hours) {
  let result = new Date(dt.getTime());
  let remaining = hours;
  while (remaining > 0) {
    result = new Date(result.getTime() - 3600000);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      remaining--;
    }
  }
  return result;
}

function addBusinessHours(dt, hours) {
  let result = new Date(dt.getTime());
  let added = 0;
  while (added < hours) {
    result = new Date(result.getTime() + 3600000);
    const day = result.getDay();
    if (day !== 0 && day !== 6) {
      added++;
    }
  }
  return result;
}

function specialDLMatchesDate(draftDt, refDate) {
  if (!draftDt) return false;
  const specialDt = subtractBusinessHours(draftDt, 24);
  const sd = new Date(specialDt);
  sd.setHours(0,0,0,0);
  return sd.getTime() === refDate.getTime();
}

// ═══════════════════════════════════════════════
//  LABEL PATTERN MATCHING
//  Accepts all variations of Draft DL / Cargo DL
// ═══════════════════════════════════════════════
const DRAFT_PAT   = [/draft\s*dl/i, /dl\s*de\s*draft/i, /deadline\s*de\s*draft/i, /draft\s*deadline/i, /prazo\s*de\s*draft/i];
const CARGO_PAT   = [/cargo\s*dl/i, /dl\s*de\s*cargo/i, /deadline\s*de\s*cargo/i, /cargo\s*deadline/i, /prazo\s*de\s*cargo/i];
const ETA_PAT     = [/live\s*eta/i];
const PRICING_PAT = [/pricing\s*calc/i, /pricing/i, /c[aá]lculo/i];

function matchPat(val, pats) {
  if (!val || typeof val !== 'string') return false;
  return pats.some(p => p.test(val.trim()));
}

// ═══════════════════════════════════════════════
//  FILE LOADING
// ═══════════════════════════════════════════════
function setupZone(inputId, zoneId, labelId, key) {
  const input = document.getElementById(inputId);
  const zone  = document.getElementById(zoneId);
  const label = document.getElementById(labelId);
  input.addEventListener('change', e => { if (e.target.files[0]) loadFile(e.target.files[0], key, zone, label); });
  zone.addEventListener('dragover',  e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault(); zone.classList.remove('drag-over');
    if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0], key, zone, label);
  });
}
function loadFile(file, key, zone, label) {
  const r = new FileReader();
  r.onload = e => {
    try {
      workbooks[key] = XLSX.read(e.target.result, { type: 'array', cellDates: true });
      zone.classList.add('loaded');
      label.textContent = file.name;
      checkReady();
    } catch(err) { showError('Erro ao ler "' + file.name + '": ' + err.message); }
  };
  r.readAsArrayBuffer(file);
}
function checkReady() {
  runButton.disabled = !(workbooks.am || workbooks.eu || workbooks.ex);
}
setupZone('file-am','zone-am','label-am','am');
setupZone('file-eu','zone-eu','label-eu','eu');
setupZone('file-ex','zone-ex','label-ex','ex');

// ═══════════════════════════════════════════════
//  DATE UTILS
// ═══════════════════════════════════════════════
const EXCEL_EPOCH = new Date(1899,11,30).getTime();
function excelNumToDate(n) { return new Date(EXCEL_EPOCH + n * 86400000); }
function isSameDay(val, ref) {
  if (!val) return false;
  let d = val instanceof Date ? new Date(val) : (typeof val==='number' ? excelNumToDate(val) : null);
  if (!d) return false;
  d.setHours(0,0,0,0);
  return d.getTime() === ref.getTime();
}
function toDateTime(val) {
  if (val instanceof Date) return val;
  if (typeof val === 'number') return excelNumToDate(val);
  return null;
}

// ═══════════════════════════════════════════════
//  CORE: processSheet
//
//  PORT DETECTION (priority order):
//  1. Find "Pricing Calculation Date" row BELOW the DL row (+1 to +6).
//     → col A = port name (default).
//     → vessel-col highlighted string = used ONLY if it is a Brazilian port.
//       Non-Brazilian values (e.g. "Closed") are IGNORED; col A wins.
//  2. Walk back to Live ETA row → col A
//  3. Walk back further for any non-empty col A
//
//  LABEL INFERENCE (Fig.2 case):
//  When col B is blank, offset from last Live ETA anchor:
//  +1 = DL row | +5 = Pricing row
// ═══════════════════════════════════════════════

const BR_PORTS = [
  'santos','paranagua','paranaguá','itapoa','itapoá','itapoã',
  'suape','rio grande','itaguai','itaguaí','imbituba','itajai','itajaí',
  'pecem','pecém','navegantes','manaus','vila do conde','vitoria','vitória',
  'salvador','rio de janeiro','angra dos reis','sepetiba','niteroi','niterói',
  'porto de santos','cais de santos','porto alegre','sao francisco do sul','são francisco do sul',
  'antonina','paranaguá','fortaleza','natal','recife','maceio','maceió',
  'aracaju','sao luis','são luís','são luis','aratu','mucuripe','cabedelo',
  'ilheus','ilhéus','chibatao','belem','belém','barcarena','santarém','santarem',
  'porto velho','itacoatiara','multi-rio','multirio','btp','tcp','tecon',
  'tpf','tss','tnl','tiplam','termag','dc-1','clia','cpbs'
];
function normalizeStr(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
}
const BR_PORTS_NORM = BR_PORTS.map(normalizeStr);
function isBrazilianPort(str) {
  if (!str || typeof str !== 'string') return false;
  const s = normalizeStr(str.trim());
  return BR_PORTS_NORM.some(p => {
    if (s === p) return true;
    if (p.length <= 4) return s === p;
    return s.includes(p);
  });
}

function processSheet(ws, sheetName, refDate, targetType) {
  const results = [];
  if (!ws['!ref']) return results;
  const range  = XLSX.utils.decode_range(ws['!ref']);
  const maxRow = range.e.r, maxCol = range.e.c;

  function cv(r,c) { const cel=ws[XLSX.utils.encode_cell({r,c})]; return cel?cel.v:null; }
  function raw(r,c){ return ws[XLSX.utils.encode_cell({r,c})]||null; }

  const sections = [];
  for (let r=0; r<=maxRow; r++) {
    const v = cv(r,0);
    if (v && typeof v==='string' && v.trim().toUpperCase()==='VESSEL') {
      const vesselCols=[];
      for (let c=1; c<=maxCol; c++) {
        const vv=cv(r,c);
        if (vv && typeof vv==='string' && vv.trim()) vesselCols.push(c);
      }
      sections.push({vesselRow:r, voyageRow:r+1, vesselCols});
    }
  }

  for (let si=0; si<sections.length; si++) {
    const sec    = sections[si];
    const nextVR = si+1<sections.length ? sections[si+1].vesselRow : maxRow+1;

    const vessels = {};
    for (const c of sec.vesselCols) {
      const vn  = cv(sec.vesselRow, c);
      const voy = cv(sec.voyageRow, c);
      if (vn && typeof vn==='string' && vn.trim())
        vessels[c] = {vessel:vn.trim(), voyage:voy?String(voy).trim():''};
    }

    let lastEtaRow = -1;

    for (let r=sec.vesselRow; r<nextVR && r<=maxRow; r++) {
      const lbl    = cv(r,1);
      const lblStr = (lbl && typeof lbl==='string') ? lbl.trim() : '';

      if (matchPat(lblStr, ETA_PAT)) { lastEtaRow=r; continue; }

      let isDL = false;
      if (lblStr) {
        if (targetType==='draft' || targetType==='special') {
          isDL = matchPat(lblStr, DRAFT_PAT);
        } else {
          isDL = matchPat(lblStr, CARGO_PAT);
        }
      } else if (lastEtaRow>=0 && r-lastEtaRow===1) {
        isDL = true;
      }
      if (!isDL) continue;

      let basePort = '';
      const vesselPortOverride = {};

      if (lastEtaRow>=0) {
        const ca = cv(lastEtaRow,0);
        if (ca && typeof ca==='string' && ca.trim()) basePort=ca.trim();
      }
      if (!basePort) {
        for (let rr=r; rr>=Math.max(sec.vesselRow,r-12); rr--) {
          const ca=cv(rr,0);
          if (ca && typeof ca==='string' && ca.trim().length>1) { basePort=ca.trim(); break; }
        }
      }

      let pricingRowFound = -1;
      for (let pr=r+1; pr<=Math.min(r+8,nextVR-1,maxRow); pr++) {
        const plbl    = cv(pr,1);
        const plblStr = (plbl && typeof plbl==='string') ? plbl.trim() : '';
        const isPricingRow =
          matchPat(plblStr, PRICING_PAT) ||
          (!plblStr && lastEtaRow>=0 && pr-lastEtaRow===5);

        if (isPricingRow) {
          pricingRowFound = pr;
          const ca = cv(pr,0);
          if (ca && typeof ca==='string' && ca.trim().length>1) basePort=ca.trim();
          for (const c of sec.vesselCols) {
            const pv = cv(pr,c);
            if (pv && typeof pv==='string' && pv.trim().length>1 && isBrazilianPort(pv))
              vesselPortOverride[c] = pv.trim();
          }
          break;
        }
      }

      if (pricingRowFound>=0) {
        for (let pr=pricingRowFound+1; pr<=Math.min(pricingRowFound+3,nextVR-1,maxRow); pr++) {
          for (const c of sec.vesselCols) {
            if (vesselPortOverride[c]) continue;
            const pv = cv(pr,c);
            if (pv && typeof pv==='string' && pv.trim().length>1 && isBrazilianPort(pv))
              vesselPortOverride[c] = pv.trim();
          }
        }
      }

      for (const [c,vinfo] of Object.entries(vessels)) {
        const cel = raw(r, parseInt(c));
        if (!cel) continue;
        const val = cel.t==='d' ? cel.v : (cel.t==='n' ? cel.v : null);
        if (val===null) continue;
        const dt = toDateTime(val);
        const port = vesselPortOverride[c] || basePort;

        if (targetType === 'special') {
          if (dt && specialDLMatchesDate(dt, refDate)) {
            const specialDt = subtractBusinessHours(dt, 24);
            results.push({
              vessel: vinfo.vessel, voyage: vinfo.voyage, port, sheet: sheetName,
              dt: specialDt,
              draftDt: dt,
              timeStr: fmtDateTime(specialDt),
              draftTimeStr: fmtDateTime(dt)
            });
          }
        } else {
          if (isSameDay(val, refDate)) {
            results.push({vessel:vinfo.vessel, voyage:vinfo.voyage, port, sheet:sheetName, dt, timeStr:dt?fmtDateTime(dt):''});
          }
        }
      }
    }
  }
  return results;
}

// ═══════════════════════════════════════════════
//  FILTER & RUN
// ═══════════════════════════════════════════════
function sheetMatchesFilter(name, terms) {
  if (!terms||terms.length===0) return true;
  const n = name.toLowerCase();
  return terms.some(t => n.includes(t.toLowerCase().trim()));
}

document.getElementById('btn-run').addEventListener('click', () => {
  document.getElementById('error-area').innerHTML='';
  const refDate     = getRefDate();
  const filterRaw   = document.getElementById('filter-string').value.trim();
  const filterTerms = filterRaw ? filterRaw.split(',').map(s=>s.trim()).filter(Boolean) : [];
  const allResults  = [];

  for (const [,wb] of Object.entries(workbooks)) {
    if (!wb) continue;
    for (const sheetName of wb.SheetNames) {
      if (!sheetMatchesFilter(sheetName, filterTerms)) continue;
      const sheetType = dlType === 'special' ? 'special' : dlType;
      try { allResults.push(...processSheet(wb.Sheets[sheetName], sheetName, refDate, sheetType)); }
      catch(e) { console.warn('Erro na aba', sheetName, e); }
    }
  }

  allResults.sort((a,b) => (a.dt||0)-(b.dt||0));
  renderResults(allResults, refDate, filterTerms);
});

function renderResults(results, refDate, filterTerms) {
  const body      = document.getElementById('results-body');
  const resultsEl = document.getElementById('results');

  let typeLabel;
  if (dlType === 'draft')   typeLabel = 'DRAFT DL';
  else if (dlType === 'cargo' && vgmActive) typeLabel = 'VGM DL (Cargo DL − 2h)';
  else if (dlType === 'cargo') typeLabel = 'CARGO DL';
  else typeLabel = 'SPECIAL DL';

  document.getElementById('results-hl').textContent   = `${typeLabel} — ${fmtDateLabel(refDate)}`;
  document.getElementById('results-sub').textContent  = filterTerms.length
    ? `Filtro: "${filterTerms.join(', ')}"`
    : 'Todas as abas analisadas';
  countPill.textContent   = `${results.length} navio${results.length!==1?'s':''}`;
  resultsEl.style.display='block';

  if (results.length===0) {
    body.innerHTML=`<div class="no-results"><span>🔍</span>Nenhum navio com ${typeLabel} para esta data.</div>`;
    window._lastResults=[]; return;
  }

  const groups={};
  for (const r of results) { if(!groups[r.sheet]) groups[r.sheet]=[]; groups[r.sheet].push(r); }

  body.innerHTML='';
  let delay=0;
  for (const [sheet,items] of Object.entries(groups)) {
    const grp=document.createElement('div');
    grp.className='service-group';
    grp.innerHTML=`<div class="service-header">
      <span class="service-name">${sheet}</span>
      <div class="service-hr"></div>
      <span class="service-count">${items.length} navio${items.length!==1?'s':''}</span>
    </div>`;

    for (const item of items) {
      const row=document.createElement('div');
      row.className='result-row';
      row.style.animationDelay=`${delay}ms`;
      delay+=45;

      const draftInfo = dlType==='special' && item.draftTimeStr
        ? `<span class="draft-hint">Draft DL: ${item.draftTimeStr}</span>`
        : '';

      let displayTimeStr = item.timeStr;
      let vgmHint = '';
      if (dlType === 'cargo' && vgmActive && item.dt) {
        const vgmDt = new Date(item.dt.getTime() - 2 * 3600000);
        displayTimeStr = fmtDateTime(vgmDt);
        vgmHint = `<span class="vgm-hint">Cargo DL: ${item.timeStr}</span>`;
      }

      const timeClass = (dlType==='special') ? 'result-time special-time'
                      : (dlType==='cargo' && vgmActive) ? 'result-time vgm-time'
                      : 'result-time';

      row.innerHTML=`
        <div class="result-main">
          ${item.vessel}<span class="voyage"> ${item.voyage}</span><span class="port"> ${item.port||'—'}</span>
          ${draftInfo}${vgmHint}
        </div>
        <div class="${timeClass}">${displayTimeStr}</div>`;
      grp.appendChild(row);
    }
    body.appendChild(grp);
  }
  window._lastResults=results.map(r => {
    if (dlType === 'cargo' && vgmActive && r.dt) {
      const vgmDt = new Date(r.dt.getTime() - 2 * 3600000);
      return { ...r, timeStr: fmtDateTime(vgmDt) };
    }
    return r;
  });
}

document.getElementById('copy-btn').addEventListener('click', () => {
  if (!window._lastResults||!window._lastResults.length) return;
  const lines=window._lastResults.map(r=>`${r.vessel} ${r.voyage} ${r.port}\t${r.timeStr}`);
  navigator.clipboard.writeText(lines.join('\n')).then(()=>{
    const btn=document.getElementById('copy-btn');
    btn.textContent='✓ Copiado!';
    setTimeout(()=>{ btn.textContent='⎘ Copiar'; },2000);
  });
});

function showError(msg) {
  document.getElementById('error-area').innerHTML=`<div class="error-msg">⚠ ${msg}</div>`;
}
