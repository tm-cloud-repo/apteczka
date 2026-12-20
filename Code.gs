/**
 * Apteczka: backend w Arkuszu Google.
 * - zapisuje leki wysyłane z aplikacji na telefonie,
 * - pamięta nazwy leków (arkusz "Baza"),
 * - codziennie rano wysyła e-mail o lekach, którym kończy się termin.
 *
 * WAŻNE: zmień TOKEN na własne hasło i wpisz to samo w ustawieniach aplikacji.
 */
const TOKEN = 'ZMIEN_MNIE_NA_WLASNE_HASLO';

const SHEET_LEKI = 'Leki';
const SHEET_BAZA = 'Baza';
const HEADERS_LEKI = [
  'ID', 'Dodano', 'GTIN', 'Nazwa', 'Stan opakowania', 'Ważność z opakowania',
  'Data otwarcia', 'Dni po otwarciu', 'Termin ważności', 'Seria', 'Uwagi',
  'Status', 'Ostatnie powiadomienie'
];
const HEADERS_BAZA = ['GTIN', 'Nazwa', 'Dni po otwarciu'];
// indeksy kolumn (od 0)
const C = { ID: 0, ADDED: 1, GTIN: 2, NAME: 3, STATE: 4, PACK: 5, OPENED: 6, DAYS: 7, DEADLINE: 8, LOT: 9, NOTES: 10, STATUS: 11, NOTIFIED: 12 };
const ACTIVE = 'aktywny';
const USED = 'zużyty';

// ---------- punkt wejścia dla aplikacji ----------

function doGet() {
  return ContentService.createTextOutput('Apteczka działa. Użyj aplikacji na telefonie.');
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, error: 'Zły format żądania' });
  }
  if (req.token !== TOKEN) return out_({ ok: false, error: 'Zły token. Sprawdź hasło w ustawieniach aplikacji.' });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    ensureSheets_();
    switch (req.action) {
      case 'ping':    return out_({ ok: true });
      case 'lookup':  return out_(lookup_(String(req.gtin || '')));
      case 'add':     return out_(add_(req.item || {}));
      case 'list':    return out_(list_());
      case 'consume': return out_(consume_(String(req.id || '')));
      default:        return out_({ ok: false, error: 'Nieznana akcja: ' + req.action });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- arkusze ----------

function ensureSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let leki = ss.getSheetByName(SHEET_LEKI);
  if (!leki) {
    leki = ss.insertSheet(SHEET_LEKI);
    leki.getRange(1, 1, 1, HEADERS_LEKI.length).setValues([HEADERS_LEKI]).setFontWeight('bold');
    leki.setFrozenRows(1);
    leki.getRange('C:C').setNumberFormat('@');
    leki.getRange('B:B').setNumberFormat('dd.mm.yyyy hh:mm');
    ['F:F', 'G:G', 'I:I'].forEach(function (a) { leki.getRange(a).setNumberFormat('dd.mm.yyyy'); });
    leki.setColumnWidth(4, 240);
    leki.hideColumns(1);
    // kolory terminu: czerwony = po terminie lub do 7 dni, pomarańczowy = do 30 dni
    const rng = leki.getRange('I2:I');
    leki.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=AND($I2<>"",$L2="' + ACTIVE + '",$I2<=TODAY()+7)')
        .setBackground('#f4c7c3').setRanges([rng]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=AND($I2<>"",$L2="' + ACTIVE + '",$I2<=TODAY()+30)')
        .setBackground('#fce8b2').setRanges([rng]).build()
    ]);
  }

  let baza = ss.getSheetByName(SHEET_BAZA);
  if (!baza) {
    baza = ss.insertSheet(SHEET_BAZA);
    baza.getRange(1, 1, 1, HEADERS_BAZA.length).setValues([HEADERS_BAZA]).setFontWeight('bold');
    baza.setFrozenRows(1);
    baza.getRange('A:A').setNumberFormat('@');
    baza.setColumnWidth(2, 260);
  }

  // domyślny pusty arkusz "Arkusz1" nie jest potrzebny
  const def = ss.getSheetByName('Arkusz1') || ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 2) ss.deleteSheet(def);
}

function tz_() { return Session.getScriptTimeZone(); }

function toDate_(iso) {
  if (!iso) return '';
  const p = String(iso).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

function toISO_(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  return String(v);
}

// ---------- akcje ----------

function bazaRowIndex_(sheet, gtin) {
  const last = sheet.getLastRow();
  if (last < 2) return -1;
  const vals = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === gtin) return i + 2;
  }
  return -1;
}

function lookup_(gtin) {
  const baza = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_BAZA);
  const r = bazaRowIndex_(baza, gtin);
  if (r < 0) return { ok: true, found: false };
  const row = baza.getRange(r, 1, 1, 3).getValues()[0];
  return { ok: true, found: true, name: String(row[1]), openDays: row[2] || '' };
}

