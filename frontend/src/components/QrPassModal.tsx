import React, { useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  Clock,
  MapPin,
  QrCode,
  ShieldCheck,
  X,
  Car,
  Sparkles,
} from "lucide-react";
import { apiRequest, formatINR } from "../api/client";
import type { Booking } from "../types";

export const QrPassModal: React.FC<{
  booking: Booking;
  onClose: () => void;
}> = ({ booking, onClose }) => {
  const [verifying, setVerifying] = useState(false);
  const [scanResult, setScanResult] = useState<{ valid: boolean; message: string } | null>(null);

  const handleSimulateScan = async () => {
    setVerifying(true);
    try {
      const res = await apiRequest<{ valid: boolean; message: string }>("/api/bookings/verify-qr", {
        method: "POST",
        body: JSON.stringify({ booking_code: booking.booking_code }),
      });
      setScanResult(res);
    } catch {
      setScanResult({ valid: false, message: "Unable to contact gate controller." });
    } finally {
      setVerifying(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 animate-fade-up">
        <div className="bg-slate-900 text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">ParkIQ Express QR Pass</h3>
              <p className="text-xs text-slate-400 font-mono-num">{booking.booking_code}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col items-center justify-center bg-slate-50 border border-slate-200 rounded-2xl p-5">
            <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200">
              <QRCodeSVG value={booking.qr_payload} size={184} level="M" />
            </div>
            <p className="mt-3 text-xs font-semibold text-slate-600">
              Scan at Automated Boom Barrier (Simulated)
            </p>
            <span className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Bay {booking.slot_code || "Auto"} · {booking.slot_floor || "B1"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
              <p className="text-slate-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Facility
              </p>
              <p className="mt-1 font-bold text-slate-900 line-clamp-1">{booking.facility_name}</p>
              <p className="text-slate-500">{booking.facility_zone}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
              <p className="text-slate-500 flex items-center gap-1">
                <Car className="w-3.5 h-3.5" /> Vehicle
              </p>
              <p className="mt-1 font-bold text-slate-900 font-mono-num">{booking.vehicle_number}</p>
              <p className="text-slate-500">{booking.vehicle_type} · {booking.duration_hours}h pass</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
              <p className="text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> Valid Window
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {new Date(booking.start_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} –{" "}
                {new Date(booking.end_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </p>
              <p className="text-slate-500">{new Date(booking.start_time).toLocaleDateString()}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
              <p className="text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Paid (Simulated)
              </p>
              <p className="mt-1 font-bold text-slate-900 font-mono-num">
                {formatINR(booking.total_amount)}
              </p>
              <p className="text-slate-500 uppercase">{booking.payment_method || "UPI"}</p>
            </div>
          </div>

          {scanResult && (
            <div
              className={`rounded-xl p-3 text-xs font-semibold flex items-start gap-2 border ${
                scanResult.valid
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-rose-50 border-rose-200 text-rose-900"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{scanResult.message}</span>
            </div>
          )}

          <div className="flex gap-2.5">
            <button
              onClick={handleSimulateScan}
              disabled={verifying}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {verifying ? "Verifying Gate..." : "Simulate Gate Scan"}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
