export default function ProgressBar({ received, inTransit, goal }) {
  const pctReceived = Math.min(100, (received / goal) * 100);
  const pctTransit = Math.min(100 - pctReceived, (inTransit / goal) * 100);
  const remaining = Math.max(0, goal - received - inTransit);
  const completed = received >= goal;

  return (
    <div>
      <div className="progress" role="progressbar" aria-valuenow={received} aria-valuemax={goal}>
        <div className="seg-received" style={{ width: `${pctReceived}%` }} />
        <div className="seg-transit" style={{ width: `${pctTransit}%` }} />
      </div>
      <div className="progress-legend" style={{ marginTop: 7 }}>
        <span><span className="dot" style={{ background: 'var(--progress-received)' }} />{received} recibidos</span>
        <span><span className="dot" style={{ background: 'var(--progress-transit)' }} />{inTransit} en camino</span>
        <span className="meta">{goal} meta</span>
      </div>
      {completed ? (
        <div className="completed-tag" style={{ marginTop: 6 }}>✓ Meta completada</div>
      ) : (
        <div className="faltan" style={{ marginTop: 6 }}>Faltan <b>{remaining}</b> unidades</div>
      )}
    </div>
  );
}
