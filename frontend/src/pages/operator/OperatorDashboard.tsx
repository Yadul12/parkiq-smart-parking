import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Building2,
  CheckCircle2,
  Flame,
  IndianRupee,
  Layers,
  Plus,
  Radio,
  Wrench,
} from "lucide-react";
import { apiRequest, formatINR } from "../../api/client";
import type { OperatorOverview, ParkingSlot } from "../../types";
import {
  DemandBadge,
  ErrorBanner,
  KpiCard,
  LoadingGrid,
  SyntheticNotice,
} from "../../components/ui/Primitives";

interface TrendPoint {
  date: string;
  label: string;
  revenue: number;
  bookings: number;
  cancellations: number;
  avg_occupancy_pct: number;
}

interface HeatmapData {
  heatmap: { day: string; day_index: number; hours: { hour: number; occupancy_pct: number }[] }[];
  top_peak_hours: { hour: number; label: string; avg_occupancy_pct: number }[];
}

function heatCellColor(pct: number): string {
  if (pct >= 85) return "bg-rose-600 text-white";
  if (pct >= 72) return "bg-amber-500 text-white";
  if (pct >= 55) return "bg-amber-200 text-amber-950";
  if (pct >= 35) return "bg-emerald-200 text-emerald-950";
  return "bg-emerald-50 text-emerald-800";
}

