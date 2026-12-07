/**
 * ============================================================================
 *  BODAS DE PLATA · Backend RSVP con invitaciones personalizadas
 *  (Google Apps Script + Google Sheets)
 * ----------------------------------------------------------------------------
 *  Hojas del archivo:
 *    • Invitados       Lista maestra: Código | Invitado | Pases | Teléfono | Enlace |
 *                      Respuesta | Asistentes confirmados | Mensaje | Fecha de respuesta
 *                      (las 4 últimas columnas las llena el sistema).
 *    • Confirmaciones  Historial de cada envío de las invitaciones personales (incluye cambios).
 *    • Invitación general  Registros del enlace general (sin código), como la
 *                      invitación original: Familia | Asistentes | Mensaje.
 *    • Resumen         Totales automáticos (personales, general y total).
 *
 *  Peticiones:
 *    GET  ?i=CODIGO    → datos públicos de la invitación (nombre, pases, respuesta).
 *    POST codigo, asistira (si|no), asistentes, mensaje, id
 *                      → guarda/actualiza la respuesta. Nunca acepta más
 *                        asistentes que los pases asignados.
 *    POST (sin código) familia, asistentes, mensaje, id
 *                      → invitación general: agrega un registro (1 a MAX_GUESTS).
 *
 *  ACTUALIZAR (ver README.md):
 *    1. Pega este archivo completo en el editor de Apps Script y guarda.
 *    2. Importa la hoja "Invitados" (privado/Invitados-para-Google-Sheets.xlsx).
 *    3. Ejecuta  setup  una vez.
 *    4. Implementar → Administrar implementaciones → ✏️ → Versión: Nueva versión → Implementar.
 *       (La URL /exec no cambia.)
 * ============================================================================
 */

/** Configuración */
var LOG_NAME = 'Confirmaciones';
var GENERAL_NAME = 'Invitación general';
var MAX_GUESTS = 10;      // Máximo por registro en la invitación general (igual que js/config.js)
var GUESTS_NAME = 'Invitados';
var SUMMARY_NAME = 'Resumen';
var SITE_URL = 'https://azizzt.github.io/bodas-de-plata/';
var TIMEZONE = 'America/Mexico_City';
var RESP_SI = 'Asistirá';
var RESP_NO = 'No asistirá';

var LOG_HEADERS = [
  'Fecha/Hora de registro', 'Nombre de la familia', 'Número de asistentes',
  'Mensaje para los novios', 'ID', 'Dispositivo', 'Código', 'Respuesta'
];

var GENERAL_HEADERS = [
  'Fecha/Hora de registro', 'Nombre de la familia', 'Número de asistentes',
  'Mensaje para los novios', 'ID', 'Dispositivo'
];

/** Columnas de "Invitados": clave interna → encabezado. El orden puede cambiar en la hoja. */
var GUEST_COLUMNS = [
  ['codigo', 'Código'],
  ['nombre', 'Invitado'],
  ['pases', 'Pases'],
  ['telefono', 'Teléfono'],
  ['enlace', 'Enlace'],
  ['respuesta', 'Respuesta'],
  ['confirmados', 'Asistentes confirmados'],
  ['mensaje', 'Mensaje'],
  ['fecha', 'Fecha de respuesta']
];

/* --------------------------------------------------------------------------
 *  GET: consulta de una invitación (o prueba de que el servicio está activo)
 * ------------------------------------------------------------------------ */
