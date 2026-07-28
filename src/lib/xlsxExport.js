import * as XLSX from "xlsx";

// Экспорт массива объектов (или нескольких листов) в .xlsx, скачивается в браузере
export function exportToExcel(filename, sheets) {
  const wb = XLSX.utils.book_new();
  const list = Array.isArray(sheets) ? sheets : [{ name: "Лист1", rows: sheets }];
  for (const { name, rows } of list) {
    const ws = XLSX.utils.json_to_sheet(rows || []);
    XLSX.utils.book_append_sheet(wb, ws, (name || "Лист1").slice(0, 31));
  }
  XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

// Импорт первого листа .xlsx/.csv в массив объектов (ключи = заголовки первой строки)
export function importFromExcel(file) {
  return file.arrayBuffer().then((buf) => {
    const wb = XLSX.read(buf, { type: "array" });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { defval: null });
  });
}
