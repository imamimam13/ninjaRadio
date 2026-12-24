"use client";

import React, { useEffect, useState, useCallback } from "react";

interface ZelloExtraBot {
  name: string;
  enabled: boolean;
  username: string;
  password: string;
  channel: string;
  target_tg: number;
  slot: number;
}

export default function ZelloMultiBotManager() {
  const [bots, setBots] = useState<ZelloExtraBot[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const loadBots = useCallback(async () => {
    try {
      const res = await fetch("/api/zello/extra-bots", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d.bots)) setBots(d.bots);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadBots();
  }, [loadBots]);

  const handleSave = async () => {
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/zello/extra-bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bots }),
      });
      const d = await res.json();
      setMsg(d.message || "Tersimpan!");
    } catch {
      setMsg("Gagal menyimpan Multi-Bot Zello");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-white">Zello Multi-Bot Rooms (Shared Issuer ID &amp; Private Key)</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tambahkan banyak bot &amp; channel Zello paralel memakai 1 Issuer ID &amp; Private Key Zello Developer yang sudah ada
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setBots((prev) => [
                ...prev,
                {
                  name: `Zello Bot ${prev.length + 2}`,
                  enabled: true,
                  username: "",
                  password: "",
                  channel: "",
                  target_tg: 510,
                  slot: 2,
                },
              ])
            }
            className="text-xs px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium"
          >
            + Tambah Bot Zello
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium"
          >
            {saving ? "Menyimpan..." : "Simpan Multi-Bot Zello"}
          </button>
        </div>
      </div>

      {msg && (
        <div className="text-xs px-3 py-2 rounded-lg bg-slate-800 text-emerald-300 border border-emerald-500/30">
          {msg}
        </div>
      )}

      {bots.length === 0 ? (
        <div className="text-xs text-slate-500 italic py-2">
          Belum ada bot Zello tambahan (saat ini hanya bot Zello utama yang aktif). Klik &quot;+ Tambah Bot Zello&quot; untuk menambah room baru.
        </div>
      ) : (
        <div className="space-y-3">
          {bots.map((bot, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 md:grid-cols-6 gap-2.5 bg-slate-950/70 border border-slate-800 rounded-xl p-3"
            >
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Nama Bot</label>
                <input
                  type="text"
                  value={bot.name}
                  onChange={(e) => setBots((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Username Zello</label>
                <input
                  type="text"
                  value={bot.username}
                  onChange={(e) => setBots((p) => p.map((x, i) => (i === idx ? { ...x, username: e.target.value } : x)))}
                  placeholder="bot_tg510"
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Password Zello</label>
                <input
                  type="password"
                  value={bot.password}
                  onChange={(e) => setBots((p) => p.map((x, i) => (i === idx ? { ...x, password: e.target.value } : x)))}
                  placeholder="Password"
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Channel Zello</label>
                <input
                  type="text"
                  value={bot.channel}
                  onChange={(e) => setBots((p) => p.map((x, i) => (i === idx ? { ...x, channel: e.target.value } : x)))}
                  placeholder="Nama Channel"
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-cyan-300"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Target TG DMR</label>
                <input
                  type="number"
                  value={bot.target_tg}
                  onChange={(e) => setBots((p) => p.map((x, i) => (i === idx ? { ...x, target_tg: Number(e.target.value) || 1025 } : x)))}
                  className="w-full text-xs px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-amber-300 font-mono"
                />
              </div>
              <div className="flex items-end justify-between gap-2 pb-1">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bot.enabled}
                    onChange={(e) => setBots((p) => p.map((x, i) => (i === idx ? { ...x, enabled: e.target.checked } : x)))}
                  />
                  Aktif
                </label>
                <button
                  type="button"
                  onClick={() => setBots((p) => p.filter((_, i) => i !== idx))}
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
