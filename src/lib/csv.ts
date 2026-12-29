/** CSV files for spreadsheet programs. Client-safe. */

/**
 * What a spreadsheet takes for a formula and would run, although somebody
 * just typed it into a field. Plain numbers are fine.
 */
const FORMULA = /^[=+\-@\t\r]/;
const NUMBER = /^[+-]\d[\d ]*(?:[.,]\d+)?$/;

/** German spreadsheet programs expect `;` and a decimal comma. */
function isGerman(locale: string) {
  return locale.toLowerCase().startsWith("de");
}

function csvCell(value: string, separator: string) {
  const text = FORMULA.test(value) && !NUMBER.test(value) ? `'${value}` : value;
  return /["\r\n]/.test(text) || text.includes(separator)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

/** `value` with the decimal separator that fits {@link csvFile}. */
export function csvNumber(value: string, locale: string) {
  return isGerman(locale) ? value.replace(".", ",") : value;
}

/**
 * The rows as a CSV file: with `;` in German and `,` in other languages, and
 * a byte order mark so spreadsheets read it as UTF-8.
 */
export function csvFile(rows: readonly (readonly string[])[], locale: string) {
  const separator = isGerman(locale) ? ";" : ",";
  return `\uFEFF${rows
    .map((row) => row.map((cell) => csvCell(cell, separator)).join(separator))
    .join("\r\n")}\r\n`;
}
