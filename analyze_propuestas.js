import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';

const filePath = "C:\\Users\\cesar\\Downloads\\RECETAS\\recetas propuesta.xlsx";
const workbook = XLSX.readFile(filePath);

for (const sheetName of workbook.SheetNames) {
  console.log(`\n=========================================================`);
  console.log(`SHEET: ${sheetName}`);
  console.log(`=========================================================`);
  
  const sheet = workbook.Sheets[sheetName];
  if (!sheet['!ref']) {
    console.log("Empty Sheet");
    continue;
  }
  
  const range = XLSX.utils.decode_range(sheet['!ref']);
  console.log(`Range: ${sheet['!ref']}`);
  
  // print first 50 rows
  for (let r = range.s.r; r <= Math.min(range.e.r, 50); r++) {
    const rowData = [];
    let hasData = false;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (cell) hasData = true;
      rowData.push(cell ? (cell.w || cell.v) : '');
    }
    if (hasData && rowData.some(v => v !== '')) {
      console.log(`Row ${r+1}:`, rowData.slice(0, 15));
    }
  }
}
