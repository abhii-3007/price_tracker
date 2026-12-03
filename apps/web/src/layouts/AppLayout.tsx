import { useState, type FormEvent, type ReactNode } from 'react';
import { Activity, KeyRound } from 'lucide-react';
import { LiveStreamPill } from '../components/LiveStreamPill';
import type { StreamConnectionStatus } from '../hooks/use-price-stream';
import { getOperatorToken, setOperatorToken } from '../services/api-client';

export type ActiveTab = 'watchlist' | 'alerts';

interface AppLayoutProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  streamStatus: StreamConnectionStatus;
  children: ReactNode;
}

export function AppLayout({ activeTab, onTabChange, streamStatus, children }: AppLayoutProps) {
  const [tokenOpen, setTokenOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState(() => getOperatorToken());
  const [hasToken, setHasToken] = useState(() => getOperatorToken().length > 0);

  const handleSaveToken = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOperatorToken(tokenInput);
    setHasToken(tokenInput.trim().length > 0);
    setTokenOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Activity className="h-6 w-6 text-cyan-400" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-white">PricePulse</h1>
              <p className="text-xs text-slate-400">
                Amazon India &amp; Flipkart Live Price Telemetry
              </p>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTabChange('watchlist')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'watchlist'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Watchlist
            </button>
            <button
              type="button"
              onClick={() => onTabChange('alerts')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'alerts'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Alerts &amp; Deliveries
            </button>
          </nav>

          <div className="relative flex items-center gap-2">
            <LiveStreamPill status={streamStatus} />
            <button
              type="button"
              onClick={() => setTokenOpen((prev) => !prev)}
              aria-expanded={tokenOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                hasToken
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                  : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {hasToken ? 'Token Set' : 'Operator Token'}
            </button>

            {tokenOpen ? (
              <form
                onSubmit={handleSaveToken}
                className="absolute top-10 right-0 z-40 w-72 space-y-2 rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-2xl"
              >
                <label className="block text-xs text-slate-300">
                  Bearer Token (optional in local dev)
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="ADMIN_API_TOKEN"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTokenOpen(false)}
                    className="rounded-md px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                  >
                    Save
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