function doGet(e) {
  var code = normCode_(e && e.parameter && e.parameter.i);
  if (!code) return json_({ ok: true, service: 'RSVP Bodas de Plata', status: 'activo' });

  try {
    var g = findGuest_(code);
    if (!g) return json_({ ok: false, error: 'not_found' });
    return json_({
      ok: true,
      invitado: { nombre: g.nombre, pases: g.pases, respuesta: g.respuesta, confirmados: g.confirmados }
    });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}

/* --------------------------------------------------------------------------
 *  POST: registra o actualiza la respuesta de una invitación
 * ------------------------------------------------------------------------ */
function doPost(e) {
  var lock = LockService.getScriptLock();

  try {
    lock.waitLock(15000); // evita que dos envíos simultáneos se pisen

    var data = parseRequest_(e);

    // Campo trampa anti-spam: si viene lleno, es un bot. Respondemos "ok" sin guardar.
    if (data.website) return json_({ ok: true });

    var code = normCode_(data.codigo);
    if (!code) return registerGeneral_(data);   // enlace general (sin código)

    var g = findGuest_(code);
    if (!g) return json_({ ok: false, error: 'No encontramos tu invitación. Escríbenos por WhatsApp.' });
    if (g.pases < 1) return json_({ ok: false, error: 'Tu invitación aún no tiene pases asignados. Escríbenos por WhatsApp.' });

    // --- Validación ---
    var asiste = String(data.asistira || 'si').toLowerCase() !== 'no';
    var n = asiste ? parseInt(data.asistentes, 10) : 0;
    if (asiste && (isNaN(n) || n < 1 || n > g.pases)) {
      return json_({ ok: false, error: 'Puedes confirmar de 1 a ' + g.pases + (g.pases === 1 ? ' persona.' : ' personas.') });
    }
    var mensaje = clean_(data.mensaje, 500);
    var id = clean_(data.id, 64);
    var agente = clean_(data.userAgent, 150);
    var respuesta = asiste ? RESP_SI : RESP_NO;

    var log = getLogSheet_();

    // --- Reintento del mismo envío: no se guarda dos veces ---
    if (id && isDuplicate_(log, id)) {
      return json_({ ok: true, duplicate: true, respuesta: g.respuesta, confirmados: g.confirmados });
    }

    var now = new Date();
    var fields = { respuesta: respuesta, confirmados: n, fecha: now };
    if (mensaje) fields.mensaje = safe_(mensaje); // si no escribe mensaje, se conserva el anterior
    setGuestFields_(g, fields);

    log.appendRow([now, safe_(g.nombre), n, safe_(mensaje), id, safe_(agente), code, respuesta]);

    return json_({ ok: true, respuesta: respuesta, confirmados: n });

  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Error del servidor. Intenta de nuevo.' });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* --------------------------------------------------------------------------
 *  Invitación general: cada envío es un registro nuevo (como la original).
 *  Se llama dentro de doPost, con el candado ya tomado.
 * ------------------------------------------------------------------------ */
function registerGeneral_(data) {
  var familia = clean_(data.familia, 100);
  var asistentes = parseInt(data.asistentes, 10);
  var mensaje = clean_(data.mensaje, 500);
  var id = clean_(data.id, 64);
  var agente = clean_(data.userAgent, 150);

  if (familia.length < 3) {
    return json_({ ok: false, error: 'Escribe el nombre de tu familia o tu nombre completo.' });
  }
  if (isNaN(asistentes) || asistentes < 1 || asistentes > MAX_GUESTS) {
    return json_({ ok: false, error: 'El número de asistentes debe estar entre 1 y ' + MAX_GUESTS + '.' });
  }

  var sheet = getGeneralSheet_();
  if (id && isDuplicate_(sheet, id)) return json_({ ok: true, duplicate: true });

  sheet.appendRow([new Date(), safe_(familia), asistentes, safe_(mensaje), id, safe_(agente)]);
  return json_({ ok: true });
}

/* --------------------------------------------------------------------------
 *  setup(): ejecútala desde el editor después de importar "Invitados".
 *  Se puede ejecutar varias veces: no borra respuestas.
 * ------------------------------------------------------------------------ */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TIMEZONE);

  // ---- Confirmaciones (historial) ----
  var log = getLogSheet_();
  log.getRange(1, 1, 1, LOG_HEADERS.length).setValues([LOG_HEADERS])
     .setFontWeight('bold').setFontColor('#FAF6EE').setBackground('#0B1A33');
  log.setFrozenRows(1);
  log.getRange('A:A').setNumberFormat('dd/mm/yyyy hh:mm');
  log.getRange('D:D').setWrap(true);

  // ---- Invitación general ----
  var gen = getGeneralSheet_();
  gen.getRange(1, 1, 1, GENERAL_HEADERS.length).setValues([GENERAL_HEADERS])
     .setFontWeight('bold').setFontColor('#FAF6EE').setBackground('#0B1A33');
  gen.setFrozenRows(1);
  gen.getRange('A:A').setNumberFormat('dd/mm/yyyy hh:mm');
  gen.getRange('C:C').setHorizontalAlignment('center');
  gen.getRange('D:D').setWrap(true);
  gen.setColumnWidth(1, 150);
  gen.setColumnWidth(2, 260);
  gen.setColumnWidth(4, 320);

  // ---- Invitados ----
  var sheet = ss.getSheetByName(GUESTS_NAME) || ss.insertSheet(GUESTS_NAME, 0);
  var col = ensureGuestHeaders_(sheet);
  var lastCol = sheet.getLastColumn();
  sheet.getRange(1, 1, 1, lastCol)
       .setFontWeight('bold').setFontColor('#FAF6EE').setBackground('#0B1A33');
  sheet.setFrozenRows(1);
  sheet.getRange(1, col.fecha + 1, sheet.getMaxRows(), 1).setNumberFormat('dd/mm/yyyy hh:mm');
  sheet.getRange(1, col.codigo + 1, sheet.getMaxRows(), 1).setNumberFormat('@'); // códigos como texto
  sheet.getRange(1, col.mensaje + 1, sheet.getMaxRows(), 1).setWrap(true);

  // Enlace personal para filas que tengan código y no tengan enlace
  var values = sheet.getDataRange().getValues();
  for (var r = 1; r < values.length; r++) {
    var code = normCode_(values[r][col.codigo]);
    if (code && !values[r][col.enlace]) {
      sheet.getRange(r + 1, col.enlace + 1).setValue(SITE_URL + '?i=' + code);
    }
  }

  // Colores de la columna Respuesta
  var respRange = sheet.getRange(2, col.respuesta + 1, Math.max(sheet.getMaxRows() - 1, 1), 1);
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(RESP_SI)
      .setBackground('#E3F4E8').setFontColor('#1E6B3A').setRanges([respRange]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(RESP_NO)
      .setBackground('#FBE7E6').setFontColor('#9B2C24').setRanges([respRange]).build()
  ]);

  // ---- Resumen ----
  var L = function (key) { return GUESTS_NAME + '!' + colLetter_(col[key]) + '2:' + colLetter_(col[key]); };
  var summary = ss.getSheetByName(SUMMARY_NAME) || ss.insertSheet(SUMMARY_NAME);
  summary.clear();
  var G = function (letter) { return "'" + GENERAL_NAME + "'!" + letter + '2:' + letter; };
  summary.getRange('A1').setValue('Resumen de invitaciones')
         .setFontWeight('bold').setFontSize(14).setFontColor('#0B1A33');
  summary.getRange('A2').setValue('Invitaciones personales').setFontColor('#8C6A33').setFontWeight('bold');
  summary.getRange('A3:B10').setValues([
    ['Invitaciones', '=COUNTA(' + L('codigo') + ')'],
    ['Pases asignados', '=SUM(' + L('pases') + ')'],
    ['Respondieron', '=COUNTA(' + L('respuesta') + ')'],
    ['Sin respuesta', '=B3-B5'],
    ['Invitaciones que asistirán', '=COUNTIF(' + L('respuesta') + ',"' + RESP_SI + '")'],
    ['Personas confirmadas', '=SUM(' + L('confirmados') + ')'],
    ['Invitaciones que no asistirán', '=COUNTIF(' + L('respuesta') + ',"' + RESP_NO + '")'],
    ['Última respuesta', '=IFERROR(IF(MAX(' + L('fecha') + ')=0,"—",MAX(' + L('fecha') + ')),"—")']
  ]);
  summary.getRange('A12').setValue('Invitación general (enlace sin código)').setFontColor('#8C6A33').setFontWeight('bold');
  summary.getRange('A13:B15').setValues([
    ['Registros', '=COUNTA(' + G('B') + ')'],
    ['Personas confirmadas', '=SUM(' + G('C') + ')'],
    ['Último registro', '=IFERROR(IF(MAX(' + G('A') + ')=0,"—",MAX(' + G('A') + ')),"—")']
  ]);
  summary.getRange('A17:B17').setValues([['TOTAL DE PERSONAS CONFIRMADAS', '=B8+B14']]);

  summary.getRange('B10').setNumberFormat('dd/mm/yyyy hh:mm');
  summary.getRange('B15').setNumberFormat('dd/mm/yyyy hh:mm');
  summary.getRange('A3:A17').setFontWeight('bold');
  summary.getRange('B3:B17').setFontSize(13).setHorizontalAlignment('left');
  summary.getRange('B8').setFontWeight('bold').setFontColor('#1E6B3A');
  summary.getRange('B14').setFontWeight('bold').setFontColor('#1E6B3A');
  summary.getRange('A17:B17').setFontColor('#0B1A33').setBackground('#F1E9D8');
  summary.getRange('B17').setFontSize(15);
  summary.setColumnWidth(1, 300);
  summary.setColumnWidth(2, 160);

  SpreadsheetApp.flush();
  Logger.log('Listo: ' + (values.length - 1) + ' invitados. Publica una nueva versión de la implementación.');
}

