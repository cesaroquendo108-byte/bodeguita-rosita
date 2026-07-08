import SectionTabs from '../components/SectionTabs';
import Wallet from './Wallet';
import AuditReport from './AuditReport';

const TABS = [
  { id: 'wallet', label: 'Billetera y Tesorería', ico: '💰', comp: Wallet },
  { id: 'audit', label: 'Auditoría', ico: '🧾', comp: AuditReport },
];

export default function Finanzas({ initial }) {
  return <SectionTabs tabs={TABS} initial={initial} />;
}
