import { round2 } from './rates.js';

// Las notas anteriores a los comprobantes no guardaban el saldo tras cada abono.
export function abonoTotals(sale, payment, amountUsd) {
  const payments = Array.isArray(sale.payments) ? sale.payments : [];
  const index = payments.findIndex((p) => p === payment || (payment.id && p.id === payment.id));
  const total = round2(payment.totalAtPaymentUsd ?? sale.totalUsd ?? sale.total);
  let paid = payment.totalPaidAfterUsd;
  if (paid == null && index >= 0) {
    const sum = (list) => list.reduce((n, p) => n + Number(p.amountUsd || 0), 0);
    const initial = Math.max(0, Number(sale.paidUsd || 0) - sum(payments));
    paid = initial + sum(payments.slice(0, index + 1));
  }
  paid = round2(Math.min(total, paid ?? sale.paidUsd ?? amountUsd));
  const pending = payment.balanceAfterUsd ??
    (index < 0 ? sale.balanceDueUsd ?? sale.balanceUsd : null) ?? total - paid;
  return { total, paid, balance: round2(Math.max(0, pending)) };
}
