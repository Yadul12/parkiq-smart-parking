import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarClock,
  Car,
  CheckCircle2,
  MapPin,
  QrCode,
  RotateCcw,
  Ticket,
  XCircle,
} from "lucide-react";
import { apiRequest, formatINR, getSessionId } from "../../api/client";
import type { Booking, FacilityDetail } from "../../types";
import { BookingModal } from "../../components/BookingModal";
import { QrPassModal } from "../../components/QrPassModal";
import { EmptyState, ErrorBanner, KpiCard } from "../../components/ui/Primitives";

export const MyBookingsPage: React.FC<{ onGoDiscover: () => void }> = ({ onGoDiscover }) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [filter, setFilter] = useState<"all" | "active" | "completed" | "cancelled">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrBooking, setQrBooking] = useState<Booking | null>(null);
  const [rebookFacility, setRebookFacility] = useState<FacilityDetail | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<Booking[]>("/api/bookings/me");
      setBookings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load your bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancel = async (booking: Booking) => {
    setCancellingId(booking.id);
    try {
      await apiRequest(`/api/bookings/${booking.id}/cancel`, {
        method: "POST",
        body: JSON.stringify({
          reason: "Cancelled by customer via My Bookings",
          session_id: getSessionId(),
        }),
      });
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancellation failed.");
    } finally {
      setCancellingId(null);
    }
  };

  const handleBookAgain = async (facilityId: number) => {
    try {
      const detail = await apiRequest<FacilityDetail>(`/api/facilities/${facilityId}`);
      setRebookFacility(detail);
    } catch {
      onGoDiscover();
    }
  };

  const filtered = bookings.filter((b) => {
    if (filter === "active") return b.status === "confirmed" || b.status === "active";
    if (filter === "completed") return b.status === "completed";
    if (filter === "cancelled") return b.status === "cancelled";
    return true;
  });

  const activeCount = bookings.filter((b) => b.status === "confirmed" || b.status === "active").length;
  const totalSpend = bookings
    .filter((b) => b.status !== "cancelled")
    .reduce((acc, b) => acc + b.total_amount, 0);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-extrabold text-slate-900">
            My Bookings & Express QR Passes
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage upcoming bay reservations, scan simulated QR passes, cancel with instant refund, or re-book in one tap.
          </p>
        </div>
        <button
          onClick={onGoDiscover}
          className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer self-start"
        >
          + Book New Parking Bay
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Active QR Passes"
          value={activeCount}
          sublabel="Ready for express gate entry"
          icon={<QrCode className="w-5 h-5" />}
          accent="emerald"
        />
        <KpiCard
          label="Total Reservations"
          value={bookings.length}
          sublabel={`${bookings.filter((b) => b.is_repeat_booking).length} repeat bookings tracked`}
          icon={<Ticket className="w-5 h-5" />}
          accent="blue"
        />
        <KpiCard
          label="Total Spend (Simulated)"
          value={formatINR(totalSpend)}
          sublabel="Excludes refunded cancellations"
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="slate"
        />
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 w-fit">
        {(
          [
            { id: "all", label: `All (${bookings.length})` },
            { id: "active", label: `Active (${activeCount})` },
            { id: "completed", label: "Completed" },
            { id: "cancelled", label: "Cancelled" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setFilter(t.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filter === t.id ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadBookings} />}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No bookings in this view"
          description="Explore NCR smart parking hubs on the map and reserve a guaranteed QR bay."
          actionLabel="Discover Nearby Parking"
          onAction={onGoDiscover}
        />
      ) : (
        <div className="space-y-3.5">
          {filtered.map((b) => {
            const isActive = b.status === "confirmed" || b.status === "active";
            const statusColor =
              b.status === "cancelled"
                ? "bg-rose-50 text-rose-700 border-rose-200"
                : isActive
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-100 text-slate-700 border-slate-200";
            return (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <img
                    src={b.facility_image}
                    alt={b.facility_name}
                    className="w-20 h-20 rounded-2xl object-cover shrink-0 border border-slate-200 hidden sm:block"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${statusColor}`}
                      >
                        {b.status}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-slate-700">
                        {b.booking_code}
                      </span>
                      {b.is_repeat_booking && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
                          Repeat Booking
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{b.facility_name}</h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> Bay{" "}
                        <strong className="text-slate-800">{b.slot_code || "Auto"}</strong> (
                        {b.slot_floor || "B1"})
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Car className="w-3.5 h-3.5" /> {b.vehicle_number} ({b.vehicle_type})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5" />{" "}
                        {new Date(b.start_time).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        · {b.duration_hours}h
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                  <div className="text-left lg:text-right mr-2">
                    <p className="text-lg font-bold font-mono-num text-slate-900">
                      {formatINR(b.total_amount)}
                    </p>
                    <p className="text-[11px] text-slate-500 uppercase">
                      {b.payment_status} · {b.payment_method || "UPI"}
                    </p>
                  </div>

                  {b.status !== "cancelled" && (
                    <button
                      onClick={() => setQrBooking(b)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-emerald-400" /> View QR Pass
                    </button>
                  )}

                  {isActive && (
                    <button
                      onClick={() => handleCancel(b)}
                      disabled={cancellingId === b.id}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      {cancellingId === b.id ? "Cancelling..." : "Cancel"}
                    </button>
                  )}

                  <button
                    onClick={() => handleBookAgain(b.facility_id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Book Again
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {qrBooking && <QrPassModal booking={qrBooking} onClose={() => setQrBooking(null)} />}

      {rebookFacility && (
        <BookingModal
          facility={rebookFacility}
          onClose={() => setRebookFacility(null)}
          onBooked={() => {
            loadBookings();
          }}
        />
      )}
    </div>
  );
};
