import React from "react";
import { AlertCircle, Info, RefreshCw, Sparkles } from "lucide-react";

export const DemandBadge: React.FC<{ level: string }> = ({ level }) => {
  const styles: Record<string, string> = {
    Low: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Moderate: "bg-sky-50 text-sky-700 border-sky-200",
    High: "bg-amber-50 text-amber-800 border-amber-200",
    "Peak Surge": "bg-rose-50 text-rose-700 border-rose-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
        styles[level] || "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          level === "Low"
            ? "bg-emerald-500"
            : level === "Moderate"
            ? "bg-sky-500"
            : level === "High"
            ? "bg-amber-500"
            : "bg-rose-500"
        }`}
      />
      {level}
    </span>
  );
};

export const SyntheticNotice: React.FC<{
  text?: string;
  compact?: boolean;
}> = ({
  text = "Simulated availability & synthetic demo dataset — never presented as live IoT sensor data.",
  compact = false,
}) => (
  <div
    className={`flex items-center gap-2 rounded-xl border border-amber-200/80 bg-amber-50/75 text-amber-900 ${
      compact ? "px-2.5 py-1.5 text-[11px]" : "px-3.5 py-2 text-xs"
    }`}
  >
    <Info className="w-3.5 h-3.5 shrink-0 text-amber-600" />
    <span className="font-medium leading-snug">{text}</span>
  </div>
);

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  delta?: string;
  deltaPositive?: boolean;
  icon?: React.ReactNode;
  accent?: "emerald" | "blue" | "slate" | "amber" | "rose";
}> = ({ label, value, sublabel, delta, deltaPositive = true, icon, accent = "slate" }) => {
  const iconStyles: Record<string, string> = {
    emerald: "bg-emerald-50 text-emerald-600 border-emerald-100",
    blue: "bg-blue-50 text-blue-600 border-blue-100",
    slate: "bg-slate-100 text-slate-700 border-slate-200",
    amber: "bg-amber-50 text-amber-600 border-amber-100",
    rose: "bg-rose-50 text-rose-600 border-rose-100",
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 font-mono-num tracking-tight">
            {value}
          </p>
        </div>
        {icon && (
          <div className={`p-2.5 rounded-xl border shrink-0 ${iconStyles[accent]}`}>{icon}</div>
        )}
      </div>
      {(sublabel || delta) && (
        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          {sublabel && <span className="text-slate-500 truncate">{sublabel}</span>}
          {delta && (
            <span
              className={`font-semibold px-1.5 py-0.5 rounded-md font-mono-num shrink-0 ${
                deltaPositive
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              {delta}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}> = ({ title, description, actionLabel, onAction, icon }) => (
  <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center flex flex-col items-center justify-center">
    <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
      {icon || <Sparkles className="w-5 h-5" />}
    </div>
    <h3 className="text-base font-bold text-slate-900">{title}</h3>
    <p className="mt-1 text-sm text-slate-500 max-w-md">{description}</p>
    {actionLabel && onAction && (
      <button
        onClick={onAction}
        className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onRetry?: () => void }> = ({
  message,
  onRetry,
}) => (
  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-4 text-rose-900">
    <div className="flex items-center gap-3">
      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
      <p className="text-sm font-medium">{message}</p>
    </div>
    {onRetry && (
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
      >
        <RefreshCw className="w-3.5 h-3.5" /> Retry
      </button>
    )}
  </div>
);

export const LoadingGrid: React.FC<{ cards?: number }> = ({ cards = 4 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    {Array.from({ length: cards }).map((_, i) => (
      <div
        key={i}
        className="bg-white rounded-2xl border border-slate-200 p-5 animate-pulse space-y-3"
      >
        <div className="h-3 w-24 bg-slate-200 rounded" />
        <div className="h-7 w-32 bg-slate-200 rounded" />
        <div className="h-3 w-40 bg-slate-100 rounded" />
      </div>
    ))}
  </div>
);
