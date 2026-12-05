import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Wallet,
  X,
  Zap,
  Car,
} from "lucide-react";
import { apiRequest, formatINR, getSessionId, trackEvent } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { Booking, FacilityDetail, ParkingSlot } from "../types";
import { SyntheticNotice } from "./ui/Primitives";

interface BookingModalProps {
  facility: FacilityDetail;
  initialSlotId?: number | null;
  onClose: () => void;
  onBooked: (booking: Booking) => void;
}

const PROMOS = [
  { code: "PARKIQ10", label: "10% off" },
  { code: "EVGREEN15", label: "15% EV" },
  { code: "PARKPLUS20", label: "20% VIP" },
];

export const BookingModal: React.FC<BookingModalProps> = ({
  facility,
  initialSlotId = null,
  onClose,
  onBooked,
}) => {
  const { user } = useAuth();
  const availableSlots = facility.slots.filter((s) => s.status === "available");

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(
    initialSlotId || availableSlots[0]?.id || null
  );
  const [durationHours, setDurationHours] = useState<number>(2);
  const [startOffsetMins, setStartOffsetMins] = useState<number>(15);
  const [vehicleNumber, setVehicleNumber] = useState<string>(user?.vehicle_number || "HR 26 EV 9042");
  const [vehicleType, setVehicleType] = useState<string>(user?.vehicle_type || "4W");
  const [promoCode, setPromoCode] = useState<string>("");
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; pct: number } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"upi" | "card" | "wallet" | "fastag_sim">("upi");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  useEffect(() => {
    trackEvent("booking_initiated", {
      facility_id: facility.id,
      properties: { vehicle_type: vehicleType, base_rate: facility.current_hourly_rate },
    });
  }, [facility.id]);

  const selectedSlot: ParkingSlot | undefined = facility.slots.find((s) => s.id === selectedSlotId);
  const effectiveRate = Math.round(facility.current_hourly_rate * (selectedSlot?.price_multiplier ?? 1.0));
  const subtotal = effectiveRate * durationHours;
  const platformFee = 12;
  const discount = appliedPromo ? Math.round(subtotal * appliedPromo.pct) : 0;
  const grandTotal = Math.max(20, subtotal + platformFee - discount);

  const handleApplyPromo = (codeOverride?: string) => {
    const clean = (codeOverride ?? promoCode).trim().toUpperCase();
    const map: Record<string, number> = { PARKIQ10: 0.1, EVGREEN15: 0.15, PARKPLUS20: 0.2 };
    if (map[clean]) {
      setPromoCode(clean);
      setAppliedPromo({ code: clean, pct: map[clean] });
      setError(null);
    } else {
      setAppliedPromo(null);
      setError("Invalid promo code. Try PARKIQ10, EVGREEN15, or PARKPLUS20.");
    }
  };

  const handleConfirmAndPay = async () => {
    setError(null);
    if (!vehicleNumber.trim() || vehicleNumber.trim().length < 4) {
      setError("Please enter a valid vehicle registration number.");
      return;
    }
    setSubmitting(true);
    try {
      const startDate = new Date(Date.now() + startOffsetMins * 60 * 1000).toISOString();
      const created = await apiRequest<Booking>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          facility_id: facility.id,
          slot_id: selectedSlotId,
          vehicle_number: vehicleNumber.trim().toUpperCase(),
          vehicle_type: vehicleType,
          start_time: startDate,
          duration_hours: durationHours,
          payment_method: paymentMethod,
          promo_code: appliedPromo?.code || null,
          session_id: getSessionId(),
        }),
      });
      setConfirmedBooking(created);
      setStep(3);
      onBooked(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-fade-up my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
              {step === 1
                ? "Step 1 of 2 · Configure & Pick Bay"
                : step === 2
                ? "Step 2 of 2 · Simulated Checkout"
                : "Booking Confirmed · QR Pass Ready"}
            </p>
            <h3 className="text-lg font-bold mt-0.5">{facility.name}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {step === 1 && (
            <>
              <SyntheticNotice
                compact
                text="Bay map reflects simulated availability for interactive booking demonstration."
              />

              {/* Vehicle & Timing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Vehicle Registration
                  </label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="HR 26 EV 9042"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono-num uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Vehicle Type
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {["4W", "EV", "2W"].map((vt) => (
                      <button
                        key={vt}
                        type="button"
                        onClick={() => setVehicleType(vt)}
                        className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          vehicleType === vt
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {vt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Arrival Time
                  </label>
                  <select
                    value={startOffsetMins}
                    onChange={(e) => setStartOffsetMins(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  >
                    <option value={15}>In 15 minutes (Express)</option>
                    <option value={30}>In 30 minutes</option>
                    <option value={60}>In 1 hour</option>
                    <option value={120}>In 2 hours</option>
                    <option value={180}>In 3 hours</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Parking Duration ({durationHours} hr{durationHours > 1 ? "s" : ""})
                  </label>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 6, 8].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setDurationHours(h)}
                        className={`flex-1 py-2.5 rounded-xl text-xs font-bold border font-mono-num cursor-pointer ${
                          durationHours === h
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive Slot Picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Choose Available Bay ({availableSlots.length} simulated free)
                  </label>
                  <span className="text-[11px] text-slate-500 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="w-3 h-3 text-emerald-600" /> EV Bay (+15%)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-500" /> VIP (+25%)
                    </span>
                  </span>
                </div>
                {availableSlots.length === 0 ? (
                  <p className="text-xs text-rose-600 bg-rose-50 p-3 rounded-xl border border-rose-200">
                    No simulated slots are open right now. Please pick another facility.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 rounded-2xl border border-slate-200">
                    {availableSlots.slice(0, 24).map((slot) => {
                      const active = slot.id === selectedSlotId;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSelectedSlotId(slot.id)}
                          className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                            active
                              ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                              : "bg-white text-slate-700 border-slate-200 hover:border-emerald-400"
                          }`}
                        >
                          <div className="text-[11px] font-bold font-mono-num">{slot.slot_code}</div>
                          <div
                            className={`text-[10px] mt-0.5 uppercase ${
                              active ? "text-emerald-300" : "text-slate-400"
                            }`}
                          >
                            {slot.slot_type}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Price Preview Bar */}
              <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-400">
                    {formatINR(effectiveRate)}/hr × {durationHours}h + ₹12 platform fee
                  </p>
                  <p className="text-2xl font-bold font-mono-num mt-0.5">{formatINR(grandTotal)}</p>
                </div>
                <button
                  type="button"
                  disabled={availableSlots.length === 0}
                  onClick={() => setStep(2)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer disabled:opacity-40"
                >
                  Continue to Checkout →
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="rounded-2xl bg-blue-50 border border-blue-200 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-blue-900">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  <strong>Simulated Checkout:</strong> Instant demo payment — no real bank or card
                  transaction is processed.
                </span>
              </div>

              {/* Promo Code */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Promo Code (Optional)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Enter PARKIQ10, EVGREEN15, or PARKPLUS20"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono-num uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyPromo()}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                <div className="flex gap-2 mt-2">
                  {PROMOS.map((p) => (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => handleApplyPromo(p.code)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold hover:bg-emerald-100 cursor-pointer"
                    >
                      {p.code} ({p.label})
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Select Simulated Payment Method
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: "upi", label: "UPI Express", desc: "GPay / PhonePe / Paytm", icon: <Smartphone className="w-4 h-4" /> },
                    { id: "fastag_sim", label: "FASTag Wallet", desc: "Auto barrier debit (Sim)", icon: <Car className="w-4 h-4" /> },
                    { id: "card", label: "Credit / Debit Card", desc: "Visa •• 4242 (Sim)", icon: <CreditCard className="w-4 h-4" /> },
                    { id: "wallet", label: "ParkIQ Wallet", desc: "Balance: ₹2,500 (Sim)", icon: <Wallet className="w-4 h-4" /> },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                        paymentMethod === m.id
                          ? "border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div className="p-2 rounded-lg bg-slate-100 text-slate-700">{m.icon}</div>
                      <div>
                        <p className="text-xs font-bold text-slate-900">{m.label}</p>
                        <p className="text-[11px] text-slate-500">{m.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Order Summary */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>
                    Bay {selectedSlot?.slot_code || "Auto"} ({durationHours}h @ {formatINR(effectiveRate)}/hr)
                  </span>
                  <span className="font-mono-num font-semibold">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Platform & QR Access Fee</span>
                  <span className="font-mono-num font-semibold">{formatINR(platformFee)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Promo Discount ({appliedPromo?.code})</span>
                    <span className="font-mono-num">-{formatINR(discount)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 pt-2.5 flex justify-between text-sm font-bold text-slate-900">
                  <span>Total Payable (Simulated)</span>
                  <span className="font-mono-num text-base">{formatINR(grandTotal)}</span>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmAndPay}
                  className="flex-1 py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Confirming & Generating QR..." : `Pay ${formatINR(grandTotal)} & Reserve Bay`}
                </button>
              </div>
            </>
          )}

          {step === 3 && confirmedBooking && (
            <div className="text-center space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" /> Reservation Confirmed & Logged to Analytics
              </div>
              <div className="flex flex-col items-center bg-slate-50 rounded-2xl p-5 border border-slate-200">
                <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200">
                  <QRCodeSVG value={confirmedBooking.qr_payload} size={172} level="M" />
                </div>
                <p className="mt-3 text-base font-bold text-slate-900 font-mono-num">
                  {confirmedBooking.booking_code}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bay <strong>{confirmedBooking.slot_code}</strong> ({confirmedBooking.slot_floor}) ·{" "}
                  {confirmedBooking.vehicle_number} · Paid {formatINR(confirmedBooking.total_amount)}
                </p>
                {confirmedBooking.is_repeat_booking && (
                  <span className="mt-2 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold">
                    Repeat Customer Booking Recorded
                  </span>
                )}
              </div>
              <button
                onClick={onClose}
                className="w-full py-3 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 cursor-pointer"
              >
                Done · View in My Bookings
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
