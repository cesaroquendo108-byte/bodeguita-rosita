import { abonoTotals } from './abono.js';
import { formatBs, formatUsd, round2, usdToBs } from './rates.js';

const COLORS = {
  bgOuter: '#F5F4EF',
  paper: '#FAF9F4',
  white: '#FFFFFF',
  ink: '#141418',
  inkSecondary: '#4B4B53',
  inkMuted: '#71717A',
  border: '#E5E3DC',
  borderStrong: '#D0CDC2',
  accent: '#EA580C',
  accentSoft: '#FFF7ED',
  accentBorder: '#FED7AA',
  success: '#15803D',
  successSoft: '#F0FDF4',
  successBorder: '#BBF7D0',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',
  track: '#ECEAE1',
};

const FONT_SANS = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const PAYMENT_LABELS = {
  efectivo_usd: 'Efectivo USD',
  efectivo_bs: 'Efectivo Bs',
  pago_movil: 'Pago Movil',
  transferencia: 'Transferencia',
  punto: 'Punto de Venta',
  zelle: 'Zelle',
  binance: 'Binance / USDT',
  mixto: 'Pago Mixto',
  fiado: 'Credito / Fiado',
};

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function posNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function nonNegNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function formatCaracasDateTime(rawDate) {
  try {
    const d = rawDate instanceof Date ? rawDate : new Date(rawDate ?? Date.now());
    if (Number.isNaN(d.getTime())) return '-';
    return new Intl.DateTimeFormat('es-VE', {
      timeZone: 'America/Caracas',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
      .format(d)
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return '-';
  }
}

function getActivePagoMovilAccounts(settings) {
  const list = Array.isArray(settings?.pagoMovilAccounts) ? settings.pagoMovilAccounts : [];
  const active = list.filter(
    (a) => a && a.active !== false && (a.label || a.bank || a.phone || a.cedula),
  );
  if (active.length > 0) return active;

  const bank = String(settings?.pagoMovilBanco || '').trim();
  const phone = String(settings?.pagoMovilTelefono || '').trim();
  const cedula = String(settings?.pagoMovilCedula || '').trim();
  if (!bank && !phone && !cedula) return [];
  return [
    {
      id: 'pm_principal',
      label: 'Principal',
      bank,
      phone,
      cedula,
      active: true,
    },
  ];
}

function resolvePagoMovilAccountLabel(sale, settings) {
  if (!sale || typeof sale !== 'object') return '';
  const directLabel = String(
    sale.pagoMovilAccountLabel ?? sale.accountLabel ?? sale.pmAccountLabel ?? '',
  ).trim();
  if (directLabel) return directLabel;

  const accounts = Array.isArray(settings?.pagoMovilAccounts) ? settings.pagoMovilAccounts : [];
  const byId = (id) => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return '';
    const match = accounts.find((a) => a && String(a.id || '').trim() === cleanId);
    return match?.label ? String(match.label).trim() : '';
  };

  const directIdLabel = byId(sale.pagoMovilAccountId ?? sale.accountId ?? sale.pmAccountId);
  if (directIdLabel) return directIdLabel;

  if (Array.isArray(sale.paymentSplits)) {
    for (const sp of sale.paymentSplits) {
      if (!sp || String(sp.method || '').trim() !== 'pago_movil') continue;
      if (num(sp.amountUsd, 0) <= 0 && num(sp.amountBs, 0) <= 0) continue;
      const lbl = String(sp.accountLabel || '').trim() || byId(sp.accountId);
      if (lbl) return lbl;
    }
  }

  if (Array.isArray(sale.payments)) {
    for (const pay of sale.payments) {
      if (!pay || String(pay.method || '').trim() !== 'pago_movil') continue;
      const lbl = String(pay.accountLabel || '').trim() || byId(pay.accountId);
      if (lbl) return lbl;
    }
  }

  return '';
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundedRect(ctx, x, y, w, h, r, fillStyle) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

function strokeRoundedRect(ctx, x, y, w, h, r, strokeStyle, lineWidth = 1) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function wrapTextLines(ctx, text, maxWidth) {
  const raw = String(text ?? '').trim();
  if (!raw) return [];
  const paragraphs = raw.split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    const cleanPara = para.replace(/\s+/g, ' ').trim();
    if (!cleanPara) continue;
    const words = cleanPara.split(' ');
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

function drawTextLines(ctx, lines, x, startY, lineHeight, { draw = true, align = 'left' } = {}) {
  let y = startY;
  if (draw) {
    ctx.textAlign = align;
  }
  for (let i = 0; i < lines.length; i += 1) {
    if (draw) {
      ctx.fillText(lines[i], x, y);
    }
    y += lineHeight;
  }
  return y;
}

function drawHairline(ctx, x1, x2, y, color = COLORS.border, draw = true) {
  if (draw) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();
  }
}

function drawKeyValueRow(
  ctx,
  leftText,
  rightText,
  x,
  width,
  y,
  {
    draw = true,
    leftFont = `500 16px ${FONT_SANS}`,
    rightFont = `600 16px ${FONT_MONO}`,
    leftColor = COLORS.inkSecondary,
    rightColor = COLORS.ink,
    lineHeight = 24,
  } = {},
) {
  ctx.font = rightFont;
  const rightStr = String(rightText ?? '');
  const rightW = ctx.measureText(rightStr).width;
  const maxLeftW = Math.max(120, width - rightW - 20);

  ctx.font = leftFont;
  const leftLines = wrapTextLines(ctx, leftText, maxLeftW);
  const safeLeftLines = leftLines.length ? leftLines : [''];

  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = leftFont;
    ctx.fillStyle = leftColor;
    ctx.textAlign = 'left';
    for (let i = 0; i < safeLeftLines.length; i += 1) {
      ctx.fillText(safeLeftLines[i], x, y + i * lineHeight);
    }

    ctx.font = rightFont;
    ctx.fillStyle = rightColor;
    ctx.textAlign = 'right';
    ctx.fillText(rightStr, x + width, y);
    ctx.textAlign = 'left';
  }

  return y + Math.max(1, safeLeftLines.length) * lineHeight;
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (!canvas) {
      reject(new Error('Canvas invalido para exportar PNG.'));
      return;
    }
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          const dataUrl = canvas.toDataURL('image/png');
          const parts = dataUrl.split(',');
          const bin = atob(parts[1] || '');
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) {
            bytes[i] = bin.charCodeAt(i);
          }
          resolve(new Blob([bytes], { type: 'image/png' }));
        } catch (err) {
          reject(err);
        }
      }, 'image/png');
      return;
    }

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const parts = dataUrl.split(',');
      const bin = atob(parts[1] || '');
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      resolve(new Blob([bytes], { type: 'image/png' }));
    } catch (err) {
      reject(err);
    }
  });
}

function createCanvasContext(width, height) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    throw new Error('La generacion de recibos PNG requiere un entorno con Canvas.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto 2D de Canvas.');
  }
  return { canvas, ctx };
}

