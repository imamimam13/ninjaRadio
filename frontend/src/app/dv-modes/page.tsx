"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";

interface DvClient {
  callsign: string;
  tg: string | number;
  addr?: string;
  extra?: string;
}

interface DvModeStatus {
  id: string;
  name: string;
  port: string;
  protocol: string;
  online: boolean;
  clients_count: number;
  clients: DvClient[];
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
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Native PoC Server & Outbound PoC Peers Manager */}
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${pocOnline ? "bg-emerald-400" : "bg-rose-500"}`} />
                <h2 className="text-base font-bold text-white">Native PoC Server &amp; Outbound PoC Peers (WSS)</h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Sambungkan ke server PoC luar (mis. PoC Indonesia / Zello-style WSS) langsung ke TG DMR • Klien PoC aktif: {pocClients.length}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  setPocPeers((prev) => [
                    ...prev,
                    {
                      name: `PoC Peer ${prev.length + 1}`,
                      enabled: true,
                      wss_url: "wss://pocindonesia.ibnux.workers.dev/",
                      username: "",
                      password: "",
                      channel: "",
                      target_tg: 1025,
                    },
                  ])
                }
                className="text-xs px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
              >
                + Tambah Peer PoC
              </button>
              <button
                onClick={handleSavePocPeers}
                disabled={savingPeers}
                className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium"
              >
                {savingPeers ? "Menyimpan..." : "Simpan & Aktifkan"}
              </button>
            </div>
          </div>

          {peerMsg && (
            <div className="text-xs px-3 py-2 rounded-lg bg-slate-800 text-emerald-300 border border-emerald-500/30">
              {peerMsg}
            </div>
          )}

          {pocPeers.length === 0 ? (
            <div className="text-xs text-slate-500 italic py-2">
              Belum ada Outbound PoC Peer. Klik &quot;+ Tambah Peer PoC&quot; untuk menambahkan koneksi ke PoC Indonesia atau server PoC lain.
            </div>
          ) : (
            <div className="space-y-3">
              {pocPeers.map((peer, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 md:grid-cols-6 gap-2 bg-slate-950/70 border border-slate-800 rounded-lg p-3"
                >
                  <input
                    value={peer.name}
                    onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                    placeholder="Nama Peer"
                    className="text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                  <input
                    value={peer.wss_url}
                    onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, wss_url: e.target.value } : x)))}
                    placeholder="wss://..."
                    className="text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 font-mono md:col-span-2"
                  />
                  <input
                    value={peer.username}
                    onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, username: e.target.value } : x)))}
                    placeholder="Username"
                    className="text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                  <input
                    type="password"
                    value={peer.password}
                    onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, password: e.target.value } : x)))}
                    placeholder="Password"
                    className="text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      value={peer.channel}
                      onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, channel: e.target.value } : x)))}
                      placeholder="Channel"
                      className="text-xs px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-white w-1/2"
                    />
                    <input
                      type="number"
                      value={peer.target_tg}
                      onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, target_tg: Number(e.target.value) || 1025 } : x)))}
                      placeholder="TG"
                      className="text-xs px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-amber-300 font-mono w-1/2"
                    />
                  </div>
                  <div className="md:col-span-6 flex items-center justify-between text-xs pt-1">
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={peer.enabled}
                          onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, enabled: e.target.checked } : x)))}
                        />
                        Aktif
                      </label>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                        Status: {pocPeerStatus[peer.name] || "idle"}
                      </span>
                    </div>
                    <button
                      onClick={() => setPocPeers((p) => p.filter((_, i) => i !== idx))}
                      className="text-rose-400 hover:text-rose-300 text-xs"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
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