/* --------------------------------------------------------------------------
 *  Pruebas manuales desde el editor (opcional)
 * ------------------------------------------------------------------------ */
function testGet() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(GUESTS_NAME);
  var code = sheet.getRange(2, 1).getValue();
  Logger.log(doGet({ parameter: { i: code } }).getContent());
}

/* ============================================================================
 *  Funciones auxiliares (privadas: terminan en "_")
 * ========================================================================== */

/** Acepta form-urlencoded (lo que envía la invitación) o JSON. */
function parseRequest_(e) {
  var data = {};
  if (e && e.parameter) {
    for (var k in e.parameter) data[k] = e.parameter[k];
  }
  if (e && e.postData && e.postData.type === 'application/json') {
    try {
      var body = JSON.parse(e.postData.contents);
      for (var j in body) data[j] = body[j];
    } catch (ignore) {}
  }
  return data;
}

/** Busca una invitación por código. Devuelve null si no existe. */
function findGuest_(code) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(GUESTS_NAME);
  if (!sheet) return null;
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return null;
  var col = headerMap_(values[0]);
  if (col.codigo === undefined || col.nombre === undefined || col.pases === undefined) {
    throw new Error('La hoja "' + GUESTS_NAME + '" no tiene las columnas Código, Invitado y Pases.');
  }
  for (var r = 1; r < values.length; r++) {
    if (normCode_(values[r][col.codigo]) !== code) continue;
    var row = values[r];
    return {
      sheet: sheet,
      rowNumber: r + 1,
      col: col,
      nombre: clean_(row[col.nombre], 120),
      pases: parseInt(row[col.pases], 10) || 0,
      respuesta: col.respuesta !== undefined ? String(row[col.respuesta] || '') : '',
      confirmados: col.confirmados !== undefined ? (parseInt(row[col.confirmados], 10) || 0) : 0
    };
  }
  return null;
}

