"use client";

import React, { useEffect, useState } from "react";

interface FreeDvAslConfig {
  freedv_enabled: boolean;
  freedv_default_tg: number;
  freedv_mode: string;
  asl_enabled: boolean;
  asl_node_number: string;
  asl_default_tg: number;
  asl_password: string;
}

const DEFAULT_CFG: FreeDvAslConfig = {
  freedv_enabled: true,
  freedv_default_tg: 1025,
  freedv_mode: "1600",
  asl_enabled: true,
  asl_node_number: "1999",
  asl_default_tg: 1025,
  asl_password: "",
};

export default function FreeDvAslManager() {
  const [cfg, setCfg] = useState<FreeDvAslConfig>(DEFAULT_CFG);
  const [freedvClients, setFreedvClients] = useState<number>(0);
  const [aslPeers, setAslPeers] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string>("");

  const load = async () => {
    try {
      const r = await fetch("/api/freedv-asl/config");
      if (r.ok) {
        const d = await r.json();
        if (d.config) setCfg({ ...DEFAULT_CFG, ...d.config });
        setFreedvClients(d.freedv_clients ?? 0);
        setAslPeers(d.asl_peers ?? 0);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const r = await fetch("/api/freedv-asl/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfg),
      });
      if (r.ok) {
        setMsg("Tersimpan! Konfigurasi FreeDV-IP & AllStarLink 3 aktif.");
      } else {
        setMsg("Gagal menyimpan konfigurasi.");
      }
    } catch {
      setMsg("Gagal menghubungi server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-slate-900/80 border border-slate-700/60 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400" />
            FreeDV-IP (UDP 17100) &amp; AllStarLink 3 / IAX2 (UDP 4569)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Konfigurasi Native Engine FreeDV-IP (Codec2 1600/700D) &amp; AllStarLink 3 Node · FreeDV Clients: {freedvClients} · ASL Peers: {aslPeers}
          </p>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold transition"
        >
          {saving ? "Menyimpan..." : "Simpan Pengaturan"}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* FreeDV-IP */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-emerald-300">FreeDV-IP Native</span>
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.freedv_enabled}
                onChange={(e) => setCfg({ ...cfg, freedv_enabled: e.target.checked })}
                className="rounded border-slate-600"
              />
              Aktif
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Default Target TG</label>
              <input
                type="number"
                value={cfg.freedv_default_tg}
                onChange={(e) => setCfg({ ...cfg, freedv_default_tg: Number(e.target.value) || 1025 })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Mode Codec2 Default</label>
              <select
                value={cfg.freedv_mode}
                onChange={(e) => setCfg({ ...cfg, freedv_mode: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
              >
                <option value="1600">Codec2 1600 (Default)</option>
                <option value="700D">Codec2 700D / 700C</option>
              </select>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Endpoint: <span className="text-slate-300 font-mono">43.173.13.117:17100/UDP</span> (Protokol FDV1)
          </p>
        </div>

        {/* AllStarLink 3 */}
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-sky-300">AllStarLink 3 (IAX2)</span>
            <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.asl_enabled}
                onChange={(e) => setCfg({ ...cfg, asl_enabled: e.target.checked })}
                className="rounded border-slate-600"
              />
              Aktif
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Node Number (Private/Official)</label>
              <input
                type="text"
                value={cfg.asl_node_number}
                onChange={(e) => setCfg({ ...cfg, asl_node_number: e.target.value })}
                placeholder="1999"
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Default Target TG</label>
              <input
                type="number"
                value={cfg.asl_default_tg}
                onChange={(e) => setCfg({ ...cfg, asl_default_tg: Number(e.target.value) || 1025 })}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">IAX2 Secret / Password (Opsional)</label>
            <input
              type="password"
              value={cfg.asl_password}
              onChange={(e) => setCfg({ ...cfg, asl_password: e.target.value })}
              placeholder="Kosongkan untuk open private node"
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Endpoint: <span className="text-slate-300 font-mono">43.173.13.117:4569/UDP</span> (G.711 u-law)
          </p>
        </div>
      </div>

      {msg && <p className="text-xs text-emerald-400 font-medium">{msg}</p>}
    </div>
  );
}
