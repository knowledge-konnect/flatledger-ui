import { formatCurrency } from './utils';

export const axisLabelStyle = {
  colors: '#64748B',
  fontSize: '12px',
};

export const baseChartOptions = {
  chart: {
    toolbar: { show: false },
    background: 'transparent',
    fontFamily: 'var(--font-sans)',
    animations: { enabled: true, speed: 400 },
  },
  dataLabels: { enabled: false },
};

export const baseGrid = {
  borderColor: '#E2E8F0',
};

export function currencyK(value: number): string {
  if (Math.abs(value) >= 100000) return `₹${+(value / 100000).toFixed(1)}L`;
  if (Math.abs(value) >= 1000) return `₹${+(value / 1000).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

export function currencyTooltip(value: number): string {
  return formatCurrency(value);
}
