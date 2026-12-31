import { Check, MessageCircle } from 'lucide-react';

/** Small pictures of real app screens, drawn with sample numbers. They are not interactive. */

const frame = 'w-full rounded-xl border border-slate-200 bg-white text-left text-sm text-slate-700 shadow-lg';

const bills = [
  { flat: '101', name: 'Ramesh Babu', status: 'Paid', amount: '—', style: 'bg-green-100 text-emerald-800' },
  { flat: '102', name: 'Lakshmi Devi', status: 'Partly paid', amount: '₹1,500', style: 'bg-amber-100 text-amber-900' },
  { flat: '201', name: 'Suresh Naidu', status: 'Paid', amount: '—', style: 'bg-green-100 text-emerald-800' },
  { flat: '304', name: 'Swathi Reddy', status: 'Unpaid', amount: '₹9,000', style: 'bg-red-100 text-red-800' },
];

export function BillsPicture() {
  return (
    <div className={frame} role="img" aria-label="List of flats showing who has paid this month">
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-slate-200 px-5 py-4">
        <div className="text-base font-semibold text-slate-900">December 2026</div>
        <div className="tabular-nums">₹42,000 of ₹60,000 collected</div>
      </div>
      <div className="h-1.5 bg-slate-200"><div className="h-full w-[70%] bg-emerald-700" /></div>
      <ul className="divide-y divide-slate-200 px-4 sm:px-5">
        {bills.map((b) => (
          <li key={b.flat} className="flex items-center gap-3 py-3 sm:gap-4">
            <span className="w-9 font-semibold text-emerald-800">{b.flat}</span>
            <span className="min-w-0 flex-1 truncate">{b.name}</span>
            <span className={`rounded-md px-2 py-0.5 text-[13px] font-medium ${b.style}`}>{b.status}</span>
            <span className="w-16 text-right font-semibold tabular-nums text-slate-900">{b.amount}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReceiptPicture() {
  return (
    <div className="mx-auto w-full max-w-sm" role="img" aria-label="Payment receipt ready to share on WhatsApp">
      <div className={`${frame} p-6`}>
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-700 text-white"><Check className="h-5 w-5" /></span>
          <div className="font-medium text-slate-900">Payment saved</div>
        </div>
        <div className="mt-5 text-3xl font-semibold tabular-nums text-slate-900">₹3,000</div>
        <div className="mt-1">Flat 201, Suresh Naidu</div>
        <div>9 December 2026, UPI</div>
        <dl className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
          <div className="flex justify-between py-2.5"><dt>December 2026 bill</dt><dd className="tabular-nums">₹3,000</dd></div>
          <div className="flex justify-between py-2.5 font-semibold text-slate-900"><dt>Pending dues</dt><dd className="tabular-nums">₹0</dd></div>
        </dl>
        <div className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-emerald-700 py-3 font-medium text-white"><MessageCircle className="h-4 w-4" />Share on WhatsApp</div>
      </div>
    </div>
  );
}

const spending = [
  { name: 'Security', amount: '₹12,000', width: '100%' },
  { name: 'Cleaning', amount: '₹6,000', width: '50%' },
  { name: 'Electricity', amount: '₹4,300', width: '36%' },
  { name: 'Lift', amount: '₹2,500', width: '21%' },
  { name: 'Water', amount: '₹1,500', width: '13%' },
];

export function ReportPicture() {
  return (
    <div className={`${frame} p-5`} role="img" aria-label="Report showing what the society spent money on">
      <div className="text-base font-semibold text-slate-900">Income and expenses</div>
      <div>December 2026</div>
      <dl className="mt-4 grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 text-center">
        {[['Income', '₹42,000'], ['Expenses', '₹26,300'], ['Savings', '₹15,700']].map(([label, value]) => (
          <div key={label} className="py-3"><dt className="text-[13px]">{label}</dt><dd className="text-base font-semibold tabular-nums text-slate-900 sm:text-lg">{value}</dd></div>
        ))}
      </dl>
      <ul className="mt-5 space-y-3">
        {spending.map((s) => (
          <li key={s.name}>
            <div className="flex justify-between"><span>{s.name}</span><span className="font-semibold tabular-nums text-slate-900">{s.amount}</span></div>
            <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#EA7A2B]" style={{ width: s.width }} /></div>
          </li>
        ))}
      </ul>
    </div>
  );
}
