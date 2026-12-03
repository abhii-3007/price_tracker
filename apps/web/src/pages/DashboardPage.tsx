import { useCallback, useMemo, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { StatusBadge } from '../components/StatusBadge';
import { AlertsPanel } from '../features/AlertsPanel';
import { ProductDetailDrawer } from '../features/ProductDetailDrawer';
import { ProductForm } from '../features/ProductForm';
import { usePriceStream } from '../hooks/use-price-stream';
import { useProducts } from '../hooks/use-products';
import { AppLayout, type ActiveTab } from '../layouts/AppLayout';
import type { ProductDto } from '../services/api-client';
import { formatDateTime, formatInrFromPaise } from '../utils/format';

export function DashboardPage() {
  const { items, isLoading, error, reload, addProduct, triggerRefresh, removeProduct } =
    useProducts();
  const prefersReducedMotion = useReducedMotion();

  const [activeTab, setActiveTab] = useState<ActiveTab>('watchlist');
  const [marketplaceFilter, setMarketplaceFilter] = useState<'all' | 'amazon_in' | 'flipkart'>(
    'all',
  );
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [alertsRefreshSignal, setAlertsRefreshSignal] = useState(0);

  const handlePriceUpdate = useCallback(() => {
    void reload();
  }, [reload]);

  const handleAlertTriggered = useCallback(() => {
    setAlertsRefreshSignal((n) => n + 1);
  }, []);

  const { status: streamStatus, lastNotice } = usePriceStream(
    handlePriceUpdate,
    handleAlertTriggered,
  );

  const filteredItems = useMemo(() => {
    if (marketplaceFilter === 'all') return items;
    return items.filter((item) => item.marketplace === marketplaceFilter);
  }, [items, marketplaceFilter]);

  const selectedProduct: ProductDto | null = useMemo(
    () => items.find((item) => item.id === selectedProductId) ?? null,
    [items, selectedProductId],
  );

  const stats = useMemo(() => {
    const liveCount = items.filter((i) => i.lastStatus === 'live').length;
    const attentionCount = items.filter(
      (i) =>
        i.lastStatus === 'blocked' || i.lastStatus === 'rate_limited' || i.lastStatus === 'error',
    ).length;
    return { total: items.length, liveCount, attentionCount };
  }, [items]);

  return (
    <AppLayout activeTab={activeTab} onTabChange={setActiveTab} streamStatus={streamStatus}>
      <div className="space-y-6">
        {lastNotice ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-200"
          >
            {lastNotice.type === 'alert.triggered' ? 'Alert triggered for ' : 'Live update for '}
            <span className="font-semibold">{lastNotice.title}</span> ·{' '}
            {formatDateTime(lastNotice.receivedAt)}
          </div>
        ) : null}

        {activeTab === 'watchlist' ? (
          <>
            <section
              aria-label="Telemetry summary"
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <p className="text-xs text-slate-400">Tracked Products</p>
                <p className="tabular-nums mt-1 text-2xl font-bold text-white">{stats.total}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <p className="text-xs text-slate-400">Verified Live</p>
                <p className="tabular-nums mt-1 text-2xl font-bold text-emerald-300">
                  {stats.liveCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <p className="text-xs text-slate-400">Blocked / Rate-Limited / Error</p>
                <p className="tabular-nums mt-1 text-2xl font-bold text-rose-300">
                  {stats.attentionCount}
                </p>
              </div>
            </section>

            <ProductForm onSubmit={addProduct} />

            <section aria-labelledby="watchlist-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="watchlist-heading" className="text-base font-semibold text-slate-100">
                  Tracked Watchlist
                </h2>
                <div className="flex items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-1">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'amazon_in', label: 'Amazon.in' },
                        { id: 'flipkart', label: 'Flipkart' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMarketplaceFilter(opt.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                          marketplaceFilter === opt.id
                            ? 'bg-slate-800 text-cyan-300'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void reload();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Refresh
                  </button>
                </div>
              </div>

              {error ? (
                <div
                  role="status"
                  className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200"
                >
                  {error}
                </div>
              ) : null}

              {isLoading ? (
                <p className="text-sm text-slate-400">Loading tracked products…</p>
              ) : filteredItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
                  No products match this view yet. Add an Amazon India or Flipkart URL above to
                  start tracking.
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredItems.map((product) => (
                    <motion.article
                      key={product.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                            {product.marketplace === 'amazon_in' ? 'Amazon India' : 'Flipkart'}
                          </span>
                          <StatusBadge
                            status={product.lastStatus}
                            reason={product.lastStatusReason}
                          />
                        </div>
                        <h3 className="line-clamp-2 text-sm font-semibold text-white">
                          {product.title}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Last check: {formatDateTime(product.lastCheckedAt)}
                        </p>
                      </div>

                      <div className="mt-4 space-y-3 border-t border-slate-800 pt-3">
                        <div className="flex items-baseline justify-between">
                          <div>
                            <span className="tabular-nums text-xl font-bold text-cyan-300">
                              {formatInrFromPaise(product.currentPricePaise)}
                            </span>
                            {product.mrpPaise !== null &&
                            product.currentPricePaise !== null &&
                            product.mrpPaise > product.currentPricePaise ? (
                              <span className="tabular-nums ml-2 text-xs text-slate-500 line-through">
                                {formatInrFromPaise(product.mrpPaise)}
                              </span>
                            ) : null}
                          </div>
                          <a
                            href={product.canonicalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-slate-400 underline hover:text-slate-200"
                          >
                            Listing
                          </a>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedProductId(product.id)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                          >
                            <BarChart3 className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                            Telemetry &amp; History
                          </button>
                          <button
                            type="button"
                            aria-label={`Queue price check for ${product.title}`}
                            onClick={() => {
                              void triggerRefresh(product.id);
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-950 p-1.5 text-slate-300 hover:bg-slate-800"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          <AlertsPanel products={items} refreshSignal={alertsRefreshSignal} />
        )}
      </div>

      {selectedProduct ? (
        <ProductDetailDrawer
          product={selectedProduct}
          onClose={() => setSelectedProductId(null)}
          onRefresh={triggerRefresh}
          onDelete={removeProduct}
        />
      ) : null}
    </AppLayout>
  );
}
