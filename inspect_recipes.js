import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';

const files = [
  "Presentación de recetas desayunos.xlsx",
  "Presentación recetario fondos.xlsx",
  "presentación principales.xlsx",
  "recetas propuesta.xlsx",
  "Tabla de Costos y Analisis de Mermas Ingredientes TBC.xlsx",
  "Formato de compras.xlsx"
];

const folder = "C:\\Users\\cesar\\Downloads\\RECETAS";
const outputLog = [];

for (const file of files) {
  const filePath = path.join(folder, file);
  outputLog.push(`================================================================================`);
  outputLog.push(`FILE: ${file}`);
  outputLog.push(`================================================================================`);
  
  if (!fs.existsSync(filePath)) {
    outputLog.push(`File not found: ${filePath}`);
    continue;
  }
  
  try {
    const workbook = XLSX.readFile(filePath);
    outputLog.push(`Sheet Names: ${JSON.stringify(workbook.SheetNames)}`);
    
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      outputLog.push(`\n  --- Sheet: ${sheetName} ---`);
      
      if (!sheet['!ref']) {
        outputLog.push(`  Empty Sheet`);
        continue;
      }
      
      // Get sheet range
      const range = XLSX.utils.decode_range(sheet['!ref']);
      outputLog.push(`  Range: ${sheet['!ref']}`);
      
      // Let's get the first 35 rows and first 15 columns
      const maxRows = Math.min(range.e.r, 35);
      const maxCols = Math.min(range.e.c, 15);
      
      outputLog.push(`  Preview (first ${maxRows + 1} rows, ${maxCols + 1} columns):`);
      
      const rows = [];
      for (let r = 0; r <= maxRows; r++) {
        const rowCells = [];
        let hasData = false;
        for (let c = 0; c <= maxCols; c++) {
          const cellAddress = XLSX.utils.encode_cell({ r, c });
          const cell = sheet[cellAddress];
          let val = '';
          if (cell) {
            val = cell.w !== undefined ? cell.w : cell.v;
            hasData = true;
          }
          // truncate val if too long or contains newlines
          if (typeof val === 'string') {
            val = val.replace(/\r?\n|\r/g, ' ');
            if (val.length > 40) {
              val = val.substring(0, 37) + '...';
            }
          }
          rowCells.push(val);
        }
        // Only add if row is not completely empty
        if (hasData && rowCells.some(cell => cell !== '')) {
          // Pad rowCells to maxCols length
          while (rowCells.length <= maxCols) {
            rowCells.push('');
          }
          rows.push(`    Row ${String(r + 1).padStart(3, ' ')}: [ ${rowCells.map(c => JSON.stringify(c)).join(' | ')} ]`);
        }
      }
      outputLog.push(rows.join('\n'));
    }
  } catch (err) {
    outputLog.push(`Error reading file: ${err.message}`);
  }
  outputLog.push(`\n\n`);
}

const destDir = "C:\\Users\\cesar\\.gemini\\antigravity\\brain\\b5a17d52-b2ff-4a37-b3b8-f8df6d5a3641\\scratch";
if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

fs.writeFileSync(path.join(destDir, 'inspection_output.txt'), outputLog.join('\n'), 'utf-8');
console.log("Inspection complete! Output written to scratch/inspection_output.txt");
