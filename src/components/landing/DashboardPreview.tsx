import { Building2, IndianRupee, LayoutDashboard, Settings, Users, Wrench } from 'lucide-react';

const menu = [
  { icon: LayoutDashboard, label: 'Dashboard' },
  { icon: Building2, label: 'Flats' },
  { icon: Wrench, label: 'Maintenance' },
  { icon: IndianRupee, label: 'Expenses' },
  { icon: Users, label: 'Members' },
  { icon: Settings, label: 'Settings' },
];
const totals = [
  { label: 'Money left', value: '₹1,24,500' },
  { label: 'Still to collect', value: '₹18,000', owed: true },
  { label: 'Received this month', value: '₹42,000' },
  { label: 'Spent this month', value: '₹26,300' },
];
const owing = [['Flat 304', 'Since October 2026', '₹9,000'], ['Flat 102', 'Since December 2026', '₹3,000'], ['Flat 201', 'Since December 2026', '₹3,000'], ['Flat 405', 'Since December 2026', '₹3,000']];
const recent = [['Flat 101', '12 Dec 2026', '+₹3,000', true], ['Watchman salary', '10 Dec 2026', '−₹12,000', false], ['Flat 203', '9 Dec 2026', '+₹3,000', true], ['Water tanker', '8 Dec 2026', '−₹1,800', false]] as const;

/** The product's dashboard drawn small, with sample numbers. */
export default function DashboardPreview() {
  return (
    <div className="flex select-none overflow-hidden rounded-xl border border-slate-200 bg-[#F8FAFC] text-left text-slate-900 shadow-xl" role="img" aria-label="FlatLedger dashboard with sample numbers">
      <aside className="hidden w-44 flex-shrink-0 bg-emerald-950 p-3 sm:block">
        <p className="px-2 pb-4 pt-1 text-sm font-semibold text-white">Green Park Flats</p>
        <ul className="space-y-1">
          {menu.map(({ icon: Icon, label }, i) => (
            <li key={label} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium ${i === 0 ? 'bg-emerald-800 text-white' : 'text-emerald-100/80'}`}>
              <Icon className="h-3.5 w-3.5" />{label}
            </li>
          ))}
        </ul>
      </aside>
      <div className="min-w-0 flex-1 space-y-4 p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <p className="text-lg font-semibold text-slate-900">Dashboard</p>
          <span className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white">Add payment</span>
        </div>
        <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-4 lg:grid-cols-4">
          {totals.map((t) => (
            <div key={t.label}>
              <p className="text-xs text-slate-600">{t.label}</p>
              <p className={`text-xl font-semibold tabular-nums ${t.owed ? 'text-red-700' : 'text-slate-900'}`}>{t.value}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title="Who has to pay">{owing.map(([name, note, amount]) => <Row key={name} name={name} note={note} amount={amount} tone="text-red-700" />)}</Panel>
          <Panel title="Recent entries">{recent.map(([name, note, amount, isIn]) => <Row key={name} name={name} note={note} amount={amount} tone={isIn ? 'text-emerald-800' : 'text-slate-900'} />)}</Panel>
        </div>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <p className="border-b border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900">{title}</p>
      <ul className="divide-y divide-slate-100">{children}</ul>
    </div>
  );
}

function Row({ name, note, amount, tone }: { name: string; note: string; amount: string; tone: string }) {
  return (
    <li className="flex items-center justify-between px-4 py-2 text-xs">
      <span><span className="block font-medium text-slate-900">{name}</span><span className="text-slate-600">{note}</span></span>
      <span className={`font-semibold tabular-nums ${tone}`}>{amount}</span>
    </li>
  );
}
