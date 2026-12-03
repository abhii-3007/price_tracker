import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell, Pause, Play, Send, Trash2 } from 'lucide-react';
import {
  createAlert,
  deleteAlert,
  fetchAlerts,
  fetchDeliveries,
  sendTestNotification,
  toggleAlertActive,
  type AlertDto,
  type DeliveryDto,
  type ProductDto,
} from '../services/api-client';
import {
  formatBpsPercent,
  formatDateTime,
  formatInrFromPaise,
  parseRupeesInputToPaise,
} from '../utils/format';

interface AlertsPanelProps {
  products: ProductDto[];
  refreshSignal: number;
}

export function AlertsPanel({ products, refreshSignal }: AlertsPanelProps) {
  const [alerts, setAlerts] = useState<AlertDto[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [productId, setProductId] = useState('');
  const [ruleType, setRuleType] = useState<AlertDto['ruleType']>('below_price');
  const [targetRupees, setTargetRupees] = useState('');
  const [dropPercent, setDropPercent] = useState('10');
  const [channel, setChannel] = useState<AlertDto['channel']>('telegram');
  const [destination, setDestination] = useState('');
  const [cooldownMinutes, setCooldownMinutes] = useState('60');
  const [creating, setCreating] = useState(false);

  const [testChannel, setTestChannel] = useState<'telegram' | 'email'>('telegram');
  const [testDestination, setTestDestination] = useState('');
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedAlerts, loadedDeliveries] = await Promise.all([
        fetchAlerts(),
        fetchDeliveries(50),
      ]);
      setAlerts(loadedAlerts);
      setDeliveries(loadedDeliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alerts and deliveries');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshSignal]);

  useEffect(() => {
    if (!productId && products[0]) {
      setProductId(products[0].id);
    }
  }, [products, productId]);

  const productTitleById = new Map(products.map((p) => [p.id, p.title]));

  const handleCreateAlert = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const cooldown = Number.parseInt(cooldownMinutes, 10);
      if (!Number.isSafeInteger(cooldown) || cooldown < 5) {
        throw new Error('Cooldown must be at least 5 minutes');
      }

      const payload: Parameters<typeof createAlert>[0] = {
        productId,
        ruleType,
        channel,
        destination,
        cooldownMinutes: cooldown,
      };
      if (ruleType === 'below_price') {
        payload.targetPricePaise = parseRupeesInputToPaise(targetRupees);
      } else if (ruleType === 'percent_drop') {
        const pct = Number.parseFloat(dropPercent);
        if (!Number.isFinite(pct) || pct < 1 || pct > 99) {
          throw new Error('Percentage drop must be between 1% and 99%');
        }
        payload.dropBps = Math.round(pct * 100);
      }

      const created = await createAlert(payload);
      setAlerts((prev) => [created, ...prev]);
      setTargetRupees('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create alert rule');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (alert: AlertDto) => {
    setError(null);
    try {
      const updated = await toggleAlertActive(alert.id, !alert.isActive);
      setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update alert');
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await deleteAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete alert');
    }
  };

  const handleTestNotification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTestStatus(null);
    setError(null);
    setTesting(true);
    try {
      const res = await sendTestNotification({
        channel: testChannel,
        destination: testDestination,
      });
      setTestStatus(
        `Sent via ${res.channel} at ${formatDateTime(res.sentAt)}${
          res.providerMessageId ? ` (ID: ${res.providerMessageId})` : ''
        }`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test notification failed');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={(e) => {
            void handleCreateAlert(e);
          }}
          className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-2"
        >
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">Create Price Alert Rule</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-slate-300">
              Product
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                {products.length === 0 ? (
                  <option value="">Track a product first</option>
                ) : (
                  products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="block text-xs text-slate-300">
              Condition
              <select
                value={ruleType}
                onChange={(e) => setRuleType(e.target.value as AlertDto['ruleType'])}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                <option value="below_price">Price drops at or below (₹)</option>
                <option value="percent_drop">Percentage drop (%)</option>
                <option value="back_in_stock">Back in stock</option>
              </select>
            </label>

            {ruleType === 'below_price' ? (
              <label className="block text-xs text-slate-300">
                Target Price (₹ INR)
                <input
                  type="text"
                  required
                  value={targetRupees}
                  onChange={(e) => setTargetRupees(e.target.value)}
                  placeholder="1499.00"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </label>
            ) : null}

            {ruleType === 'percent_drop' ? (
              <label className="block text-xs text-slate-300">
                Minimum Drop (%)
                <input
                  type="number"
                  min={1}
                  max={99}
                  step={0.5}
                  required
                  value={dropPercent}
                  onChange={(e) => setDropPercent(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                />
              </label>
            ) : null}

            <label className="block text-xs text-slate-300">
              Channel
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as AlertDto['channel'])}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                <option value="telegram">Telegram Bot</option>
                <option value="email">SMTP Email</option>
              </select>
            </label>

            <label className="block text-xs text-slate-300">
              {channel === 'telegram' ? 'Telegram Chat ID' : 'Recipient Email'}
              <input
                type={channel === 'email' ? 'email' : 'text'}
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={channel === 'telegram' ? '123456789' : 'alerts@example.com'}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Cooldown (Minutes)
              <input
                type="number"
                min={5}
                max={10080}
                required
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={creating || products.length === 0}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            {creating ? 'Saving…' : 'Create Alert Rule'}
          </button>
        </form>

        <form
          onSubmit={(e) => {
            void handleTestNotification(e);
          }}
          className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
        >
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">Verify Delivery Channel</h2>
          </div>

          <label className="block text-xs text-slate-300">
            Channel
            <select
              value={testChannel}
              onChange={(e) => setTestChannel(e.target.value as 'telegram' | 'email')}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            >
              <option value="telegram">Telegram Bot</option>
              <option value="email">SMTP Email</option>
            </select>
          </label>

          <label className="block text-xs text-slate-300">
            {testChannel === 'telegram' ? 'Chat ID' : 'Email Address'}
            <input
              type={testChannel === 'email' ? 'email' : 'text'}
              required
              value={testDestination}
              onChange={(e) => setTestDestination(e.target.value)}
              placeholder={testChannel === 'telegram' ? '123456789' : 'you@example.com'}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </label>

          <button
            type="submit"
            disabled={testing}
            className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
          >
            {testing ? 'Sending…' : 'Send Test Notification'}
          </button>

          {testStatus ? (
            <p role="status" className="text-xs text-emerald-300">
              {testStatus}
            </p>
          ) : null}
        </form>
      </div>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-white">Active &amp; Paused Alert Rules</h3>
        {loading ? (
          <p className="text-xs text-slate-400">Loading alerts…</p>
        ) : alerts.length === 0 ? (
          <p className="text-xs text-slate-400">No alert rules configured yet.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-white">
                    {productTitleById.get(alert.productId) ?? alert.productId}
                  </p>
                  <p className="text-cyan-300">
                    {alert.ruleType === 'below_price'
                      ? `Target ≤ ${formatInrFromPaise(alert.targetPricePaise)}`
                      : alert.ruleType === 'percent_drop'
                        ? `Drop ≥ ${formatBpsPercent(alert.dropBps)}`
                        : 'Back in stock'}
                  </p>
                  <p className="text-slate-400">
                    {alert.channel.toUpperCase()} · {alert.destination} · {alert.cooldownMinutes}m
                    cooldown
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={alert.isActive ? 'Pause alert' : 'Resume alert'}
                    onClick={() => {
                      void handleToggle(alert);
                    }}
                    className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                  >
                    {alert.isActive ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete alert"
                    onClick={() => {
                      void handleDelete(alert.id);
                    }}
                    className="rounded-lg border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-white">Notification Delivery Audit Log</h3>
        {deliveries.length === 0 ? (
          <p className="text-xs text-slate-400">No deliveries dispatched yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950 text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium">Channel</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Timestamp</th>
                  <th className="px-3 py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {deliveries.map((d) => (
                  <tr key={d.id} className="bg-slate-900/50">
                    <td className="px-3 py-2 font-medium text-white">{d.productTitle}</td>
                    <td className="px-3 py-2 uppercase text-slate-300">{d.channel}</td>
                    <td className="px-3 py-2 uppercase text-slate-300">{d.status}</td>
                    <td className="px-3 py-2 text-slate-400">
                      {formatDateTime(d.sentAt ?? d.createdAt)}
                    </td>
                    <td className="px-3 py-2 text-slate-400">
                      {d.errorMessage ?? d.providerMessageId ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