function layoutReceipt(ctx, sale = {}, settings = {}, { draw = false, totalHeight = 0 } = {}) {
  const width = 720;
  const outerPad = 20;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = width - outerPad * 2;
  const innerPad = 32;
  const contentX = cardX + innerPad;
  const contentW = cardW - innerPad * 2;

  const businessName = String(
    settings?.businessName || settings?.storeName || settings?.nombreNegocio || 'Bodeguita Rosita',
  ).trim();
  const businessRif = String(settings?.rif || '').trim();
  const businessPhone = String(settings?.phone || settings?.telefono || '').trim();
  const businessAddress = String(settings?.address || settings?.direccion || '').trim();
  const receiptFooter = String(
    settings?.whatsappFooter ||
      settings?.receiptFooter ||
      settings?.pieRecibo ||
      'Gracias por su compra. Conserve este comprobante.',
  ).trim();

  const folio = String(sale?.folio || sale?.code || sale?.id || 'SIN FOLIO').trim();
  const dateText = formatCaracasDateTime(
    sale?.createdAt || sale?.created || sale?.date || sale?.fecha || Date.now(),
  );
  const customerName = String(
    sale?.customerName || sale?.cliente || sale?.customer || 'Cliente de contado',
  ).trim();
  const customerPhone = String(sale?.customerPhone || sale?.telefono || '').trim();
  const customerDisplay = customerPhone ? `${customerName} (${customerPhone})` : customerName;

  const items = Array.isArray(sale?.items) ? sale.items : [];
  const totalUsd = round2(nonNegNum(sale?.totalUsd ?? sale?.total, 0));
  const discountUsd = round2(nonNegNum(sale?.discountUsd, 0));
  const discountBs = round2(nonNegNum(sale?.discountBs, 0));
  const subtotalUsd = round2(
    sale?.subtotalUsd !== undefined && sale?.subtotalUsd !== null
      ? nonNegNum(sale.subtotalUsd, totalUsd + discountUsd)
      : totalUsd + discountUsd,
  );
  const rateUsed = posNum(
    sale?.rateApplied ?? sale?.rate ?? sale?.rateUsed ?? sale?.tasa,
    posNum(settings?.rateBcv, 0),
  );
  const totalBs = round2(
    sale?.totalBs !== undefined && sale?.totalBs !== null && num(sale.totalBs, 0) > 0
      ? num(sale.totalBs, 0)
      : rateUsed > 0
        ? usdToBs(totalUsd, rateUsed)
        : 0,
  );
  const methodKey = String(sale?.paymentMethod || sale?.metodoPago || 'efectivo_usd')
    .toLowerCase()
    .trim();
  const pmAccountLabel = resolvePagoMovilAccountLabel(sale, settings);
  const methodBaseLabel = PAYMENT_LABELS[methodKey] || String(sale?.paymentMethod || 'Efectivo USD');
  const methodDisplay =
    methodKey === 'pago_movil' && pmAccountLabel
      ? `${methodBaseLabel} (${pmAccountLabel})`
      : methodBaseLabel;

  const validSplits = Array.isArray(sale?.paymentSplits)
    ? sale.paymentSplits.filter((sp) => num(sp?.amountUsd, 0) > 0 || num(sp?.amountBs, 0) > 0)
    : [];
  const paymentRef = String(sale?.paymentRef || sale?.reference || '').trim();
  const receivedUsd = round2(nonNegNum(sale?.receivedUsd, 0));
  const changeUsd = round2(nonNegNum(sale?.changeUsd, 0));
  const changeBs = round2(
    nonNegNum(sale?.changeBs, rateUsed > 0 ? usdToBs(changeUsd, rateUsed) : 0),
  );
  const paidUsd = round2(
    sale?.paidUsd !== undefined && sale?.paidUsd !== null
      ? nonNegNum(sale.paidUsd, 0)
      : methodKey === 'fiado'
        ? 0
        : totalUsd,
  );
  const balanceUsd = round2(
    Math.max(
      0,
      num(sale?.balanceDueUsd ?? sale?.balanceUsd ?? sale?.pendingUsd, totalUsd - paidUsd),
    ),
  );
  const isVoided =
    sale?.status === 'anulada' || sale?.status === 'cancelled' || sale?.cancelled === true;
  const isFiado = methodKey === 'fiado' || balanceUsd > 0.009;
  const saleNotes = String(sale?.notes || sale?.note || '').trim();
  const activeAccounts = getActivePagoMovilAccounts(settings);

  if (draw && totalHeight > 0) {
    ctx.fillStyle = COLORS.bgOuter;
    ctx.fillRect(0, 0, width, totalHeight);

    const cardH = totalHeight - outerPad * 2;
    fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 18, COLORS.paper);

    ctx.save();
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.clip();
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(cardX, cardY, cardW, 10);
    ctx.restore();

    strokeRoundedRect(ctx, cardX, cardY, cardW, cardH, 18, COLORS.accent, 2);
  }

  let y = cardY + 34;

  // Eyebrow + status pill
  const statusLabel = isVoided ? 'ANULADA' : isFiado ? 'FIADO PENDIENTE' : 'PAGADA';
  const statusPalette = isVoided
    ? { bg: COLORS.dangerSoft, border: COLORS.dangerBorder, text: COLORS.danger }
    : isFiado
      ? { bg: COLORS.warningSoft, border: COLORS.warningBorder, text: COLORS.warning }
      : { bg: COLORS.successSoft, border: COLORS.successBorder, text: COLORS.success };

  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText('NOTA DE ENTREGA', contentX, y + 6);

    const pillW = Math.ceil(ctx.measureText(statusLabel).width + 24);
    const pillX = contentX + contentW - pillW;
    fillRoundedRect(ctx, pillX, y, pillW, 28, 14, statusPalette.bg);
    strokeRoundedRect(ctx, pillX, y, pillW, 28, 14, statusPalette.border, 1.5);
    ctx.fillStyle = statusPalette.text;
    ctx.textAlign = 'center';
    ctx.fillText(statusLabel, pillX + pillW / 2, y + 7);
    ctx.textAlign = 'left';
  }
  y += 40;

  // Business name
  ctx.font = `800 28px ${FONT_SANS}`;
  const titleLines = wrapTextLines(ctx, businessName.toUpperCase(), contentW);
  if (draw) ctx.fillStyle = COLORS.ink;
  y = drawTextLines(ctx, titleLines, contentX, y, 34, { draw });

  ctx.font = `500 14px ${FONT_SANS}`;
  const metaParts = [];
  if (businessRif) metaParts.push(`RIF: ${businessRif}`);
  if (businessPhone) metaParts.push(`Tel: ${businessPhone}`);
  if (metaParts.length > 0) {
    const metaLines = wrapTextLines(ctx, metaParts.join('  |  '), contentW);
    if (draw) ctx.fillStyle = COLORS.inkSecondary;
    y = drawTextLines(ctx, metaLines, contentX, y + 4, 20, { draw });
  }
  if (businessAddress) {
    const addrLines = wrapTextLines(ctx, businessAddress, contentW);
    if (draw) ctx.fillStyle = COLORS.inkMuted;
    y = drawTextLines(ctx, addrLines, contentX, y + 2, 20, { draw });
  }

  y += 16;
  drawHairline(ctx, contentX, contentX + contentW, y, COLORS.borderStrong, draw);
  y += 18;

  // Folio, Date, Customer, Method
  y = drawKeyValueRow(ctx, 'Folio', folio, contentX, contentW, y, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `700 16px ${FONT_MONO}`,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });
  y += 4;
  y = drawKeyValueRow(ctx, 'Fecha (Caracas)', dateText, contentX, contentW, y, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `500 14px ${FONT_MONO}`,
    rightColor: COLORS.inkSecondary,
    lineHeight: 24,
  });
  y += 4;
  y = drawKeyValueRow(ctx, 'Cliente', customerDisplay, contentX, contentW, y, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `600 15px ${FONT_SANS}`,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });
  y += 4;
  y = drawKeyValueRow(ctx, 'Metodo de pago', methodDisplay, contentX, contentW, y, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `600 15px ${FONT_SANS}`,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });

  if (methodKey !== 'pago_movil' && pmAccountLabel) {
    y += 4;
    y = drawKeyValueRow(ctx, 'Cuenta Pago Movil', pmAccountLabel, contentX, contentW, y, {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `600 15px ${FONT_SANS}`,
      rightColor: COLORS.ink,
      lineHeight: 24,
    });
  }

  if (paymentRef) {
    y += 4;
    y = drawKeyValueRow(ctx, 'Referencia', paymentRef, contentX, contentW, y, {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `600 15px ${FONT_MONO}`,
      rightColor: COLORS.ink,
      lineHeight: 24,
    });
  }

  y += 14;
  drawHairline(ctx, contentX, contentX + contentW, y, COLORS.borderStrong, draw);
  y += 16;

  // Items section
  if (draw) {
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.textBaseline = 'top';
    ctx.fillText('PRODUCTOS', contentX, y);
    ctx.textAlign = 'right';
    ctx.fillText('SUBTOTAL', contentX + contentW, y);
    ctx.textAlign = 'left';
  }
  y += 26;

  if (items.length === 0) {
    if (draw) {
      ctx.font = `500 15px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.inkMuted;
      ctx.fillText('Sin articulos detallados.', contentX, y);
    }
    y += 26;
  } else {
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i] || {};
      const qty = nonNegNum(it.qty ?? it.quantity, 1);
      const mode = it.mode === 'caja' ? 'caja' : 'unidad';
      const name = String(it.productName || it.name || 'Producto').trim();
      const unitPrice = nonNegNum(it.unitPriceUsd ?? it.priceUsd, 0);
      const lineTotal = nonNegNum(it.lineTotalUsd ?? it.subtotalUsd ?? it.totalUsd, qty * unitPrice);
      const unitsTotal = nonNegNum(
        it.unitsDeducted ??
          it.unitsDelta ??
          (mode === 'caja' ? qty * posNum(it.unidadesPorCaja ?? it.factorUnidades, 1) : qty),
        qty,
      );

      y = drawKeyValueRow(ctx, name, formatUsd(lineTotal), contentX, contentW, y, {
        draw,
        leftFont: `700 16px ${FONT_SANS}`,
        rightFont: `700 16px ${FONT_MONO}`,
        leftColor: COLORS.ink,
        rightColor: COLORS.ink,
        lineHeight: 22,
      });

      const unitWord = mode === 'caja' ? (qty === 1 ? 'caja' : 'cajas') : qty === 1 ? 'ud' : 'uds';
      const subDetail = `${qty} ${unitWord} x ${formatUsd(unitPrice)}${mode === 'caja' ? ` (${unitsTotal} uds)` : ''}`;
      ctx.font = `500 13px ${FONT_SANS}`;
      const detailLines = wrapTextLines(ctx, subDetail, contentW);
      if (draw) ctx.fillStyle = COLORS.inkMuted;
      y = drawTextLines(ctx, detailLines, contentX, y + 2, 18, { draw });

      if (i < items.length - 1) {
        y += 8;
        drawHairline(ctx, contentX, contentX + contentW, y, COLORS.border, draw);
        y += 10;
      } else {
        y += 8;
      }
    }
  }

  y += 8;

  // Totals box (measure inner height first)
  const totalsPad = 18;
  const totalsInnerW = contentW - totalsPad * 2;
  let totalsBoxH = totalsPad * 2 + 24 + 34; // subtotal + total USD
  if (discountUsd > 0 || discountBs > 0) totalsBoxH += 26;
  if (rateUsed > 0) totalsBoxH += 26 + 32;

  if (draw) {
    fillRoundedRect(ctx, contentX, y, contentW, totalsBoxH, 12, COLORS.white);
    strokeRoundedRect(ctx, contentX, y, contentW, totalsBoxH, 12, COLORS.borderStrong, 1.5);
  }

  let ty = y + totalsPad;
  ty = drawKeyValueRow(ctx, 'Subtotal', formatUsd(subtotalUsd), contentX + totalsPad, totalsInnerW, ty, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `600 15px ${FONT_MONO}`,
    leftColor: COLORS.inkSecondary,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });

  if (discountUsd > 0 || discountBs > 0) {
    ty += 2;
    ty = drawKeyValueRow(
      ctx,
      'Descuento',
      `-${discountBs > 0 ? formatBs(discountBs) : formatUsd(discountUsd)}`,
      contentX + totalsPad,
      totalsInnerW,
      ty,
      {
        draw,
        leftFont: `500 15px ${FONT_SANS}`,
        rightFont: `700 15px ${FONT_MONO}`,
        leftColor: COLORS.success,
        rightColor: COLORS.success,
        lineHeight: 24,
      },
    );
  }

  ty += 6;
  ty = drawKeyValueRow(ctx, 'TOTAL USD', formatUsd(totalUsd), contentX + totalsPad, totalsInnerW, ty, {
    draw,
    leftFont: `800 19px ${FONT_SANS}`,
    rightFont: `800 22px ${FONT_MONO}`,
    leftColor: COLORS.ink,
    rightColor: COLORS.ink,
    lineHeight: 28,
  });

  if (rateUsed > 0) {
    ty += 4;
    const rateLabel = sale?.rateMode === 'paralelo' ? 'Paralelo' : 'BCV';
    ty = drawKeyValueRow(
      ctx,
      `Tasa aplicada (${rateLabel})`,
      `${formatBs(rateUsed)} / USD`,
      contentX + totalsPad,
      totalsInnerW,
      ty,
      {
        draw,
        leftFont: `500 14px ${FONT_SANS}`,
        rightFont: `500 14px ${FONT_MONO}`,
        leftColor: COLORS.inkMuted,
        rightColor: COLORS.inkSecondary,
        lineHeight: 22,
      },
    );
    ty += 4;
    drawKeyValueRow(ctx, 'TOTAL BS', formatBs(totalBs), contentX + totalsPad, totalsInnerW, ty, {
      draw,
      leftFont: `800 17px ${FONT_SANS}`,
      rightFont: `800 19px ${FONT_MONO}`,
      leftColor: COLORS.accent,
      rightColor: COLORS.accent,
      lineHeight: 26,
    });
  }

  y += totalsBoxH + 16;

  // Mixed splits if any
  if (methodKey === 'mixto' && validSplits.length > 0) {
    if (draw) {
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.inkMuted;
      ctx.fillText('DESGLOSE DE PAGO MIXTO', contentX, y);
    }
    y += 22;
    for (const sp of validSplits) {
      const mLbl = PAYMENT_LABELS[sp.method] || sp.method;
      const acc = sp.accountLabel ? ` (${String(sp.accountLabel).trim()})` : '';
      const refSuffix = sp.ref ? ` · Ref ${String(sp.ref).trim()}` : '';
      const spUsd = nonNegNum(sp.amountUsd, 0);
      y = drawKeyValueRow(
        ctx,
        `${mLbl}${acc}${refSuffix}`,
        formatUsd(spUsd),
        contentX,
        contentW,
        y,
        {
          draw,
          leftFont: `500 14px ${FONT_SANS}`,
          rightFont: `600 14px ${FONT_MONO}`,
          leftColor: COLORS.inkSecondary,
          rightColor: COLORS.ink,
          lineHeight: 22,
        },
      );
    }
    y += 10;
  }

  if (receivedUsd > 0) {
    y = drawKeyValueRow(ctx, 'Recibido', formatUsd(receivedUsd), contentX, contentW, y, {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `600 15px ${FONT_MONO}`,
      lineHeight: 22,
    });
    y += 4;
  }

  if (changeUsd > 0 || changeBs > 0) {
    y = drawKeyValueRow(
      ctx,
      'Vuelto',
      `${formatUsd(changeUsd)} (${formatBs(changeBs)})`,
      contentX,
      contentW,
      y,
      {
        draw,
        leftFont: `700 15px ${FONT_SANS}`,
        rightFont: `700 15px ${FONT_MONO}`,
        leftColor: COLORS.ink,
        rightColor: COLORS.ink,
        lineHeight: 24,
      },
    );
    y += 10;
  }

  // Fiado / saldo pendiente box
  if (isFiado) {
    const fiadoPad = 16;
    const fiadoH = fiadoPad * 2 + 24 + 28;
    const fiadoBg = balanceUsd > 0.009 ? COLORS.dangerSoft : COLORS.successSoft;
    const fiadoBorder = balanceUsd > 0.009 ? COLORS.dangerBorder : COLORS.successBorder;
    const fiadoAccent = balanceUsd > 0.009 ? COLORS.danger : COLORS.success;

    if (draw) {
      fillRoundedRect(ctx, contentX, y, contentW, fiadoH, 10, fiadoBg);
      strokeRoundedRect(ctx, contentX, y, contentW, fiadoH, 10, fiadoBorder, 1.5);
    }
    let fy = y + fiadoPad;
    fy = drawKeyValueRow(ctx, 'Abonado', formatUsd(paidUsd), contentX + fiadoPad, contentW - fiadoPad * 2, fy, {
      draw,
      leftFont: `600 15px ${FONT_SANS}`,
      rightFont: `700 15px ${FONT_MONO}`,
      leftColor: COLORS.ink,
      rightColor: COLORS.ink,
      lineHeight: 24,
    });
    const balanceBsStr = rateUsed > 0 ? ` (${formatBs(usdToBs(balanceUsd, rateUsed))})` : '';
    drawKeyValueRow(
      ctx,
      'Saldo pendiente',
      `${formatUsd(balanceUsd)}${balanceBsStr}`,
      contentX + fiadoPad,
      contentW - fiadoPad * 2,
      fy + 4,
      {
        draw,
        leftFont: `700 16px ${FONT_SANS}`,
        rightFont: `800 16px ${FONT_MONO}`,
        leftColor: fiadoAccent,
        rightColor: fiadoAccent,
        lineHeight: 24,
      },
    );
    y += fiadoH + 16;
  }

  // Sale notes
  if (saleNotes) {
    ctx.font = `500 14px ${FONT_SANS}`;
    const noteLines = wrapTextLines(ctx, `Nota: ${saleNotes}`, contentW);
    if (draw) ctx.fillStyle = COLORS.inkSecondary;
    y = drawTextLines(ctx, noteLines, contentX, y, 20, { draw });
    y += 12;
  }

  // Active Pago Movil accounts
  if (activeAccounts.length > 0) {
    const pmPad = 16;
    const pmInnerW = contentW - pmPad * 2;
    ctx.font = `500 13px ${FONT_MONO}`;
    const wrappedAccountLines = [];
    for (const acc of activeAccounts) {
      const parts = [
        acc.bank,
        acc.phone ? `Tel ${acc.phone}` : '',
        acc.cedula ? `CI ${acc.cedula}` : '',
      ].filter(Boolean);
      const lineStr = `${acc.label || 'Cuenta'}: ${parts.join(' | ')}`;
      wrappedAccountLines.push(...wrapTextLines(ctx, lineStr, pmInnerW));
    }

    const pmBoxH = pmPad * 2 + 22 + wrappedAccountLines.length * 20;
    if (draw) {
      fillRoundedRect(ctx, contentX, y, contentW, pmBoxH, 10, COLORS.white);
      strokeRoundedRect(ctx, contentX, y, contentW, pmBoxH, 10, COLORS.border, 1.5);
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.success;
      ctx.fillText('DATOS PAGO MOVIL ACTIVOS', contentX + pmPad, y + pmPad);
      ctx.font = `500 13px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.inkSecondary;
    }
    drawTextLines(ctx, wrappedAccountLines, contentX + pmPad, y + pmPad + 22, 20, { draw });
    y += pmBoxH + 18;
  }

  // Receipt footer
  drawHairline(ctx, contentX, contentX + contentW, y, COLORS.borderStrong, draw);
  y += 16;

  ctx.font = `600 14px ${FONT_SANS}`;
  const footerLines = wrapTextLines(ctx, receiptFooter, contentW);
  if (draw) ctx.fillStyle = COLORS.inkSecondary;
  y = drawTextLines(ctx, footerLines, contentX + contentW / 2, y, 20, {
    draw,
    align: 'center',
  });
  if (draw) ctx.textAlign = 'left';

  y += 4;
  if (draw) {
    ctx.font = `500 11px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.textAlign = 'center';
    ctx.fillText(`${businessName} · Hora de Caracas`, contentX + contentW / 2, y);
    ctx.textAlign = 'left';
  }
  y += 28;

  return y + outerPad;
}

/**
 * Renderiza un comprobante de venta estilo nota editorial en PNG (720px ancho, altura dinamica).
 */
export async function renderReceiptPngBlob(sale, settings = {}) {
  const width = 720;
  const { canvas, ctx } = createCanvasContext(width, 200);
  const finalHeight = Math.max(360, Math.ceil(layoutReceipt(ctx, sale, settings, { draw: false })));

  canvas.width = width;
  canvas.height = finalHeight;
  const drawCtx = canvas.getContext('2d');
  drawCtx.textBaseline = 'top';
  layoutReceipt(drawCtx, sale, settings, { draw: true, totalHeight: finalHeight });

  return canvasToPngBlob(canvas);
}

function resolveAbonoMethodInfo(payment = {}, sale = {}, settings = {}) {
  const rawMethod = String(
    payment?.method || payment?.paymentMethod || payment?.metodoPago || 'efectivo_usd',
  ).trim();
  const methodKey = rawMethod.toLowerCase();
  const baseLabel = PAYMENT_LABELS[methodKey] || rawMethod || 'Efectivo USD';

  const accounts = Array.isArray(settings?.pagoMovilAccounts) ? settings.pagoMovilAccounts : [];
  const findAccountLabelById = (id) => {
    const cleanId = String(id || '').trim();
    if (!cleanId) return '';
    const match = accounts.find((a) => a && String(a.id || '').trim() === cleanId);
    return match?.label ? String(match.label).trim() : '';
  };

  let accountLabel = String(
    payment?.accountLabel ?? payment?.pagoMovilAccountLabel ?? payment?.pmAccountLabel ?? '',
  ).trim();
  if (!accountLabel) {
    accountLabel = findAccountLabelById(
      payment?.accountId ?? payment?.pagoMovilAccountId ?? payment?.pmAccountId,
    );
  }
  if (!accountLabel && methodKey === 'pago_movil') {
    accountLabel = resolvePagoMovilAccountLabel(sale, settings);
  }

  const methodDisplay =
    accountLabel && (methodKey === 'pago_movil' || !baseLabel.includes(accountLabel))
      ? `${baseLabel} (${accountLabel})`
      : baseLabel;

  const ref = String(payment?.ref ?? payment?.reference ?? payment?.paymentRef ?? '').trim();

  return {
    methodKey,
    methodDisplay,
    ref,
  };
}

function layoutAbonoReceipt(
  ctx,
  sale = {},
  payment = {},
  settings = {},
  activeRate = 0,
  { draw = false, totalHeight = 0 } = {},
) {
  const width = 720;
  const outerPad = 20;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = width - outerPad * 2;
  const innerPad = 32;
  const contentX = cardX + innerPad;
  const contentW = cardW - innerPad * 2;

  const safeSale = sale && typeof sale === 'object' ? sale : {};
  const safePayment = payment && typeof payment === 'object' ? payment : {};
  const safeSettings = settings && typeof settings === 'object' ? settings : {};

  const businessName = String(
    safeSettings.businessName ||
      safeSettings.storeName ||
      safeSettings.nombreNegocio ||
      'Bodeguita Rosita',
  ).trim();
  const businessRif = String(safeSettings.rif || '').trim();
  const businessPhone = String(safeSettings.phone || safeSettings.telefono || '').trim();
  const businessAddress = String(safeSettings.address || safeSettings.direccion || '').trim();
  const receiptFooter = String(
    safeSettings.whatsappFooter ||
      safeSettings.receiptFooter ||
      safeSettings.pieRecibo ||
      'Gracias por su abono. Conserve este comprobante.',
  ).trim();

  const folio = String(
    safeSale.folio ||
      safeSale.code ||
      safeSale.id ||
      safePayment.folio ||
      safePayment.saleId ||
      'SIN FOLIO',
  ).trim();
  const dateText = formatCaracasDateTime(
    safePayment.createdAt ||
      safePayment.date ||
      safePayment.fecha ||
      safeSale.updatedAt ||
      Date.now(),
  );
  const customerName = String(
    safeSale.customerName ||
      safeSale.cliente ||
      safeSale.customer ||
      safePayment.customerName ||
      'Cliente',
  ).trim();
  const customerPhone = String(
    safeSale.customerPhone || safeSale.telefono || safePayment.customerPhone || '',
  ).trim();
  const customerDisplay = customerPhone ? `${customerName} (${customerPhone})` : customerName;

  const { methodDisplay, ref: paymentRef } = resolveAbonoMethodInfo(
    safePayment,
    safeSale,
    safeSettings,
  );

  const rateUsed = posNum(
    safePayment.rateApplied ?? safePayment.rate ?? safePayment.rateUsed,
    posNum(
      activeRate,
      posNum(
        safeSale.rateApplied ?? safeSale.rate ?? safeSale.rateUsed,
        posNum(safeSettings.rateBcv, 0),
      ),
    ),
  );

  let abonoUsd = round2(
    nonNegNum(safePayment.amountUsd ?? safePayment.usd ?? safePayment.amount, 0),
  );
  const rawAbonoBs = nonNegNum(safePayment.amountBs ?? safePayment.bs, 0);
  if (abonoUsd <= 0 && rawAbonoBs > 0 && rateUsed > 0) {
    abonoUsd = round2(rawAbonoBs / rateUsed);
  }
  const abonoBs = round2(
    rawAbonoBs > 0 ? rawAbonoBs : rateUsed > 0 ? usdToBs(abonoUsd, rateUsed) : 0,
  );

  const { total: totalNotaUsd, paid: totalAbonadoUsd, balance: saldoRestanteUsd } =
    abonoTotals(safeSale, safePayment, abonoUsd);
  const isSettled = saldoRestanteUsd <= 0.009;
  const notesText = String(safePayment.notes ?? safePayment.note ?? '').trim();

  if (draw && totalHeight > 0) {
    ctx.fillStyle = COLORS.bgOuter;
    ctx.fillRect(0, 0, width, totalHeight);

    const cardH = totalHeight - outerPad * 2;
    fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 18, COLORS.paper);

    ctx.save();
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.clip();
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(cardX, cardY, cardW, 10);
    ctx.restore();

    strokeRoundedRect(ctx, cardX, cardY, cardW, cardH, 18, COLORS.accent, 2);
  }

  let y = cardY + 34;

  const statusLabel = isSettled ? 'DEUDA SALDADA' : 'SALDO PENDIENTE';
  const statusPalette = isSettled
    ? { bg: COLORS.successSoft, border: COLORS.successBorder, text: COLORS.success }
    : { bg: COLORS.dangerSoft, border: COLORS.dangerBorder, text: COLORS.danger };

  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `800 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText('COMPROBANTE DE ABONO', contentX, y + 6);

    const pillW = Math.ceil(ctx.measureText(statusLabel).width + 24);
    const pillX = contentX + contentW - pillW;
    fillRoundedRect(ctx, pillX, y, pillW, 28, 14, statusPalette.bg);
    strokeRoundedRect(ctx, pillX, y, pillW, 28, 14, statusPalette.border, 1.5);
    ctx.fillStyle = statusPalette.text;
    ctx.textAlign = 'center';
    ctx.fillText(statusLabel, pillX + pillW / 2, y + 7);
    ctx.textAlign = 'left';
  }
  y += 40;

  ctx.font = `800 28px ${FONT_SANS}`;
  const titleLines = wrapTextLines(ctx, businessName.toUpperCase(), contentW);
  if (draw) ctx.fillStyle = COLORS.ink;
  y = drawTextLines(ctx, titleLines, contentX, y, 34, { draw });

  ctx.font = `500 14px ${FONT_SANS}`;
  const metaParts = [];
  if (businessRif) metaParts.push(`RIF: ${businessRif}`);
  if (businessPhone) metaParts.push(`Tel: ${businessPhone}`);
  if (metaParts.length > 0) {
    const metaLines = wrapTextLines(ctx, metaParts.join('  |  '), contentW);
    if (draw) ctx.fillStyle = COLORS.inkSecondary;
    y = drawTextLines(ctx, metaLines, contentX, y + 4, 20, { draw });
  }
  if (businessAddress) {
    ctx.font = `500 14px ${FONT_SANS}`;
    const addrLines = wrapTextLines(ctx, businessAddress, contentW);
    if (draw) ctx.fillStyle = COLORS.inkMuted;
    y = drawTextLines(ctx, addrLines, contentX, y + 2, 20, { draw });
  }

  y += 16;
  drawHairline(ctx, contentX, contentX + contentW, y, COLORS.borderStrong, draw);
  y += 18;

  y = drawKeyValueRow(ctx, 'Folio de nota', folio, contentX, contentW, y, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `700 16px ${FONT_MONO}`,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });
  y += 4;
  y = drawKeyValueRow(ctx, 'Cliente', customerDisplay, contentX, contentW, y, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `600 15px ${FONT_SANS}`,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });
  y += 4;
  y = drawKeyValueRow(ctx, 'Fecha y hora (Caracas)', dateText, contentX, contentW, y, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `500 14px ${FONT_MONO}`,
    rightColor: COLORS.inkSecondary,
    lineHeight: 24,
  });
  y += 4;

  const combinedMethodRef = paymentRef ? `${methodDisplay} · Ref ${paymentRef}` : methodDisplay;
  ctx.font = `600 15px ${FONT_SANS}`;
  const combinedFits = ctx.measureText(combinedMethodRef).width <= contentW - 140;

  y = drawKeyValueRow(
    ctx,
    'Metodo',
    combinedFits ? combinedMethodRef : methodDisplay,
    contentX,
    contentW,
    y,
    {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `600 15px ${FONT_SANS}`,
      rightColor: COLORS.ink,
      lineHeight: 24,
    },
  );

  if (paymentRef && !combinedFits) {
    y += 4;
    y = drawKeyValueRow(ctx, 'Referencia (Ref)', paymentRef, contentX, contentW, y, {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `600 15px ${FONT_MONO}`,
      rightColor: COLORS.ink,
      lineHeight: 24,
    });
  }

  y += 18;

  // Bloque destacado MONTO ABONADO
  const abonoPad = 20;
  const abonoBoxH = abonoPad * 2 + 24 + 42 + 22;
  if (draw) {
    fillRoundedRect(ctx, contentX, y, contentW, abonoBoxH, 14, COLORS.accentSoft);
    strokeRoundedRect(ctx, contentX, y, contentW, abonoBoxH, 14, COLORS.accent, 1.5);

    const ax = contentX + abonoPad;
    const aw = contentW - abonoPad * 2;
    let ay = y + abonoPad;

    ctx.textBaseline = 'top';
    ctx.font = `800 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText('MONTO ABONADO', ax, ay + 2);

    if (rateUsed > 0) {
      ctx.font = `500 13px ${FONT_MONO}`;
      ctx.fillStyle = COLORS.inkSecondary;
      ctx.textAlign = 'right';
      ctx.fillText(`Tasa: ${formatBs(rateUsed)} / USD`, ax + aw, ay + 2);
      ctx.textAlign = 'left';
    }
    ay += 24;

    ctx.font = `800 34px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(formatUsd(abonoUsd), ax, ay);
    ay += 42;

    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(`Equivalente: ${formatBs(abonoBs)}`, ax, ay);
  }
  y += abonoBoxH + 16;

  // Resumen de cuenta
  const sumPad = 18;
  const sumInnerW = contentW - sumPad * 2;
  const showPendingBs = !isSettled && rateUsed > 0;
  const sumBoxH = sumPad * 2 + 22 + 28 + 24 + 18 + 26 + (showPendingBs ? 26 : 0);

  if (draw) {
    fillRoundedRect(ctx, contentX, y, contentW, sumBoxH, 12, COLORS.white);
    strokeRoundedRect(ctx, contentX, y, contentW, sumBoxH, 12, COLORS.borderStrong, 1.5);
    ctx.textBaseline = 'top';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.fillText('RESUMEN DE CUENTA', contentX + sumPad, y + sumPad);
  }

  let sy = y + sumPad + 22;
  sy = drawKeyValueRow(ctx, 'Total nota', formatUsd(totalNotaUsd), contentX + sumPad, sumInnerW, sy, {
    draw,
    leftFont: `500 15px ${FONT_SANS}`,
    rightFont: `600 16px ${FONT_MONO}`,
    leftColor: COLORS.inkSecondary,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });
  sy += 4;
  sy = drawKeyValueRow(
    ctx,
    'Total abonado',
    formatUsd(totalAbonadoUsd),
    contentX + sumPad,
    sumInnerW,
    sy,
    {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `700 16px ${FONT_MONO}`,
      leftColor: COLORS.inkSecondary,
      rightColor: COLORS.success,
      lineHeight: 24,
    },
  );

  sy += 8;
  drawHairline(ctx, contentX + sumPad, contentX + sumPad + sumInnerW, sy, COLORS.border, draw);
  sy += 10;

  const saldoColor = isSettled ? COLORS.success : COLORS.danger;
  sy = drawKeyValueRow(
    ctx,
    'SALDO RESTANTE',
    formatUsd(saldoRestanteUsd),
    contentX + sumPad,
    sumInnerW,
    sy,
    {
      draw,
      leftFont: `800 16px ${FONT_SANS}`,
      rightFont: `800 20px ${FONT_MONO}`,
      leftColor: saldoColor,
      rightColor: saldoColor,
      lineHeight: 26,
    },
  );

  if (showPendingBs) {
    sy += 4;
    drawKeyValueRow(
      ctx,
      'Saldo pendiente en Bs',
      formatBs(usdToBs(saldoRestanteUsd, rateUsed)),
      contentX + sumPad,
      sumInnerW,
      sy,
      {
        draw,
        leftFont: `500 13px ${FONT_SANS}`,
        rightFont: `600 14px ${FONT_MONO}`,
        leftColor: COLORS.inkMuted,
        rightColor: COLORS.danger,
        lineHeight: 22,
      },
    );
  }

  y += sumBoxH + 16;

  if (notesText) {
    ctx.font = `500 14px ${FONT_SANS}`;
    const noteLines = wrapTextLines(ctx, `Notas: ${notesText}`, contentW);
    if (draw) ctx.fillStyle = COLORS.inkSecondary;
    y = drawTextLines(ctx, noteLines, contentX, y, 20, { draw });
    y += 12;
  }

  drawHairline(ctx, contentX, contentX + contentW, y, COLORS.borderStrong, draw);
  y += 16;

  ctx.font = `600 14px ${FONT_SANS}`;
  const footerLines = wrapTextLines(ctx, receiptFooter, contentW);
  if (draw) ctx.fillStyle = COLORS.inkSecondary;
  y = drawTextLines(ctx, footerLines, contentX + contentW / 2, y, 20, {
    draw,
    align: 'center',
  });
  if (draw) ctx.textAlign = 'left';

  y += 4;
  if (draw) {
    ctx.font = `500 11px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.textAlign = 'center';
    ctx.fillText(`${businessName} · Hora de Caracas`, contentX + contentW / 2, y);
    ctx.textAlign = 'left';
  }
  y += 28;

  return y + outerPad;
}

/**
 * Renderiza un comprobante de abono de deuda/fiado en PNG (720px ancho, altura dinamica).
 */
export async function renderAbonoReceiptPngBlob(sale, payment, settings = {}, activeRate = 0) {
  const width = 720;
  const { canvas, ctx } = createCanvasContext(width, 200);
  const finalHeight = Math.max(
    360,
    Math.ceil(layoutAbonoReceipt(ctx, sale, payment, settings, activeRate, { draw: false })),
  );

  canvas.width = width;
  canvas.height = finalHeight;
  const drawCtx = canvas.getContext('2d');
  drawCtx.textBaseline = 'top';
  layoutAbonoReceipt(drawCtx, sale, payment, settings, activeRate, {
    draw: true,
    totalHeight: finalHeight,
  });

  return canvasToPngBlob(canvas);
}

function describeCashDiff(diffValue, formatter, tolerance = 0.009) {
  const cleanDiff = round2(num(diffValue, 0));
  if (Math.abs(cleanDiff) <= tolerance) {
    return {
      label: 'Cuadre exacto',
      color: COLORS.success,
      bg: COLORS.successSoft,
      border: COLORS.successBorder,
    };
  }
  if (cleanDiff > 0) {
    return {
      label: `Sobrante +${formatter(Math.abs(cleanDiff))}`,
      color: COLORS.accent,
      bg: COLORS.accentSoft,
      border: COLORS.accentBorder,
    };
  }
  return {
    label: `Faltante -${formatter(Math.abs(cleanDiff))}`,
    color: COLORS.danger,
    bg: COLORS.dangerSoft,
    border: COLORS.dangerBorder,
  };
}

function drawCashCountBox(
  ctx,
  x,
  y,
  w,
  { title, expectedStr, countedStr, diffInfo, draw = false },
) {
  const pad = 16;
  const innerW = w - pad * 2;
  const boxH = 150;

  if (draw) {
    fillRoundedRect(ctx, x, y, w, boxH, 12, COLORS.white);
    strokeRoundedRect(ctx, x, y, w, boxH, 12, COLORS.borderStrong, 1.5);

    ctx.textBaseline = 'top';
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(title, x + pad, y + pad + 2);

    ctx.font = `700 12px ${FONT_MONO}`;
    const pillW = Math.ceil(ctx.measureText(diffInfo.label).width + 20);
    const pillX = x + w - pad - pillW;
    fillRoundedRect(ctx, pillX, y + pad - 1, pillW, 24, 12, diffInfo.bg);
    strokeRoundedRect(ctx, pillX, y + pad - 1, pillW, 24, 12, diffInfo.border, 1.5);
    ctx.fillStyle = diffInfo.color;
    ctx.textAlign = 'center';
    ctx.fillText(diffInfo.label, pillX + pillW / 2, y + pad + 5);
    ctx.textAlign = 'left';
  }

  let cy = y + pad + 28;
  drawHairline(ctx, x + pad, x + pad + innerW, cy, COLORS.border, draw);
  cy += 10;

  cy = drawKeyValueRow(ctx, 'Esperado', expectedStr, x + pad, innerW, cy, {
    draw,
    leftFont: `500 14px ${FONT_SANS}`,
    rightFont: `600 15px ${FONT_MONO}`,
    leftColor: COLORS.inkSecondary,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });
  cy += 4;
  cy = drawKeyValueRow(ctx, 'Contado', countedStr, x + pad, innerW, cy, {
    draw,
    leftFont: `500 14px ${FONT_SANS}`,
    rightFont: `700 15px ${FONT_MONO}`,
    leftColor: COLORS.inkSecondary,
    rightColor: COLORS.ink,
    lineHeight: 24,
  });
  cy += 4;
  drawKeyValueRow(ctx, 'Diferencia', diffInfo.label, x + pad, innerW, cy, {
    draw,
    leftFont: `700 14px ${FONT_SANS}`,
    rightFont: `700 14px ${FONT_MONO}`,
    leftColor: diffInfo.color,
    rightColor: diffInfo.color,
    lineHeight: 24,
  });

  return y + boxH;
}

function layoutCashClosing(
  ctx,
  closing = {},
  settings = {},
  { draw = false, totalHeight = 0 } = {},
) {
  const width = 720;
  const outerPad = 20;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = width - outerPad * 2;
  const innerPad = 30;
  const contentX = cardX + innerPad;
  const contentW = cardW - innerPad * 2;

  const safeClosing = closing && typeof closing === 'object' ? closing : {};
  const safeSettings = settings && typeof settings === 'object' ? settings : {};

  const businessName = String(
    safeClosing.businessName ||
      safeSettings.businessName ||
      safeSettings.storeName ||
      safeSettings.nombreNegocio ||
      'Bodeguita Rosita',
  ).trim();
  const businessRif = String(safeSettings.rif || '').trim();
  const businessPhone = String(safeSettings.phone || safeSettings.telefono || '').trim();

  const dateText = formatCaracasDateTime(
    safeClosing.createdAt || safeClosing.closedAt || safeClosing.date || Date.now(),
  );
  const operatorText = String(
    safeClosing.closedByName ||
      safeClosing.closedByEmail ||
      safeClosing.userName ||
      safeClosing.userEmail ||
      'Operador en turno',
  ).trim();
  const periodText = String(
    safeClosing.periodLabel || safeClosing.period || safeClosing.dateKey || 'Jornada actual',
  ).trim();
  const activeRate = posNum(
    safeClosing.activeRate ??
      safeClosing.rateApplied ??
      safeClosing.rateBcv ??
      safeClosing.rate,
    posNum(safeSettings.rateBcv, 0),
  );

  const expectedUsdCash = round2(num(safeClosing.expectedUsdCash, 0));
  const countedUsdCash = round2(num(safeClosing.countedUsdCash, 0));
  const diffUsdCash = round2(
    safeClosing.diffUsdCash !== undefined && safeClosing.diffUsdCash !== null
      ? num(safeClosing.diffUsdCash, countedUsdCash - expectedUsdCash)
      : countedUsdCash - expectedUsdCash,
  );

  const expectedBsCash = round2(num(safeClosing.expectedBsCash, 0));
  const countedBsCash = round2(num(safeClosing.countedBsCash, 0));
  const diffBsCash = round2(
    safeClosing.diffBsCash !== undefined && safeClosing.diffBsCash !== null
      ? num(safeClosing.diffBsCash, countedBsCash - expectedBsCash)
      : countedBsCash - expectedBsCash,
  );

  const usdDiffInfo = describeCashDiff(diffUsdCash, formatUsd, 0.009);
  const bsDiffInfo = describeCashDiff(diffBsCash, formatBs, 0.009);
  const isAllExact =
    Math.abs(diffUsdCash) <= 0.009 && Math.abs(diffBsCash) <= 0.009;

  const pmAccounts = Array.isArray(safeClosing.pagoMovilByAccount)
    ? safeClosing.pagoMovilByAccount
    : Array.isArray(safeClosing.pagoMovilAccounts)
      ? safeClosing.pagoMovilAccounts
      : [];

  const sumPmUsd = round2(
    pmAccounts.reduce((acc, item) => acc + num(item?.usd ?? item?.amountUsd, 0), 0),
  );
  const sumPmBs = round2(
    pmAccounts.reduce((acc, item) => acc + num(item?.bs ?? item?.amountBs, 0), 0),
  );

  const txCount = nonNegNum(
    safeClosing.txCount ?? safeClosing.salesCount ?? safeClosing.count,
    0,
  );
  const totalSalesUsd = round2(
    nonNegNum(safeClosing.totalSalesUsd ?? safeClosing.salesUsd, 0),
  );
  const totalCollectedUsd = round2(
    num(safeClosing.totalCollectedUsd ?? safeClosing.collectedUsd, 0),
  );

  const rawDigitalUsd =
    safeClosing.totalDigitalUsd ??
    safeClosing.digitalUsd ??
    safeClosing.expectedDigitalUsd ??
    safeClosing.digitalTotalUsd;
  const totalDigitalUsd = round2(
    rawDigitalUsd !== undefined && rawDigitalUsd !== null
      ? num(rawDigitalUsd, sumPmUsd)
      : Math.max(
          sumPmUsd,
          round2(
            totalCollectedUsd -
              expectedUsdCash -
              (activeRate > 0 ? expectedBsCash / activeRate : 0),
          ),
        ),
  );

  const notesText = String(safeClosing.notes ?? safeClosing.note ?? '').trim();

  if (draw && totalHeight > 0) {
    ctx.fillStyle = COLORS.bgOuter;
    ctx.fillRect(0, 0, width, totalHeight);

    const cardH = totalHeight - outerPad * 2;
    fillRoundedRect(ctx, cardX, cardY, cardW, cardH, 18, COLORS.paper);

    ctx.save();
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.clip();
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(cardX, cardY, cardW, 10);
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(cardX, cardY + 10, cardW, 4);
    ctx.restore();

    strokeRoundedRect(ctx, cardX, cardY, cardW, cardH, 18, COLORS.borderStrong, 2);
  }

  let y = cardY + 36;

  const badgeText = isAllExact ? 'CUADRE EXACTO' : 'CON DIFERENCIA';
  const badgePalette = isAllExact
    ? { bg: COLORS.successSoft, border: COLORS.successBorder, text: COLORS.success }
    : { bg: COLORS.dangerSoft, border: COLORS.dangerBorder, text: COLORS.danger };

  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `800 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText('ACTA DE ARQUEO Y CIERRE DE CAJA', contentX, y + 6);

    ctx.font = `700 12px ${FONT_SANS}`;
    const pillW = Math.ceil(ctx.measureText(badgeText).width + 22);
    const pillX = contentX + contentW - pillW;
    fillRoundedRect(ctx, pillX, y, pillW, 28, 14, badgePalette.bg);
    strokeRoundedRect(ctx, pillX, y, pillW, 28, 14, badgePalette.border, 1.5);
    ctx.fillStyle = badgePalette.text;
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, pillX + pillW / 2, y + 8);
    ctx.textAlign = 'left';
  }
  y += 38;

  ctx.font = `800 26px ${FONT_SANS}`;
  const bizLines = wrapTextLines(ctx, businessName.toUpperCase(), contentW);
  if (draw) ctx.fillStyle = COLORS.ink;
  y = drawTextLines(ctx, bizLines, contentX, y, 32, { draw });

  ctx.font = `500 14px ${FONT_SANS}`;
  const metaParts = [];
  if (businessRif) metaParts.push(`RIF: ${businessRif}`);
  if (businessPhone) metaParts.push(`Tel: ${businessPhone}`);
  if (metaParts.length > 0) {
    const metaLines = wrapTextLines(ctx, metaParts.join('  |  '), contentW);
    if (draw) ctx.fillStyle = COLORS.inkSecondary;
    y = drawTextLines(ctx, metaLines, contentX, y + 4, 20, { draw });
  }

  y += 14;
  drawHairline(ctx, contentX, contentX + contentW, y, COLORS.borderStrong, draw);
  y += 16;

  y = drawKeyValueRow(ctx, 'Fecha y hora (Caracas)', dateText, contentX, contentW, y, {
    draw,
    leftFont: `500 14px ${FONT_SANS}`,
    rightFont: `600 14px ${FONT_MONO}`,
    rightColor: COLORS.ink,
    lineHeight: 23,
  });
  y += 4;
  y = drawKeyValueRow(ctx, 'Operador', operatorText, contentX, contentW, y, {
    draw,
    leftFont: `500 14px ${FONT_SANS}`,
    rightFont: `600 14px ${FONT_SANS}`,
    rightColor: COLORS.ink,
    lineHeight: 23,
  });
  y += 4;
  y = drawKeyValueRow(ctx, 'Periodo', periodText, contentX, contentW, y, {
    draw,
    leftFont: `500 14px ${FONT_SANS}`,
    rightFont: `600 14px ${FONT_SANS}`,
    rightColor: COLORS.ink,
    lineHeight: 23,
  });
  y += 4;
  y = drawKeyValueRow(
    ctx,
    'Tasa activa',
    activeRate > 0 ? `${formatBs(activeRate)} / USD` : 'No registrada',
    contentX,
    contentW,
    y,
    {
      draw,
      leftFont: `500 14px ${FONT_SANS}`,
      rightFont: `600 14px ${FONT_MONO}`,
      rightColor: COLORS.inkSecondary,
      lineHeight: 23,
    },
  );

  y += 18;

  // Bloque EFECTIVO EN GAVETA (CONTEO FISICO)
  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `800 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText('EFECTIVO EN GAVETA (CONTEO FISICO)', contentX, y);
  }
  y += 24;

  const cashRows = [
    ['Fondo inicial', safeClosing.openingUsdCash, safeClosing.openingBsCash],
    ['Cobros netos', safeClosing.collectedUsdCash, safeClosing.collectedBsCash],
    ['Gastos en efectivo', safeClosing.expensesUsdCash, safeClosing.expensesBsCash],
  ];
  for (const [label, usd, bs] of cashRows) {
    y = drawKeyValueRow(ctx, label, `${formatUsd(usd)} / ${formatBs(bs)}`, contentX, contentW, y, {
      draw, lineHeight: 25,
    });
  }
  y += 10;

  y = drawCashCountBox(ctx, contentX, y, contentW, {
    title: 'Efectivo USD',
    expectedStr: formatUsd(expectedUsdCash),
    countedStr: formatUsd(countedUsdCash),
    diffInfo: usdDiffInfo,
    draw,
  });
  y += 12;

  y = drawCashCountBox(ctx, contentX, y, contentW, {
    title: 'Efectivo Bs',
    expectedStr: formatBs(expectedBsCash),
    countedStr: formatBs(countedBsCash),
    diffInfo: bsDiffInfo,
    draw,
  });
  y += 22;

  // Bloque COBROS DIGITALES Y PAGO MOVIL
  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `800 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText('COBROS DIGITALES Y PAGO MOVIL', contentX, y);
  }
  y += 24;

  const digPad = 18;
  const digInnerW = contentW - digPad * 2;
  const showPmBsTotal = sumPmBs !== 0;
  const pmSectionH = pmAccounts.length === 0 ? 24 : pmAccounts.length * 54 - 8;
  const digitalRows = [
    ['Zelle', formatUsd(safeClosing.zelleUsd)],
    ['Punto de venta', formatBs(safeClosing.puntoBs)],
  ];
  const digBoxH =
    digPad * 2 + 26 + digitalRows.length * 28 + (showPmBsTotal ? 28 : 0) + 22 + 22 + pmSectionH;

  if (draw) {
    fillRoundedRect(ctx, contentX, y, contentW, digBoxH, 12, COLORS.white);
    strokeRoundedRect(ctx, contentX, y, contentW, digBoxH, 12, COLORS.borderStrong, 1.5);
  }

  let dy = y + digPad;
  dy = drawKeyValueRow(
    ctx,
    'Total digital USD',
    formatUsd(totalDigitalUsd),
    contentX + digPad,
    digInnerW,
    dy,
    {
      draw,
      leftFont: `700 15px ${FONT_SANS}`,
      rightFont: `800 17px ${FONT_MONO}`,
      leftColor: COLORS.ink,
      rightColor: COLORS.ink,
      lineHeight: 26,
    },
  );

  for (const [label, amount] of digitalRows) {
    dy = drawKeyValueRow(ctx, label, amount, contentX + digPad, digInnerW, dy + 4, {
      draw, leftFont: `500 14px ${FONT_SANS}`, rightFont: `600 14px ${FONT_MONO}`, lineHeight: 24,
    });
  }
  if (showPmBsTotal) {
    dy += 4;
    dy = drawKeyValueRow(
      ctx,
      'Total Pago Movil en Bs',
      formatBs(sumPmBs),
      contentX + digPad,
      digInnerW,
      dy,
      {
        draw,
        leftFont: `500 14px ${FONT_SANS}`,
        rightFont: `600 14px ${FONT_MONO}`,
        leftColor: COLORS.inkSecondary,
        rightColor: COLORS.inkSecondary,
        lineHeight: 24,
      },
    );
  }

  dy += 10;
  drawHairline(ctx, contentX + digPad, contentX + digPad + digInnerW, dy, COLORS.border, draw);
  dy += 12;

  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `700 11px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.fillText('PAGO MOVIL POR CUENTA RECEPTORA', contentX + digPad, dy);
  }
  dy += 22;

  if (pmAccounts.length === 0) {
    if (draw) {
      ctx.font = `500 14px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.inkMuted;
      ctx.fillText('Sin cobros de Pago Movil en este periodo.', contentX + digPad, dy + 2);
    }
    dy += 24;
  } else {
    for (let i = 0; i < pmAccounts.length; i += 1) {
      const acc = pmAccounts[i] || {};
      const accLabel = String(
        acc.label || acc.accountLabel || acc.name || acc.id || 'Cuenta',
      ).trim();
      const accOps = nonNegNum(acc.count ?? acc.ops ?? acc.txCount, 0);
      const accUsd = round2(num(acc.usd ?? acc.amountUsd, 0));
      const accBs = round2(
        num(
          acc.bs ?? acc.amountBs,
          activeRate > 0 ? usdToBs(accUsd, activeRate) : 0,
        ),
      );
      const subParts = [
        `${accOps} ${accOps === 1 ? 'op' : 'ops'}`,
        acc.bank ? String(acc.bank).trim() : '',
        acc.phone ? String(acc.phone).trim() : '',
      ].filter(Boolean);

      if (draw) {
        fillRoundedRect(ctx, contentX + digPad, dy + 3, 5, 36, 2.5, COLORS.success);
        ctx.font = `700 15px ${FONT_SANS}`;
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(accLabel, contentX + digPad + 14, dy + 1);

        ctx.font = `500 12px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.inkMuted;
        ctx.fillText(subParts.join(' · '), contentX + digPad + 14, dy + 23);

        ctx.textAlign = 'right';
        ctx.font = `700 15px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(formatUsd(accUsd), contentX + digPad + digInnerW, dy + 1);

        ctx.font = `500 13px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.inkSecondary;
        ctx.fillText(formatBs(accBs), contentX + digPad + digInnerW, dy + 22);
        ctx.textAlign = 'left';

        if (i < pmAccounts.length - 1) {
          drawHairline(
            ctx,
            contentX + digPad,
            contentX + digPad + digInnerW,
            dy + 46,
            COLORS.border,
            true,
          );
        }
      }
      dy += i < pmAccounts.length - 1 ? 54 : 46;
    }
  }

  y += digBoxH + 22;

  // Totales generales
  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `800 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText('TOTALES GENERALES', contentX, y);
  }
  y += 24;

  const totPad = 18;
  const totInnerW = contentW - totPad * 2;
  const totBoxH = 136;

  if (draw) {
    fillRoundedRect(ctx, contentX, y, contentW, totBoxH, 12, COLORS.white);
    strokeRoundedRect(ctx, contentX, y, contentW, totBoxH, 12, COLORS.borderStrong, 1.5);
  }

  let ty = y + totPad;
  ty = drawKeyValueRow(
    ctx,
    'Operaciones del periodo',
    `${txCount} ${txCount === 1 ? 'venta' : 'ventas'}`,
    contentX + totPad,
    totInnerW,
    ty,
    {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `700 15px ${FONT_MONO}`,
      leftColor: COLORS.inkSecondary,
      rightColor: COLORS.ink,
      lineHeight: 24,
    },
  );
  ty += 6;
  ty = drawKeyValueRow(
    ctx,
    'Total facturado',
    formatUsd(totalSalesUsd),
    contentX + totPad,
    totInnerW,
    ty,
    {
      draw,
      leftFont: `500 15px ${FONT_SANS}`,
      rightFont: `700 16px ${FONT_MONO}`,
      leftColor: COLORS.inkSecondary,
      rightColor: COLORS.ink,
      lineHeight: 24,
    },
  );
  ty += 8;
  drawHairline(ctx, contentX + totPad, contentX + totPad + totInnerW, ty, COLORS.border, draw);
  ty += 10;
  drawKeyValueRow(
    ctx,
    'TOTAL COBRADO',
    formatUsd(totalCollectedUsd),
    contentX + totPad,
    totInnerW,
    ty,
    {
      draw,
      leftFont: `800 16px ${FONT_SANS}`,
      rightFont: `800 19px ${FONT_MONO}`,
      leftColor: COLORS.ink,
      rightColor: COLORS.accent,
      lineHeight: 28,
    },
  );

  y += totBoxH + 18;

  if (notesText) {
    const notePad = 16;
    ctx.font = `500 14px ${FONT_SANS}`;
    const noteLines = wrapTextLines(ctx, notesText, contentW - notePad * 2);
    const safeNoteLines = noteLines.length > 0 ? noteLines : [notesText];
    const notesBoxH = notePad * 2 + 22 + safeNoteLines.length * 20;

    if (draw) {
      fillRoundedRect(ctx, contentX, y, contentW, notesBoxH, 12, COLORS.white);
      strokeRoundedRect(ctx, contentX, y, contentW, notesBoxH, 12, COLORS.border, 1.5);
      ctx.textBaseline = 'top';
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.inkMuted;
      ctx.fillText('OBSERVACIONES DEL CIERRE', contentX + notePad, y + notePad);
      ctx.font = `500 14px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.inkSecondary;
    }
    drawTextLines(ctx, safeNoteLines, contentX + notePad, y + notePad + 22, 20, { draw });
    y += notesBoxH + 18;
  }

  drawHairline(ctx, contentX, contentX + contentW, y, COLORS.borderStrong, draw);
  y += 16;

  if (draw) {
    ctx.textBaseline = 'top';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.textAlign = 'center';
    ctx.fillText('Acta de arqueo y cierre de caja emitida en sistema', contentX + contentW / 2, y);
    ctx.font = `500 11px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.fillText(`${businessName} · Hora de Caracas`, contentX + contentW / 2, y + 22);
    ctx.textAlign = 'left';
  }
  y += 46;

  return y + outerPad;
}

/**
 * Renderiza un acta de arqueo y cierre de caja en PNG (720px ancho, altura dinamica).
 */
export async function renderCashClosingPngBlob(closing, settings = {}) {
  const width = 720;
  const { canvas, ctx } = createCanvasContext(width, 200);
  const finalHeight = Math.max(
    480,
    Math.ceil(layoutCashClosing(ctx, closing, settings, { draw: false })),
  );

  canvas.width = width;
  canvas.height = finalHeight;
  const drawCtx = canvas.getContext('2d');
  drawCtx.textBaseline = 'top';
  layoutCashClosing(drawCtx, closing, settings, {
    draw: true,
    totalHeight: finalHeight,
  });

  return canvasToPngBlob(canvas);
}

function drawKpiCard(
  ctx,
  x,
  y,
  w,
  h,
  { eyebrow, value, subline, valueColor = COLORS.ink, draw = true },
) {
  if (draw) {
    fillRoundedRect(ctx, x, y, w, h, 14, COLORS.white);
    strokeRoundedRect(ctx, x, y, w, h, 14, COLORS.borderStrong, 1.5);

    ctx.textBaseline = 'top';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.fillText(eyebrow, x + 22, y + 18);

    ctx.font = `800 36px ${FONT_MONO}`;
    ctx.fillStyle = valueColor;
    ctx.fillText(value, x + 22, y + 46);

    ctx.font = `500 14px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    const subLines = wrapTextLines(ctx, subline, w - 44);
    drawTextLines(ctx, subLines.slice(0, 2), x + 22, y + 96, 18, { draw: true });
  }
}

function layoutDailyClose(
  ctx,
  {
    businessName = 'Bodeguita Rosita',
    periodLabel = 'Hoy',
    summary = {},
    drawer = {},
    activeRate = 0,
    now = new Date(),
  } = {},
  { draw = false, totalHeight = 0 } = {},
) {
  const width = 1080;
  const padX = 48;
  const contentW = width - padX * 2;

  const cleanBusiness = String(businessName || 'Bodeguita Rosita').trim();
  const cleanPeriod = String(periodLabel || 'Hoy').trim();
  const dateStr = formatCaracasDateTime(now);
  const refRate = posNum(activeRate, 0);

  const txCount = num(
    summary?.txCount,
    Array.isArray(summary?.periodSales) ? summary.periodSales.length : 0,
  );
  const salesUsd = round2(num(summary?.salesUsd, 0));
  const salesBs = round2(
    num(summary?.salesBs, refRate > 0 ? usdToBs(salesUsd, refRate) : 0),
  );
  const avgTicketUsd = round2(num(summary?.avgTicketUsd, 0));
  const avgTicketBs = refRate > 0 ? usdToBs(avgTicketUsd, refRate) : 0;
  const grossProfitUsd = round2(num(summary?.grossProfitUsd, 0));
  const grossMarginPct = round2(num(summary?.grossMarginPct, 0));
  const expensesUsd = round2(num(summary?.expensesUsd, 0));
  const netProfitUsd = round2(num(summary?.netProfitUsd, 0));
  const totalPendingDebtUsd = round2(num(summary?.totalPendingDebtUsd, 0));

  const totalCollectedUsd = round2(num(drawer?.totalCollectedUsd, 0));
  const totalCollectedBs = round2(num(drawer?.totalCollectedBs, 0));
  const rawMethods = Array.isArray(drawer?.list) ? drawer.list : [];
  const activeMethods = rawMethods.filter((m) => num(m?.usd, 0) > 0 || num(m?.count, 0) > 0);
  const displayMethods = activeMethods.length > 0 ? activeMethods : rawMethods.slice(0, 5);

  const pmAccounts = Array.isArray(drawer?.pagoMovilAccounts) ? drawer.pagoMovilAccounts : [];
  const rateSplit = drawer?.rateSplit || {};
  const bcv = rateSplit.bcv || { count: 0, usd: 0, bs: 0 };
  const par = rateSplit.paralelo || { count: 0, usd: 0, bs: 0 };
  const bcvPct = round2(num(rateSplit.bcvPct, 0));
  const paraleloPct = round2(num(rateSplit.paraleloPct, 0));
  const weightedAvgRate = round2(num(rateSplit.weightedAvgRate, refRate));

  if (draw && totalHeight > 0) {
    ctx.fillStyle = COLORS.bgOuter;
    ctx.fillRect(0, 0, width, totalHeight);
  }

  let y = 36;

  // Header editorial card (#141418 with #EA580C top bar)
  const headerH = 166;
  if (draw) {
    fillRoundedRect(ctx, padX, y, contentW, headerH, 20, COLORS.ink);
    ctx.save();
    drawRoundedRectPath(ctx, padX, y, contentW, headerH, 20);
    ctx.clip();
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(padX, y, contentW, 8);
    ctx.restore();

    ctx.textBaseline = 'top';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText('CIERRE DE CAJA EJECUTIVO', padX + 28, y + 26);

    const periodText = cleanPeriod.toUpperCase();
    ctx.font = `700 14px ${FONT_SANS}`;
    const pillW = Math.ceil(ctx.measureText(periodText).width + 28);
    const pillX = padX + contentW - 28 - pillW;
    fillRoundedRect(ctx, pillX, y + 24, pillW, 30, 15, COLORS.accent);
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'center';
    ctx.fillText(periodText, pillX + pillW / 2, y + 32);
    ctx.textAlign = 'left';

    ctx.font = `800 34px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.white;
    ctx.fillText(cleanBusiness, padX + 28, y + 58);

    ctx.font = `500 15px ${FONT_MONO}`;
    ctx.fillStyle = '#D4D4D8';
    const rateTxt = refRate > 0 ? `  |  Tasa ref: ${formatBs(refRate)} / USD` : '';
    ctx.fillText(`Fecha Caracas: ${dateStr}${rateTxt}`, padX + 28, y + 114);
  }
  y += headerH + 26;

  // Section 1: Resumen Ejecutivo (2x2 KPI cards)
  if (draw) {
    ctx.font = `800 15px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText('1. RESUMEN EJECUTIVO', padX, y);
  }
  y += 28;

  const kpiGap = 20;
  const kpiW = (contentW - kpiGap) / 2;
  const kpiH = 142;

  drawKpiCard(ctx, padX, y, kpiW, kpiH, {
    draw,
    eyebrow: `VENTAS TOTALES (${txCount} OPS)`,
    value: formatUsd(salesUsd),
    subline: `${formatBs(salesBs)}`,
    valueColor: COLORS.ink,
  });
  drawKpiCard(ctx, padX + kpiW + kpiGap, y, kpiW, kpiH, {
    draw,
    eyebrow: 'TICKET PROMEDIO',
    value: formatUsd(avgTicketUsd),
    subline: refRate > 0 ? `${formatBs(avgTicketBs)} por operacion` : 'Promedio por venta',
    valueColor: COLORS.ink,
  });
  y += kpiH + kpiGap;

  drawKpiCard(ctx, padX, y, kpiW, kpiH, {
    draw,
    eyebrow: 'UTILIDAD NETA',
    value: formatUsd(netProfitUsd),
    subline: `Bruta ${formatUsd(grossProfitUsd)} (${grossMarginPct}%) | Gastos ${formatUsd(expensesUsd)}`,
    valueColor: netProfitUsd >= 0 ? COLORS.success : COLORS.danger,
  });
  drawKpiCard(ctx, padX + kpiW + kpiGap, y, kpiW, kpiH, {
    draw,
    eyebrow: 'TOTAL COBRADO EN CAJA',
    value: formatUsd(totalCollectedUsd),
    subline: `Fiados por cobrar: ${formatUsd(totalPendingDebtUsd)}`,
    valueColor: COLORS.accent,
  });
  y += kpiH + 28;

  // Section 2: Arqueo por metodo
  if (draw) {
    ctx.font = `800 15px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText('2. ARQUEO DE CAJA POR METODO DE PAGO', padX, y);
  }
  y += 28;

  const methodRowH = 60;
  const methodsPad = 24;
  const methodsCount = Math.max(1, displayMethods.length);
  const methodsCardH = methodsPad * 2 + 34 + methodsCount * methodRowH;

  if (draw) {
    fillRoundedRect(ctx, padX, y, contentW, methodsCardH, 16, COLORS.white);
    strokeRoundedRect(ctx, padX, y, contentW, methodsCardH, 16, COLORS.borderStrong, 1.5);

    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.fillText('Distribucion de cobros efectivos', padX + methodsPad, y + methodsPad);
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = 'right';
    ctx.fillText(
      `Total: ${formatUsd(totalCollectedUsd)} (${formatBs(totalCollectedBs)})`,
      padX + contentW - methodsPad,
      y + methodsPad,
    );
    ctx.textAlign = 'left';
  }

  let my = y + methodsPad + 36;
  if (displayMethods.length === 0) {
    if (draw) {
      ctx.font = `500 16px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.inkMuted;
      ctx.fillText('Sin cobros registrados en el periodo.', padX + methodsPad, my + 8);
    }
  } else {
    const maxMethodUsd = Math.max(
      1,
      ...displayMethods.map((m) => Math.max(0, num(m?.usd, 0))),
    );
    const barW = contentW - methodsPad * 2;
    for (const m of displayMethods) {
      const mUsd = round2(num(m?.usd, 0));
      const mBs = round2(num(m?.bs, 0));
      const mCount = num(m?.count, 0);
      const ratio = Math.max(0, Math.min(1, mUsd / maxMethodUsd));

      if (draw) {
        ctx.font = `700 17px ${FONT_SANS}`;
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(`${m?.label || m?.id || 'Metodo'} (${mCount} ops)`, padX + methodsPad, my);

        ctx.font = `700 17px ${FONT_MONO}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(`${formatUsd(mUsd)}`, padX + contentW - methodsPad - 170, my);
        ctx.font = `500 15px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.inkSecondary;
        ctx.fillText(formatBs(mBs), padX + contentW - methodsPad, my + 1);
        ctx.textAlign = 'left';

        fillRoundedRect(ctx, padX + methodsPad, my + 28, barW, 10, 5, COLORS.track);
        if (mUsd > 0) {
          fillRoundedRect(
            ctx,
            padX + methodsPad,
            my + 28,
            Math.max(10, Math.round(barW * ratio)),
            10,
            5,
            m?.id === 'pago_movil' ? COLORS.success : COLORS.accent,
          );
        }
      }
      my += methodRowH;
    }
  }
  y += methodsCardH + 28;

  // Section 3: Pago Movil por cuenta (Mama / Papa / otras)
  if (draw) {
    ctx.font = `800 15px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText('3. PAGO MOVIL POR CUENTA RECEPTORA', padX, y);
  }
  y += 28;

  const pmPad = 22;
  const pmRowH = 62;
  const pmCount = Math.max(1, pmAccounts.length);
  const pmCardH = pmPad * 2 + pmCount * pmRowH - (pmAccounts.length > 0 ? 10 : 0);

  if (draw) {
    fillRoundedRect(ctx, padX, y, contentW, pmCardH, 16, COLORS.white);
    strokeRoundedRect(ctx, padX, y, contentW, pmCardH, 16, COLORS.borderStrong, 1.5);
  }

  let py = y + pmPad;
  if (pmAccounts.length === 0) {
    if (draw) {
      ctx.font = `500 16px ${FONT_SANS}`;
      ctx.fillStyle = COLORS.inkMuted;
      ctx.fillText('Sin movimientos de Pago Movil en este periodo.', padX + pmPad, py + 14);
    }
  } else {
    for (let i = 0; i < pmAccounts.length; i += 1) {
      const acc = pmAccounts[i] || {};
      const accUsd = round2(num(acc.usd, 0));
      const accBs = round2(num(acc.bs, 0));
      const accOps = num(acc.count, 0);
      const subtitleParts = [
        acc.bank,
        acc.phone ? `Tel ${acc.phone}` : '',
        acc.cedula ? `CI ${acc.cedula}` : '',
      ].filter(Boolean);
      const subtitle = subtitleParts.length
        ? `${subtitleParts.join(' | ')} - ${accOps} ops`
        : `${accOps} ops`;

      if (draw) {
        fillRoundedRect(ctx, padX + pmPad, py + 4, 6, 38, 3, COLORS.success);
        ctx.font = `700 18px ${FONT_SANS}`;
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(String(acc.label || 'Cuenta'), padX + pmPad + 18, py + 2);

        ctx.font = `500 14px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.inkMuted;
        ctx.fillText(subtitle, padX + pmPad + 18, py + 26);

        ctx.textAlign = 'right';
        ctx.font = `800 19px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.ink;
        ctx.fillText(formatUsd(accUsd), padX + contentW - pmPad, py + 2);

        ctx.font = `600 14px ${FONT_MONO}`;
        ctx.fillStyle = COLORS.inkSecondary;
        ctx.fillText(formatBs(accBs), padX + contentW - pmPad, py + 27);
        ctx.textAlign = 'left';

        if (i < pmAccounts.length - 1) {
          drawHairline(ctx, padX + pmPad, padX + contentW - pmPad, py + 52, COLORS.border, true);
        }
      }
      py += pmRowH;
    }
  }
  y += pmCardH + 28;

  // Section 4: Tasas BCV vs Paralelo
  if (draw) {
    ctx.font = `800 15px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText('4. COMPARATIVA DE TASAS (BCV VS PARALELO)', padX, y);
  }
  y += 28;

  const rateCardH = 166;
  const ratePad = 24;
  if (draw) {
    fillRoundedRect(ctx, padX, y, contentW, rateCardH, 16, COLORS.white);
    strokeRoundedRect(ctx, padX, y, contentW, rateCardH, 16, COLORS.borderStrong, 1.5);

    const barW = contentW - ratePad * 2;
    const totalRateOps = num(bcv.count, 0) + num(par.count, 0);
    fillRoundedRect(ctx, padX + ratePad, y + ratePad, barW, 14, 7, COLORS.track);
    if (totalRateOps > 0) {
      const bcvBarW = Math.round((barW * Math.max(0, Math.min(100, bcvPct))) / 100);
      if (bcvBarW > 0) {
        fillRoundedRect(ctx, padX + ratePad, y + ratePad, bcvBarW, 14, 7, COLORS.success);
      }
      if (paraleloPct > 0) {
        const parBarX = padX + ratePad + bcvBarW;
        const parBarW = Math.max(8, barW - bcvBarW);
        fillRoundedRect(ctx, parBarX, y + ratePad, parBarW, 14, 7, COLORS.accent);
      }
    }

    const colY = y + ratePad + 30;
    const colW = (contentW - ratePad * 2 - 24) / 2;

    // BCV column
    ctx.font = `700 17px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.success;
    ctx.fillText(`Tasa BCV (${bcvPct}%)`, padX + ratePad, colY);
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(`${formatUsd(num(bcv.usd, 0))}`, padX + ratePad, colY + 26);
    ctx.font = `500 14px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText(`${num(bcv.count, 0)} ops | ${formatBs(num(bcv.bs, 0))}`, padX + ratePad, colY + 52);

    // Paralelo column
    const rightColX = padX + ratePad + colW + 24;
    ctx.font = `700 17px ${FONT_SANS}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(`Tasa Paralelo (${paraleloPct}%)`, rightColX, colY);
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(`${formatUsd(num(par.usd, 0))}`, rightColX, colY + 26);
    ctx.font = `500 14px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText(`${num(par.count, 0)} ops | ${formatBs(num(par.bs, 0))}`, rightColX, colY + 52);

    drawHairline(ctx, padX + ratePad, padX + contentW - ratePad, y + rateCardH - 40, COLORS.border, true);
    ctx.font = `600 14px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.inkSecondary;
    ctx.fillText(
      `Tasa promedio ponderada del periodo: ${formatBs(weightedAvgRate)} / USD`,
      padX + ratePad,
      y + rateCardH - 28,
    );
  }
  y += rateCardH + 28;

  if (draw) {
    ctx.font = `500 13px ${FONT_MONO}`;
    ctx.fillStyle = COLORS.inkMuted;
    ctx.textAlign = 'center';
    ctx.fillText(
      `${cleanBusiness} · Cierre generado en hora de Caracas (${dateStr})`,
      width / 2,
      y,
    );
    ctx.textAlign = 'left';
  }
  y += 42;

  return Math.max(1440, y);
}

/**
 * Renderiza una tarjeta vertical de cierre diario/periodo en PNG (1080px ancho, >= 1440px alto).
 */
export async function renderDailyClosePngBlob({
  businessName = 'Bodeguita Rosita',
  periodLabel = 'Hoy',
  summary = {},
  drawer = {},
  activeRate = 0,
  now = new Date(),
} = {}) {
  const width = 1080;
  const payload = { businessName, periodLabel, summary, drawer, activeRate, now };
  const { canvas, ctx } = createCanvasContext(width, 200);
  const finalHeight = Math.ceil(layoutDailyClose(ctx, payload, { draw: false }));

  canvas.width = width;
  canvas.height = finalHeight;
  const drawCtx = canvas.getContext('2d');
  drawCtx.textBaseline = 'top';
  layoutDailyClose(drawCtx, payload, { draw: true, totalHeight: finalHeight });

  return canvasToPngBlob(canvas);
}

/**
 * Comparte la imagen PNG via Web Share API si esta disponible o descarga el archivo localmente.
 */
export async function shareOrDownloadPng(blob, filename = 'comprobante.png', title = '', text = '') {
  if (!blob) {
    throw new Error('Imagen PNG invalida para compartir o descargar.');
  }

  const rawName = String(filename || 'comprobante.png').trim() || 'comprobante.png';
  const finalName = rawName.toLowerCase().endsWith('.png') ? rawName : `${rawName}.png`;

  if (
    typeof navigator !== 'undefined' &&
    typeof File !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof navigator.share === 'function'
  ) {
    try {
      const file = new File([blob], finalName, { type: blob.type || 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        const shareData = {
          files: [file],
          ...(title ? { title: String(title) } : {}),
          ...(text ? { text: String(text) } : {}),
        };
        await navigator.share(shareData);
        return { method: 'share', cancelled: false };
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { method: 'share', cancelled: true };
      }
      // Continuar al fallback de descarga directa si Web Share falla
    }
  }

  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    throw new Error('La descarga de archivos no esta disponible en este entorno.');
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = finalName;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        /* noop */
      }
    }, 1500);
  }

  return { method: 'download', cancelled: false };
}
