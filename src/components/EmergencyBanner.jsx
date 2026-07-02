export default function EmergencyBanner() {
  const msg = '🔴 EMERGENCIA ACTIVA · Terremoto Venezuela — Centenares de familias necesitan suministros urgentes · ';
  return (
    <div className="emergency-banner" role="alert">
      <div className="ticker">
        <b>● EMERGENCIA ACTIVA</b> &nbsp;·&nbsp; Terremoto Venezuela — Centenares de familias necesitan suministros urgentes
        &nbsp;&nbsp;&nbsp;&nbsp;{msg}{msg}
      </div>
    </div>
  );
}
