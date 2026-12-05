import React, { useCallback, useEffect, useState } from "react";
import {
  MapPin,
  Radio,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Zap,
  Navigation,
} from "lucide-react";
import { apiRequest, formatINR, trackEvent } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import type { AiRecommendationItem, Booking, FacilityDetail, FacilitySummary } from "../../types";
import { ParkingMap } from "../../components/ParkingMap";
import { BookingModal } from "../../components/BookingModal";
import {
  DemandBadge,
  EmptyState,
  ErrorBanner,
  SyntheticNotice,
} from "../../components/ui/Primitives";
import { FacilityDetailModal } from "./FacilityDetailModal";

const HUB_ANCHORS: { label: string; lat: number; lng: number }[] = [
  { label: "CyberHub, Gurugram", lat: 28.495, lng: 77.0895 },
  { label: "Aerocity IGI T3", lat: 28.5526, lng: 77.1211 },
  { label: "Connaught Place, Delhi", lat: 28.6315, lng: 77.2167 },
  { label: "Saket, South Delhi", lat: 28.5285, lng: 77.219 },
];

export const DiscoverPage: React.FC<{ onGoToBookings: () => void }> = ({ onGoToBookings }) => {
  const { user } = useAuth();
  const [facilities, setFacilities] = useState<FacilitySummary[]>([]);
  const [recommendations, setRecommendations] = useState<AiRecommendationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [query, setQuery] = useState("");
  const [anchorIdx, setAnchorIdx] = useState(0);
  const [maxPrice, setMaxPrice] = useState(200);
  const [maxDistance, setMaxDistance] = useState(25);
  const [amenity, setAmenity] = useState("all");
  const [sortBy, setSortBy] = useState("ai_recommended");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Modals & Pulse Simulation
  const [detailFacilityId, setDetailFacilityId] = useState<number | null>(null);
  const [bookingTarget, setBookingTarget] = useState<{
    detail: FacilityDetail;
    slotId?: number;
  } | null>(null);
  const [pulsing, setPulsing] = useState(false);
  const [pulseMsg, setPulseMsg] = useState<string | null>(null);

  const anchor = HUB_ANCHORS[anchorIdx];

  const loadData = useCallback(
    async (recordSearch = false) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          user_lat: String(anchor.lat),
          user_lng: String(anchor.lng),
          max_price: String(maxPrice),
          max_distance_km: String(maxDistance),
          sort_by: sortBy,
        });
        if (query.trim()) params.set("q", query.trim());
        if (amenity !== "all") params.set("amenity", amenity);
        if (user?.vehicle_type) params.set("vehicle_type", user.vehicle_type);

        const [facs, recs] = await Promise.all([
          apiRequest<FacilitySummary[]>(`/api/facilities?${params.toString()}`),
          apiRequest<{ recommendations: AiRecommendationItem[] }>(
            `/api/ai/recommendations?user_lat=${anchor.lat}&user_lng=${anchor.lng}&limit=3`
          ),
        ]);

        setFacilities(facs);
        setRecommendations(recs.recommendations);
        if (facs.length > 0 && !selectedId) {
          setSelectedId(facs[0].id);
        }
        if (recordSearch) {
          trackEvent("search_initiated", {
            properties: {
              query: query.trim() || anchor.label,
              max_price: maxPrice,
              max_distance_km: maxDistance,
              amenity,
              sort_by: sortBy,
              results_count: facs.length,
            },
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load parking facilities.");
      } finally {
        setLoading(false);
      }
    },
    [anchor.lat, anchor.lng, anchor.label, maxPrice, maxDistance, amenity, sortBy, query, user?.vehicle_type]
  );

  useEffect(() => {
    loadData(true);
  }, [anchorIdx, maxPrice, maxDistance, amenity, sortBy]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData(true);
  };

  const handleSimulatePulse = async () => {
    setPulsing(true);
    try {
      const res = await apiRequest<{ updated_slots: number }>("/api/facilities/simulate-pulse", {
        method: "POST",
      });
      setPulseMsg(`Simulated pulse updated ${res.updated_slots} bay statuses across NCR hubs`);
      await loadData(false);
      setTimeout(() => setPulseMsg(null), 3800);
    } finally {
      setPulsing(false);
    }
  };

  const handleQuickBookFromCard = async (facilityId: number) => {
    try {
      const detail = await apiRequest<FacilityDetail>(`/api/facilities/${facilityId}`);
      setBookingTarget({ detail });
    } catch {
      setDetailFacilityId(facilityId);
    }
  };

  const handleBooked = (_booking: Booking) => {
    loadData(false);
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Top Search + Filter Control Bar */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-display font-extrabold text-slate-900">
              Find & Reserve Smart Parking
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare simulated availability, forecasted congestion, EV charging & guaranteed QR entry across Delhi NCR.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSimulatePulse}
              disabled={pulsing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition-colors cursor-pointer"
            >
              <Radio className={`w-3.5 h-3.5 text-amber-600 ${pulsing ? "animate-spin" : ""}`} />
              {pulsing ? "Updating Telemetry..." : "Simulate Availability Pulse"}
            </button>
          </div>
        </div>

        {pulseMsg && (
          <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
            {pulseMsg}
          </div>
        )}

        {/* Search Form & Quick Anchors */}
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search CyberHub, Aerocity, Metro, EV Charging..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
          </div>
          <div className="md:col-span-3 relative">
            <Navigation className="w-4 h-4 text-blue-500 absolute left-3.5 top-3" />
            <select
              value={anchorIdx}
              onChange={(e) => setAnchorIdx(Number(e.target.value))}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-700"
            >
              {HUB_ANCHORS.map((a, idx) => (
                <option key={a.label} value={idx}>
                  Near: {a.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-700"
            >
              <option value="ai_recommended">Sort: AI Match</option>
              <option value="price_asc">Lowest Price</option>
              <option value="distance">Nearest First</option>
              <option value="availability">Most Available</option>
              <option value="rating">Highest Rated</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Search Hubs
            </button>
          </div>
        </form>

        {/* Fine-Grained Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 inline-flex items-center gap-1 mr-1">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Amenities:
            </span>
            {["all", "EV Fast Charging", "Covered", "Valet Available", "Metro Connected"].map(
              (am) => (
                <button
                  key={am}
                  type="button"
                  onClick={() => setAmenity(am)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    amenity === am
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {am === "all" ? "All Facilities" : am}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-2">
              <span className="font-medium">Max Price:</span>
              <input
                type="range"
                min={50}
                max={200}
                step={10}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="w-24 accent-emerald-600"
              />
              <span className="font-mono-num font-bold text-slate-900 w-14">₹{maxPrice}/hr</span>
            </label>
            <label className="flex items-center gap-2">
              <span className="font-medium">Radius:</span>
              <input
                type="range"
                min={4}
                max={30}
                step={2}
                value={maxDistance}
                onChange={(e) => setMaxDistance(Number(e.target.value))}
                className="w-24 accent-blue-600"
              />
              <span className="font-mono-num font-bold text-slate-900 w-10">{maxDistance} km</span>
            </label>
          </div>
        </div>
      </div>

      {/* Personalized AI Recommendations Strip */}
      {recommendations.length > 0 && (
        <section className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 rounded-3xl p-5 text-white shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold">
                  AI Personalized Picks for {user?.full_name.split(" ")[0] || "You"} ({user?.vehicle_type || "4W"})
                </h2>
                <p className="text-[11px] text-slate-400">
                  Ranked by predicted arrival availability, corridor price value, distance & amenity affinity
                </p>
              </div>
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/10 text-amber-300 border border-white/10 self-start">
              Explainable AI · Simulated Data
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recommendations.map((rec, idx) => (
              <div
                key={rec.facility_id}
                className="bg-white/6 hover:bg-white/10 border border-white/10 rounded-2xl p-3.5 transition-all flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                      #{idx + 1} Match · {Math.round(rec.ai_match_score)}%
                    </span>
                    <span className="font-mono-num text-sm font-bold text-white">
                      {formatINR(rec.current_hourly_rate)}/hr
                    </span>
                  </div>
                  <h3 className="font-bold text-sm mt-2 line-clamp-1">{rec.name}</h3>
                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                    {rec.explainable_reason}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-[11px] text-emerald-300 font-semibold font-mono-num">
                    {rec.available_slots} free · {rec.distance_km} km
                  </span>
                  <button
                    onClick={() => setDetailFacilityId(rec.facility_id)}
                    className="text-xs font-bold text-white hover:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Inspect & Book →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <SyntheticNotice compact />

      {error && <ErrorBanner message={error} onRetry={() => loadData(false)} />}

      {/* Main Split Map + Listings Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Facility Cards List */}
        <div className="lg:col-span-6 xl:col-span-5 space-y-3.5 max-h-[680px] overflow-y-auto pr-1">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 p-4 animate-pulse h-40" />
            ))
          ) : facilities.length === 0 ? (
            <EmptyState
              title="No parking hubs match your filters"
              description="Try expanding your search radius, increasing the max hourly budget, or clearing the amenity filter."
              actionLabel="Reset All Filters"
              onAction={() => {
                setQuery("");
                setMaxPrice(200);
                setMaxDistance(30);
                setAmenity("all");
              }}
            />
          ) : (
            facilities.map((fac) => {
              const isSelected = fac.id === selectedId;
              return (
                <div
                  key={fac.id}
                  onClick={() => setSelectedId(fac.id)}
                  className={`bg-white rounded-2xl border transition-all overflow-hidden cursor-pointer ${
                    isSelected
                      ? "border-slate-900 ring-2 ring-slate-900/10 shadow-md"
                      : "border-slate-200/90 hover:border-slate-300 shadow-2xs"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row">
                    <div className="sm:w-40 h-36 sm:h-auto relative shrink-0 bg-slate-900">
                      <img
                        src={fac.image_url}
                        alt={fac.name}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-slate-950/80 text-white text-[10px] font-bold">
                        AI {Math.round(fac.ai_match_score || 85)}%
                      </span>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-2.5 min-w-0">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-bold text-sm text-slate-900 truncate">
                              {fac.name}
                            </h3>
                            <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {fac.zone} · {fac.distance_km ?? "–"} km
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-base font-bold font-mono-num text-slate-900">
                              {formatINR(fac.current_hourly_rate)}
                              <span className="text-[10px] font-normal text-slate-500">/hr</span>
                            </p>
                            {fac.dynamic_pricing_enabled && (
                              <span className="text-[9px] font-bold uppercase text-blue-600">
                                Dynamic AI
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <DemandBadge level={fac.demand_level} />
                          <span className="text-[11px] font-bold font-mono-num text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            {fac.available_slots}/{fac.total_slots} sim free
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-600">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-400" /> {fac.rating}
                          </span>
                          {fac.amenities.includes("EV Fast Charging") && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                              <Zap className="w-3 h-3" /> EV
                            </span>
                          )}
                        </div>

                        {fac.ai_reason && (
                          <p className="mt-2 text-[11px] text-slate-600 line-clamp-1">
                            <Sparkles className="w-3 h-3 inline text-emerald-600 mr-1" />
                            {fac.ai_reason}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailFacilityId(fac.id);
                          }}
                          className="flex-1 py-1.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Forecast & Photos
                        </button>
                        <button
                          type="button"
                          disabled={fac.available_slots === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleQuickBookFromCard(fac.id);
                          }}
                          className="flex-1 py-1.5 px-3 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                        >
                          Book Bay →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Interactive Leaflet Map */}
        <div className="lg:col-span-6 xl:col-span-7 h-[520px] lg:h-[680px] sticky top-20">
          <ParkingMap
            facilities={facilities}
            selectedId={selectedId}
            onSelect={(f) => setSelectedId(f.id)}
            onOpenDetail={(f) => setDetailFacilityId(f.id)}
            anchorCenter={[anchor.lat, anchor.lng]}
            maxDistanceKm={maxDistance}
          />
        </div>
      </div>

      {/* Modals */}
      {detailFacilityId !== null && (
        <FacilityDetailModal
          facilityId={detailFacilityId}
          onClose={() => setDetailFacilityId(null)}
          onStartBooking={(detail, slotId) => {
            setDetailFacilityId(null);
            setBookingTarget({ detail, slotId });
          }}
        />
      )}

      {bookingTarget && (
        <BookingModal
          facility={bookingTarget.detail}
          initialSlotId={bookingTarget.slotId}
          onClose={() => setBookingTarget(null)}
          onBooked={(b) => {
            handleBooked(b);
          }}
        />
      )}
    </div>
  );
};
