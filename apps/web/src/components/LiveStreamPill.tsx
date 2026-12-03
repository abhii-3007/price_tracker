import { Radio } from 'lucide-react';
import type { StreamConnectionStatus } from '../hooks/use-price-stream';

interface LiveStreamPillProps {
  status: StreamConnectionStatus;
}

const STREAM_META: Record<StreamConnectionStatus, { label: string; style: string }> = {
  live: {
    label: 'SSE Live',
    style: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
  },
  connecting: {
    label: 'Connecting…',
    style: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
  },
  reconnecting: {
    label: 'Reconnecting…',
    style: 'border-rose-500/30 bg-rose-500/15 text-rose-300',
  },
};

export function LiveStreamPill({ status }: LiveStreamPillProps) {
  const meta = STREAM_META[status];
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${meta.style}`}
    >
      <Radio className="h-3.5 w-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
