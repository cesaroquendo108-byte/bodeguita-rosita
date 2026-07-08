import { useState, useEffect } from 'react';
import { useArocha } from '../context/ArochaContext';

// Envoltorio genérico de sección fusionada: muestra pestañas de nivel superior
// y renderiza la página existente correspondiente. Filtra pestañas por rol
// (los usuarios "regular" solo ven las marcadas con regular: true).
export default function SectionTabs({ tabs, initial }) {
  const { role } = useArocha();
  const visible = tabs.filter((t) => (role === 'regular' ? t.regular : true));
  const firstId = visible[0]?.id;
  const [active, setActive] = useState(initial && visible.some((t) => t.id === initial) ? initial : firstId);

  // Si llega un deep-link (ej. el Dashboard navega a "inventory"), abrir esa pestaña.
  useEffect(() => {
    if (initial && visible.some((t) => t.id === initial)) setActive(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  if (!visible.length) return null;
  const current = visible.find((t) => t.id === active) || visible[0];
  const Comp = current.comp;

  return (
    <>
      {visible.length > 1 && (
        <div className="section-tabs no-print" style={{ display: 'flex', gap: 6, overflowX: 'auto', borderBottom: '1px solid var(--border)', marginBottom: 18, paddingBottom: 2 }}>
          {visible.map((t) => {
            const on = t.id === current.id;
            return (
              <button key={t.id} className="btn-ghost" onClick={() => setActive(t.id)}
                style={{ whiteSpace: 'nowrap', padding: '9px 14px', border: 'none', borderRadius: 0, fontWeight: on ? 700 : 500,
                  color: on ? 'var(--accent-dark)' : 'var(--text-2)', borderBottom: on ? '3px solid var(--accent)' : '3px solid transparent' }}>
                {t.ico} {t.label}
              </button>
            );
          })}
        </div>
      )}
      <Comp />
    </>
  );
}
