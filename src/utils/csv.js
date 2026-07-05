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

  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
  <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
    <Author>Arocha</Author>
    <Created>${new Date().toISOString()}</Created>
  </DocumentProperties>
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0072BC" ss:Pattern="Solid"/>
    </Style>
  </Styles>`;

  for (const [sheetName, items] of Object.entries(grouped)) {
    // Excel limita el nombre de pestaña a 31 caracteres y prohíbe ciertos caracteres especiales
    const cleanSheetName = sheetName.replace(/[\\/*?:\[\]]/g, '').substring(0, 30) || 'Otros';
    
    xml += `
  <Worksheet ss:Name="${cleanSheetName}">
    <Table>
      <Row>`;
    
    headers.forEach(h => {
      xml += `\n        <Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h.label)}</Data></Cell>`;
    });
    
    xml += `\n      </Row>`;

    items.forEach(row => {
      xml += `\n      <Row>`;
      headers.forEach(h => {
        const val = typeof h.value === 'function' ? h.value(row) : row[h.key];
        const s = val === null || val === undefined ? '' : String(val);
        
        const isNum = s !== '' && !isNaN(Number(s)) && isFinite(Number(s));
        const dataType = isNum ? 'Number' : 'String';
        const dataValue = isNum ? Number(s) : escapeXml(s);

        xml += `\n        <Cell><Data ss:Type="${dataType}">${dataValue}</Data></Cell>`;
      });
      xml += `\n      </Row>`;
    });

    xml += `\n    </Table>
  </Worksheet>`;
  }

  xml += `\n</Workbook>`;

  function escapeXml(unsafe) {
    return unsafe.replace(/[<>&'"]/g, function (c) {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case '\'': return '&apos;';
        case '"': return '&quot;';
      }
    });
  }

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

