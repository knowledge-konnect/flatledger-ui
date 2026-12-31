import { ArrowDownLeft, ArrowUpRight, Building2, Clock, Landmark, LayoutDashboard, Settings, Users, Wallet, Wrench } from 'lucide-react';

const menu = [
  { icon: LayoutDashboard, label: 'Dashboard' },
  { icon: Building2, label: 'Flats' },
  { icon: Wrench, label: 'Maintenance' },
  { icon: Wallet, label: 'Expenses' },
  { icon: Users, label: 'Members' },
  { icon: Settings, label: 'Settings' },
];
const totals = [
  { icon: Landmark, label: 'Society balance', value: '₹1,24,500', note: 'At the end of December' },
  { icon: Clock, label: 'Pending dues', value: '₹18,000', note: 'From 4 flats', isDue: true },
  { icon: ArrowDownLeft, label: 'Income this month', value: '₹42,000', note: '5% more than November' },
  { icon: ArrowUpRight, label: 'Expenses this month', value: '₹26,300', note: '8% less than November' },
];
/** Income and expenses of each month, in thousands. */
const months = [['Jul', 38, 24], ['Aug', 41, 30], ['Sep', 36, 22], ['Oct', 44, 35], ['Nov', 40, 29], ['Dec', 42, 26]] as const;
const dues = [['Flat 304', 'Since October 2026', '₹9,000'], ['Flat 102', 'Since December 2026', '₹3,000'], ['Flat 201', 'Since December 2026', '₹3,000'], ['Flat 405', 'Since December 2026', '₹3,000']];
const recent = [['Flat 101', '12 Dec 2026', '+₹3,000', true], ['Watchman salary', '10 Dec 2026', '−₹12,000', false], ['Flat 203', '9 Dec 2026', '+₹3,000', true], ['Water tanker', '8 Dec 2026', '−₹1,800', false]] as const;

/** The product's dashboard drawn small, with sample numbers. */
export default function DashboardPreview() {
  return (
    <div className="flex select-none overflow-hidden rounded-xl border border-slate-200 bg-[#F8FAFC] text-left text-slate-900 shadow-xl" role="img" aria-label="FlatLedger dashboard with sample numbers">
      <aside className="hidden w-44 flex-shrink-0 bg-emerald-950 p-3 sm:block">
        <div className="px-2 pb-4 pt-1 text-sm font-semibold text-white">Green Park Flats</div>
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
          <div className="text-lg font-semibold text-slate-900">Dashboard</div>
          <span className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white">Add payment</span>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {totals.map(({ icon: Icon, label, value, note, isDue }) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between text-xs text-slate-600">{label}<Icon className={`h-3.5 w-3.5 ${isDue ? 'text-red-700' : 'text-emerald-700'}`} /></div>
              <div className={`text-lg font-semibold tabular-nums ${isDue ? 'text-red-700' : 'text-slate-900'}`}>{value}</div>
              <div className="text-xs text-slate-600">{note}</div>
            </div>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
            <div className="text-sm font-semibold text-slate-900">Income and expenses</div>
            <div className="mt-1 flex gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-emerald-700" />Income</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#EA7A2B]" />Expenses</span>
            </div>
            <div className="mt-4 flex min-h-[120px] flex-1 justify-between gap-2">
              {months.map(([name, income, expenses]) => (
                <div key={name} className="flex flex-1 flex-col items-center gap-1.5">
                  <div className="flex w-full flex-1 items-end justify-center gap-0.5 border-b border-slate-200">
                    <span className="w-2.5 rounded-t bg-emerald-700" style={{ height: `${income * 2}%` }} />
                    <span className="w-2.5 rounded-t bg-[#EA7A2B]" style={{ height: `${expenses * 2}%` }} />
                  </div>
                  <span className="text-xs text-slate-600">{name}</span>
                </div>
              ))}
            </div>
          </div>
          <Panel title="Pending dues">{dues.map(([name, note, amount]) => <Row key={name} name={name} note={note} amount={amount} tone="text-red-700" />)}</Panel>
          <Panel title="Recent activity">{recent.map(([name, note, amount, isIn]) => <Row key={name} name={name} note={note} amount={amount} tone={isIn ? 'text-emerald-800' : 'text-slate-900'} />)}</Panel>
        </div>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="hidden rounded-xl border border-slate-200 bg-white sm:block">
      <div className="border-b border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900">{title}</div>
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