export const OperatorDashboard: React.FC<{ onGoAiPricing: () => void }> = ({ onGoAiPricing }) => {
  const [overview, setOverview] = useState<OperatorOverview | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapData | null>(null);
  const [selectedFacilityId, setSelectedFacilityId] = useState<number | null>(null);
  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pulsing, setPulsing] = useState(false);

  // Add Slot form state
  const [newSlotCode, setNewSlotCode] = useState("");
  const [newSlotFloor, setNewSlotFloor] = useState("B1");
  const [newSlotType, setNewSlotType] = useState<"standard" | "ev" | "vip" | "compact">("ev");
  const [addingSlot, setAddingSlot] = useState(false);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setError(null);
    try {
      const [ov, tr, hm] = await Promise.all([
        apiRequest<OperatorOverview>("/api/operator/overview"),
        apiRequest<{ series: TrendPoint[] }>("/api/operator/trends?days=14"),
        apiRequest<HeatmapData>("/api/operator/peak-heatmap"),
      ]);
      setOverview(ov);
      setTrends(tr.series);
      setHeatmap(hm);
      if (!selectedFacilityId && ov.locations.length > 0) {
        setSelectedFacilityId(ov.locations[0].facility_id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load operator telemetry.");
    } finally {
      setLoading(false);
    }
  }, [selectedFacilityId]);

  const loadSlots = useCallback(async (facId: number) => {
    try {
      const data = await apiRequest<ParkingSlot[]>(`/api/operator/facilities/${facId}/slots`);
      setSlots(data);
    } catch {
      setSlots([]);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (selectedFacilityId) {
      loadSlots(selectedFacilityId);
    }
  }, [selectedFacilityId, loadSlots]);

  const handleCycleSlot = async (slot: ParkingSlot) => {
    const order: ParkingSlot["status"][] = ["available", "occupied", "maintenance"];
    const nextIdx = (order.indexOf(slot.status) + 1) % order.length;
    const nextStatus = order[nextIdx];
    try {
      await apiRequest(`/api/operator/slots/${slot.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      if (selectedFacilityId) await loadSlots(selectedFacilityId);
      await loadOverview();
      setSlotNotice(`Bay ${slot.slot_code} updated to ${nextStatus.toUpperCase()} in PostgreSQL`);
      setTimeout(() => setSlotNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update bay status.");
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFacilityId || !newSlotCode.trim()) return;
    setAddingSlot(true);
    try {
      await apiRequest(`/api/operator/facilities/${selectedFacilityId}/slots`, {
        method: "POST",
        body: JSON.stringify({
          slot_code: newSlotCode.trim().toUpperCase(),
          floor: newSlotFloor,
          zone_label: "Zone A",
          slot_type: newSlotType,
          price_multiplier: newSlotType === "ev" ? 1.15 : newSlotType === "vip" ? 1.25 : 1.0,
        }),
      });
      setNewSlotCode("");
      await loadSlots(selectedFacilityId);
      await loadOverview();
      setSlotNotice(`Added new ${newSlotType.toUpperCase()} bay to facility inventory.`);
      setTimeout(() => setSlotNotice(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add slot.");
    } finally {
      setAddingSlot(false);
    }
  };

  const handleSimulatePulse = async () => {
    setPulsing(true);
    try {
      await apiRequest("/api/facilities/simulate-pulse", { method: "POST" });
      await loadOverview();
      if (selectedFacilityId) await loadSlots(selectedFacilityId);
    } finally {
      setPulsing(false);
    }
  };

  if (loading && !overview) {
    return (
      <div className="space-y-6">
        <LoadingGrid cards={4} />
        <div className="h-80 rounded-3xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-extrabold text-slate-900">
            Operator Live Occupancy & Bay Command
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor simulated slot utilization, revenue trends, peak demand hours & manage live PostgreSQL bay inventory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSimulatePulse}
            disabled={pulsing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold cursor-pointer"
          >
            <Radio className={`w-3.5 h-3.5 text-amber-600 ${pulsing ? "animate-spin" : ""}`} />
            {pulsing ? "Simulating..." : "Simulate Traffic Tick"}
          </button>
          <button
            onClick={onGoAiPricing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Open AI Demand & Pricing →
          </button>
        </div>
      </div>

      <SyntheticNotice text={overview?.disclaimer} compact />
      {error && <ErrorBanner message={error} onRetry={loadOverview} />}

      {/* KPI Cards */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <KpiCard
            label="Total Managed Slots"
            value={overview.summary.total_slots}
            sublabel={`Across ${overview.summary.total_facilities} NCR hubs`}
            icon={<Layers className="w-5 h-5" />}
            accent="slate"
          />
          <KpiCard
            label="Occupied + Reserved"
            value={overview.summary.occupied_slots + overview.summary.reserved_slots}
            sublabel={`${overview.summary.reserved_slots} QR pre-booked`}
            delta={`${overview.summary.occupancy_rate_pct}% util`}
            deltaPositive={overview.summary.occupancy_rate_pct >= 55}
            icon={<Activity className="w-5 h-5" />}
            accent="blue"
          />
          <KpiCard
            label="Available Bays (Sim)"
            value={overview.summary.available_slots}
            sublabel={`${overview.summary.maintenance_slots} in maintenance`}
            icon={<CheckCircle2 className="w-5 h-5" />}
            accent="emerald"
          />
          <KpiCard
            label="30-Day Gross Revenue"
            value={formatINR(overview.summary.revenue_30d)}
            sublabel={`${overview.summary.bookings_30d} confirmed bookings`}
            icon={<IndianRupee className="w-5 h-5" />}
            accent="emerald"
          />
          <KpiCard
            label="Rev / Available Slot"
            value={formatINR(overview.summary.avg_rev_per_slot_30d)}
            sublabel={`24h rev: ${formatINR(overview.summary.revenue_24h)}`}
            icon={<Building2 className="w-5 h-5" />}
            accent="amber"
          />
        </div>
      )}

      {/* Charts Row: Revenue & Bookings Trend + Peak-Hour Heatmap */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                14-Day Booking Volume & Revenue Trend
              </h2>
              <p className="text-[11px] text-slate-500">
                Daily realized booking revenue (₹) vs confirmed reservations
              </p>
            </div>
            <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-lg bg-slate-100 text-slate-600">
              Synthetic + Live DB
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trends} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => `₹${v}`} axisLine={false} tickLine={false} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0", fontSize: "12px" }}
                />
                <Bar yAxisId="right" dataKey="bookings" name="Bookings" fill="#93c5fd" radius={[6, 6, 0, 0]} maxBarSize={24} />
                <Line yAxisId="left" type="monotone" dataKey="revenue" name="Revenue (₹)" stroke="#059669" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Peak-Hour Analysis 7x24 Heatmap */}
        <div className="xl:col-span-6 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-rose-500" />
                Peak-Hour Demand Heatmap (7 Days × 24 Hours)
              </h2>
              <p className="text-[11px] text-slate-500">
                Average occupancy intensity by day of week and hour (IST)
              </p>
            </div>
            {heatmap && (
              <div className="flex flex-wrap gap-1">
                {heatmap.top_peak_hours.slice(0, 3).map((p) => (
                  <span
                    key={p.hour}
                    className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold font-mono-num"
                  >
                    {p.label} ({p.avg_occupancy_pct}%)
                  </span>
                ))}
              </div>
            )}
          </div>

          {heatmap && (
            <div className="overflow-x-auto">
              <div className="min-w-[500px] space-y-1">
                <div className="grid grid-cols-[38px_repeat(24,minmax(0,1fr))] gap-0.5 text-[9px] text-slate-400 font-mono-num text-center mb-1">
                  <span />
                  {Array.from({ length: 24 }).map((_, h) => (
                    <span key={h}>{h % 3 === 0 ? `${h}` : ""}</span>
                  ))}
                </div>
                {heatmap.heatmap.map((row) => (
                  <div
                    key={row.day}
                    className="grid grid-cols-[38px_repeat(24,minmax(0,1fr))] gap-0.5 items-center"
                  >
                    <span className="text-[10px] font-bold text-slate-600">{row.day}</span>
                    {row.hours.map((cell) => (
                      <div
                        key={cell.hour}
                        title={`${row.day} ${cell.hour}:00 IST — ${cell.occupancy_pct}% avg simulated occupancy`}
                        className={`h-6 rounded-sm flex items-center justify-center text-[8px] font-mono-num font-bold ${heatCellColor(
                          cell.occupancy_pct
                        )}`}
                      >
                        {cell.occupancy_pct >= 80 ? Math.round(cell.occupancy_pct) : ""}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-end gap-3 text-[10px] text-slate-500">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-100" /> &lt;35%</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-emerald-200" /> 35–54%</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-amber-200" /> 55–71%</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-amber-500" /> 72–84%</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-xs bg-rose-600" /> 85%+ Peak</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Location-Wise Performance Table */}
      {overview && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Location-Wise Performance</h2>
              <p className="text-[11px] text-slate-500">
                Click any facility row to inspect & manage its individual bays below
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Facility</th>
                  <th className="py-3 px-3">Simulated Occupancy</th>
                  <th className="py-3 px-3">Free / Total</th>
                  <th className="py-3 px-3">Tariff</th>
                  <th className="py-3 px-3">30d Bookings</th>
                  <th className="py-3 px-3">30d Revenue</th>
                  <th className="py-3 px-3">Rev / Slot</th>
                  <th className="py-3 px-4">Peak Window</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.locations.map((loc) => {
                  const active = loc.facility_id === selectedFacilityId;
                  return (
                    <tr
                      key={loc.facility_id}
                      onClick={() => setSelectedFacilityId(loc.facility_id)}
                      className={`cursor-pointer transition-colors ${
                        active ? "bg-emerald-50/50" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{loc.name}</p>
                        <p className="text-[11px] text-slate-500">{loc.zone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                loc.occupancy_pct >= 80
                                  ? "bg-rose-500"
                                  : loc.occupancy_pct >= 60
                                  ? "bg-amber-500"
                                  : "bg-emerald-500"
                              }`}
                              style={{ width: `${Math.min(100, loc.occupancy_pct)}%` }}
                            />
                          </div>
                          <span className="font-mono-num font-bold text-slate-800">
                            {loc.occupancy_pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono-num">
                        <span className="font-bold text-emerald-700">{loc.available_slots}</span>
                        <span className="text-slate-400"> / {loc.total_slots}</span>
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold">
                        {formatINR(loc.current_hourly_rate)}/hr
                        {loc.dynamic_pricing_enabled && (
                          <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-sans">
                            AI
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-semibold">{loc.bookings_30d}</td>
                      <td className="py-3 px-3 font-mono-num font-bold text-slate-900">
                        {formatINR(loc.revenue_30d)}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-slate-700">
                        {formatINR(loc.revenue_per_slot)}
                      </td>
                      <td className="py-3 px-4">
                        <DemandBadge level={loc.demand_level} />
                        <span className="ml-2 text-[11px] text-slate-500 font-mono-num">
                          {loc.peak_hour_label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Interactive Slot Grid Manager */}
      {overview && selectedFacilityId && (
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-slate-600" />
                Live Bay Inventory Manager —{" "}
                {overview.locations.find((l) => l.facility_id === selectedFacilityId)?.name}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Click any bay tile to toggle status (Available → Occupied → Maintenance) directly in PostgreSQL, or add a new bay.
              </p>
            </div>

            <form onSubmit={handleAddSlot} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newSlotCode}
                onChange={(e) => setNewSlotCode(e.target.value)}
                placeholder="New code (e.g. EV-99)"
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-mono-num uppercase w-36"
              />
              <select
                value={newSlotFloor}
                onChange={(e) => setNewSlotFloor(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="B1">B1</option>
                <option value="B2">B2</option>
                <option value="L1">L1</option>
              </select>
              <select
                value={newSlotType}
                onChange={(e) => setNewSlotType(e.target.value as typeof newSlotType)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="ev">EV Bay</option>
                <option value="standard">Standard</option>
                <option value="vip">VIP</option>
                <option value="compact">Compact</option>
              </select>
              <button
                type="submit"
                disabled={addingSlot || !newSlotCode.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Add Bay
              </button>
            </form>
          </div>

          {slotNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-800">
              {slotNotice}
            </div>
          )}

          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12 gap-2">
            {slots.map((slot) => {
              const cls =
                slot.status === "available"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900 hover:border-emerald-500"
                  : slot.status === "reserved"
                  ? "bg-blue-50 border-blue-200 text-blue-900 hover:border-blue-500"
                  : slot.status === "occupied"
                  ? "bg-slate-800 border-slate-800 text-white hover:bg-slate-700"
                  : "bg-amber-50 border-amber-300 text-amber-900 hover:border-amber-500";
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => handleCycleSlot(slot)}
                  title={`${slot.slot_code} (${slot.floor}, ${slot.slot_type}) — ${slot.status}. Click to cycle.`}
                  className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${cls}`}
                >
                  <div className="text-[11px] font-bold font-mono-num">{slot.slot_code}</div>
                  <div className="text-[9px] uppercase opacity-80 truncate">
                    {slot.status === "maintenance" ? "MAINT" : slot.status}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
