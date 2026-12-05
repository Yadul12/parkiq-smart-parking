import React, { useEffect, useState } from "react";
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
  Calculator,
  CheckCircle2,
  FlaskConical,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { apiRequest } from "../../api/client";
import type { ExperimentItem } from "../../types";
import { ErrorBanner, LoadingGrid, SyntheticNotice } from "../../components/ui/Primitives";

export const ExperimentsLab: React.FC = () => {
  const [experiments, setExperiments] = useState<ExperimentItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>("exp_dynamic_pricing");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive Sample Size Calculator state (string inputs for clean editing without premature 422s)
  const [baselineInput, setBaselineInput] = useState<string>("22");
  const [mdeInput, setMdeInput] = useState<string>("10");
  const [powerPct, setPowerPct] = useState<number>(80);
  const [trafficInput, setTrafficInput] = useState<string>("2500");
  const [calcResult, setCalcResult] = useState<{
    sample_size_per_variant: number;
    total_sample_size: number;
    estimated_duration_days: number;
    target_rate_pct: number;
    mde_absolute_pp: number;
  } | null>(null);

  useEffect(() => {
    apiRequest<{ experiments: ExperimentItem[] }>("/api/experiments")
      .then((res) => {
        setExperiments(res.experiments);
        if (res.experiments.length > 0) {
          setSelectedKey(res.experiments[0].key);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load experiments."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const baseNum = Number(baselineInput);
    const mdeNum = Number(mdeInput);
    const trafficNum = Number(trafficInput);
    if (
      !Number.isFinite(baseNum) ||
      baseNum < 1 ||
      baseNum > 95 ||
      !Number.isFinite(mdeNum) ||
      mdeNum < 2 ||
      mdeNum > 150 ||
      !Number.isFinite(trafficNum) ||
      trafficNum < 50
    ) {
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<typeof calcResult>("/api/experiments/calculator/sample-size", {
          method: "POST",
          body: JSON.stringify({
            baseline_rate: baseNum / 100,
            mde_relative: mdeNum / 100,
            alpha: 0.05,
            power: powerPct / 100,
            daily_traffic: Math.round(trafficNum),
          }),
        });
        setCalcResult(res);
      } catch {
        // ignore transient network error
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [baselineInput, mdeInput, powerPct, trafficInput]);

  if (loading) return <LoadingGrid cards={3} />;

  const activeExp = experiments.find((e) => e.key === selectedKey) || experiments[0];

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-display font-extrabold text-slate-900 flex items-center gap-2.5">
          <FlaskConical className="w-6 h-6 text-violet-600" />
          A/B Experimentation & Statistical Inference Lab
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Controlled product experiments evaluated with live Python SciPy frequentist hypothesis tests, guardrail monitoring & sample-size power modeling.
        </p>
      </div>

      <SyntheticNotice text="IMPORTANT INTEGRITY LABEL: All experiment observations below use clearly labeled simulated data analyzed live with Two-Proportion Z-Tests and Welch's Two-Sample t-Tests." />

      {error && <ErrorBanner message={error} />}

      {/* 3 Experiment Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {experiments.map((exp, idx) => {
          const isSelected = exp.key === activeExp?.key;
          return (
            <button
              key={exp.key}
              type="button"
              onClick={() => setSelectedKey(exp.key)}
              className={`text-left rounded-3xl border p-4 sm:p-5 transition-all cursor-pointer ${
                isSelected
                  ? "bg-slate-900 text-white border-slate-900 shadow-lg"
                  : "bg-white text-slate-900 border-slate-200 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                    isSelected
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-violet-50 text-violet-700 border border-violet-200"
                  }`}
                >
                  Exp #{idx + 1} · {exp.status}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-500">
                  Simulated
                </span>
              </div>
              <h2 className="text-sm font-bold mt-2.5 leading-snug">
                {exp.name.replace(/^Experiment \d+:\s*/, "")}
              </h2>
              <div className="mt-3 pt-3 border-t border-current/10 flex items-center justify-between text-xs">
                <span className={isSelected ? "text-slate-400" : "text-slate-500"}>
                  Primary Lift
                </span>
                <span
                  className={`font-mono-num font-bold ${
                    isSelected ? "text-emerald-400" : "text-emerald-700"
                  }`}
                >
                  {exp.statistics.relative_lift_pct > 0 ? "+" : ""}
                  {exp.statistics.relative_lift_pct}% (
                  {exp.statistics.p_value < 0.0001
                    ? "p < 0.0001"
                    : `p = ${exp.statistics.p_value.toFixed(4)}`}
                  )
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Deep-Dive Selected Experiment */}
      {activeExp && (
        <div className="space-y-5">
          {/* Hypothesis + Decision Callout */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                    {activeExp.statistics.verdict}
                  </span>
                  <span className="text-xs text-slate-500 font-mono-num">
                    {activeExp.duration_days} Days · 50/50 Split · N ={" "}
                    {(
                      activeExp.control.sample_size + activeExp.treatment.sample_size
                    ).toLocaleString()}
                  </span>
                </div>
                <h2 className="text-lg font-display font-extrabold text-slate-900">
                  {activeExp.name}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-900">Hypothesis:</strong> {activeExp.hypothesis}
                </p>
              </div>
              <div className="bg-emerald-950 text-emerald-50 rounded-2xl p-4 lg:max-w-sm shrink-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> PM Ship Decision
                </p>
                <p className="text-xs mt-1.5 leading-relaxed">{activeExp.product_decision}</p>
              </div>
            </div>

            {/* Control vs Treatment + Live Statistical Significance Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
              <div className="lg:col-span-4 bg-slate-50 rounded-2xl border border-slate-200 p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Control Variant (A)
                </span>
                <h3 className="text-sm font-bold text-slate-900 mt-1">{activeExp.control.name}</h3>
                <p className="text-[11px] text-slate-500 mt-1">{activeExp.control.description}</p>
                <div className="mt-4 pt-3 border-t border-slate-200 flex items-end justify-between">
                  <div>
                    <p className="text-[10px] text-slate-500">{activeExp.primary_metric.name}</p>
                    <p className="text-2xl font-bold font-mono-num text-slate-900">
                      {activeExp.primary_metric.unit === "₹" ? "₹" : ""}
                      {activeExp.statistics.control_value}
                      {activeExp.primary_metric.unit === "%" ? "%" : ""}
                    </p>
                  </div>
                  <span className="text-xs font-mono-num text-slate-500">
                    n = {activeExp.control.sample_size.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="lg:col-span-4 bg-emerald-50/60 rounded-2xl border border-emerald-200 p-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Treatment Variant (B)
                </span>
                <h3 className="text-sm font-bold text-slate-900 mt-1">
                  {activeExp.treatment.name}
                </h3>
                <p className="text-[11px] text-slate-600 mt-1">
                  {activeExp.treatment.description}
                </p>
                <div className="mt-4 pt-3 border-t border-emerald-200 flex items-end justify-between">
                  <div>
                    <p className="text-[10px] text-emerald-800">{activeExp.primary_metric.name}</p>
                    <p className="text-2xl font-bold font-mono-num text-emerald-900">
                      {activeExp.primary_metric.unit === "₹" ? "₹" : ""}
                      {activeExp.statistics.treatment_value}
                      {activeExp.primary_metric.unit === "%" ? "%" : ""}
                    </p>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold font-mono-num">
                    +{activeExp.statistics.relative_lift_pct}% Lift
                  </span>
                </div>
              </div>

              <div className="lg:col-span-4 bg-slate-900 text-white rounded-2xl p-4 space-y-2.5 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  Statistical Significance ({activeExp.statistics.test_type})
                </p>
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="bg-white/8 rounded-xl p-2.5">
                    <p className="text-[10px] text-slate-400">p-value</p>
                    <p className="text-base font-bold font-mono-num text-emerald-400">
                      {activeExp.statistics.p_value < 0.0001
                        ? "< 0.0001"
                        : activeExp.statistics.p_value.toFixed(5)}
                    </p>
                  </div>
                  <div className="bg-white/8 rounded-xl p-2.5">
                    <p className="text-[10px] text-slate-400">Z / t-Statistic</p>
                    <p className="text-base font-bold font-mono-num text-white">
                      {activeExp.statistics.z_or_t_statistic}
                    </p>
                  </div>
                  <div className="bg-white/8 rounded-xl p-2.5">
                    <p className="text-[10px] text-slate-400">95% CI (Diff)</p>
                    <p className="text-xs font-bold font-mono-num text-sky-300 mt-1">
                      [{activeExp.statistics.confidence_interval_95[0]},{" "}
                      {activeExp.statistics.confidence_interval_95[1]}]
                    </p>
                  </div>
                  <div className="bg-white/8 rounded-xl p-2.5">
                    <p className="text-[10px] text-slate-400">Observed Power</p>
                    <p className="text-base font-bold font-mono-num text-emerald-400">
                      {activeExp.statistics.achieved_power_pct}%
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Trend Chart + Guardrails & Sample Size Assumptions */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                Daily Variant Performance — {activeExp.primary_metric.name}
              </h3>
              <p className="text-[11px] text-slate-500 mb-4">
                Simulated daily tracking verifying lift persistence beyond early novelty effect
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={activeExp.daily_trend} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#64748b" }} interval={2} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0", fontSize: "12px" }} />
                    <Legend wrapperStyle={{ fontSize: "11px" }} />
                    <Line type="monotone" dataKey="control" name={activeExp.control.name} stroke="#94a3b8" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="treatment" name={activeExp.treatment.name} stroke="#059669" strokeWidth={2.5} dot={{ r: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-5 space-y-4">
              {/* Guardrail Metrics */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 mb-3">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Guardrail Metrics Verification
                </h3>
                <div className="space-y-2">
                  {activeExp.guardrail_metrics.map((g, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-100"
                    >
                      <div>
                        <p className="font-bold text-slate-800">{g.metric}</p>
                        <p className="text-[10px] text-slate-500">Threshold: {g.threshold}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold text-slate-900">{g.observed}</span>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample Size Assumptions */}
              <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Experimental Design & Sample Size Assumptions
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(activeExp.sample_size_assumptions).map(([k, v]) => (
                    <div key={k} className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      <p className="text-[10px] text-slate-400 uppercase font-bold">
                        {k.replace(/_/g, " ")}
                      </p>
                      <p className="font-semibold text-slate-900 mt-0.5">{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Secondary Metrics Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Secondary Metrics Scorecard</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Metric</th>
                    <th className="py-2.5 px-3">Control</th>
                    <th className="py-2.5 px-3">Treatment</th>
                    <th className="py-2.5 px-3">Delta / Lift</th>
                    <th className="py-2.5 px-3">p-value</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeExp.secondary_metrics.map((m, i) => (
                    <tr key={i}>
                      <td className="py-3 px-4 font-bold text-slate-900">{m.name}</td>
                      <td className="py-3 px-3 font-mono-num text-slate-600">{m.control}</td>
                      <td className="py-3 px-3 font-mono-num font-bold text-slate-900">
                        {m.treatment}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold text-emerald-700">
                        {m.lift}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-slate-600">{m.p_value}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            m.status.includes("Significant")
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Power & Sample Size Calculator */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 rounded-xl bg-violet-50 text-violet-700 border border-violet-200">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Interactive A/B Sample Size & Power Calculator (Live FastAPI SciPy Engine)
            </h2>
            <p className="text-[11px] text-slate-500">
              Model future ParkIQ experiments before launch by adjusting baseline rate, MDE, power, and traffic
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-600">Baseline Conv (%)</span>
              <input
                type="number"
                min={1}
                max={95}
                value={baselineInput}
                onChange={(e) => setBaselineInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono-num font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-600">Rel. MDE (%)</span>
              <input
                type="number"
                min={2}
                max={150}
                value={mdeInput}
                onChange={(e) => setMdeInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono-num font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-600">Power (%)</span>
              <select
                value={powerPct}
                onChange={(e) => setPowerPct(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono-num font-bold bg-white"
              >
                <option value={80}>80%</option>
                <option value={85}>85%</option>
                <option value={90}>90%</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-600">Daily Eligible Users</span>
              <input
                type="number"
                min={50}
                max={500000}
                step={250}
                value={trafficInput}
                onChange={(e) => setTrafficInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono-num font-bold"
              />
            </label>
          </div>

          {calcResult && (
            <div className="lg:col-span-5 grid grid-cols-3 gap-3 bg-slate-900 text-white rounded-2xl p-4 text-center">
              <div>
                <p className="text-[10px] text-slate-400">Per Variant</p>
                <p className="text-lg font-bold font-mono-num text-emerald-400">
                  {calcResult.sample_size_per_variant.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">Total Required</p>
                <p className="text-lg font-bold font-mono-num text-white">
                  {calcResult.total_sample_size.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">Est. Runtime</p>
                <p className="text-lg font-bold font-mono-num text-sky-400">
                  {calcResult.estimated_duration_days} days
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
