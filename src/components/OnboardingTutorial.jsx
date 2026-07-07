import { useState, useEffect } from 'react';
import { useArocha } from '../context/ArochaContext';

export default function OnboardingTutorial() {
  const { user, role } = useArocha();
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (user && (role === 'admin' || role === 'collaborator')) {
      const key = `arocha_onboarding_completed_${user.id || user.email}`;
      const completed = localStorage.getItem(key);
      if (!completed) {
        setVisible(true);
      }
    }
  }, [user, role]);

  if (!visible) return null;

  const STEPS = [
    {
      title: "👋 ¡Bienvenido al Refugio J.J. Arocha!",
      desc: "Este sistema coordina albergues bajo la filosofía de Calma y Dignidad, integrando censo, inventario real, entregas y auditorías con total transparencia.",
      icon: "🏛️",
      bullets: [
        "👥 Roles definidos: Administradores (control total y finanzas) y Colaboradores (registro y entregas).",
        "🔒 Privacidad activa: Los damnificados (usuarios regulares) solo acceden a vistas limitadas y auto-registro."
      ]
    },
    {
      title: "🧑‍🤝‍🧑 Censo y Admisión Dignificada",
      desc: "Registra a los miembros de la comunidad y documenta su historial familiar, médico y geográfico de forma ágil.",
      icon: "📝",
      bullets: [
        "🔍 Consulta CNE: Al escribir la Cédula (C.I.), presiona la lupa para autocompletar el nombre desde el padrón.",
        "🧒 Alertas UASC & FHH: Marca si es un menor separado (UASC) o madre jefa de hogar (FHH) para priorizar asistencia."
      ]
    },
    {
      title: "📦 Gestión de Recursos y Almacén",
      desc: "Administra el stock físico disponible en el refugio y previene desabastecimientos.",
      icon: "📦",
      bullets: [
        "🧼 Calculadora de Higiene: Analiza automáticamente la demanda de aseo por persona y detecta déficits.",
        "🔑 Préstamos de Equipos: Registra salidas de herramientas y controla su devolución con un clic."
      ]
    },
    {
      title: "🤝 Control de Entregas Diario",
      desc: "Registra la entrega física de insumos y kits a cada damnificado de forma auditable.",
      icon: "🛒",
      bullets: [
        "Beneficiarios: Selecciona la persona a la izquierda para verificar su identidad y requerimientos.",
        "Carrito Activo: Agrega insumos y usa el stepper (+ / -) sin superar el stock físico disponible en tiempo real."
      ]
    },
    {
      title: "🏷️ Fiscalización (Códigos QR y Seriales)",
      desc: "Cada activo o bien durable donado (neveras, ventiladores, camillas) cuenta con un rotulado de seguridad.",
      icon: "🎫",
      bullets: [
        "Etiqueta QR: Genera y descarga etiquetas de control patrimonial listas para imprimir.",
        "Número de Serial: Registra el serial original de fábrica desde inventario para completar la trazabilidad."
      ]
    },
    {
      title: "🧹 Guardias y Brigadas Comunitarias",
      desc: "Promueve la autogestión asignando brigadas de mantenimiento (Cocina, Limpieza, Seguridad).",
      icon: "🧹",
      bullets: [
        "⭐ Sugerencias: El sistema prioriza a personas calificadas según sus oficios declarados.",
        "⚠️ Restricciones: Advierte si asignas a adultos mayores o perfiles con impedimentos de salud."
      ]
    }
  ];

  const handleNext = () => {
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      handleClose();
    }
  };

  const handlePrev = () => {
    if (step > 0) {
      setStep(step - 1);
    }
  };

  const handleClose = () => {
    if (user) {
      const key = `arocha_onboarding_completed_${user.id || user.email}`;
      localStorage.setItem(key, 'true');
    }
    setVisible(false);
  };

  const current = STEPS[step];
  const pct = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="onboard-overlay">
      <style>{`
        .onboard-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(15, 12, 12, 0.45);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          padding: 20px;
        }
        .onboard-card {
          background: #FFFFFF;
          border-radius: 24px;
          box-shadow: 0 20px 45px rgba(0, 0, 0, 0.15);
          width: 100%;
          max-width: 520px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          border: 1px solid rgba(255, 255, 255, 0.7);
          animation: onboard-slideup 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes onboard-slideup {
          from { transform: translateY(30px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .onboard-progress {
          height: 6px;
          background: var(--border);
          width: 100%;
          position: relative;
        }
        .onboard-bar {
          height: 100%;
          background: var(--accent);
          transition: width 0.3s ease;
        }
        .onboard-body {
          padding: 32px 32px 24px;
          text-align: center;
        }
        .onboard-icon-wrap {
          font-size: 3.5rem;
          margin-bottom: 16px;
          display: inline-block;
          line-height: 1;
        }
        .onboard-title {
          font-size: 1.4rem;
          font-weight: 800;
          color: var(--text-1);
          margin: 0 0 12px;
          font-family: 'Figtree', sans-serif;
        }
        .onboard-desc {
          font-size: 0.95rem;
          color: var(--text-2);
          line-height: 1.5;
          margin: 0 0 24px;
        }
        .onboard-bullets {
          text-align: left;
          background: var(--bg);
          border-radius: 16px;
          padding: 16px 20px;
          margin-bottom: 8px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          border: 1px solid var(--border-strong);
        }
        .onboard-bullet {
          display: flex;
          gap: 10px;
          font-size: 0.88rem;
          color: var(--text-1);
          line-height: 1.4;
        }
        .onboard-bullet span {
          color: var(--accent);
          font-weight: bold;
        }
        .onboard-footer {
          padding: 0 32px 32px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .onboard-dots {
          display: flex;
          gap: 6px;
        }
        .onboard-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--border-strong);
          transition: all 0.2s;
        }
        .onboard-dot.active {
          background: var(--accent);
          transform: scale(1.2);
          width: 14px;
          border-radius: 4px;
        }
        .onboard-actions {
          display: flex;
          gap: 8px;
        }
      `}</style>

      <div className="onboard-card">
        <div className="onboard-progress">
          <div className="onboard-bar" style={{ width: `${pct}%` }} />
        </div>

        <div className="onboard-body">
          <span className="onboard-icon-wrap">{current.icon}</span>
          <h2 className="onboard-title">{current.title}</h2>
          <p className="onboard-desc">{current.desc}</p>

          <div className="onboard-bullets">
            {current.bullets.map((b, i) => (
              <div className="onboard-bullet" key={i}>
                <span>•</span>
                <div>{b}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="onboard-footer">
          <div className="onboard-dots">
            {STEPS.map((_, i) => (
              <div className={`onboard-dot ${i === step ? 'active' : ''}`} key={i} />
            ))}
          </div>

          <div className="onboard-actions">
            {step > 0 ? (
              <button className="btn-ghost btn-sm" onClick={handlePrev}>Atrás</button>
            ) : (
              <button className="btn-ghost btn-sm" onClick={handleClose}>Omitir</button>
            )}
            <button className="btn-primary btn-sm" onClick={handleNext}>
              {step === STEPS.length - 1 ? 'Empezar' : 'Siguiente'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
