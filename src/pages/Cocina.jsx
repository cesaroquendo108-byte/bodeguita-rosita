import SectionTabs from '../components/SectionTabs';
import Recetas from './Recetas';
import Planner from './Planner';
import Requisitions from './Requisitions';

const TABS = [
  { id: 'recetas', label: 'Recetas y Menú', ico: '🍲', comp: Recetas },
  { id: 'planner', label: 'Planificador Semanal', ico: '🍽️', comp: Planner },
  { id: 'requisitions', label: 'Despachos', ico: '🚚', comp: Requisitions, regular: true },
];

export default function Cocina({ initial }) {
  return <SectionTabs tabs={TABS} initial={initial} />;
}
