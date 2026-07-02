import { useArocha } from '../context/ArochaContext';
import { exportToCSV } from '../utils/csv';

export default function AuditReport() {
  const { org, wallet, treasury, transactions, movements, demographics, inventory, medsLog, kits, people, rates } = useArocha();
  const fmt = (n) => Number(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const now = new Date().toLocaleString('es-VE');
  const expenses = transactions.filter((t) => t.type === 'Egreso');
  const dosesGiven = Object.keys(medsLog).length;
  const consumed = movements.filter((m) => m.type === 'Salida');
  const personName = (id) => (people.find((p) => p.id === id) || { name: '(desconocido)' }).name;

  const exportMovements = () => exportToCSV(movements, [
    { key: 'date', label: 'Fecha' }, { key: 'itemName', label: 'Insumo' },
    { key: 'type', label: 'Movimiento' }, { key: 'qty', label: 'Cantidad' },
    { key: 'concept', label: 'Concepto' }, { key: 'by', label: 'Registrado por' },
  ], 'auditoria-movimientos-almacen');
  const exportKits = () => exportToCSV(kits.map((k) => ({ ...k, person: personName(k.personId), ci: (people.find((p) => p.id === k.personId) || {}).ci || '' })), [
    { key: 'date', label: 'Fecha' }, { key: 'person', label: 'Damnificado' },
    { key: 'ci', label: 'Cédula' }, { key: 'description', label: 'Kit / Donación entregada' },
    { key: 'by', label: 'Entregado por' },
  ], 'auditoria-kits-entregados');

  return (
    <div className="audit-report">
      <div className="page-head no-print">
        <div>
          <h1 className="page-title">🧾 Reporte Consolidado de Auditoría</h1>
          <p className="page-sub">Rendición de cuentas para entes gubernamentales, ONGs y donantes.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn-ghost" onClick={exportMovements}>📥 CSV movimientos</button>
          <button className="btn-ghost" onClick={exportKits}>📥 CSV kits</button>
          <button className="btn-primary" onClick={() => window.print()}>🖨️ Imprimir / PDF</button>
        </div>
      </div>

      <div className="print-sheet">
        <header className="print-head">
          <h1>{org.name}</h1>
          <p>{org.location} · {org.verified ? 'Centro verificado' : ''}</p>
          <p>Reporte de situación y rendición de cuentas — generado el {now}</p>
          {rates?.rate && <p>Tasa de referencia BCV: Bs. {fmt(rates.rate)} por USD ({rates.date})</p>}
        </header>

        <section>
          <h2>1. Resumen financiero (billetera)</h2>
          <table className="data print-table">
            <tbody>
              <tr><td>Capital recibido (ingresos)</td><td>${fmt(wallet.income.usd)} USD · Bs. {fmt(wallet.income.bs)}</td></tr>
              <tr><td>Gastos ejecutados</td><td>${fmt(wallet.expense.usd)} USD · Bs. {fmt(wallet.expense.bs)}</td></tr>
              <tr><td><b>Balance de caja</b></td><td><b>${fmt(wallet.usd)} USD · Bs. {fmt(wallet.bs)}</b></td></tr>
              <tr><td>Valor del inventario en almacén</td><td>${fmt(treasury.inventoryValue)}</td></tr>
              <tr><td>Déficit para metas de insumos</td><td>${fmt(treasury.deficitCost)}</td></tr>
            </tbody>
          </table>
          <h3>Compras y gastos detallados</h3>
          <table className="data print-table">
            <thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Monto</th></tr></thead>
            <tbody>
              {expenses.length === 0 ? <tr><td colSpan="4">Sin gastos registrados.</td></tr>
                : expenses.map((t) => (
                  <tr key={t.id}><td>{t.date}</td><td>{t.concept}</td><td>{t.category}</td><td>{t.currency === 'USD' ? '$' : 'Bs. '}{fmt(t.amount)}</td></tr>
                ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2>2. Auditoría de insumos consumidos</h2>
          <table className="data print-table">
            <tbody>
              <tr><td>Movimientos de salida del almacén</td><td>{consumed.length} registro(s) · {consumed.reduce((s, m) => s + Number(m.qty), 0)} unidades</td></tr>
              <tr><td>Dosis de medicamentos entregadas</td><td>{dosesGiven}</td></tr>
              <tr><td>Kits familiares entregados</td><td>{kits.length}</td></tr>
            </tbody>
          </table>
          {consumed.length > 0 && (
            <table className="data print-table">
              <thead><tr><th>Fecha</th><th>Insumo</th><th>Cant.</th><th>Concepto</th><th>Responsable</th></tr></thead>
              <tbody>
                {consumed.slice(0, 30).map((m) => (
                  <tr key={m.id}><td>{m.date}</td><td>{m.itemName}</td><td>{m.qty}</td><td>{m.concept}</td><td>{m.by}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section>
          <h2>3. Resumen humano (censo)</h2>
          <table className="data print-table">
            <tbody>
              <tr><td>Damnificados activos</td><td>{demographics.total} ({demographics.presentCount} presentes hoy)</td></tr>
              <tr><td>Por género</td><td>{demographics.female} femenino · {demographics.male} masculino</td></tr>
              <tr><td>Por edad</td><td>{demographics.kids} niños (0-12) · {demographics.teens} adolescentes · {demographics.adults} adultos · {demographics.seniors} adultos mayores</td></tr>
              <tr><td>Condiciones médicas con medicación</td><td>{demographics.medicalAlerts.length}</td></tr>
              <tr><td>Menores desescolarizados</td><td>{demographics.unschooledMinors.length}</td></tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2>4. Inventario actual (resumen)</h2>
          <table className="data print-table">
            <thead><tr><th>Insumo</th><th>Stock</th><th>Meta</th><th>Valor</th></tr></thead>
            <tbody>
              {inventory.map((i) => (
                <tr key={i.id}><td>{i.name}</td><td>{i.stock} {i.unit}</td><td>{i.goal}</td><td>${fmt(Number(i.stock) * Number(i.unitCost || 0))}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="print-signatures">
          <div className="sig">
            <div className="sig-line" />
            <p>Coordinadora del Refugio</p>
          </div>
          <div className="sig">
            <div className="sig-line" />
            <p>Auditor Externo / Inspector</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
