import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Trash2, X } from 'lucide-react';
import { PriceHistoryChart } from '../components/PriceHistoryChart';
import { StatusBadge } from '../components/StatusBadge';
import {
  fetchAlerts,
  fetchProductHistory,
  type HistoryRange,
  type ProductDto,
  type SnapshotDto,
} from '../services/api-client';
import { formatDateTime, formatInrFromPaise } from '../utils/format';

interface ProductDetailDrawerProps {
  product: ProductDto;
  onClose: () => void;
  onRefresh: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const RANGES: HistoryRange[] = ['24h', '7d', '30d', 'all'];

export function ProductDetailDrawer({
  product,
  onClose,
  onRefresh,
  onDelete,
}: ProductDetailDrawerProps) {
  const [range, setRange] = useState<HistoryRange>('7d');
  const [snapshots, setSnapshots] = useState<SnapshotDto[]>([]);
  const [targetPricePaise, setTargetPricePaise] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([fetchProductHistory(product.id, range), fetchAlerts(product.id)])
      .then(([history, alerts]) => {
        if (cancelled) return;
        setSnapshots(history.snapshots);
        const firstTarget = alerts.find(
          (a) => a.isActive && a.ruleType === 'below_price' && a.targetPricePaise !== null,
        );
        setTargetPricePaise(firstTarget?.targetPricePaise ?? null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load history');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [product.id, range]);

  const stats = useMemo(() => {
    const livePrices = snapshots
      .filter(
        (s): s is SnapshotDto & { pricePaise: number } =>
          s.status === 'live' && s.pricePaise !== null,
      )
      .map((s) => s.pricePaise);
    if (livePrices.length === 0) {
      return { min: null, max: null, avg: null };
    }
    const min = Math.min(...livePrices);
    const max = Math.max(...livePrices);
    const avg = Math.round(livePrices.reduce((sum, p) => sum + p, 0) / livePrices.length);
    return { min, max, avg };
  }, [snapshots]);

  const handleRefresh = async () => {
    setActionBusy(true);
    setError(null);
    try {
      await onRefresh(product.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to queue refresh');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async () => {
    setActionBusy(true);
    setError(null);
    try {
      await onDelete(product.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove product');
      setActionBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-product-title"
    >
      <div className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                {product.marketplace === 'amazon_in' ? 'Amazon India' : 'Flipkart'} ·{' '}
                {product.externalId}
              </span>
              <StatusBadge status={product.lastStatus} reason={product.lastStatusReason} />
            </div>
            <h2 id="drawer-product-title" className="text-lg font-semibold text-white">
              {product.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product telemetry drawer"
            className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => {
                void handleRefresh();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Queue Check
            </button>
            <a
              href={product.canonicalUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open Listing
            </a>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => {
                void handleDelete();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Remove
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1">
            {RANGES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setRange(item)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  range === item
                    ? 'bg-slate-800 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200"
          >
            {error}
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <p className="text-xs text-slate-400">Current</p>
            <p className="tabular-nums mt-1 text-base font-bold text-cyan-300">
              {formatInrFromPaise(product.currentPricePaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <p className="text-xs text-slate-400">Lowest</p>
            <p className="tabular-nums mt-1 text-base font-bold text-emerald-300">
              {formatInrFromPaise(stats.min)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <p className="text-xs text-slate-400">Highest</p>
            <p className="tabular-nums mt-1 text-base font-bold text-slate-200">
              {formatInrFromPaise(stats.max)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <p className="text-xs text-slate-400">Average</p>
            <p className="tabular-nums mt-1 text-base font-bold text-slate-200">
              {formatInrFromPaise(stats.avg)}
            </p>
          </div>
        </div>

        <div className="mt-5">
          {loading ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-slate-800 text-sm text-slate-400">
              Loading price telemetry…
            </div>
          ) : (
            <PriceHistoryChart snapshots={snapshots} targetPricePaise={targetPricePaise} />
          )}
        </div>

        <div className="mt-6">
          <h3 className="text-sm font-semibold text-slate-200">Extraction Audit Log</h3>
          {snapshots.length === 0 ? (
            <p className="mt-2 text-xs text-slate-400">No snapshots recorded yet.</p>
          ) : (
            <div className="mt-2 overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 bg-slate-950 text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Captured</th>
                    <th className="px-3 py-2 font-medium">Price</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {[...snapshots]
                    .reverse()
                    .slice(0, 15)
                    .map((snap) => (
                      <tr key={snap.id} className="bg-slate-900/50">
                        <td className="px-3 py-2 text-slate-300">
                          {formatDateTime(snap.capturedAt)}
                        </td>
                        <td className="tabular-nums px-3 py-2 font-medium text-cyan-300">
                          {formatInrFromPaise(snap.pricePaise)}
                        </td>
                        <td className="px-3 py-2 uppercase text-slate-300">{snap.status}</td>
                        <td className="px-3 py-2 uppercase text-slate-400">
                          {snap.extractionMethod}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
