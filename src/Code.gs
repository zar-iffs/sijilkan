/**
 * Sijilkan — satu tempat untuk: pautan Google Meet, borang kehadiran + QR,
 * dan e-sijil automatik (templat Google Slides / PPTX / Canva) yang dihantar
 * ke emel peserta sebaik sahaja borang diisi.
 *
 * Berjalan atas akaun Google anda sendiri (web app "Only myself").
 * © 2026 Zar S.
 */

const APP_NAME = 'Sijilkan';
const VERSION = '1.2.1'; /* naikkan setiap kali ada perubahan, dan catat dalam CHANGELOG.md */
const TZ = 'Asia/Kuala_Lumpur';
const F_NAMA = 'Nama Penuh';
const F_EMEL = 'Emel';
const DEFAULT_EXTRA = 'Jawatan / Gred*\nTempat Bertugas*';
const DEFAULT_SUBJECT = 'E-Sijil: {{TAJUK}}';
const DEFAULT_BODY = [
  'Assalamualaikum dan salam sejahtera {{NAMA PENUH}},',
  '',
  'Terima kasih kerana menghadiri {{TAJUK}} pada {{TARIKH}}.',
  '',
  'Bersama-sama emel ini disertakan e-sijil anda (No. Sijil: {{NO SIJIL}}).',
  '',
  'Sekian, terima kasih.',
  '',
  'Urus setia {{TAJUK}}'
].join('\n');

const LOG_KEYS = ['masa', 'acaraId', 'responseId', 'nama', 'emel', 'noSijil', 'status', 'pdfUrl', 'catatan'];
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos',
  'September', 'Oktober', 'November', 'Disember'];
const ST = { OK: 'DIHANTAR', FAIL: 'GAGAL', BUSY: 'PROSES', DUP: 'DUPLIKAT' };
const EDITABLE = ['tajuk', 'tarikh', 'mula', 'tamat', 'mod', 'tempat', 'penceramah', 'penganjur', 'mata', 'prefixSijil', 'uppercase', 'namaPengirim',
  'subjekEmel', 'badanEmel', 'medanTambahan', 'meetUrl'];
const SLIDES_MIME = 'application/vnd.google-apps.presentation';

/* ====================== Web app ====================== */