function add_(it) {
  if (!/^\d{14}$/.test(String(it.gtin || ''))) throw new Error('Nieprawidłowy kod GTIN');
  if (!it.name) throw new Error('Brak nazwy leku');
  if (!it.deadline) throw new Error('Brak terminu ważności');

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const leki = ss.getSheetByName(SHEET_LEKI);
  const baza = ss.getSheetByName(SHEET_BAZA);

  // zapamiętaj nazwę (i ważność po otwarciu) dla tego kodu
  const r = bazaRowIndex_(baza, it.gtin);
  const bazaRow = [it.gtin, it.name, it.openDays || ''];
  if (r < 0) baza.getRange(baza.getLastRow() + 1, 1, 1, 3).setValues([bazaRow]);
  else baza.getRange(r, 1, 1, 3).setValues([bazaRow]);

  const row = [
    Utilities.getUuid(), new Date(), it.gtin, it.name, it.state || 'zamknięte',
    toDate_(it.packExpiry), toDate_(it.openedOn), it.openDays || '', toDate_(it.deadline),
    it.lot || '', it.notes || '', ACTIVE, ''
  ];
  leki.getRange(leki.getLastRow() + 1, 1, 1, row.length).setValues([row]);
  return { ok: true };
}

function list_() {
  const leki = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LEKI);
  const last = leki.getLastRow();
  if (last < 2) return { ok: true, items: [] };
  const vals = leki.getRange(2, 1, last - 1, HEADERS_LEKI.length).getValues();
  const items = [];
  vals.forEach(function (r) {
    if (r[C.STATUS] !== ACTIVE || !r[C.DEADLINE]) return;
    items.push({
      id: r[C.ID], gtin: String(r[C.GTIN]), name: String(r[C.NAME]), state: String(r[C.STATE]),
      packExpiry: toISO_(r[C.PACK]), openedOn: toISO_(r[C.OPENED]), openDays: r[C.DAYS],
      deadline: toISO_(r[C.DEADLINE]), lot: String(r[C.LOT]), notes: String(r[C.NOTES])
    });
  });
  items.sort(function (a, b) { return a.deadline < b.deadline ? -1 : a.deadline > b.deadline ? 1 : 0; });
  return { ok: true, items: items };
}

function consume_(id) {
  const leki = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LEKI);
  const last = leki.getLastRow();
  if (last < 2) throw new Error('Nie znaleziono wpisu');
  const ids = leki.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) {
      leki.getRange(i + 2, C.STATUS + 1).setValue(USED);
      return { ok: true };
    }
  }
  throw new Error('Nie znaleziono wpisu');
}

// ---------- codzienne powiadomienia e-mail ----------

/**
 * Uruchamiane codziennie rano. Wysyła jeden e-mail, gdy lek wchodzi w kolejny próg:
 * 30 dni, 7 dni lub po terminie. Każdy próg dla danego leku tylko raz.
 */
function dailyCheck() {
  ensureSheets_();
  const leki = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_LEKI);
  const last = leki.getLastRow();
  if (last < 2) return;
  const vals = leki.getRange(2, 1, last - 1, HEADERS_LEKI.length).getValues();

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const toSend = [];

  vals.forEach(function (r, i) {
    if (r[C.STATUS] !== ACTIVE || !(r[C.DEADLINE] instanceof Date)) return;
    const days = Math.round((r[C.DEADLINE] - today) / 86400000);
    const stage = days < 0 ? 0 : days <= 7 ? 7 : days <= 30 ? 30 : null;
    if (stage === null) return;
    const prev = r[C.NOTIFIED];
    if (prev !== '' && stage >= Number(prev)) return;   // ten próg już zgłoszony
    toSend.push({ row: i + 2, name: r[C.NAME], state: r[C.STATE], deadline: r[C.DEADLINE], days: days, stage: stage });
  });
  if (!toSend.length) return;

  toSend.sort(function (a, b) { return a.days - b.days; });
  const lines = toSend.map(function (x) {
    const d = Utilities.formatDate(x.deadline, tz_(), 'dd.MM.yyyy');
    const when = x.days < 0 ? 'PO TERMINIE (' + (-x.days) + ' dni temu)' : x.days === 0 ? 'kończy się DZIŚ' : 'za ' + x.days + ' dni';
    return '• ' + x.name + ' (' + x.state + '): ' + d + ', ' + when;
  });
  const body = 'Leki do sprawdzenia:\n\n' + lines.join('\n') +
    '\n\nZużyte lub wyrzucone oznacz w aplikacji (zakładka Lista), wtedy znikną z przypomnień.\n' +
    SpreadsheetApp.getActiveSpreadsheet().getUrl();
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Apteczka: ' + toSend.length + ' lek(ów) do sprawdzenia', body);

  toSend.forEach(function (x) { leki.getRange(x.row, C.NOTIFIED + 1).setValue(x.stage); });
}

// ---------- jednorazowa konfiguracja ----------

/** Uruchom raz ręcznie: tworzy arkusze i codzienny wyzwalacz (ok. 8:00). */
function setup() {
  ensureSheets_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'dailyCheck') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyCheck').timeBased().everyDays(1).atHour(8).create();
}
