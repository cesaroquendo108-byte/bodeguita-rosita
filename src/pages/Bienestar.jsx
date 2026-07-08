import SectionTabs from '../components/SectionTabs';
import PsychologicalAssistance from './PsychologicalAssistance';
import Activities from './Activities';
import Complaints from './Complaints';

const TABS = [
  { id: 'psicologia', label: 'Apoyo Emocional', ico: '🧠', comp: PsychologicalAssistance },
  { id: 'activities', label: 'Recreación', ico: '🎨', comp: Activities },
  { id: 'complaints', label: 'Buzón', ico: '📬', comp: Complaints, regular: true },
];

export default function Bienestar({ initial }) {
  return <SectionTabs tabs={TABS} initial={initial} />;
}
