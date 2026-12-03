import type { ProductDto } from '../services/api-client';

interface StatusBadgeProps {
  status: ProductDto['lastStatus'];
  reason: string | null;
}

const STATUS_STYLES: Record<ProductDto['lastStatus'], { label: string; classes: string }> = {
  live: {
    label: 'Verified Live',
    classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  pending: {
    label: 'Pending Check',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  rate_limited: {
    label: 'Rate Limited',
    classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  blocked: {
    label: 'Blocked by Source',
    classes: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  unavailable: {
    label: 'Unavailable',
    classes: 'bg-slate-700/60 text-slate-300 border-slate-600',
  },
  error: {
    label: 'Extraction Error',
    classes: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

export function StatusBadge({ status, reason }: StatusBadgeProps) {
  const meta = STATUS_STYLES[status];
  return (
    <span
      title={reason ?? meta.label}
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.classes}`}
    >
      {meta.label}
    </span>
  );
}
