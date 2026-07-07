import * as XLSX from 'xlsx';

/**
 * Exporta datos tabulares a CSV (compatible Excel) sin librerias.
 * UTF-8 con BOM para que Excel muestre bien tildes y enie.
 * headers: [{ key: 'name', label: 'Nombre' }, ...]
 */
export function exportToCSV(data, headers, filename) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = headers.map((h) => esc(h.label)).join(';');
  const rows = data.map((row) => headers.map((h) => esc(typeof h.value === 'function' ? h.value(row) : row[h.key])).join(';'));
  const csv = '﻿' + [head, ...rows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToExcel(data, headers, filename) {
  // Para soportar múltiples pestañas por categoría, agrupamos la data
  let grouped = {};
  if (Array.isArray(data)) {
    const hasCategory = data.some(item => item && item.category !== undefined);
    if (hasCategory) {
      data.forEach(item => {
        const cat = item.category || 'Otros';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(item);
      });
    } else {
      grouped['Reporte'] = data;
    }
  } else {
    grouped = data;
  }

  const wb = XLSX.utils.book_new();

  for (const [sheetName, items] of Object.entries(grouped)) {
    const cleanSheetName = sheetName.replace(/[\\/*?:\[\]]/g, '').substring(0, 30) || 'Otros';
    
    const rows = items.map(row => {
      const formattedRow = {};
      headers.forEach(h => {
        const val = typeof h.value === 'function' ? h.value(row) : row[h.key];
        formattedRow[h.label] = val === null || val === undefined ? '' : val;
      });
      return formattedRow;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, cleanSheetName);
  }

  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

