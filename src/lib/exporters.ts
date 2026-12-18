import { monthlyCost, yearlyCost } from './billing';
import type { AppData, Subscription } from './types';

const csvCell = (v: string | number | undefined) => {
  let s = v === undefined ? '' : String(v);
  // Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv(subs: Subscription[], currency: string): string {
  const header = ['name', 'status', 'category', 'cycle', `price_${currency}`, `per_month_${currency}`, `per_year_${currency}`, 'next_charge', 'free_trial', 'notes'];
  const rows = subs.map((s) =>
    [
      s.name,
      s.status,
      s.category,
      s.cycle,
      s.amount.toFixed(2),
      monthlyCost(s).toFixed(2),
      yearlyCost(s).toFixed(2),
      s.nextDate,
      s.trial ? 'yes' : 'no',
      s.notes,
    ]
      .map(csvCell)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

export const toBackupJson = (data: AppData) => JSON.stringify(data, null, 2);
