"use client";

import React, { useEffect, useState, useCallback } from "react";

interface PocPeer {
  name: string;
  enabled: boolean;
  wss_url: string;
  username: string;
  password: string;
  channel: string;
  target_tg: number;
}

export default function PocPeersManager() {
  const [pocOnline, setPocOnline] = useState(false);
  const [pocClientsCount, setPocClientsCount] = useState(0);
  const [pocPeers, setPocPeers] = useState<PocPeer[]>([]);
  const [pocPeerStatus, setPocPeerStatus] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [loaded, setLoaded] = useState(false);

  const fetchPeers = useCallback(async () => {
    try {
      const res = await fetch("/api/poc/peers", { cache: "no-store" });
      if (res.ok) {
        const pd = await res.json();
        setPocOnline(Boolean(pd.online));
        setPocClientsCount(Array.isArray(pd.clients) ? pd.clients.length : 0);
        const stMap: Record<string, string> = {};
        if (Array.isArray(pd.peer_status)) {
          for (const ps of pd.peer_status) {
            if (ps?.name) stMap[ps.name] = ps.status || "idle";
          }
        }
        setPocPeerStatus(stMap);
        if (!loaded && Array.isArray(pd.peers)) {
          setPocPeers(pd.peers);
          setLoaded(true);
        }
      }
    } catch {
      // ignore transient errors
    }
  }, [loaded]);

  useEffect(() => {
    fetchPeers();
    const t = setInterval(fetchPeers, 6000);
    return () => clearInterval(t);
  }, [fetchPeers]);

  const handleSave = async () => {
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/poc/peers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peers: pocPeers }),
      });
      const d = await res.json();
      setMsg(d.message || (d.status === "SUCCESS" ? "PoC Peers tersimpan & diaktifkan!" : "Gagal menyimpan"));
      fetchPeers();
    } catch {
      setMsg("Gagal menghubungi server");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className={`inline-block w-2.5 h-2.5 rounded-full ${pocOnline ? "bg-emerald-400" : "bg-rose-500"}`} />
            <h2 className="text-base font-bold text-white">Native PoC Server &amp; Outbound PoC Peers (WSS)</h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Sambungkan ke server PoC luar (mis. PoC Indonesia / Zello-style WSS) ke TG DMR • Klien PoC aktif: {pocClientsCount}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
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
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium"
          >
            {saving ? "Menyimpan..." : "Simpan & Aktifkan"}
          </button>
        </div>
      </div>

      {msg && (
        <div className="text-xs px-3 py-2 rounded-lg bg-slate-800 text-emerald-300 border border-emerald-500/30">
          {msg}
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
              className="grid grid-cols-1 md:grid-cols-6 gap-2.5 bg-slate-950/70 border border-slate-800 rounded-xl p-3"
            >
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Nama Peer</label>
                <input
                  type="text"
                  value={peer.name}
                  onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                  placeholder="PoC Indonesia"
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] text-slate-400 mb-1">WSS URL</label>
                <input
                  type="text"
                  value={peer.wss_url}
                  onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, wss_url: e.target.value } : x)))}
                  placeholder="wss://pocindonesia.ibnux.workers.dev/"
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Username</label>
                <input
                  type="text"
                  value={peer.username}
                  onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, username: e.target.value } : x)))}
                  placeholder="Username"
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Password</label>
                <input
                  type="password"
                  value={peer.password}
                  onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, password: e.target.value } : x)))}
                  placeholder="Password"
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Channel PoC</label>
                  <input
                    type="text"
                    value={peer.channel}
                    onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, channel: e.target.value } : x)))}
                    placeholder="Nama / teks"
                    className="w-full text-xs px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Target TG</label>
                  <input
                    type="number"
                    value={peer.target_tg}
                    onChange={(e) => setPocPeers((p) => p.map((x, i) => (i === idx ? { ...x, target_tg: Number(e.target.value) || 1025 } : x)))}
                    placeholder="1025"
                    className="w-full text-xs px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-amber-300 font-mono"
                  />
                </div>
              </div>
              <div className="md:col-span-6 flex items-center justify-between text-xs pt-1 border-t border-slate-800/70">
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
                  type="button"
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
  );
}