/** Escribe valores en la fila del invitado (solo en columnas que existan). */
function setGuestFields_(g, fields) {
  for (var key in fields) {
    if (g.col[key] === undefined) continue;
    g.sheet.getRange(g.rowNumber, g.col[key] + 1).setValue(fields[key]);
  }
}

/** Mapa clave → índice de columna (base 0), tolerante a acentos y mayúsculas. */
function headerMap_(headerRow) {
  var byText = {};
  for (var i = 0; i < headerRow.length; i++) byText[normText_(headerRow[i])] = i;
  var map = {};
  GUEST_COLUMNS.forEach(function (c) {
    var idx = byText[normText_(c[1])];
    if (idx !== undefined) map[c[0]] = idx;
  });
  return map;
}

/** Crea los encabezados que falten en "Invitados" y devuelve el mapa de columnas. */
function ensureGuestHeaders_(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var empty = header.every(function (h) { return h === '' || h === null; });
  if (empty) header = [];
  var col = headerMap_(header);
  var next = header.length;
  GUEST_COLUMNS.forEach(function (c) {
    if (col[c[0]] === undefined) {
      sheet.getRange(1, next + 1).setValue(c[1]);
      col[c[0]] = next++;
    }
  });
  return col;
}

function getLogSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(LOG_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(LOG_NAME);
    sheet.appendRow(LOG_HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getGeneralSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(GENERAL_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(GENERAL_NAME);
    sheet.appendRow(GENERAL_HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** ¿Ya se guardó un envío con este ID? (columna E del historial) */
function isDuplicate_(sheet, id) {
  var last = sheet.getLastRow();
  if (last < 2) return false;
  var ids = sheet.getRange(2, 5, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) return true;
  }
  return false;
}

function normCode_(value) {
  return String(value == null ? '' : value).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

function normText_(value) {
  return String(value == null ? '' : value)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

function colLetter_(index) {
  var s = '';
  var n = index + 1;
  while (n > 0) {
    var m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Limpia espacios y recorta longitud. */
function clean_(value, max) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Evita "inyección de fórmulas": si el texto empieza con = + - @ se antepone un apóstrofo. */
function safe_(text) {
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
