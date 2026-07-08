import SectionTabs from '../components/SectionTabs';
import Habitability from './Habitability';
import LogBook from './LogBook';
import Shifts from './Shifts';

const TABS = [
  { id: 'habitability', label: 'Colegio', ico: '🏫', comp: Habitability },
  { id: 'logbook', label: 'Novedades', ico: '📓', comp: LogBook },
  { id: 'shifts', label: 'Guardias', ico: '🗓️', comp: Shifts, regular: true },
];

export default function Operacion({ initial }) {
  return <SectionTabs tabs={TABS} initial={initial} />;
}
