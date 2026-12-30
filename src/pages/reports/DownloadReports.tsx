import { CalendarDays, CalendarRange, Download } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import reportsApi from '../../api/reportsApi';
import DashboardLayout from '../../components/layout/DashboardLayout';
import Button from '../../components/ui/Button';
import PageHeader from '../../components/ui/PageHeader';
import { useToast } from '../../components/ui/Toast';
import { useAuth } from '../../contexts/AuthProvider';
import { useSocietyPeriodBounds } from '../../hooks/useSocietyPeriodBounds';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const CURRENT_YEAR = new Date().getFullYear();
const CURRENT_MONTH = new Date().getMonth() + 1;
// A financial year is named by the year it ends in: April 2026 to March 2027 is 2027.
const CURRENT_FY = CURRENT_MONTH >= 4 ? CURRENT_YEAR + 1 : CURRENT_YEAR;
const MAX_MONTH_VALUE = `${CURRENT_YEAR}-${String(CURRENT_MONTH).padStart(2, '0')}`;

export default function DownloadReportsPage() {
  const { showToast } = useToast();
  const { minMonth, maxMonth, clampMonth } = useSocietyPeriodBounds();

  const [monthValue, setMonthValue] = useState(MAX_MONTH_VALUE);
  const [isMonthlyLoading, setIsMonthlyLoading] = useState(false);

  const [selectedYear, setSelectedYear] = useState(CURRENT_FY);
  const [yearType, setYearType] = useState<'financial' | 'calendar'>('financial');
  const [isYearlyLoading, setIsYearlyLoading] = useState(false);

  const yearOptions = useMemo(() => {
    const latest = yearType === 'financial' ? CURRENT_FY : CURRENT_YEAR;
    const firstMonth = minMonth ?? `${latest - 4}-04`;
    const earliest = Number(firstMonth.slice(0, 4)) + (yearType === 'financial' && firstMonth.slice(5) >= '04' ? 1 : 0);
    return Array.from({ length: Math.min(5, Math.max(1, latest - earliest + 1)) }, (_, i) => latest - i);
  }, [minMonth, yearType]);

  useEffect(() => {
    const safeMonth = clampMonth(monthValue);
    if (safeMonth !== monthValue) {
      setMonthValue(safeMonth);
    }
  }, [monthValue, clampMonth]);

  useEffect(() => {
    if (yearOptions.length > 0 && !yearOptions.includes(selectedYear)) {
      setSelectedYear(yearOptions[0]);
    }
  }, [yearOptions, selectedYear]);

  const { user } = useAuth();
  const societyNameSafe = (user?.societyName || '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 50);

  const handleMonthlyDownload = async () => {
    const [yearStr, monthStr] = monthValue.split('-');
    const yr = parseInt(yearStr, 10);
    const mo = parseInt(monthStr, 10);
    const prefix = societyNameSafe ? `${societyNameSafe}_` : '';
    const monthlyFilename = `${prefix}Monthly_Report_${MONTH_NAMES[mo - 1]}_${yr}.xlsx`;
    setIsMonthlyLoading(true);
    try {
      await reportsApi.downloadMonthlyReport(yr, mo, monthlyFilename);
      showToast('Monthly report download started', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to download monthly report', 'error');
    } finally {
      setIsMonthlyLoading(false);
    }
  };

  const handleYearlyDownload = async () => {
    const prefix = societyNameSafe ? `${societyNameSafe}_` : '';
    const yearlyTypeLabel = yearType === 'financial'
      ? `FY_${selectedYear - 1}-${String(selectedYear).slice(2)}`
      : `CY_${selectedYear}`;
    const yearlyFilename = `${prefix}Yearly_Report_${yearlyTypeLabel}.xlsx`;
    setIsYearlyLoading(true);
    try {
      await reportsApi.downloadYearlyReport(selectedYear, yearType, yearlyFilename);
      showToast('Yearly report download started', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to download yearly report', 'error');
    } finally {
      setIsYearlyLoading(false);
    }
  };

  const yearLabel = (year: number) => (yearType === 'financial' ? `April ${year - 1} to March ${year}` : `January to December ${year}`);

  return (
    <DashboardLayout title="Reports">
      <div className="space-y-6">
        <PageHeader title="Download Excel" description="For the committee, the annual meeting or your auditor" />
        <div className="grid gap-6 md:grid-cols-2">
          <section className="card flex flex-col">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400"><CalendarDays className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <h2 className="text-base font-semibold">One month</h2>
                <p className="mt-0.5 text-[15px]">Payments, expenses, and the balance at the start and end.</p>
              </div>
            </div>
            <div className="mt-4 flex-1">
              <label className="label" htmlFor="month">Month</label>
              <input id="month" type="month" className="input" value={monthValue} min={minMonth} max={maxMonth || MAX_MONTH_VALUE} onChange={(e) => setMonthValue(clampMonth(e.target.value))} />
            </div>
            <Button className="mt-6" onClick={handleMonthlyDownload} isLoading={isMonthlyLoading} disabled={!monthValue}><Download className="h-4 w-4" />Download month</Button>
          </section>
          <section className="card flex flex-col">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400"><CalendarRange className="h-5 w-5" aria-hidden="true" /></span>
              <div>
                <h2 className="text-base font-semibold">Full year</h2>
                <p className="mt-0.5 text-[15px]">Every month side by side, with the year's total.</p>
              </div>
            </div>
            <div className="mt-4 grid flex-1 gap-4">
              <div>
                <label className="label" htmlFor="year-type">Year type</label>
                <select id="year-type" className="input" value={yearType} onChange={(e) => { const type = e.target.value as 'financial' | 'calendar'; setYearType(type); setSelectedYear(type === 'financial' ? CURRENT_FY : CURRENT_YEAR); }}>
                  <option value="financial">Financial year (April to March)</option>
                  <option value="calendar">Calendar year (January to December)</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="year">Year</label>
                <select id="year" className="input" value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))}>
                  {yearOptions.map((year) => <option key={year} value={year}>{yearLabel(year)}</option>)}
                </select>
              </div>
            </div>
            <Button className="mt-6" onClick={handleYearlyDownload} isLoading={isYearlyLoading}><Download className="h-4 w-4" />Download year</Button>
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}
