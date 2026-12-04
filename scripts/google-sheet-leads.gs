/**
 * Google Apps Script: saves every lead from the site as a row in this Google Sheet.
 *
 * Setup (once):
 *   1. In the Google Sheet: Extensions → Apps Script. Delete what's there and paste this file.
 *   2. Deploy → New deployment → type "Web app".
 *      Execute as: Me.  Who has access: Anyone.  → Deploy, and allow the permissions.
 *   3. Copy the Web app URL (ends with /exec) into the Vercel project's environment
 *      variable GOOGLE_SHEET_URL, then redeploy the site.
 *
 * Each form gets its own tab (מסיבת חומש / מרתון הנפשות / צור קשר), created on first use.
 * The URL is only used by the site's server, never shown in the browser.
 */

/** Optional: put a password here and the same value in GOOGLE_SHEET_SECRET on Vercel. */
var SECRET = ''

function doPost(e) {
  var lock = LockService.getScriptLock()
  lock.waitLock(20000)
  try {
    var data = JSON.parse(e.postData.contents)
    if (SECRET && data.secret !== SECRET) return reply({ ok: false, error: 'forbidden' })

    var book = SpreadsheetApp.getActiveSpreadsheet()
    var tabName = String(data.tab || 'פניות').slice(0, 90)
    var fields = data.fields || {}
    var sheet = book.getSheetByName(tabName)

    if (!sheet) {
      sheet = book.insertSheet(tabName)
      sheet.setRightToLeft(true)
      var headers = ['תאריך ושעה'].concat(Object.keys(fields)).concat(['טופל?'])
      sheet.appendRow(headers)
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#1b1e4b').setFontColor('#f2c260')
      sheet.setFrozenRows(1)
    }

    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    var row = header.map(function (name) {
      if (name === 'תאריך ושעה') return new Date()
      if (name === 'טופל?') return false
      var value = fields[name]
      // Keep text as text: a leading "=" would run as a formula, and a phone like 054…
      // would turn into a number and lose its 0.
      return typeof value === 'string' && /^[=+\-@0-9]/.test(value) ? "'" + value : value || ''
    })
    sheet.appendRow(row)

    var last = sheet.getLastRow()
    sheet.getRange(last, 1).setNumberFormat('dd/MM/yyyy HH:mm')
    sheet.getRange(last, header.length).insertCheckboxes()
    return reply({ ok: true })
  } catch (error) {
    return reply({ ok: false, error: String(error) })
  } finally {
    lock.releaseLock()
  }
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON)
}
