import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  Zap,
  CheckCircle2,
  TrendingUp,
} from "lucide-react";
import { apiRequest, formatINR, trackEvent } from "../../api/client";
import type { DemandForecastResponse, FacilityDetail } from "../../types";
import { DemandBadge, SyntheticNotice } from "../../components/ui/Primitives";

interface FacilityDetailModalProps {
  facilityId: number;
  onClose: () => void;
  onStartBooking: (detail: FacilityDetail, slotId?: number) => void;
}

export const FacilityDetailModal: React.FC<FacilityDetailModalProps> = ({
  facilityId,
  onClose,
  onStartBooking,
}) => {
  const [detail, setDetail] = useState<FacilityDetail | null>(null);
  const [forecast, setForecast] = useState<DemandForecastResponse | null>(null);
  const [activePhoto, setActivePhoto] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<FacilityDetail>(`/api/facilities/${facilityId}`),
      apiRequest<DemandForecastResponse>(`/api/ai/forecast/${facilityId}?horizon_hours=24`),
    ])
      .then(([fac, fc]) => {
        setDetail(fac);
        setForecast(fc);
        setActivePhoto(fac.image_url);
        trackEvent("parking_location_viewed", {
          facility_id: fac.id,
          properties: {
            facility_type: fac.facility_type,
            current_rate: fac.current_hourly_rate,
            available_slots: fac.available_slots,
          },
        });
      })
      .finally(() => setLoading(false));
  }, [facilityId]);

  if (loading || !detail) {
    return createPortal(
      <div className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-3xl w-full p-8 animate-pulse space-y-4">
          <div className="h-56 bg-slate-200 rounded-2xl" />
          <div className="h-6 w-2/3 bg-slate-200 rounded" />
          <div className="h-4 w-1/2 bg-slate-100 rounded" />
        </div>
      </div>,
      document.body
    );
  }

  const gallery = detail.gallery_urls.length > 0 ? detail.gallery_urls : [detail.image_url];
  const openSlots = detail.slots.filter((s) => s.status === "available");

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-fade-up my-auto max-h-[92vh] flex flex-col">
        {/* Hero Photo Header */}
        <div className="relative h-56 sm:h-64 bg-slate-900 shrink-0">
          <img
            src={activePhoto || detail.image_url}
            alt={detail.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />

          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-xl bg-slate-950/60 hover:bg-slate-900 text-white backdrop-blur-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Gallery Thumbnails */}
          <div className="absolute top-4 left-4 flex gap-1.5">
            {gallery.slice(0, 3).map((img, i) => (
              <button
                key={i}
                onClick={() => setActivePhoto(img)}
                className={`w-12 h-9 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                  activePhoto === img ? "border-emerald-400 scale-105" : "border-white/50 opacity-80"
                }`}
              >
                <img src={img} alt="Gallery" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>

          <div className="absolute bottom-4 left-6 right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-white">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-bold">
                  AI Match {Math.round(detail.ai_match_score || 86)}%
                </span>
                <DemandBadge level={detail.demand_level} />
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                  <Star className="w-3.5 h-3.5 fill-amber-300" /> {detail.rating} ({detail.review_count})
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-display font-extrabold">{detail.name}</h2>
              <p className="text-xs text-slate-300 flex items-center gap-1.5 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {detail.address}
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <p className="text-[11px] text-slate-300">Current Hourly Tariff</p>
              <p className="text-2xl font-bold font-mono-num">
                {formatINR(detail.current_hourly_rate)}
                <span className="text-xs font-normal text-slate-300">/hr</span>
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Details */}
        <div className="p-6 overflow-y-auto space-y-6">
          <SyntheticNotice compact text={detail.availability_disclaimer} />

          {/* Explainable AI Recommendation Reason */}
          {detail.ai_reason && (
            <div className="rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50/70 to-blue-50/60 border border-emerald-200/80 p-4 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-white text-emerald-600 shadow-2xs shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">Why ParkIQ AI Recommends This Hub</p>
                <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">{detail.ai_reason}</p>
              </div>
            </div>
          )}

          {/* Description & Key Stats */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">{detail.description}</p>
              <div className="flex flex-wrap gap-2">
                {detail.amenities.map((a) => (
                  <span
                    key={a}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200/70"
                  >
                    {a.includes("EV") ? (
                      <Zap className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    {a}
                  </span>
                ))}
              </div>
            </div>
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Hours
                </span>
                <span className="font-semibold text-slate-900">{detail.operating_hours}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Simulated Free Bays</span>
                <span className="font-bold font-mono-num text-emerald-700">
                  {detail.available_slots} / {detail.total_slots}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Next-Hour Forecast</span>
                <span className="font-bold font-mono-num text-slate-900">
                  {Math.round(detail.predicted_next_hour_occupancy)}% full
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pricing Policy Cap</span>
                <span className="font-mono-num text-slate-700">
                  ₹{Math.round(detail.min_hourly_rate)}–₹{Math.round(detail.max_hourly_rate)}/hr
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Entry Mode
                </span>
                <span className="font-semibold text-slate-900">QR Express Barrier</span>
              </div>
            </div>
          </div>

          {/* 24-Hour AI Availability & Demand Forecast Chart */}
          {forecast && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-blue-600" />
                    AI 24-Hour Occupancy & Availability Forecast
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Peak expected at <strong>{forecast.peak_hour_label}</strong> (
                    {forecast.peak_occupancy_pct}%) · Best off-peak window:{" "}
                    <strong>{forecast.best_off_peak_label}</strong>
                  </p>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded-lg bg-slate-100 text-slate-600 self-start">
                  Synthetic Forecast Model
                </span>
              </div>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={forecast.forecast} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="occFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="hour_label"
                      tick={{ fontSize: 10, fill: "#64748b" }}
                      interval={2}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 10, fill: "#64748b" }}
                      tickFormatter={(v) => `${v}%`}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                      formatter={(value: unknown, name: string) => [
                        name === "predicted_occupancy_pct"
                          ? `${value}% predicted occupancy`
                          : `${value} slots`,
                        name === "predicted_occupancy_pct" ? "Demand" : name,
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="predicted_occupancy_pct"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fill="url(#occFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Quick Available Bays Preview */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-900">
                Quick-Pick an Available Bay ({openSlots.length} Simulated Open)
              </h3>
              <span className="text-xs text-slate-500">Click any green bay to reserve instantly</span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {detail.slots.slice(0, 16).map((slot) => {
                const isAvail = slot.status === "available";
                return (
                  <button
                    key={slot.id}
                    disabled={!isAvail}
                    onClick={() => onStartBooking(detail, slot.id)}
                    className={`p-2 rounded-xl border text-center transition-all ${
                      isAvail
                        ? "bg-emerald-50/70 border-emerald-200 hover:bg-emerald-600 hover:text-white text-emerald-900 cursor-pointer"
                        : "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <div className="text-[11px] font-bold font-mono-num">{slot.slot_code}</div>
                    <div className="text-[9px] uppercase mt-0.5">
                      {isAvail ? slot.slot_type : slot.status}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs text-slate-500">Guaranteed bay hold + instant QR barrier pass</p>
            <p className="text-sm font-bold text-slate-900">
              Starting at <span className="font-mono-num">{formatINR(detail.current_hourly_rate)}/hr</span> · Free cancellation
            </p>
          </div>
          <button
            disabled={detail.available_slots === 0}
            onClick={() => onStartBooking(detail)}
            className="px-6 py-3 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-40"
          >
            Reserve Bay Now →
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
