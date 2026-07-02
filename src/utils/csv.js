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
