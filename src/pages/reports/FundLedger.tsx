import { ArrowDownLeft, ArrowUpRight, BookOpen, Download, Landmark } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import reportsApi, { FundLedgerData, type FundLedgerEntry } from '../../api/reportsApi';
import DashboardLayout from '../../components/layout/DashboardLayout';
import Button from '../../components/ui/Button';
import FilterTabs from '../../components/ui/FilterTabs';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import SearchBox from '../../components/ui/SearchBox';
import Totals from '../../components/ui/Totals';
import { exportCsv } from '../../lib/exportCsv';
import { incomeTypeLabels } from '../../lib/incomeTypes';
import { useSocietyPeriodBounds } from '../../hooks/useSocietyPeriodBounds';
import {
  fmtDate, formatCurrency,
  initialState,
  ReportDates,
  ReportError,
  ReportLoading,
  ReportState,
  startOfMonth,
  today,
} from './_shared';

/** "303 - K Srinivas Rao" for a payment, "Water Charges, GVMC" for an expense. */
function detailsOf({ entry_type, debit, category, reference }: FundLedgerEntry) {
  if (entry_type === 'opening_fund') return 'Opening balance';
  const from = reference?.replace(' - Unknown', '');
  // Without a vendor the server sends the category code there, such as internet_wifi
  const isCode = !!from && /^[a-z_]+$/.test(from) && (from.includes('_') || from === 'others' || !!category?.toLowerCase().includes(from));
  if (debit) return [category, !isCode && from].filter(Boolean).join(', ') || from || 'Expense';
  return [from, category && incomeTypeLabels[category]].filter(Boolean).join(', ');
}

export default function FundLedgerPage() {
  const [startDate, setStartDate] = useState(startOfMonth());
  const [endDate, setEndDate] = useState(today());
  const [show, setShow] = useState<'all' | 'income' | 'expense'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [state, setState] = useState<ReportState<FundLedgerData>>(initialState());
  const { minDate, maxDate, clampDate } = useSocietyPeriodBounds();

  useEffect(() => {
    const nextStart = clampDate(startDate);
    const nextEnd = clampDate(endDate);
    if (nextStart !== startDate) setStartDate(nextStart);
    if (nextEnd !== endDate) setEndDate(nextEnd);
  }, [startDate, endDate, clampDate]);

  const fetchData = useCallback((sd: string, ed: string) => {
    setState({ loading: true, error: null, data: null });
    reportsApi.getFundLedger(sd, ed)
      .then(d => setState({ loading: false, error: null, data: d }))
      .catch(e => setState({ loading: false, error: e?.response?.data?.message || e?.message || 'Failed to load', data: null }));
  }, []);

  const didFetch = useRef(false);
  useEffect(() => {
    if (!didFetch.current) {
      didFetch.current = true;
      fetchData(startOfMonth(), today());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeDates = (from: string, to: string) => {
    setStartDate(from);
    setEndDate(to);
    setPage(0);
    fetchData(from, to);
  };

  const d = state.data;
  const openingBalance = d?.opening_balance ?? 0;
  const totalCollections = d?.total_collections ?? d?.total_credits ?? 0;
  const totalExpenses = d?.total_expenses ?? d?.total_debits ?? 0;
  const totalOpeningFund = d?.total_opening_fund ?? 0;

  const entriesAsc = [...(d?.entries ?? [])].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const query = search.trim().toLowerCase();
  const entriesDesc = [...entriesAsc].reverse()
    .filter((e) => (show === 'all' || (show === 'income' ? e.credit > 0 : e.debit > 0))
      && (!query || `${detailsOf(e)} ${e.notes ?? ''}`.toLowerCase().includes(query)));

  const download = () => exportCsv(
    entriesDesc.map((e) => ({ Date: e.date, Details: detailsOf(e), Note: e.notes, Income: e.credit || '', Expense: e.debit || '', Balance: e.running_balance })),
    ['Date', 'Details', 'Note', 'Income', 'Expense', 'Balance'],
    `cash-book-${startDate}-to-${endDate}.csv`,
  );

  const startIndex = page * pageSize;
  const paginatedEntries = entriesDesc.slice(startIndex, startIndex + pageSize);

  return (
    <DashboardLayout title="Reports">
      <div className="space-y-6">
        <PageHeader
          title="Cash book"
          description="Every rupee in and out, with the balance after each"
          actions={<><Link to="/reports/deleted-entries" className="btn btn-ghost">Deleted entries</Link><Button variant="outline" onClick={download} disabled={entriesDesc.length === 0}><Download className="h-4 w-4" />Download</Button></>}
        />

        <ReportDates start={startDate} end={endDate} min={minDate} max={maxDate} onChange={changeDates} />

        {state.loading && <ReportLoading label="Cash Book" />}
        {state.error && <ReportError message={state.error} onRetry={() => fetchData(startDate, endDate)} />}
        {d && (
          <div className="space-y-6">
            <Totals items={[
              { label: 'Society balance', icon: Landmark, note: 'At the end of these dates', value: formatCurrency(d.closing_balance) },
              { label: 'Opening balance', icon: BookOpen, note: 'At the start', value: formatCurrency(openingBalance + totalOpeningFund) },
              { label: 'Total income', icon: ArrowDownLeft, note: 'Maintenance and other income', value: formatCurrency(totalCollections) },
              { label: 'Total expenses', icon: ArrowUpRight, note: 'Everything spent', value: formatCurrency(totalExpenses) },
            ]} />

            <div className="card overflow-x-auto p-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <FilterTabs
                  label="Show"
                  value={show}
                  onChange={(key) => { setShow(key); setPage(0); }}
                  tabs={[
                    { key: 'all', label: 'All', count: entriesAsc.length },
                    { key: 'income', label: 'Income', count: entriesAsc.filter((e) => e.credit > 0).length },
                    { key: 'expense', label: 'Expenses', count: entriesAsc.filter((e) => e.debit > 0).length },
                  ]}
                />
                <SearchBox placeholder="Search details or note" value={search} onChange={(v) => { setSearch(v); setPage(0); }} />
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th className="text-left">Date</th>
                    <th className="text-left">Details</th>
                    <th className="hidden sm:table-cell text-left">Note</th>
                    <th className="text-right"><span className="sm:hidden">Amount</span><span className="hidden sm:inline">Income</span></th>
                    <th className="hidden text-right sm:table-cell">Expense</th>
                    <th className="text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedEntries.map((e, i) => (
                    <tr key={startIndex + i}>
                      <td className="whitespace-nowrap">{fmtDate(e.date)}</td>
                      <td>{detailsOf(e)}</td>
                      <td className="hidden sm:table-cell max-w-xs truncate">{e.notes || '—'}</td>
                      <td className="text-right tabular-nums text-emerald-800 dark:text-emerald-400">
                        {e.credit ? formatCurrency(e.credit) : ''}
                        {e.debit ? <span className="text-slate-900 dark:text-white sm:hidden">−{formatCurrency(e.debit)}</span> : null}
                      </td>
                      <td className="hidden text-right tabular-nums sm:table-cell">{e.debit ? formatCurrency(e.debit) : ''}</td>
                      <td className="text-right font-semibold tabular-nums">{formatCurrency(e.running_balance)}</td>
                    </tr>
                  ))}
                  {entriesDesc.length === 0 && <tr><td colSpan={6} className="py-10 text-center">No entries found.</td></tr>}
                </tbody>
              </table>
            </div>

            {entriesDesc.length > pageSize && (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={entriesDesc.length}
                onPageChange={setPage}
                onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}
              />
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
