import SectionTabs from '../components/SectionTabs';
import Inventory from './Inventory';
import Requirements from './Requirements';
import Deliveries from './Deliveries';
import Fiscalizacion from './Fiscalizacion';

const TABS = [
  { id: 'inventory', label: 'Disponibles', ico: '📦', comp: Inventory, regular: true },
  { id: 'requirements', label: 'Necesidades', ico: '📋', comp: Requirements, regular: true },
  { id: 'deliveries', label: 'Entregas', ico: '🎁', comp: Deliveries },
  { id: 'fiscalizacion', label: 'Bienes del Estado', ico: '🏛️', comp: Fiscalizacion },
];

export default function Recursos({ initial }) {
  return <SectionTabs tabs={TABS} initial={initial} />;
}