function doGet() {
  const html = HtmlService.createHtmlOutputFromFile('Index').getContent().replace(/__VERSI__/g, VERSION);
  return HtmlService.createHtmlOutput(html)
    .setTitle(APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Jalankan sekali dari editor untuk beri kebenaran (authorize) dan sediakan folder/log. */
function setup() {
  Logger.log('Log sijil: ' + hub_().getUrl());
  Logger.log('Folder Drive: ' + rootFolder_().getUrl());
  Logger.log('Baki kuota emel hari ini: ' + MailApp.getRemainingDailyQuota());
}

/* ====================== API (dipanggil dari UI) ====================== */

function apiInit() {
  const logs = readRows_(logSheet_());
  const sent = {};
  logs.forEach(l => { if (l.status === ST.OK) sent[l.acaraId] = (sent[l.acaraId] || 0) + 1; });
  return {
    email: Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail(),
    quota: MailApp.getRemainingDailyQuota(),
    logUrl: hub_().getUrl(),
    folderUrl: rootFolder_().getUrl(),
    events: getEvents_().map(ev => ({
      id: ev.id, tajuk: ev.tajuk, tarikh: tarikhMelayu_(ev.tarikh), masa: masaRange_(ev),
      hasTemplate: !!ev.templateId, hasMeet: !!ev.meetUrl, hasForm: !!ev.formId,
      autoOn: !!ev.autoOn, sent: sent[ev.id] || 0
    }))
  };
}

function apiCreateEvent(d) {
  d = d || {};
  if (!String(d.tajuk || '').trim()) throw new Error('Tajuk wajib diisi.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.tarikh || '')) throw new Error('Tarikh wajib diisi.');
  const id = 'E' + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss');
  const folder = rootFolder_().createFolder(d.tarikh + ' ' + safeName_(d.tajuk));
  const ev = {
    id: id,
    tajuk: String(d.tajuk).trim(),
    tarikh: d.tarikh,
    mula: hhmm_(d.mula || '14:30'),
    tamat: hhmm_(d.tamat || '17:00'),
    mod: modOf_(d.mod),
    tempat: String(d.tempat || '').trim(),
    penceramah: String(d.penceramah || '').trim(),
    penganjur: String(d.penganjur || '').trim(),
    mata: d.mata || '',
    prefixSijil: d.prefixSijil || '',
    uppercase: true,
    namaPengirim: '',
    subjekEmel: DEFAULT_SUBJECT,
    badanEmel: DEFAULT_BODY,
    medanTambahan: DEFAULT_EXTRA,
    folderId: folder.getId(),
    templateId: '', meetUrl: '', calendarEventId: '',
    formId: '', formUrl: '', formShortUrl: '', formEditUrl: '', responsesId: '',
    autoOn: false,
    dicipta: stamp_()
  };
  if (d.copyFrom) {
    const src = getEvent_(d.copyFrom);
    ['mata', 'uppercase', 'namaPengirim', 'subjekEmel', 'badanEmel', 'medanTambahan'].forEach(k => {
      if (src[k] !== undefined && !(k === 'mata' && d.mata)) ev[k] = src[k];
    });
    if (!d.prefixSijil && src.prefixSijil) ev.prefixSijil = src.prefixSijil;
    if (src.templateId) {
      ev.templateId = DriveApp.getFileById(src.templateId).makeCopy('Templat sijil – ' + ev.tajuk, folder).getId();
    }
  }
  saveEvent_(ev);
  return apiGetEvent(id);
}

function apiGetEvent(id) {
  const formQs = formQuestions_(getEvent_(id));
  const ev = getEvent_(id);
  const logs = readRows_(logSheet_()).filter(l => l.acaraId === id);
  const counts = { DIHANTAR: 0, GAGAL: 0, PROSES: 0, DUPLIKAT: 0 };
  logs.forEach(l => { counts[l.status] = (counts[l.status] || 0) + 1; });
  let accepting = null, responses = 0, published = null;
  if (ev.formId) {
    try {
      const f = FormApp.openById(ev.formId);
      accepting = f.isAcceptingResponses();
      responses = f.getResponses().length;
      if (typeof f.isPublished === 'function') published = f.isPublished();
    } catch (e) { accepting = null; }
  }
  return {
    ev: ev,
    view: { tarikh: tarikhMelayu_(ev.tarikh), masa: masaRange_(ev), tempat: tempatText_(ev) },
    links: {
      folder: 'https://drive.google.com/drive/folders/' + ev.folderId,
      template: ev.templateId ? 'https://docs.google.com/presentation/d/' + ev.templateId + '/edit' : '',
      responses: ev.responsesId ? 'https://docs.google.com/spreadsheets/d/' + ev.responsesId + '/edit' : ''
    },
    accepting: accepting,
    published: published,
    responses: responses,
    autoActive: !!(ev.formId && findTrigger_(ev.formId)),
    counts: counts,
    logs: logs.slice(-300).reverse().map(l => ({
      masa: l.masa, nama: l.nama, emel: l.emel, noSijil: l.noSijil, status: l.status, pdfUrl: l.pdfUrl, catatan: l.catatan
    })),
    quota: MailApp.getRemainingDailyQuota(),
    tplFolder: tplFolderInfo_(),
    extras: formQs.filter(q => !q.base).map(q => q.title),
    formQs: formQs
  };
}

function apiUpdateEvent(id, patch) {
  const ev = getEvent_(id);
  EDITABLE.forEach(k => {
    if (patch && Object.prototype.hasOwnProperty.call(patch, k)) ev[k] = patch[k];
  });
  if (patch && patch.mula) ev.mula = hhmm_(patch.mula);
  if (patch && patch.tamat) ev.tamat = hhmm_(patch.tamat);
  ev.mod = modOf_(ev.mod);
  ev.tempat = String(ev.tempat || '').trim();
  ev.penceramah = String(ev.penceramah || '').trim();
  ev.penganjur = String(ev.penganjur || '').trim();
  ev.uppercase = isOn_(ev.uppercase);
  saveEvent_(ev);
  return apiGetEvent(id);
}

/** Padam program. Jika deleteFiles benar, folder program dipindahkan ke Tong Sampah Drive. */
function apiRemoveEvent(id, deleteFiles) {
  const ev = getEvent_(id);
  if (ev.formId) { const t = findTrigger_(ev.formId); if (t) ScriptApp.deleteTrigger(t); }
  if (deleteFiles) {
    /* Folder dipindahkan ke Tong Sampah Drive (boleh dipulihkan dalam 30 hari). */
    try { if (ev.folderId) DriveApp.getFolderById(ev.folderId).setTrashed(true); } catch (e) { /* sudah dipadam */ }
    try {
      const sh = logSheet_();
      readRows_(sh).filter(l => l.acaraId === id).map(l => l._row).sort((a, b) => b - a).forEach(r => sh.deleteRow(r));
    } catch (e) { /* log tidak kritikal */ }
  }
  props_().deleteProperty('EV_' + id);
  return apiInit();
}

/** Senarai kehadiran rasmi (PDF) daripada jawapan borang. Satu baris bagi setiap emel (isian berulang diabaikan). */
function apiAttendancePdf(id) {
  const ev = getEvent_(id);
  if (!ev.formId) throw new Error('Borang belum dicipta.');
  const extras = formQuestions_(ev).filter(q => !q.base).map(q => q.title);
  const seen = {};
  const rows = [];
  FormApp.openById(ev.formId).getResponses().forEach(r => {
    const m = {};
    r.getItemResponses().forEach(ir => { m[norm_(ir.getItem().getTitle())] = ir.getResponse(); });
    const txt = v => (Array.isArray(v) ? v.join(', ') : String(v == null ? '' : v)).trim();
    const emel = txt(m[norm_(F_EMEL)]).toLowerCase();
    if (emel && seen[emel]) return;
    if (emel) seen[emel] = true;
    rows.push([txt(m[norm_(F_NAMA)])].concat(extras.map(t => txt(m[norm_(t)]))));
  });
  if (!rows.length) throw new Error('Belum ada peserta yang mengisi borang.');

  const e = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const heads = ['Bil.', 'Nama'].concat(extras);
  const info = [['Tajuk', ev.tajuk], ['Tarikh', tarikhMelayu_(ev.tarikh)], ['Masa', masaRange_(ev)]];
  if (tempatText_(ev)) info.push([tempatLabel_(ev), tempatText_(ev)]);
  info.push(['Jumlah kehadiran', rows.length + ' orang']);
  const now = Utilities.formatDate(new Date(), TZ, 'd/M/yyyy, h:mm a');
  const wNum = 6, wNama = extras.length ? 36 : 94;
  const wExtra = extras.length ? Math.floor((100 - wNum - wNama) / extras.length) : 0;
  const widths = [wNum, wNama].concat(extras.map(() => wExtra));

  const html = '<html><head><meta charset="utf-8"><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:10pt;color:#000;margin:0}' +
    'h1{font-size:15pt;text-align:center;margin:0 0 2px;letter-spacing:1px}' +
    '.sub{text-align:center;font-size:9.5pt;color:#333;margin:0 0 14px}' +
    'table.info{border-collapse:collapse;margin:0 0 14px;width:100%}' +
    'table.info td{padding:3px 6px;vertical-align:top;font-size:10pt;border:0}' +
    'table.info td.k{width:120px;font-weight:bold}table.info td.c{width:10px}' +
    'table.list{border-collapse:collapse;width:100%;table-layout:fixed}' +
    'table.list th,table.list td{border:1px solid #000;padding:5px 6px;text-align:left;vertical-align:top;font-size:9.5pt;word-wrap:break-word}' +
    '.foot{margin-top:18px;font-size:8pt;color:#555}' +
    'table.list th{background:#e6e6e6;font-weight:bold}td.n,th.n{text-align:center}' +
        '</style></head><body>' +
    '<h1>SENARAI KEHADIRAN</h1><p class="sub">&nbsp;</p>' +
    '<table class="info">' + info.map(r => '<tr><td class="k">' + e(r[0]) + '</td><td class="c">:</td><td>' + e(r[1]) + '</td></tr>').join('') + '</table>' +
    '<table class="list"><tr>' + heads.map((h, i) => '<th' + (i === 0 ? ' class="n"' : '') + ' style="width:' + widths[i] + '%">' + e(h) + '</th>').join('') + '</tr>' +
    rows.map((r, i) => '<tr><td class="n">' + (i + 1) + '</td>' + r.map(c => '<td>' + e(c) + '</td>').join('') + '</tr>').join('') +
    '</table><p class="foot">Dijana daripada rekod borang kehadiran pada ' + e(now) + '.</p></body></html>';

  const pdf = HtmlService.createHtmlOutput(html).getBlob().getAs('application/pdf')
    .setName('Senarai kehadiran – ' + safeName_(ev.tajuk) + '.pdf');
  const fo = folder_(ev), nm = pdf.getName();
  const lama = fo.getFilesByName(nm);
  while (lama.hasNext()) lama.next().setTrashed(true); /* simpan satu versi terkini sahaja */
  const file = fo.createFile(pdf);
  return { url: file.getUrl(), downloadUrl: 'https://drive.google.com/uc?export=download&id=' + file.getId(), jumlah: rows.length };
}

/* ---------- Templat sijil ---------- */

function apiTemplateFromUrl(id, url) {
  const ev = getEvent_(id);
  url = String(url || '').trim();
  if (/canva\.com/i.test(url)) {
    throw new Error('Pautan Canva tidak boleh dibaca terus. Dalam Canva: Kongsi → Muat turun → PowerPoint (.pptx) atau PNG, kemudian muat naik fail itu di sini.');
  }
  const m = url.match(/[-\w]{25,}/);
  if (!m) throw new Error('Pautan Google Slides tidak sah.');
  const src = DriveApp.getFileById(m[0]);
  const name = 'Templat sijil – ' + ev.tajuk;
  const mt = src.getMimeType();
  let newId;
  if (mt === SLIDES_MIME) {
    newId = src.makeCopy(name, folder_(ev)).getId();
  } else if (/presentation|powerpoint/i.test(mt)) {
    newId = Drive.Files.copy({ name: name, mimeType: SLIDES_MIME, parents: [ev.folderId] }, src.getId()).id;
  } else {
    throw new Error('Fail ini bukan Google Slides / PowerPoint (' + mt + ').');
  }
  replaceTemplate_(ev, newId);
  return apiGetEvent(id);
}

/* ---------- Layar Drive untuk pilih templat ---------- */

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function tplFolderInfo_() {
  const id = props_().getProperty('TPL_FOLDER');
  if (!id) return null;
  try { return { id: id, name: DriveApp.getFolderById(id).getName() }; }
  catch (e) { props_().deleteProperty('TPL_FOLDER'); return null; }
}

/** Senarai folder + fail Slides/PowerPoint dalam satu folder. id: '' (lalai), 'root' atau 'shared'. */
function apiBrowse(id) {
  const def = tplFolderInfo_();
  id = String(id || '').trim() || (def ? def.id : 'root');
  const q = id === 'shared'
    ? 'sharedWithMe = true and trashed = false'
    : "'" + id.replace(/'/g, '') + "' in parents and trashed = false";
  const res = Drive.Files.list({
    q: q + " and (mimeType = '" + FOLDER_MIME + "' or mimeType = '" + SLIDES_MIME + "' or mimeType = '" + PPTX_MIME + "')",
    fields: 'files(id,name,mimeType,modifiedTime)',
    orderBy: 'folder,name_natural',
    pageSize: 200,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true
  });
  const items = (res.files || []).map(f => ({
    id: f.id, name: f.name,
    type: f.mimeType === FOLDER_MIME ? 'folder' : 'file',
    kind: f.mimeType === SLIDES_MIME ? 'Slides' : f.mimeType === PPTX_MIME ? 'PowerPoint' : '',
    tarikh: f.modifiedTime ? Utilities.formatDate(new Date(f.modifiedTime), TZ, 'd/M/yyyy') : ''
  }));
  const path = [];
  let name = id === 'root' ? 'Drive saya' : id === 'shared' ? 'Dikongsi dengan saya' : '';
  if (id !== 'root' && id !== 'shared') {
    let cur = id;
    for (let i = 0; i < 8 && cur; i++) {
      let f;
      try { f = Drive.Files.get(cur, { fields: 'id,name,parents', supportsAllDrives: true }); } catch (e) { break; }
      path.unshift({ id: f.id, name: f.name });
      cur = f.parents && f.parents[0];
    }
    name = path.length ? path[path.length - 1].name : '';
  }
  return { id: id, name: name, path: path, items: items, def: def };
}

function apiSetTplFolder(id) {
  id = String(id || '').trim();
  if (!id || id === 'root' || id === 'shared') { props_().deleteProperty('TPL_FOLDER'); return null; }
  DriveApp.getFolderById(id); // pastikan folder boleh dicapai
  props_().setProperty('TPL_FOLDER', id);
  return tplFolderInfo_();
}

function apiUploadTemplate(id, fileName, b64) {
  const ev = getEvent_(id);
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  const mimes = {
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ppt: 'application/vnd.ms-powerpoint',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg'
  };
  if (!mimes[ext]) throw new Error('Format disokong: .pptx, .ppt, .png, .jpg');
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), mimes[ext], fileName);
  const name = 'Templat sijil – ' + ev.tajuk;
  let newId;
  if (ext === 'pptx' || ext === 'ppt') {
    newId = Drive.Files.create({ name: name, mimeType: SLIDES_MIME, parents: [ev.folderId] }, blob).id;
  } else {
    newId = templateFromImage_(ev, blob, name);
  }
  replaceTemplate_(ev, newId);
  return apiGetEvent(id);
}

/** Jana PDF pratonton (dan pilihan hantar ke emel sendiri) + laporan placeholder. */
function apiPreview(id, nama, sendToMe) {
  const ev = getEvent_(id);
  if (!ev.templateId) throw new Error('Tetapkan templat sijil dahulu.');
  const me = Session.getEffectiveUser().getEmail();
  const found = placeholders_(SlidesApp.openById(ev.templateId));
  const ans = {};
  ans[norm_(F_NAMA)] = String(nama || 'Ahmad Adam bin Abdullah');
  ans[norm_(F_EMEL)] = me;
  extraFields_(ev).forEach(f => { ans[norm_(f.title)] = '(' + f.title + ')'; });
  const values = valuesFor_(ev, ans, (ev.prefixSijil || '') + '000');
  const pdf = buildPdf_(ev, values, 'PRATONTON - ' + values['NAMA PENUH']);
  const file = subFolder_(ev, 'Pratonton').createFile(pdf);
  if (sendToMe) sendCert_(ev, me, values, pdf);
  return {
    url: file.getUrl(),
    sentTo: sendToMe ? me : '',
    placeholders: found.map(p => ({ raw: p.raw, ok: Object.prototype.hasOwnProperty.call(values, p.key) })),
    known: Object.keys(values).sort()
  };
}

/* ---------- Meet ---------- */

function apiCreateMeet(id) {
  const ev = getEvent_(id);
  if (typeof Calendar === 'undefined') throw new Error('Perkhidmatan Google Calendar API belum diaktifkan dalam projek ini.');
  const resource = {
    summary: ev.tajuk,
    description: 'Borang kehadiran / e-sijil: ' + (ev.formShortUrl || ev.formUrl || '(akan dikongsi)'),
    start: { dateTime: ev.tarikh + 'T' + ev.mula + ':00', timeZone: TZ },
    end: { dateTime: ev.tarikh + 'T' + ev.tamat + ':00', timeZone: TZ },
    conferenceData: { createRequest: { requestId: Utilities.getUuid(), conferenceSolutionKey: { type: 'hangoutsMeet' } } }
  };
  let created = Calendar.Events.insert(resource, 'primary', { conferenceDataVersion: 1 });
  let url = meetLink_(created);
  for (let i = 0; i < 4 && !url; i++) {
    Utilities.sleep(1500);
    created = Calendar.Events.get('primary', created.id);
    url = meetLink_(created);
  }
  if (!url) throw new Error('Pautan Meet belum dijana oleh Google. Cuba lagi, atau tampal pautan secara manual.');
  ev.meetUrl = url;
  ev.calendarEventId = created.id;
  saveEvent_(ev);
  return apiGetEvent(id);
}

/* ---------- Borang kehadiran ---------- */

function apiCreateForm(id) {
  const ev = getEvent_(id);
  if (ev.formId) return apiGetEvent(id);
  const form = FormApp.create('Kehadiran – ' + ev.tajuk);
  form.setTitle('Kehadiran: ' + ev.tajuk)
    .setDescription(tarikhMelayu_(ev.tarikh) + ' · ' + masaRange_(ev) +
      '\n\nSila isi borang ini untuk merekod kehadiran. E-sijil akan dihantar ke emel anda secara automatik. Maklumat yang anda berikan hanya digunakan untuk merekod kehadiran dan menghantar e-sijil bagi program ini.')
    .setConfirmationMessage('Terima kasih, kehadiran anda telah direkodkan. E-sijil akan dihantar ke emel anda dalam beberapa minit. Sila semak juga folder Spam / Promotions.')
    .setAllowResponseEdits(false)
    .setShowLinkToRespondAgain(false);
  try { form.setRequireLogin(false); } catch (e) { /* hanya untuk akaun Workspace */ }
  form.addTextItem().setTitle(F_NAMA)
    .setHelpText('Nama ini akan dicetak pada sijil. Sila semak ejaan.').setRequired(true);
  form.addTextItem().setTitle(F_EMEL)
    .setHelpText('E-sijil akan dihantar ke emel ini.').setRequired(true)
    .setValidation(FormApp.createTextValidation().setHelpText('Masukkan alamat emel yang sah.').requireTextIsEmail().build());
  extraFields_(ev).forEach(f => form.addTextItem().setTitle(f.title).setRequired(f.required));
  if (typeof form.setPublished === 'function') { try { form.setPublished(true); } catch (e) { /* abaikan */ } }

  const folder = folder_(ev);
  DriveApp.getFileById(form.getId()).moveTo(folder);
  const ss = SpreadsheetApp.create('Respons – ' + ev.tajuk);
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  ev.formId = form.getId();
  ev.formUrl = form.getPublishedUrl();
  ev.formEditUrl = form.getEditUrl();
  ev.responsesId = ss.getId();
  try { ev.formShortUrl = form.shortenFormUrl(ev.formUrl); } catch (e) { ev.formShortUrl = ''; }
  saveEvent_(ev);
  return apiGetEvent(id);
}

function apiSetFormOpen(id, open) {
  const ev = getEvent_(id);
  if (!ev.formId) throw new Error('Borang belum dicipta.');
  const f = FormApp.openById(ev.formId);
  open = !!open;
  const hasPub = typeof f.isPublished === 'function' && typeof f.setPublished === 'function';
  let lastErr = '';
  for (let i = 0; i < 3; i++) {
    try {
      if (open) {
        // Borang baharu mesti "published"; setPublished(true) juga membuka semula respons.
        if (hasPub && !f.isPublished()) f.setPublished(true);
        if (!f.isAcceptingResponses()) f.setAcceptingResponses(true);
      } else {
        try { f.setCustomClosedFormMessage('Borang kehadiran untuk sesi ini telah ditutup.'); } catch (e) { /* abaikan */ }
        f.setAcceptingResponses(false);
      }
    } catch (e) {
      lastErr = String(e && e.message || e);
    }
    Utilities.sleep(1200);
    let now = FormApp.openById(ev.formId);
    if (now.isAcceptingResponses() === open) return apiGetEvent(id);
    Utilities.sleep(1500);
  }
  throw new Error('Google tidak membenarkan borang ' + (open ? 'dibuka' : 'ditutup') + ' dari sini' +
    (lastErr ? ' (' + lastErr + ')' : '') + '. Buka "Edit soalan" > tab Responses, dan hidupkan/matikan "Accepting responses" secara manual.');
}

function apiSaveQr(id, dataUrl) {
  const ev = getEvent_(id);
  const b64 = String(dataUrl).split(',')[1];
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/png',
    'QR Kehadiran - ' + safeName_(ev.tajuk) + '.png');
  return folder_(ev).createFile(blob).getUrl();
}

/* ---------- Sijil automatik ---------- */

function apiSetAuto(id, on) {
  const ev = getEvent_(id);
  if (on) {
    if (!ev.templateId) throw new Error('Tetapkan templat sijil dahulu.');
    if (!ev.formId) throw new Error('Cipta borang kehadiran dahulu.');
    if (!findTrigger_(ev.formId)) {
      if (ScriptApp.getProjectTriggers().length >= 19) {
        throw new Error('Had trigger Google (20) hampir penuh. Matikan auto-sijil untuk acara lama dahulu.');
      }
      ScriptApp.newTrigger('onCmeFormSubmit').forForm(ev.formId).onFormSubmit().create();
    }
  } else if (ev.formId) {
    const t = findTrigger_(ev.formId);
    if (t) ScriptApp.deleteTrigger(t);
  }
  ev.autoOn = !!on;
  saveEvent_(ev);
  return apiGetEvent(id);
}

/** Proses semua respons yang belum menerima sijil (termasuk yang GAGAL). */
function apiProcessPending(id) {
  const ev = getEvent_(id);
  if (!ev.formId) throw new Error('Borang belum dicipta.');
  if (!ev.templateId) throw new Error('Templat sijil belum ditetapkan.');
  const t0 = Date.now();
  const done = {};
  readRows_(logSheet_()).forEach(l => {
    if (l.acaraId === id && (l.status === ST.OK || l.status === ST.DUP)) done[l.responseId] = true;
  });
  const out = { DIHANTAR: 0, GAGAL: 0, DUPLIKAT: 0, SKIP: 0, baki: 0, ralat: [] };
  FormApp.openById(ev.formId).getResponses().forEach(r => {
    if (done[r.getId()]) { out.SKIP++; return; }
    if (Date.now() - t0 > 270000) { out.baki++; return; }
    const res = handleInput_(ev, toInput_(r));
    out[res.status] = (out[res.status] || 0) + 1;
    if (res.error && out.ralat.length < 5) out.ralat.push(res.error);
  });
  return out;
}

/** Hantar sijil secara manual (contoh: peserta terlepas isi borang). */
function apiSendManual(id, nama, emel) {
  const ev = getEvent_(id);
  const ans = {};
  ans[norm_(F_NAMA)] = String(nama || '');
  ans[norm_(F_EMEL)] = String(emel || '');
  const res = handleInput_(ev, { responseId: 'MANUAL-' + Utilities.getUuid(), manual: true, answers: ans });
  if (res.status !== ST.OK) throw new Error(res.error || res.status);
  return apiGetEvent(id);
}

/** Trigger: dipanggil oleh Google setiap kali borang dihantar. */
function onCmeFormSubmit(e) {
  const formId = e.source.getId();
  const ev = getEvents_().find(x => x.formId === formId);
  if (!ev || !ev.autoOn) return;
  handleInput_(ev, toInput_(e.response));
}

/* ====================== Enjin sijil ====================== */

function handleInput_(ev, input) {
  const ans = input.answers || {};
  const nama = String(ans[norm_(F_NAMA)] || '').trim().replace(/\s+/g, ' ');
  const emel = String(ans[norm_(F_EMEL)] || '').trim();
  const sh = logSheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let row, no;
  try {
    const logs = readRows_(sh).filter(l => l.acaraId === ev.id);
    const mine = logs.filter(l => l.responseId === input.responseId);
    const now = Date.now();
    const blocked = mine.some(l => l.status === ST.OK || l.status === ST.DUP ||
      (l.status === ST.BUSY && now - parseStamp_(l.masa) < 10 * 60 * 1000));
    if (blocked) return { status: 'SKIP' };
    const dupe = !input.manual && emel && logs.some(l =>
      l.responseId !== input.responseId && l.status === ST.OK && String(l.emel).toLowerCase() === emel.toLowerCase());
    if (dupe) {
      if (!mine.length) {
        appendRow_(sh, { masa: stamp_(), acaraId: ev.id, responseId: input.responseId, nama: nama, emel: emel,
          status: ST.DUP, catatan: 'Emel ini sudah menerima sijil. Guna "Hantar manual" jika perlu hantar semula.' });
      }
      return { status: ST.DUP };
    }
    const retry = mine.find(l => l.status === ST.FAIL || l.status === ST.BUSY);
    if (retry) {
      row = retry._row;
      no = retry.noSijil;
      updateRow_(sh, row, { masa: stamp_(), status: ST.BUSY, catatan: '', nama: nama, emel: emel });
    } else {
      no = nextNo_(ev);
      row = appendRow_(sh, { masa: stamp_(), acaraId: ev.id, responseId: input.responseId, nama: nama, emel: emel,
        noSijil: no, status: ST.BUSY });
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  try {
    if (!nama) throw new Error('Nama kosong.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emel)) throw new Error('Emel tidak sah: ' + emel);
    if (MailApp.getRemainingDailyQuota() < 1) {
      throw new Error('Kuota emel harian habis. Tekan "Proses tertunggak" selepas kuota pulih (24 jam).');
    }
    const values = valuesFor_(ev, ans, no);
    const pdf = buildPdf_(ev, values, 'Sijil - ' + values['NAMA PENUH']);
    const file = subFolder_(ev, 'Sijil').createFile(pdf);
    sendCert_(ev, emel, values, pdf);
    updateRow_(sh, row, { status: ST.OK, pdfUrl: file.getUrl(), catatan: '' });
    return { status: ST.OK };
  } catch (err) {
    const msg = String(err && err.message || err).slice(0, 300);
    updateRow_(sh, row, { status: ST.FAIL, catatan: msg });
    return { status: ST.FAIL, error: nama + ': ' + msg };
  }
}

function valuesFor_(ev, ans, no) {
  const v = {};
  extraFields_(ev).forEach(f => { v[norm_(f.title)] = ''; });
  Object.keys(ans).forEach(k => { v[k] = ans[k]; });
  const nama = String(ans[norm_(F_NAMA)] || '').trim().replace(/\s+/g, ' ');
  const namaOut = isOn_(ev.uppercase) ? nama.toUpperCase() : nama;
  const emel = String(ans[norm_(F_EMEL)] || '');
  Object.assign(v, {
    'NAMA PENUH': namaOut, 'NAMA': namaOut,
    'EMEL': emel, 'EMAIL': emel,
    'TAJUK': ev.tajuk || '',
    'TARIKH': tarikhMelayu_(ev.tarikh),
    'MASA': masaRange_(ev),
    'TEMPAT': tempatText_(ev), 'PLATFORM': tempatText_(ev),
    'PENCERAMAH': ev.penceramah || '', 'PENGANJUR': ev.penganjur || '',
    'MATA': ev.mata || '', 'MATA CPD': ev.mata || '',
    'NO SIJIL': no || '', 'NO. SIJIL': no || '',
    'TARIKH HARI INI': tarikhMelayu_(Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'))
  });
  return v;
}

function buildPdf_(ev, values, baseName) {
  if (!ev.templateId) throw new Error('Templat sijil belum ditetapkan.');
  const tmp = DriveApp.getFileById(ev.templateId).makeCopy('_tmp_' + baseName, subFolder_(ev, '_tmp'));
  try {
    const pres = SlidesApp.openById(tmp.getId());
    placeholders_(pres).forEach(p => {
      if (Object.prototype.hasOwnProperty.call(values, p.key)) pres.replaceAllText(p.raw, String(values[p.key]));
    });
    pres.saveAndClose();
    return tmp.getAs(MimeType.PDF).setName(safeName_(baseName) + '.pdf');
  } finally {
    tmp.setTrashed(true);
  }
}

function sendCert_(ev, to, values, pdf) {
  const body = fill_(ev.badanEmel || DEFAULT_BODY, values);
  MailApp.sendEmail({
    to: to,
    subject: fill_(ev.subjekEmel || DEFAULT_SUBJECT, values),
    body: body,
    htmlBody: escapeHtml_(body).replace(/\n/g, '<br>'),
    name: (ev.namaPengirim || ('Urus setia ' + ev.tajuk)).slice(0, 70),
    attachments: [pdf]
  });
}

/** Cari semua <<...>> / {{...}} / «...» dalam templat. */
const PH_RE = /(<<|\{\{|«)\s*([^<>{}«»\n]{1,60}?)\s*(>>|\}\}|»)/g;

function placeholders_(pres) {
  const texts = [];
  pres.getSlides().forEach(s => collectText_(s.getPageElements(), texts));
  const seen = {}, out = [];
  texts.join('\n').replace(PH_RE, (m, a, k) => {
    if (!seen[m]) { seen[m] = true; out.push({ raw: m, key: norm_(k) }); }
    return m;
  });
  return out;
}

function collectText_(els, out) {
  els.forEach(el => {
    const t = el.getPageElementType();
    try {
      if (t === SlidesApp.PageElementType.SHAPE) {
        out.push(el.asShape().getText().asString());
      } else if (t === SlidesApp.PageElementType.GROUP) {
        collectText_(el.asGroup().getChildren(), out);
      } else if (t === SlidesApp.PageElementType.TABLE) {
        const tb = el.asTable();
        for (let r = 0; r < tb.getNumRows(); r++) {
          for (let c = 0; c < tb.getNumColumns(); c++) {
            try { out.push(tb.getCell(r, c).getText().asString()); } catch (e) { /* sel bergabung */ }
          }
        }
      }
    } catch (e) { /* elemen tanpa teks */ }
  });
}

function fill_(text, values) {
  return String(text || '').replace(PH_RE, (m, a, k) => {
    const key = norm_(k);
    return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : m;
  });
}

function templateFromImage_(ev, blob, name) {
  if (typeof Slides === 'undefined') throw new Error('Perkhidmatan Google Slides API belum diaktifkan dalam projek ini.');
  const W = 841.89, H = 595.28; // A4 landskap (pt)
  const created = Slides.Presentations.create({
    title: name,
    pageSize: { width: { magnitude: W, unit: 'PT' }, height: { magnitude: H, unit: 'PT' } }
  });
  const pid = created.presentationId;
  DriveApp.getFileById(pid).moveTo(folder_(ev));
  const pres = SlidesApp.openById(pid);
  const slide = pres.getSlides()[0] || pres.appendSlide(SlidesApp.PredefinedLayout.BLANK);
  slide.getPageElements().forEach(e => e.remove());
  const img = slide.insertImage(blob);
  const r = img.getWidth() / img.getHeight();
  let w = W, h = H;
  if (r > W / H) { h = H; w = H * r; } else { w = W; h = W / r; }
  img.setWidth(w).setHeight(h).setLeft((W - w) / 2).setTop((H - h) / 2);
  img.sendToBack();
  const box = slide.insertTextBox('<<NAMA PENUH>>', 40, H * 0.42, W - 80, 56);
  box.getText().getTextStyle().setFontFamily('Lato').setFontSize(30).setBold(true).setForegroundColor('#8a6a2f');
  box.getText().getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
  pres.saveAndClose();
  return pid;
}

function replaceTemplate_(ev, newId) {
  const old = ev.templateId;
  ev.templateId = newId;
  saveEvent_(ev);
  if (old && old !== newId) { try { DriveApp.getFileById(old).setTrashed(true); } catch (e) { /* abaikan */ } }
}

function toInput_(resp) {
  const answers = {};
  resp.getItemResponses().forEach(ir => {
    const r = ir.getResponse();
    answers[norm_(ir.getItem().getTitle())] = Array.isArray(r) ? r.join(', ') : String(r);
  });
  return { responseId: resp.getId(), answers: answers };
}

/** Soalan dalam borang sebenar (jika sudah dicipta), jika tidak daripada tetapan. Nama Penuh dan Emel ditanda base. */
function formQuestions_(ev) {
  const base = [norm_(F_NAMA), norm_(F_EMEL)];
  if (ev.formId) {
    try {
      const fn = { TEXT: 'asTextItem', PARAGRAPH_TEXT: 'asParagraphTextItem', MULTIPLE_CHOICE: 'asMultipleChoiceItem',
        CHECKBOX: 'asCheckboxItem', LIST: 'asListItem', SCALE: 'asScaleItem', DATE: 'asDateItem', TIME: 'asTimeItem',
        DATETIME: 'asDateTimeItem', DURATION: 'asDurationItem' };
      const out = [];
      FormApp.openById(ev.formId).getItems().forEach(it => {
        const f = fn[String(it.getType())];
        if (!f) return;
        const title = String(it.getTitle() || '').trim();
        if (!title) return;
        let req = false;
        try { req = !!it[f]().isRequired(); } catch (e) { /* abaikan */ }
        out.push({ title: title, required: req, base: base.indexOf(norm_(title)) >= 0 });
      });
      return out;
    } catch (e) { /* jatuh balik kepada tetapan */ }
  }
  const out = [{ title: F_NAMA, required: true, base: true }, { title: F_EMEL, required: true, base: true }];
  extraFields_(ev).forEach(f => out.push({ title: f.title, required: f.required, base: false }));
  return out;
}

function extraFields_(ev) {
  const skip = [norm_(F_NAMA), norm_(F_EMEL)];
  return String(ev.medanTambahan || '').split('\n')
    .map(s => s.trim()).filter(Boolean)
    .map(s => ({ title: s.replace(/\*+$/, '').trim(), required: /\*$/.test(s) }))
    .filter(f => f.title && skip.indexOf(norm_(f.title)) < 0);
}

function nextNo_(ev) {
  const p = props_();
  const k = 'CTR_' + ev.id;
  const n = Number(p.getProperty(k) || 0) + 1;
  p.setProperty(k, String(n));
  return (ev.prefixSijil || '') + String(n).padStart(3, '0');
}

function findTrigger_(formId) {
  return ScriptApp.getProjectTriggers().find(t =>
    t.getHandlerFunction() === 'onCmeFormSubmit' && t.getTriggerSourceId() === formId) || null;
}

function meetLink_(ev) {
  if (ev.hangoutLink) return ev.hangoutLink;
  const eps = ev.conferenceData && ev.conferenceData.entryPoints;
  const v = eps && eps.find(p => p.entryPointType === 'video');
  return v ? v.uri : '';
}

/* ====================== Storan ====================== */

function props_() { return PropertiesService.getScriptProperties(); }

function getEvents_() {
  const all = props_().getProperties();
  return Object.keys(all).filter(k => k.indexOf('EV_') === 0)
    .map(k => JSON.parse(all[k]))
    .sort((a, b) => String(b.tarikh + b.mula).localeCompare(String(a.tarikh + a.mula)));
}

function getEvent_(id) {
  const s = props_().getProperty('EV_' + id);
  if (!s) throw new Error('Acara tidak dijumpai: ' + id);
  return JSON.parse(s);
}

function saveEvent_(ev) {
  props_().setProperty('EV_' + ev.id, JSON.stringify(ev));
  return ev;
}

function rootFolder_() {
  const id = props_().getProperty('ROOT_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* cipta semula */ } }
  const f = DriveApp.createFolder(APP_NAME);
  props_().setProperty('ROOT_FOLDER', f.getId());
  return f;
}

function folder_(ev) { return DriveApp.getFolderById(ev.folderId); }

function subFolder_(ev, name) {
  const parent = folder_(ev);
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function hub_() {
  const id = props_().getProperty('HUB_SS');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { /* cipta semula */ } }
  const ss = SpreadsheetApp.create(APP_NAME + ' – Log Sijil');
  ss.setSpreadsheetTimeZone(TZ);
  DriveApp.getFileById(ss.getId()).moveTo(rootFolder_());
  const sh = ss.getSheets()[0];
  sh.setName('Log');
  sh.getRange(1, 1, sh.getMaxRows(), LOG_KEYS.length).setNumberFormat('@');
  sh.getRange(1, 1, 1, LOG_KEYS.length).setValues([LOG_KEYS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  props_().setProperty('HUB_SS', ss.getId());
  return ss;
}

function logSheet_() { return hub_().getSheetByName('Log'); }

function headers_(sh) { return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String); }

function readRows_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const h = headers_(sh);
  return sh.getRange(2, 1, last - 1, h.length).getValues().map((r, i) => {
    const o = { _row: i + 2 };
    h.forEach((k, j) => {
      const x = r[j];
      o[k] = x instanceof Date ? Utilities.formatDate(x, TZ, 'yyyy-MM-dd HH:mm:ss') : (x == null ? '' : String(x));
    });
    return o;
  });
}

function appendRow_(sh, obj) {
  const h = headers_(sh);
  const row = sh.getLastRow() + 1;
  if (row > sh.getMaxRows()) {
    sh.insertRowsAfter(sh.getMaxRows(), 200);
    sh.getRange(row, 1, 200, h.length).setNumberFormat('@');
  }
  const rng = sh.getRange(row, 1, 1, h.length);
  rng.setNumberFormat('@');
  rng.setValues([h.map(k => (obj[k] == null ? '' : String(obj[k])))]);
  return row;
}

function updateRow_(sh, row, patch) {
  const h = headers_(sh);
  Object.keys(patch).forEach(k => {
    const j = h.indexOf(k);
    if (j >= 0) sh.getRange(row, j + 1).setValue(patch[k] == null ? '' : String(patch[k]));
  });
}

/* ====================== Utiliti ====================== */

function norm_(s) { return String(s || '').toUpperCase().replace(/\s+/g, ' ').trim(); }

function isOn_(v) { return v === true || /^(true|ya|yes|1)$/i.test(String(v)); }

function stamp_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }

function parseStamp_(s) {
  const t = new Date(String(s).replace(' ', 'T') + '+08:00').getTime();
  return isNaN(t) ? 0 : t;
}

function hhmm_(t) {
  const m = String(t || '').match(/(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}

function to12_(t) {
  const m = String(t || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return '';
  let h = Number(m[1]);
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return h + ':' + m[2] + ap;
}

/** Kaedah program: fizikal, dalam talian atau hibrid. */
function modOf_(m) { return ['fizikal', 'talian', 'hibrid'].indexOf(m) >= 0 ? m : 'fizikal'; }
function tempatLabel_(ev) {
  const m = modOf_(ev.mod);
  return m === 'talian' ? 'Platform' : m === 'hibrid' ? 'Tempat / Platform' : 'Tempat';
}
function tempatText_(ev) {
  return String(ev.tempat || '').trim() || (modOf_(ev.mod) === 'talian' ? 'Google Meet' : '');
}

function masaRange_(ev) {
  const a = to12_(ev.mula), b = to12_(ev.tamat);
  return a && b ? a + '–' + b : (a || b);
}

function tarikhMelayu_(d) {
  const m = String(d || '').match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1] + ' ' + m[1] : String(d || '');
}

function safeName_(s) { return String(s || '').replace(/[\\/:*?"<>|#%]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120); }

function escapeHtml_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
