"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";

interface DvClient {
  callsign: string;
  tg: string | number;
  addr?: string;
  extra?: string;
}

interface DvTalker {
  room: string;
  callsign: string;
}

interface DvLastHeard {
  callsign: string;
  room: string;
  tg: string | number;
  ts: number;
}

interface DvModeStatus {
  id: string;
  name: string;
  port: string;
  protocol: string;
  online: boolean;
  clients_count: number;
  clients: DvClient[];
  active_talkers?: DvTalker[];
  last_heard?: DvLastHeard[];
}

interface PocPeer {
  name: string;
  enabled: boolean;
  wss_url: string;
  username: string;
  password: string;
  channel: string;
  target_tg: number;
}

export default function DvModesMonitorPage() {
  const [modes, setModes] = useState<DvModeStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<string>("");
  const [pocOnline, setPocOnline] = useState(false);
  const [pocClients, setPocClients] = useState<any[]>([]);
  const [pocPeers, setPocPeers] = useState<PocPeer[]>([]);
  const [pocPeerStatus, setPocPeerStatus] = useState<Record<string, string>>({});
  const [savingPeers, setSavingPeers] = useState(false);
  const [peerMsg, setPeerMsg] = useState("");
  const [peersLoaded, setPeersLoaded] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const [res, pocRes] = await Promise.all([
        fetch("/api/dv-modes/status", { cache: "no-store" }),
        fetch("/api/poc/peers", { cache: "no-store" }),
      ]);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.modes)) {
          setModes(data.modes);
          setLastUpdate(new Date().toLocaleTimeString());
        }
      }
      if (pocRes.ok) {
        const pd = await pocRes.json();
        setPocOnline(Boolean(pd.online));
        setPocClients(Array.isArray(pd.clients) ? pd.clients : []);
        const stMap: Record<string, string> = {};
        if (Array.isArray(pd.peer_status)) {
          for (const ps of pd.peer_status) {
            if (ps?.name) stMap[ps.name] = ps.status || "idle";
          }
        }
        setPocPeerStatus(stMap);
        if (!peersLoaded && Array.isArray(pd.peers)) {
          setPocPeers(pd.peers);
          setPeersLoaded(true);
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [peersLoaded]);

  const handleSavePocPeers = async () => {
    setSavingPeers(true);
    setPeerMsg("");
    try {
      const res = await fetch("/api/poc/peers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peers: pocPeers }),
      });
      const d = await res.json();
      setPeerMsg(d.message || (d.status === "SUCCESS" ? "Tersimpan!" : "Gagal menyimpan"));
      fetchStatus();
    } catch {
      setPeerMsg("Gagal menghubungi server");
    } finally {
      setSavingPeers(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const t = setInterval(fetchStatus, 5000);
    return () => clearInterval(t);
  }, [fetchStatus]);

  const onlineCount = modes.filter((m) => m.online).length;
  const totalClients = modes.reduce((acc, m) => acc + (m.clients_count || 0), 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">
              DV Modes Live Monitor
            </h1>
            <p className="text-xs md:text-sm text-slate-400">
              Status real-time semua engine Digital Voice &amp; VoIP Native (P25, NXDN, D-STAR, YSF, M17, FreeDV-IP, AllStarLink 3)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              {onlineCount}/{modes.length} Online
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
              {totalClients} Connected
            </span>
            <button
              onClick={fetchStatus}
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            >
              Refresh
            </button>
            <Link
              href="/"
              className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
            >
              Dashboard
            </Link>
          </div>
        </div>

        {loading && modes.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-sm">
            Memuat status engine DV...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {modes.map((m) => (
              <div
                key={m.id}
                className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block w-2.5 h-2.5 rounded-full ${
                          m.online ? "bg-emerald-400" : "bg-rose-500"
                        }`}
                      />
                      <h2 className="font-semibold text-base text-white">{m.name}</h2>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{m.protocol}</p>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">
                    {m.port}
                  </span>
                </div>

                <div className="border-t border-slate-800 pt-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                    <span>Status: {m.online ? "ONLINE" : "OFFLINE"}</span>
                    <span>Clients: {m.clients_count}</span>
                  </div>
                  {m.clients.length === 0 ? (
                    <div className="text-xs text-slate-500 italic py-2">
                      Belum ada client/node terhubung
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {m.clients.map((c, idx) => (
                        <div
                          key={`${c.callsign}-${idx}`}
                          className="flex items-center justify-between text-xs bg-slate-950/70 border border-slate-800/80 rounded-lg px-2.5 py-1.5"
                        >
                          <span className="font-mono font-semibold text-emerald-300 truncate">
                            {c.callsign}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {c.extra ? (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                {c.extra}
                              </span>
                            ) : null}
                            <span className="text-[11px] font-mono text-sky-300">
                              TG {c.tg}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.active_talkers && m.active_talkers.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800/80 space-y-1">
                      {m.active_talkers.map((t, i) => (
                        <div key={i} className="flex items-center justify-between text-xs bg-emerald-500/15 border border-emerald-500/30 rounded-lg px-2.5 py-1">
                          <span className="font-mono font-bold text-emerald-300 animate-pulse">TX: {t.callsign}</span>
                          <span className="text-[10px] font-mono text-emerald-200">Room {t.room}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.last_heard && m.last_heard.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800/80">
                      <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Last Heard Native</div>
                      <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                        {m.last_heard.slice(0, 5).map((lh, i) => (
                          <div key={i} className="flex items-center justify-between text-[11px] bg-slate-950/50 rounded px-2 py-1">
                            <span className="font-mono text-slate-200 font-medium">{lh.callsign}</span>
                            <span className="font-mono text-slate-400">
                              Rm {lh.room}{lh.tg && lh.tg !== "-" ? ` • TG ${lh.tg}` : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Read-only Native PoC Server Status Card */}
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className={`inline-block w-2.5 h-2.5 rounded-full ${pocOnline ? "bg-emerald-400" : "bg-rose-500"}`} />
              <h2 className="text-sm font-bold text-white">Native PoC Server (WSS)</h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Klien PoC aktif: {pocClients.length} • Outbound PoC Peers: {Object.keys(pocPeerStatus).length} (pengaturan peer ada di halaman Admin Settings)
            </p>
          </div>
          <Link
            href="/settings"
            className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
          >
            Atur di Settings
          </Link>
        </div>

        {lastUpdate && (
          <div className="text-right text-[11px] text-slate-500">
            Auto-refresh 5 detik • Update terakhir: {lastUpdate}
          </div>
        )}
      </div>
    </div>
  );
}
