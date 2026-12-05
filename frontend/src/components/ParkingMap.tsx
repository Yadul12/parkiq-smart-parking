import React, { useEffect, useRef } from "react";
import L from "leaflet";
import type { FacilitySummary } from "../types";

interface ParkingMapProps {
  facilities: FacilitySummary[];
  selectedId: number | null;
  onSelect: (facility: FacilitySummary) => void;
  onOpenDetail: (facility: FacilitySummary) => void;
  anchorCenter: [number, number];
  maxDistanceKm: number;
}

export const ParkingMap: React.FC<ParkingMapProps> = ({
  facilities,
  selectedId,
  onSelect,
  onOpenDetail,
  anchorCenter,
  maxDistanceKm,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const anchorLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: anchorCenter,
      zoom: 12,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    anchorLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update search anchor ring
  useEffect(() => {
    const map = mapRef.current;
    const layer = anchorLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    L.circle(anchorCenter, {
      radius: maxDistanceKm * 1000,
      color: "#2563eb",
      weight: 1.5,
      dashArray: "6 6",
      fillColor: "#3b82f6",
      fillOpacity: 0.05,
    }).addTo(layer);

    L.circleMarker(anchorCenter, {
      radius: 6,
      color: "#ffffff",
      weight: 2.5,
      fillColor: "#2563eb",
      fillOpacity: 1,
    })
      .bindTooltip("Search Anchor", { direction: "top", offset: [0, -6] })
      .addTo(layer);
  }, [anchorCenter, maxDistanceKm]);

  // Render facility markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    facilities.forEach((fac) => {
      const isSelected = fac.id === selectedId;
      const availRatio = fac.available_slots / Math.max(fac.total_slots, 1);
      const toneClass =
        availRatio >= 0.3 ? "avail-high" : availRatio >= 0.14 ? "avail-med" : "avail-low";

      const icon = L.divIcon({
        className: "parkiq-pin-wrapper",
        html: `<div class="parkiq-pin ${toneClass} ${isSelected ? "selected" : ""}">
          <span>₹${Math.round(fac.current_hourly_rate)}</span>
          <span style="opacity:0.75;font-weight:500;font-size:10px;">· ${fac.available_slots} free</span>
        </div>`,
        iconSize: [96, 30],
        iconAnchor: [48, 15],
      });

      const marker = L.marker([fac.latitude, fac.longitude], {
        icon,
        zIndexOffset: isSelected ? 1000 : 100,
      });

      const popupEl = document.createElement("div");
      popupEl.className = "bg-white";
      popupEl.innerHTML = `
        <div style="position:relative;height:100px;overflow:hidden;background:#0f172a;">
          <img src="${fac.image_url}" alt="${fac.name}" style="width:100%;height:100%;object-fit:cover;opacity:0.92;" />
          <div style="position:absolute;top:8px;left:8px;background:rgba(15,23,42,0.82);color:#fff;font-size:10px;font-weight:700;padding:3px 7px;border-radius:999px;">
            AI Match ${Math.round(fac.ai_match_score || 85)}%
          </div>
          <div style="position:absolute;bottom:6px;right:8px;background:rgba(255,255,255,0.94);color:#0f172a;font-size:11px;font-weight:700;padding:2px 7px;border-radius:8px;">
            ₹${Math.round(fac.current_hourly_rate)}/hr
          </div>
        </div>
        <div style="padding:11px 12px;">
          <div style="font-weight:700;font-size:13px;color:#0f172a;line-height:1.25;">${fac.name}</div>
          <div style="font-size:11px;color:#64748b;margin-top:2px;">${fac.zone} · ${fac.distance_km ?? "–"} km</div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px;font-size:11px;">
            <span style="font-weight:700;color:#059669;">${fac.available_slots}/${fac.total_slots} simulated free</span>
            <span style="color:#475569;">★ ${fac.rating}</span>
          </div>
          <button id="popup-book-${fac.id}" style="margin-top:9px;width:100%;background:#0f172a;color:#fff;border:none;border-radius:9px;padding:7px 10px;font-size:12px;font-weight:600;cursor:pointer;">
            Inspect Bays & Reserve →
          </button>
        </div>
      `;

      marker.bindPopup(popupEl, { maxWidth: 260, offset: [0, -10] });
      marker.on("click", () => {
        onSelect(fac);
      });
      marker.on("popupopen", () => {
        const btn = document.getElementById(`popup-book-${fac.id}`);
        if (btn) {
          btn.onclick = () => onOpenDetail(fac);
        }
      });

      marker.addTo(layer);
    });
  }, [facilities, selectedId, onSelect, onOpenDetail]);

  // Smooth pan when selected facility changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const target = facilities.find((f) => f.id === selectedId);
    if (target) {
      map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 13), {
        duration: 0.65,
      });
    }
  }, [selectedId, facilities]);

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden border border-slate-200/90 shadow-sm bg-slate-100">
      <div ref={containerRef} className="w-full h-full min-h-[420px]" />

      {/* Floating Legend + Synthetic Transparency Pill */}
      <div className="absolute top-3 left-3 z-[400] flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-3 text-[11px] font-semibold text-slate-700">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Plenty
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600" /> Filling
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600" /> Limited
          </span>
        </div>
        <div className="bg-amber-50/95 backdrop-blur-md border border-amber-200 rounded-xl px-2.5 py-1.5 shadow-sm text-[11px] font-semibold text-amber-900">
          Simulated Availability Map
        </div>
      </div>
    </div>
  );
};
