import React, { useCallback, useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  BarChart3,
  IndianRupee,
  Layers,
  Radio,
  RefreshCw,
  Users,
} from "lucide-react";
import { apiRequest, formatINR } from "../../api/client";
import type { AdminAnalyticsPayload } from "../../types";
import { ErrorBanner, KpiCard, LoadingGrid, SyntheticNotice } from "../../components/ui/Primitives";

interface EventRow {
  id: number;
  event_name: string;
  user_name: string;
  user_email: string | null;
  session_id: string;
  facility_name: string | null;
  booking_id: number | null;
  properties: Record<string, unknown>;
  is_synthetic: boolean;
  created_at: string;
}

function cohortColor(val: number | null): string {
  if (val === null) return "bg-slate-50 text-slate-300";
  if (val >= 70) return "bg-emerald-600 text-white";
  if (val >= 45) return "bg-emerald-500 text-white";
  if (val >= 28) return "bg-emerald-200 text-emerald-950";
  if (val >= 14) return "bg-emerald-100 text-emerald-900";
  return "bg-slate-100 text-slate-600";
}

export const ProductAnalytics: React.FC = () => {
  const [data, setData] = useState<AdminAnalyticsPayload | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [days, setDays] = useState<number>(30);
  const [eventFilter, setEventFilter] = useState<string>("all");
  const [liveOnly, setLiveOnly] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [an, evs] = await Promise.all([
        apiRequest<AdminAnalyticsPayload>(`/api/admin/overview?days=${days}`),
        apiRequest<EventRow[]>(
          `/api/admin/events?limit=35&event_name=${eventFilter}&live_only=${liveOnly}`
        ),
      ]);
      setData(an);
      setEvents(evs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load product analytics.");
    } finally {
      setLoading(false);
    }
  }, [days, eventFilter, liveOnly]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <LoadingGrid cards={4} />;

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-extrabold text-slate-900">
            Product Analytics & Telemetry Suite
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time event ingestion, funnel drop-off diagnostics, DAU/WAU engagement, Pandas retention cohorts & unit economics.
          </p>
        </div>
        <div className="flex items-center gap-2">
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
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      <SyntheticNotice compact text={data?.synthetic_data_notice} />
      {error && <ErrorBanner message={error} onRetry={load} />}

      {data && (
        <>
          {/* Unit Economics & Engagement KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="DAU / WAU (Stickiness)"
              value={`${data.kpis.dau} / ${data.kpis.wau}`}
              sublabel={`Avg DAU: ${data.kpis.avg_dau}`}
              delta={`${data.kpis.stickiness_pct}% ratio`}
              icon={<Users className="w-5 h-5" />}
              accent="blue"
            />
            <KpiCard
              label="Average Booking Value (ABV)"
              value={formatINR(data.kpis.average_booking_value)}
              sublabel={`Across ${data.kpis.completed_bookings} net bookings`}
              icon={<IndianRupee className="w-5 h-5" />}
              accent="emerald"
            />
            <KpiCard
              label="Revenue per Parking Slot"
              value={formatINR(data.kpis.revenue_per_slot)}
              sublabel={`Across ${data.kpis.total_slots} total slots`}
              icon={<Layers className="w-5 h-5" />}
              accent="slate"
            />
            <KpiCard
              label="Occupancy / Cancel Rate"
              value={`${data.kpis.current_occupancy_rate_pct}%`}
              sublabel={`Cancellation rate: ${data.kpis.cancellation_rate_pct}%`}
              icon={<Activity className="w-5 h-5" />}
              accent="amber"
            />
          </div>

          {/* Full Funnel Diagnostics + DAU/WAU Chart */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-6 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-emerald-600" />
                    Acquisition-to-Booking Funnel Breakdown
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Stage-to-stage conversion and drop-off rates across unique sessions
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold font-mono-num">
                  {data.kpis.overall_conversion_rate_pct}% CVR
                </span>
              </div>
              <div className="space-y-3.5">
                {data.funnel.map((stage, idx) => (
                  <div
                    key={stage.stage_key}
                    className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-slate-900 text-white font-mono-num text-[10px] font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-slate-900">{stage.label}</span>
                        <code className="text-[10px] text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          {stage.stage_key}
                        </code>
                      </div>
                      <span className="font-mono-num font-bold text-slate-900">
                        {stage.unique_sessions} sessions
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${Math.max(4, stage.overall_conversion_pct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Step Conv:{" "}
                        <strong className="text-slate-800 font-mono-num">
                          {stage.step_conversion_pct}%
                        </strong>
                      </span>
                      {idx > 0 && (
                        <span className="text-rose-600 font-semibold font-mono-num">
                          Drop-off: -{stage.drop_off_pct}%
                        </span>
                      )}
                      <span>
                        Cumulative:{" "}
                        <strong className="text-emerald-700 font-mono-num">
                          {stage.overall_conversion_pct}%
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="xl:col-span-6 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 mb-1">
                  Daily & Weekly Active Users (DAU / WAU)
                </h2>
                <p className="text-[11px] text-slate-500 mb-4">
                  Rolling 7-day WAU vs daily active drivers triggering tracked events
                </p>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={data.dau_wau_series}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: "#64748b" }}
                        interval={Math.max(1, Math.floor(days / 7))}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #e2e8f0",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Line
                        type="monotone"
                        dataKey="wau"
                        name="WAU (7-Day Rolling)"
                        stroke="#2563eb"
                        strokeWidth={2.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="dau"
                        name="DAU"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Event Taxonomy Totals */}
              <div className="mt-4 pt-4 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Tracked Event Volume ({days}D)
                </p>
                <div className="flex flex-wrap gap-2">
                  {data.event_breakdown.map((eb) => (
                    <span
                      key={eb.event_name}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-[11px]"
                    >
                      <code className="font-semibold text-slate-700">{eb.event_name}</code>
                      <span className="font-mono-num font-bold text-emerald-700">{eb.count}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Retention Cohorts Heatmap (Pandas Cohort Analysis) */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Weekly Customer Retention Cohorts (Pandas SQL Analysis)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Percentage of newly acquired drivers completing at least one non-cancelled booking in subsequent weeks
                </p>
              </div>
              <span className="text-[10px] font-bold uppercase px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 self-start">
                Synthetic Cohort Baseline
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-center text-xs border-separate border-spacing-1.5">
                <thead>
                  <tr className="text-[10px] uppercase text-slate-500">
                    <th className="text-left py-2 px-3">Signup Cohort</th>
                    <th className="py-2 px-2">Users</th>
                    {["Week 0", "Week 1", "Week 2", "Week 3", "Week 4", "Week 5"].map((w) => (
                      <th key={w} className="py-2 px-2">
                        {w}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.retention_cohorts.map((row) => (
                    <tr key={row.cohort_label}>
                      <td className="text-left font-bold text-slate-800 px-3 py-2 bg-slate-50 rounded-xl whitespace-nowrap">
                        {row.cohort_label}
                      </td>
                      <td className="font-mono-num font-bold text-slate-700 px-2 py-2 bg-slate-50 rounded-xl">
                        {row.cohort_size}
                      </td>
                      {row.weeks.map((val, idx) => (
                        <td
                          key={idx}
                          className={`font-mono-num font-bold py-2.5 px-2 rounded-xl ${cohortColor(
                            val
                          )}`}
                        >
                          {val === null ? "—" : `${val}%`}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live PostgreSQL Event Stream Inspector */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-600" />
                  PostgreSQL Event Stream Inspector
                </h2>
                <p className="text-[11px] text-slate-500">
                  Perform a search or booking in Customer View, then toggle &ldquo;Live User Events Only&rdquo; to verify real-time ingestion.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={liveOnly}
                    onChange={(e) => setLiveOnly(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  Live User Events Only
                </label>
                <select
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                >
                  <option value="all">All 7 Event Types</option>
                  <option value="search_initiated">search_initiated</option>
                  <option value="parking_location_viewed">parking_location_viewed</option>
                  <option value="booking_initiated">booking_initiated</option>
                  <option value="booking_completed">booking_completed</option>
                  <option value="payment_completed">payment_completed</option>
                  <option value="booking_cancelled">booking_cancelled</option>
                  <option value="repeat_booking">repeat_booking</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Event</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Facility</th>
                    <th className="py-2.5 px-3">Properties</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {events.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono-num text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(ev.created_at).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-2 px-3">
                        <code className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-semibold text-[11px]">
                          {ev.event_name}
                        </code>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                            ev.is_synthetic
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {ev.is_synthetic ? "Synthetic" : "Live App"}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-800">{ev.user_name}</td>
                      <td className="py-2 px-3 text-slate-600">{ev.facility_name || "—"}</td>
                      <td className="py-2 px-3 font-mono-num text-[10px] text-slate-500 max-w-xs truncate">
                        {JSON.stringify(ev.properties)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
