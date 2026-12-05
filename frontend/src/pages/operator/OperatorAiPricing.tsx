import React, { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CheckCircle2,
  History,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { apiRequest, formatINR } from "../../api/client";
import type { DemandForecastResponse, PricingRecommendation } from "../../types";
import { ErrorBanner, KpiCard, LoadingGrid, SyntheticNotice } from "../../components/ui/Primitives";

interface PricingLog {
  id: number;
  facility_id: number;
  facility_name: string;
  changed_by: string;
  previous_rate: number;
  new_rate: number;
  source: string;
  rationale: string;
  created_at: string;
}

export const OperatorAiPricing: React.FC = () => {
  const [recs, setRecs] = useState<PricingRecommendation[]>([]);
  const [summary, setSummary] = useState<{
    actionable_facilities: number;
    total_facilities: number;
    projected_total_daily_gain_inr: number;
    projected_monthly_gain_inr: number;
  } | null>(null);
  const [engineLabel, setEngineLabel] = useState<string>("ParkIQ Quantitative AI Engine");
  const [selectedFacId, setSelectedFacId] = useState<number>(1);
  const [horizonHours, setHorizonHours] = useState<number>(24);
  const [forecast, setForecast] = useState<DemandForecastResponse | null>(null);
  const [logs, setLogs] = useState<PricingLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [applyingId, setApplyingId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [pricingRes, logsRes] = await Promise.all([
        apiRequest<{
          engine: { label: string };
          summary: typeof summary;
          recommendations: PricingRecommendation[];
        }>("/api/ai/pricing-recommendations"),
        apiRequest<PricingLog[]>("/api/operator/pricing/logs?limit=12"),
      ]);
      setRecs(pricingRes.recommendations);
      setSummary(pricingRes.summary);
      setEngineLabel(pricingRes.engine.label);
      setLogs(logsRes);
      if (pricingRes.recommendations.length > 0 && !selectedFacId) {
        setSelectedFacId(pricingRes.recommendations[0].facility_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI pricing recommendations.");
    } finally {
      setLoading(false);
    }
  }, [selectedFacId]);

  const loadForecast = useCallback(async () => {
    if (!selectedFacId) return;
    try {
      const fc = await apiRequest<DemandForecastResponse>(
        `/api/ai/forecast/${selectedFacId}?horizon_hours=${horizonHours}`
      );
      setForecast(fc);
    } catch {
      // ignore
    }
  }, [selectedFacId, horizonHours]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadForecast();
  }, [loadForecast]);

  const handleApplyRate = async (
    rec: PricingRecommendation,
    targetRate: number,
    source: "ai_recommendation" | "revert"
  ) => {
    setApplyingId(rec.facility_id);
    setError(null);
    try {
      await apiRequest("/api/operator/pricing/apply", {
        method: "POST",
        body: JSON.stringify({
          facility_id: rec.facility_id,
          new_rate: targetRate,
          source,
          rationale:
            source === "ai_recommendation"
              ? rec.explanation
              : `Reverted ${rec.facility_name} back to base tariff ₹${Math.round(rec.base_hourly_rate)}/hr.`,
        }),
      });
      setToast(
        `${rec.facility_name} tariff updated to ${formatINR(targetRate)}/hr and logged to PostgreSQL audit trail.`
      );
      setTimeout(() => setToast(null), 4000);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update tariff.");
    } finally {
      setApplyingId(null);
    }
  };

  if (loading) {
    return <LoadingGrid cards={4} />;
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold mb-1.5">
            <Sparkles className="w-3.5 h-3.5" /> {engineLabel}
          </div>
          <h1 className="text-2xl font-display font-extrabold text-slate-900">
            AI Demand Forecasting & Dynamic Pricing Studio
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Inspect hourly occupancy forecasts, peak congestion windows, and apply explainable elasticity-based tariff optimizations.
          </p>
        </div>
      </div>

      <SyntheticNotice
        compact
        text="Demand forecasts and projected revenue lifts are computed from synthetic historical snapshots and simulated occupancy."
      />

      {error && <ErrorBanner message={error} onRetry={loadAll} />}
      {toast && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> {toast}
        </div>
      )}

      {/* Opportunity Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Actionable Pricing Hubs"
            value={`${summary.actionable_facilities} / ${summary.total_facilities}`}
            sublabel="Hubs with >= ₹5/hr optimal delta"
            icon={<Zap className="w-5 h-5" />}
            accent="blue"
          />
          <KpiCard
            label="Projected Daily Gain"
            value={formatINR(summary.projected_total_daily_gain_inr)}
            sublabel="Incremental simulated daily revenue"
            icon={<TrendingUp className="w-5 h-5" />}
            accent="emerald"
          />
          <KpiCard
            label="Projected 30-Day Uplift"
            value={formatINR(summary.projected_monthly_gain_inr)}
            sublabel="Annualized portfolio yield upside"
            icon={<Sparkles className="w-5 h-5" />}
            accent="emerald"
          />
          <KpiCard
            label="Fairness Guardrail Policy"
            value="100% Cap"
            sublabel="Enforced min/max tariff bounds"
            icon={<CheckCircle2 className="w-5 h-5" />}
            accent="slate"
          />
        </div>
      )}

      {/* Demand Forecasting Explorer */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Hourly Demand & Availability Forecast Explorer
            </h2>
            <p className="text-xs text-slate-500">
              Empirical DOW/hour seasonality blended with exponential live occupancy decay & 95% confidence envelope
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFacId}
              onChange={(e) => setSelectedFacId(Number(e.target.value))}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              {recs.map((r) => (
                <option key={r.facility_id} value={r.facility_id}>
                  {r.facility_name}
                </option>
              ))}
            </select>
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {[24, 48].map((h) => (
                <button
                  key={h}
                  onClick={() => setHorizonHours(h)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    horizonHours === h ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                  }`}
                >
                  {h}h Horizon
                </button>
              ))}
            </div>
          </div>
        </div>

        {forecast && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100">
                <p className="text-slate-500">Current Occupancy (Sim)</p>
                <p className="text-lg font-bold font-mono-num text-slate-900 mt-0.5">
                  {forecast.current_simulated_occupancy_pct}%
                </p>
              </div>
              <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100">
                <p className="text-slate-500">Next 3h Forecast Avg</p>
                <p className="text-lg font-bold font-mono-num text-blue-700 mt-0.5">
                  {forecast.avg_next_3h_occupancy_pct}%
                </p>
              </div>
              <div className="bg-rose-50/70 rounded-2xl p-3 border border-rose-100">
                <p className="text-rose-700 font-medium">Peak Demand Expected</p>
                <p className="text-lg font-bold font-mono-num text-rose-800 mt-0.5">
                  {forecast.peak_occupancy_pct}%{" "}
                  <span className="text-xs font-sans font-semibold">({forecast.peak_hour_label})</span>
                </p>
              </div>
              <div className="bg-emerald-50/70 rounded-2xl p-3 border border-emerald-100">
                <p className="text-emerald-700 font-medium">Best Off-Peak Window</p>
                <p className="text-lg font-bold font-mono-num text-emerald-800 mt-0.5">
                  {forecast.best_off_peak_label}
                </p>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={forecast.forecast} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ciBand" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="hour_label"
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    interval={horizonHours === 24 ? 1 : 3}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0", fontSize: "12px" }}
                  />
                  <ReferenceLine y={80} stroke="#ef4444" strokeDasharray="4 4" label={{ value: "Peak Threshold (80%)", position: "insideTopRight", fill: "#ef4444", fontSize: 10 }} />
                  <Area type="monotone" dataKey="confidence_high_pct" stroke="none" fill="#dbeafe" fillOpacity={0.5} name="Upper 95% CI (%)" />
                  <Area type="monotone" dataKey="predicted_occupancy_pct" stroke="#2563eb" strokeWidth={2.5} fill="url(#ciBand)" name="Predicted Occupancy (%)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      {/* Pricing Recommendations Grid */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Explainable Dynamic Pricing Recommendations
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {recs.map((rec) => {
            const isIncrease = rec.price_delta_inr > 0;
            const isDecrease = rec.price_delta_inr < 0;
            return (
              <div
                key={rec.facility_id}
                className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            rec.strategy_tag.includes("Surge") || rec.strategy_tag.includes("Peak")
                              ? "bg-rose-50 text-rose-700 border border-rose-200"
                              : rec.strategy_tag.includes("Off-Peak") || rec.strategy_tag.includes("Stimulus")
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          }`}
                        >
                          {rec.strategy_tag}
                        </span>
                        <span className="text-[11px] font-mono-num text-slate-500">
                          Confidence {rec.confidence_score}%
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1.5">
                        {rec.facility_name}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {rec.zone} · {rec.current_occupancy_pct}% current → {rec.forecast_3h_occupancy_pct}% 3h forecast
                      </p>
                    </div>

                    {/* Price Comparison Pill */}
                    <div className="bg-slate-900 text-white rounded-2xl px-3.5 py-2.5 text-right shrink-0">
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 justify-end font-mono-num">
                        <span>{formatINR(rec.current_hourly_rate)}</span>
                        <ArrowRight className="w-3 h-3" />
                        <span className="text-emerald-400 font-bold text-base">
                          {formatINR(rec.recommended_hourly_rate)}
                        </span>
                      </div>
                      <p
                        className={`text-[10px] font-bold font-mono-num mt-0.5 ${
                          isIncrease
                            ? "text-emerald-300"
                            : isDecrease
                            ? "text-amber-300"
                            : "text-slate-400"
                        }`}
                      >
                        {rec.price_delta_pct > 0 ? "+" : ""}
                        {rec.price_delta_pct}% · Rev Lift {rec.projected_revenue_lift_pct > 0 ? "+" : ""}
                        {rec.projected_revenue_lift_pct}%
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 rounded-2xl p-3 border border-slate-100">
                    {rec.explanation}
                  </p>

                  {/* Explainable Feature Attribution */}
                  <div className="grid grid-cols-2 gap-2">
                    {rec.explainable_factors.map((f, i) => (
                      <div key={i} className="rounded-xl border border-slate-100 p-2.5 bg-white">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">{f.factor}</p>
                        <p className="text-xs font-semibold text-slate-900 mt-0.5">{f.signal}</p>
                        <p className="text-[10px] text-emerald-700 font-medium mt-0.5">{f.impact}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSelectedFacId(rec.facility_id)}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Inspect 24h Curve
                  </button>
                  <div className="flex items-center gap-2">
                    {rec.current_hourly_rate !== rec.base_hourly_rate && (
                      <button
                        type="button"
                        disabled={applyingId === rec.facility_id}
                        onClick={() => handleApplyRate(rec, rec.base_hourly_rate, "revert")}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Base ({formatINR(rec.base_hourly_rate)})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!rec.is_actionable || applyingId === rec.facility_id}
                      onClick={() =>
                        handleApplyRate(rec, rec.recommended_hourly_rate, "ai_recommendation")
                      }
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {applyingId === rec.facility_id
                        ? "Applying..."
                        : rec.is_actionable
                        ? `Apply ${formatINR(rec.recommended_hourly_rate)}/hr`
                        : "Already Optimal"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pricing Audit Log */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <History className="w-4 h-4 text-slate-500" />
          PostgreSQL Dynamic Pricing Audit Trail
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase text-slate-500 bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Facility</th>
                <th className="py-2.5 px-3">Tariff Change</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3">Operator</th>
                <th className="py-2.5 px-3">Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-3 font-mono-num text-slate-500 whitespace-nowrap">
                    {new Date(l.created_at).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-900">{l.facility_name}</td>
                  <td className="py-2.5 px-3 font-mono-num font-bold">
                    {formatINR(l.previous_rate)} →{" "}
                    <span className="text-emerald-700">{formatINR(l.new_rate)}</span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold uppercase whitespace-nowrap">
                      {l.source.replace("_", " ")}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{l.changed_by}</td>
                  <td className="py-2.5 px-3 text-slate-500 max-w-sm truncate">{l.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
