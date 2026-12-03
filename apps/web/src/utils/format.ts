export function formatInrFromPaise(paise: number | null): string {
  if (paise === null || !Number.isSafeInteger(paise) || paise < 0) {
    return '—';
  }
  const whole = Math.floor(paise / 100);
  const fraction = paise % 100;
  const formattedWhole = new Intl.NumberFormat('en-IN').format(whole);
  return `₹${formattedWhole}.${String(fraction).padStart(2, '0')}`;
}

export function formatCompactInrFromPaise(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `₹${new Intl.NumberFormat('en-IN').format(rupees)}`;
}

export function parseRupeesInputToPaise(raw: string): number {
  const cleaned = raw.replaceAll(',', '').replaceAll('₹', '').trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) {
    throw new Error('Enter a valid INR amount (e.g. 1499 or 1499.50)');
  }
  const whole = Number.parseInt(match[1] ?? '0', 10);
  const frac = Number.parseInt((match[2] ?? '').padEnd(2, '0') || '0', 10);
  return whole * 100 + frac;
}

export function formatBpsPercent(bps: number | null): string {
  if (bps === null) return '—';
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return `${String(whole)}.${String(frac).padStart(2, '0')}%`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
