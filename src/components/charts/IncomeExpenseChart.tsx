import ReactApexChart from 'react-apexcharts';
import { axisLabelStyle, baseChartOptions, baseGrid, currencyK, currencyTooltip } from '../../lib/chartOptions';

export interface MonthTotals {
  label: string;
  income: number;
  expenses: number;
}

/** Income and expenses side by side, one pair of bars for each month. */
export default function IncomeExpenseChart({ months, height = 280 }: { months: MonthTotals[]; height?: number }) {
  return (
    <ReactApexChart
      type="bar"
      height={height}
      series={[
        { name: 'Income', data: months.map((m) => m.income) },
        { name: 'Expenses', data: months.map((m) => m.expenses) },
      ]}
      options={{
        ...baseChartOptions,
        colors: ['#047857', '#EA7A2B'],
        plotOptions: { bar: { borderRadius: 4, borderRadiusApplication: 'end', columnWidth: months.length > 3 ? '50%' : '25%' } },
        stroke: { show: true, width: 2, colors: ['transparent'] },
        xaxis: { categories: months.map((m) => m.label), labels: { style: axisLabelStyle }, axisBorder: { show: false }, axisTicks: { show: false } },
        yaxis: { labels: { style: axisLabelStyle, formatter: currencyK } },
        grid: { ...baseGrid, strokeDashArray: 4 },
        tooltip: { shared: true, intersect: false, y: { formatter: currencyTooltip }, theme: 'light' },
        legend: { position: 'top', horizontalAlign: 'right', fontSize: '13px', labels: { colors: '#64748B' } },
      }}
    />
  );
}
