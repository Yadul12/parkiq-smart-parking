import React, { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  IndianRupee,
  Percent,
  Repeat,
  Ticket,
  TrendingDown,
  Users,
} from "lucide-react";
import { apiRequest, formatINR } from "../../api/client";
import type { AdminAnalyticsPayload } from "../../types";
import { ErrorBanner, KpiCard, LoadingGrid, SyntheticNotice } from "../../components/ui/Primitives";

export const AdminOverview: React.FC<{
  onGoAnalytics: () => void;
  onGoExperiments: () => void;
}> = ({ onGoAnalytics, onGoExperiments }) => {
  const [data, setData] = useState<AdminAnalyticsPayload | null>(null);
  const [days, setDays] = useState<number>(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AdminAnalyticsPayload>(`/api/admin/overview?days=${days}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin overview.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <LoadingGrid cards={6} />;

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-extrabold text-slate-900">
            Executive Product & Business Overview
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Platform-wide marketplace health computed live via SQL + Pandas from PostgreSQL tables.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white p-1 rounded-xl border border-slate-200">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  days === d ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {d}D
              </button>
            ))}
          </div>
          <button
            onClick={onGoAnalytics}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
          >
            Deep Analytics →
          </button>
          <button
            onClick={onGoExperiments}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            A/B Experiments Lab →
          </button>
        </div>
      </div>

      <SyntheticNotice compact text={data?.synthetic_data_notice} />
      {error && <ErrorBanner message={error} onRetry={load} />}

      {data && (
        <>
          {/* 6 Core Executive KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <KpiCard
              label="Total Platform Users"
              value={data.kpis.total_users}
              sublabel={`${data.kpis.customer_users} drivers · WAU ${data.kpis.wau}`}
              icon={<Users className="w-4 h-4" />}
              accent="blue"
            />
            <KpiCard
              label={`Bookings (${days}D)`}
              value={data.kpis.total_bookings}
              sublabel={`${data.kpis.completed_bookings} net completed`}
              icon={<Ticket className="w-4 h-4" />}
              accent="slate"
            />
            <KpiCard
              label="Gross Booking Value"
              value={formatINR(data.kpis.gross_booking_value)}
              sublabel={`ABV ${formatINR(data.kpis.average_booking_value)}`}
              icon={<IndianRupee className="w-4 h-4" />}
              accent="emerald"
            />
            <KpiCard
              label="Search → Pay Conv."
              value={`${data.kpis.overall_conversion_rate_pct}%`}
              sublabel="End-to-end funnel rate"
              icon={<Percent className="w-4 h-4" />}
              accent="emerald"
            />
            <KpiCard
              label="Repeat Booking Rate"
              value={`${data.kpis.repeat_booking_rate_pct}%`}
              sublabel={`Stickiness ${data.kpis.stickiness_pct}%`}
              icon={<Repeat className="w-4 h-4" />}
              accent="blue"
            />
            <KpiCard
              label="Cancellation Rate"
              value={`${data.kpis.cancellation_rate_pct}%`}
              sublabel="Guardrail target < 12%"
              delta={data.kpis.cancellation_rate_pct < 12 ? "Healthy" : "Watch"}
              deltaPositive={data.kpis.cancellation_rate_pct < 12}
              icon={<TrendingDown className="w-4 h-4" />}
              accent="rose"
            />
          </div>

          {/* Revenue Trend + Mini Conversion Funnel */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Gross Booking Value & Daily Volume ({days} Days)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Daily realized GBV (₹) excluding refunded cancellations
                  </p>
                </div>
                <span className="font-mono-num text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  RevPAS: {formatINR(data.kpis.revenue_per_slot)}/slot
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.revenue_trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gbvGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} interval={Math.max(1, Math.floor(days / 8))} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => `₹${v}`} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0", fontSize: "12px" }} />
                    <Area type="monotone" dataKey="revenue" name="Daily GBV (₹)" stroke="#059669" strokeWidth={2.5} fill="url(#gbvGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Funnel Snapshot */}
            <div className="xl:col-span-5 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Acquisition-to-Booking Funnel
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Unique sessions across all 5 conversion stages
                    </p>
                  </div>
                  <button
                    onClick={onGoAnalytics}
                    className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    Full Suite <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-3">
                  {data.funnel.map((step, i) => (
                    <div key={step.stage_key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">
                          {i + 1}. {step.label}
                        </span>
                        <span className="font-mono-num text-slate-600">
                          <strong className="text-slate-900">{step.unique_sessions}</strong>{" "}
                          <span className="text-[11px] text-emerald-700 font-semibold">
                            ({step.overall_conversion_pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-slate-900 to-emerald-500 transition-all"
                          style={{ width: `${Math.max(4, step.overall_conversion_pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Location-Wise Performance Comparison */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-5 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-slate-900 mb-1">
                Location GBV Comparison ({days}D)
              </h2>
              <p className="text-[11px] text-slate-500 mb-4">
                Top revenue-generating hubs across Gurugram & New Delhi
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.location_performance.map((l) => ({
                      ...l,
                      shortName: l.name.split(" ").slice(0, 2).join(" "),
                    }))}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => `₹${v}`} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="shortName" width={96} tick={{ fontSize: 10, fill: "#334155", fontWeight: 600 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0", fontSize: "12px" }} />
                    <Bar dataKey="gbv" name="GBV (₹)" fill="#2563eb" radius={[0, 8, 8, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-7 bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100">
                <h2 className="text-sm font-bold text-slate-900">
                  Location Unit Economics Scorecard
                </h2>
                <p className="text-[11px] text-slate-500">
                  Comparing GBV, ABV, Revenue per Slot, Avg Occupancy, Repeat & Cancellation rates
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4">Hub</th>
                      <th className="py-2.5 px-3">GBV</th>
                      <th className="py-2.5 px-3">Rev/Slot</th>
                      <th className="py-2.5 px-3">ABV</th>
                      <th className="py-2.5 px-3">Avg Occ</th>
                      <th className="py-2.5 px-3">Repeat</th>
                      <th className="py-2.5 px-3">Cancel</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.location_performance.map((loc) => (
                      <tr key={loc.facility_id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <p className="font-bold text-slate-900">{loc.name}</p>
                          <p className="text-[10px] text-slate-500">
                            {loc.city} · {loc.total_slots} slots
                          </p>
                        </td>
                        <td className="py-2.5 px-3 font-mono-num font-bold text-slate-900">
                          {formatINR(loc.gbv)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num font-semibold text-emerald-700">
                          {formatINR(loc.revenue_per_slot)}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num">{formatINR(loc.abv)}</td>
                        <td className="py-2.5 px-3 font-mono-num font-semibold">
                          {loc.avg_occupancy_pct}%
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-blue-700 font-semibold">
                          {loc.repeat_rate_pct}%
                        </td>
                        <td className="py-2.5 px-3 font-mono-num text-rose-600 font-semibold">
                          {loc.cancellation_rate_pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
