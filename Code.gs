/**
 * API penyimpanan Aplikasi Bendahara Revitalisasi.
 * Tempel di Google Sheet: Ekstensi > Apps Script. Ganti TOKEN dengan kode rahasia Anda sendiri.
 * Setelah mengganti kode: Deploy > Kelola deployment > Edit > Versi baru, lalu setujui izin Drive.
 */
const TOKEN = 'AZKI-RAYA-NZEO-NETA';
const FOLDER = 'Lampiran Bendahara Revitalisasi';
// Kolom bantu agar Sheet mudah dibaca; data lengkap setiap transaksi disimpan di kolom "json".
const HEAD = ['id','jenis','tgl','no','uraian','via','penyedia','alamat','items','jumlah','ppn','pph','jpph','pj','ntpn','keg','adm','src','json'];

function sh_(n){ const ss = SpreadsheetApp.getActive(); return ss.getSheetByName(n) || ss.insertSheet(n); }
function out_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function folder_(){ const it = DriveApp.getFoldersByName(FOLDER); return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER); }

function doGet(){ return out_({ ok:true, info:'API Bendahara Revitalisasi aktif' }); }

function doPost(e){
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== TOKEN) return out_({ error:'Token salah' });
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (b.action === 'load') return out_({ ok:true, data:read_() });
      if (b.action === 'save') { write_(b.data); return out_({ ok:true }); }
      if (b.action === 'upload') {
        const f = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(b.data), b.mime, b.name));
        return out_({ ok:true, id:f.getId() });
      }
      if (b.action === 'file') {
        const f = DriveApp.getFileById(b.id), ps = f.getParents(), fid = folder_().getId();
        let ok = false; while (ps.hasNext()) if (ps.next().getId() === fid) ok = true;
        if (!ok) return out_({ error:'Berkas bukan lampiran aplikasi' });
        const bl = f.getBlob();
        return out_({ ok:true, mime:bl.getContentType(), data:Utilities.base64Encode(bl.getBytes()) });
      }
    } finally { lock.releaseLock(); }
    return out_({ error:'Aksi tidak dikenal' });
  } catch (err) { return out_({ error:String(err) }); }
}

function read_(){
  const v = sh_('Transaksi').getDataRange().getValues();
  const jc = HEAD.indexOf('json'), tx = [];
  for (let i = 1; i < v.length; i++) {
    if (v[i][0] === '' || v[i][0] === null) continue;
    let o = null;
    if (v[i][jc]) { try { o = JSON.parse(v[i][jc]); } catch (x) {} }
    if (!o) { // format lama (tanpa kolom json)
      o = {};
      HEAD.slice(0, jc).forEach((h, j) => { let c = v[i][j]; if (c instanceof Date) c = Utilities.formatDate(c, Session.getScriptTimeZone(), 'yyyy-MM-dd'); o[h] = c === undefined ? '' : String(c); });
      ['jumlah','ppn','pph','adm'].forEach(k => { o[k] = o[k] === '' ? '' : Number(o[k]); });
    }
    o.id = Number(o.id);
    tx.push(o);
  }
  const p = sh_('Pengaturan').getRange('A1').getValue();
  if (!p) return null;
  const m = JSON.parse(p);
  m.tx = tx;
  return m;
}

function write_(d){
  const t = sh_('Transaksi');
  t.clear();
  const rows = (d.tx || []).map(x => HEAD.map(h => h === 'json' ? JSON.stringify(x) : (x[h] == null ? '' : String(x[h]))));
  const all = [HEAD].concat(rows);
  const rg = t.getRange(1, 1, all.length, HEAD.length);
  rg.setNumberFormat('@');
  rg.setValues(all);
  t.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
  t.setFrozenRows(1);
  // Identitas, tarif pajak, dan Berita Acara disimpan utuh (semua field selain tx)
  const meta = Object.assign({}, d); delete meta.tx;
  const p = sh_('Pengaturan').getRange('A1');
  p.setNumberFormat('@');
  p.setValue(JSON.stringify(meta));
}
