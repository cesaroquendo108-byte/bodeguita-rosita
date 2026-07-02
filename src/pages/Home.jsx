import { useApp } from '../context/AppContext';
import VenezuelaMap from '../components/VenezuelaMap';

const STEPS = [
  { n: 1, icon: '🔎', title: 'Elige una necesidad', text: 'Explora lo que refugios, hospitales y comunidades necesitan ahora mismo, filtrado por zona y urgencia.' },
  { n: 2, icon: '🤝', title: 'Comprométete', text: 'Indica qué llevas y cuánto. Tu aporte queda marcado «en camino» para que nadie duplique esfuerzos.' },
  { n: 3, icon: '📦', title: 'Ve y entrega', text: 'Lleva los insumos al punto indicado. El centro confirma la recepción y la meta avanza en tiempo real.' },
];

export default function Home() {
  const { stats, navigate } = useApp();

  const STATS = [
    { num: stats.activeNeeds, lbl: 'Necesidades activas' },
    { num: stats.orgs, lbl: 'Organizaciones registradas' },
    { num: stats.inTransit, lbl: 'Insumos en camino' },
    { num: stats.delivered, lbl: 'Insumos entregados' },
  ];

  return (
    <>
      <section className="container hero">
        <div>
          <span className="hero-badge">● Emergencia · Terremoto en Venezuela</span>
          <h1>Coordina ayuda.<br /><span className="gold">Salva vidas.</span></h1>
          <p>
            Centros de acopio, refugios y ONGs publican sus necesidades en tiempo real.
            Encuentra dónde llevar tus donaciones y haz que lleguen a quienes más las necesitan.
          </p>
          <button className="btn-hero" onClick={() => navigate('needs')}>¿Con qué ayudar? →</button>
        </div>
        <VenezuelaMap />
      </section>

      <section className="container">
        <div className="stats-grid">
          {STATS.map((s) => (
            <div className="stat-card" key={s.lbl}>
              <div className="num">{s.num}</div>
              <div className="lbl">{s.lbl}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="container how">
        <h2 className="section-title">¿Cómo funciona?</h2>
        <p className="section-sub">Tres pasos para que tu ayuda llegue a donde hace falta.</p>
        <div className="how-grid">
          {STEPS.map((s) => (
            <div className="how-card" key={s.n}>
              <div className="step">{s.icon}</div>
              <h3><span className="n">{s.n}.</span> {s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
