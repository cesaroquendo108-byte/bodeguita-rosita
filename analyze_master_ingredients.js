import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';

const filePath = "C:\\Users\\cesar\\Downloads\\RECETAS\\Tabla de Costos y Analisis de Mermas Ingredientes TBC.xlsx";
const workbook = XLSX.readFile(filePath);
const sheetName = workbook.SheetNames[0];
const sheet = workbook.Sheets[sheetName];

const range = XLSX.utils.decode_range(sheet['!ref']);
console.log(`Sheet name: ${sheetName}`);
console.log(`Range: ${sheet['!ref']}`);

// Print headers (Row 2 is 1-indexed, so index 1)
const headers = [];
for (let c = range.s.c; c <= range.e.c; c++) {
  const cell = sheet[XLSX.utils.encode_cell({ r: 1, c })]; // row 2
  headers.push(cell ? cell.v : '');
}
console.log("Headers (Row 2):", headers);

// Print a few rows from the middle
console.log("\nSample rows (rows 10 to 20):");
for (let r = 9; r <= 19; r++) {
  const rowData = [];
  for (let c = range.s.c; c <= Math.min(range.e.c, 10); c++) {
    const cell = sheet[XLSX.utils.encode_cell({ r, c })];
    rowData.push(cell ? (cell.w || cell.v) : '');
  }
  console.log(`Row ${r+1}:`, rowData);
}

// Count non-empty food items
let foodCount = 0;
for (let r = 4; r <= range.e.r; r++) {
  const cell = sheet[XLSX.utils.encode_cell({ r, c: 2 })]; // Alimento column (col C)
  if (cell && cell.v) {
    foodCount++;
  }
}
console.log(`\nTotal food items found: ${foodCount}`);
