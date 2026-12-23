"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";

interface AprsStation {
  callsign: string;
  lat: number;
  lon: number;
  comment: string;
  source: "private" | "aprs-is" | string;
  raw: string;
  updated_at: number;
}

interface AprsPacket {
  callsign: string;
  source: string;
  raw: string;
  ts: number;
}

declare global {
  interface Window {
    L?: any;
  }
}

export default function AprsMapPage() {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);

  const [stations, setStations] = useState<AprsStation[]>([]);
  const [packets, setPackets] = useState<AprsPacket[]>([]);
  const [aprsIsConnected, setAprsIsConnected] = useState(false);
  const [privateClients, setPrivateClients] = useState(0);
  const [filter, setFilter] = useState<"all" | "private" | "aprs-is">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [mapReady, setMapReady] = useState(false);

  // Load Leaflet CSS & JS from CDN once
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }
    const initMap = () => {
      if (!mapRef.current || leafletMapRef.current || !window.L) return;
      const L = window.L;
      const map = L.map(mapRef.current, { zoomControl: true }).setView([-2.5, 118.0], 5);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      leafletMapRef.current = map;
      setMapReady(true);
    };

    if (window.L) {
      initMap();
    } else if (!document.getElementById("leaflet-js")) {
      const script = document.createElement("script");
      script.id = "leaflet-js";
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.onload = initMap;
      document.body.appendChild(script);
    }
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/aprs/stations", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setStations(Array.isArray(d.stations) ? d.stations : []);
        setPackets(Array.isArray(d.recent_packets) ? d.recent_packets : []);
        setAprsIsConnected(Boolean(d.aprs_is_connected));
        setPrivateClients(Number(d.private_clients || 0));
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    fetchData();
    const t = setInterval(fetchData, 5000);
    return () => clearInterval(t);
  }, [fetchData]);

  // Render markers on Leaflet map
  useEffect(() => {
    if (!mapReady || !markersLayerRef.current || !window.L) return;
    const L = window.L;
    markersLayerRef.current.clearLayers();
    const q = searchQuery.trim().toUpperCase();
    const visible = stations.filter(
      (s) =>
        (filter === "all" || s.source === filter) &&
        (!q || s.callsign.toUpperCase().includes(q) || (s.comment || "").toUpperCase().includes(q))
    );
    for (const s of visible) {
      const isPriv = s.source === "private";
      const marker = L.circleMarker([s.lat, s.lon], {
        radius: isPriv ? 7 : 5,
        color: isPriv ? "#34d399" : "#38bdf8",
        fillColor: isPriv ? "#10b981" : "#0284c7",
        fillOpacity: 0.85,
        weight: 2,
      });
      marker.bindTooltip(
        `<div style="font-family:monospace;font-size:11px;line-height:1.3;">
          <b>${s.callsign}</b><br/>${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}
        </div>`,
        { direction: "top", sticky: true, opacity: 0.95 }
      );
      marker.bindPopup(
        `<div style="font-family:monospace;font-size:12px;">
          <b>${s.callsign}</b> (${isPriv ? "Private" : "APRS-IS Amatir"})<br/>
          ${s.lat.toFixed(4)}, ${s.lon.toFixed(4)}<br/>
          ${s.comment ? s.comment.replace(/</g, "&lt;") : ""}
        </div>`
      );
      marker.addTo(markersLayerRef.current);
    }
  }, [stations, filter, searchQuery, mapReady]);

  const qUpper = searchQuery.trim().toUpperCase();
  const visibleStations = stations.filter(
    (s) =>
      (filter === "all" || s.source === filter) &&
      (!qUpper || s.callsign.toUpperCase().includes(qUpper) || (s.comment || "").toUpperCase().includes(qUpper))
  );
  const visiblePackets = packets.filter(
    (p) =>
      (filter === "all" || p.source === filter) &&
      (!qUpper || p.callsign.toUpperCase().includes(qUpper) || p.raw.toUpperCase().includes(qUpper))
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-white">APRS Live Map</h1>
            <p className="text-xs text-slate-400">
              Private APRS Server (TCP 14580) &amp; APRS-IS Amatir Indonesia RX
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-xs px-2.5 py-1 rounded-full border ${
                aprsIsConnected
                  ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                  : "bg-rose-500/15 text-rose-300 border-rose-500/30"
              }`}
            >
              APRS-IS: {aprsIsConnected ? "ONLINE" : "OFFLINE"}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              Private Clients: {privateClients}
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-200 border border-slate-700">
              Stations: {visibleStations.length}
            </span>
            <Link
              href="/dv-modes"
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              DV Modes
            </Link>
            <Link
              href="/"
              className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
            >
              Dashboard
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", "private", "aprs-is"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`text-xs px-3 py-1.5 rounded-lg border ${
                  filter === f
                    ? "bg-indigo-600 text-white border-indigo-500"
                    : "bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800"
                }`}
              >
                {f === "all" ? "Semua" : f === "private" ? "Private (Hijau)" : "APRS-IS Amatir (Biru)"}
              </button>
            ))}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter callsign / prefix (mis. YB0, YC1)..."
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 w-56 font-mono"
            />
          </div>
          <div className="text-[11px] font-mono text-emerald-300/90 bg-emerald-950/40 border border-emerald-500/30 rounded-lg px-2.5 py-1">
            Private APRS: <span className="text-white">43.173.13.117:14580</span> (TCP • APRSdroid / PinPoint • Pass bebas)
          </div>
        </div>

        <div
          ref={mapRef}
          className="w-full h-[460px] md:h-[520px] rounded-xl border border-slate-800 bg-slate-900 overflow-hidden z-0"
        />

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
          <h2 className="text-sm font-semibold text-white mb-2">
            Live APRS Packet Feed ({visiblePackets.length})
          </h2>
          <div className="max-h-56 overflow-y-auto space-y-1 font-mono text-xs">
            {visiblePackets.length === 0 ? (
              <div className="text-slate-500 italic py-2">Menunggu paket APRS masuk...</div>
            ) : (
              visiblePackets.map((p, idx) => (
                <div
                  key={`${p.callsign}-${p.ts}-${idx}`}
                  className="flex items-start gap-2 bg-slate-950/70 border border-slate-800/70 rounded px-2.5 py-1.5"
                >
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] ${
                      p.source === "private"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-sky-500/20 text-sky-300"
                    }`}
                  >
                    {p.source === "private" ? "PRIV" : "IS"}
                  </span>
                  <span className="text-amber-300 font-semibold shrink-0">{p.callsign}</span>
                  <span className="text-slate-300 break-all">{p.raw}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
