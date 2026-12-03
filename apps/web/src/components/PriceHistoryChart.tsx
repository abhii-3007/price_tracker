import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SnapshotDto } from '../services/api-client';
import { formatCompactInrFromPaise, formatDateTime, formatInrFromPaise } from '../utils/format';

interface PriceHistoryChartProps {
  snapshots: SnapshotDto[];
  targetPricePaise?: number | null | undefined;
}

interface ChartPoint {
  timeLabel: string;
  capturedAt: string;
  pricePaise: number;
  mrpPaise: number | null;
  method: string;
}

export function PriceHistoryChart({ snapshots, targetPricePaise }: PriceHistoryChartProps) {
  const points: ChartPoint[] = snapshots
    .filter(
      (s): s is SnapshotDto & { pricePaise: number } =>
        s.status === 'live' && s.pricePaise !== null,
    )
    .map((snapshot) => ({
      timeLabel: new Intl.DateTimeFormat('en-IN', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(snapshot.capturedAt)),
      capturedAt: snapshot.capturedAt,
      pricePaise: snapshot.pricePaise,
      mrpPaise: snapshot.mrpPaise,
      method: snapshot.extractionMethod,
    }));

  if (points.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-6 text-center text-sm text-slate-400">
        No verified live price snapshots in this time window yet.
      </div>
    );
  }

  return (
    <div className="h-64 w-full rounded-xl border border-slate-800 bg-slate-950/60 p-3">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="pricePulseGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
          <XAxis
            dataKey="timeLabel"
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: '#334155' }}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(value: number) => formatCompactInrFromPaise(value)}
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: '#334155' }}
            width={72}
            domain={['auto', 'auto']}
          />
          <Tooltip
            content={({ active, payload }) => {
              const first = payload?.[0]?.payload as ChartPoint | undefined;
              if (!active || !first) return null;
              return (
                <div className="rounded-lg border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-xl">
                  <p className="font-medium text-slate-300">{formatDateTime(first.capturedAt)}</p>
                  <p className="tabular-nums mt-1 text-sm font-bold text-cyan-300">
                    {formatInrFromPaise(first.pricePaise)}
                  </p>
                  {first.mrpPaise !== null ? (
                    <p className="tabular-nums text-slate-400">
                      MRP: {formatInrFromPaise(first.mrpPaise)}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-[11px] uppercase tracking-wide text-slate-400">
                    Via {first.method}
                  </p>
                </div>
              );
            }}
          />
          {typeof targetPricePaise === 'number' ? (
            <ReferenceLine
              y={targetPricePaise}
              stroke="#10b981"
              strokeDasharray="4 4"
              label={{
                value: `Target ${formatCompactInrFromPaise(targetPricePaise)}`,
                fill: '#6ee7b7',
                fontSize: 11,
                position: 'insideTopRight',
              }}
            />
          ) : null}
          <Area
            type="monotone"
            dataKey="pricePaise"
            stroke="#22d3ee"
            strokeWidth={2}
            fillOpacity={1}
            fill="url(#pricePulseGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
