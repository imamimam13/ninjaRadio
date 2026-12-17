"use client";

import React, { useState, useEffect, useRef } from "react";
import { Navbar } from "@/components/Navbar";
import { useLiveMonitor, registerAudioRxListener, AudioRxData } from "@/hooks/useLiveMonitor";
import { useBinaryAudioHub } from "@/hooks/useBinaryAudioHub";
import { AudioVisualizer } from "@/components/AudioVisualizer";
import { beepPlayer } from "@/components/BeepPlayer";
import { 
  Radio, 
  Wifi, 
  Cpu, 
  Server, 
  Zap, 
  Layers, 
  Volume2, 
  VolumeX,
  Signal, 
  ShieldCheck, 
  Clock, 
  Search,
  SlidersHorizontal,
  Activity,
  Terminal,
  RefreshCw,
  Globe,
  Gauge,
  X
} from "lucide-react";

const formatLastHeardTime = (ts: string | number | undefined): string => {
  if (!ts) return "-";
  if (typeof ts === "number") {
    const ms = ts < 1e11 ? ts * 1000 : ts;
    return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  }
  const str = String(ts).trim();
  if (str.includes("T") || str.includes("-") || str.includes("Z")) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    }
  }
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(str)) {
    const today = new Date().toISOString().slice(0, 10);
    const d = new Date(`${today}T${str}Z`);
    if (!isNaN(d.getTime())) {
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    }
  }
  return str;
};

export default function DashboardPage() {
  const { lastHeard, activeTx, activeTxList, incomingAudio, isConnected } = useLiveMonitor();
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [antiFlickerMode, setAntiFlickerMode] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem("ninjaradio_anti_flicker");
      if (saved !== null) {
        setAntiFlickerMode(saved === "1" || saved === "true");
      } else if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setAntiFlickerMode(true);
      }
    } catch {}
  }, []);

  const toggleAntiFlicker = () => {
    setAntiFlickerMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("ninjaradio_anti_flicker", next ? "1" : "0");
      } catch {}
      return next;
    });
  };
  const rxAudioCtxRef = useRef<AudioContext | null>(null);
  const rxInputNodeRef = useRef<AudioNode | null>(null);
  const rxNextTimeRef = useRef<number>(0);
  const [rxAnalyser, setRxAnalyser] = useState<AnalyserNode | null>(null);

  // Autoplay Policy: Unlock and prepare Web AudioContext on first user gesture
  const ensureAudioUnlocked = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      if (!rxAudioCtxRef.current) {
        const ctx = new AudioCtx();

        // 1. Communications Low-pass filter (2350 Hz, Q=0.707) - eliminates vocoder screech, sibilance & hiss
        const lpf = ctx.createBiquadFilter();
        lpf.type = "lowpass";
        lpf.frequency.value = 2350;
        lpf.Q.value = 0.707;

        // 2. High-pass filter (260 Hz) to eliminate DC offset and low rumble
        const hpf = ctx.createBiquadFilter();
        hpf.type = "highpass";
        hpf.frequency.value = 260;
        hpf.Q.value = 0.707;

        // 3. De-emphasis High-Shelf: -6.5 dB above 1400 Hz for warm, smooth, rounded voice like Opus
        const deemph = ctx.createBiquadFilter();
        deemph.type = "highshelf";
        deemph.frequency.value = 1400;
        deemph.gain.value = -6.5;

        // 4. Soft Formant Notch Filter: -3.5 dB @ 2000 Hz (Q=1.4) to suppress piercing nasal resonance
        const notch = ctx.createBiquadFilter();
        notch.type = "peaking";
        notch.frequency.value = 2000;
        notch.Q.value = 1.4;
        notch.gain.value = -3.5;

        // 5. Clear voice gain (natural level matching /radio)
        const gainNode = ctx.createGain();
        gainNode.gain.value = 1.25;

        // 6. Relaxed Dynamics Compressor: transparent peak protection without robotic squashing
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -6;
        comp.knee.value = 20;
        comp.ratio.value = 1.8;
        comp.attack.value = 0.01;
        comp.release.value = 0.20;

        // Pipeline: hpf -> lpf -> deemph -> notch -> gainNode -> comp -> destination + analyser
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;

        hpf.connect(lpf);
        lpf.connect(deemph);
        deemph.connect(notch);
        notch.connect(gainNode);
        gainNode.connect(comp);
        comp.connect(ctx.destination);
        comp.connect(analyser);

        rxAudioCtxRef.current = ctx;
        rxInputNodeRef.current = hpf;
        setRxAnalyser(analyser);
      }

      if (rxAudioCtxRef.current.state === "suspended") {
        rxAudioCtxRef.current.resume().then(() => {
          flushDashboardRxQueue();
        }).catch(() => {});
      } else if (rxAudioCtxRef.current.state === "running") {
        flushDashboardRxQueue();
      }
    } catch (e) {
      console.warn("Dashboard audio unlock note:", e);
    }
  };

  useEffect(() => {
    const handleGesture = () => {
      ensureAudioUnlocked();
    };
    window.addEventListener("click", handleGesture, { passive: true });
    window.addEventListener("touchstart", handleGesture, { passive: true });
    window.addEventListener("pointerdown", handleGesture, { passive: true });
    window.addEventListener("keydown", handleGesture, { passive: true });
    return () => {
      window.removeEventListener("click", handleGesture);
      window.removeEventListener("touchstart", handleGesture);
      window.removeEventListener("pointerdown", handleGesture);
      window.removeEventListener("keydown", handleGesture);
    };
  }, []);

  const isMutedRef = useRef(isMuted);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const activeTxRef = useRef(activeTx);
  useEffect(() => {
    activeTxRef.current = activeTx;
  }, [activeTx]);

  const activeTxListRef = useRef(activeTxList);
  useEffect(() => {
    activeTxListRef.current = activeTxList;
  }, [activeTxList]);

  const rxSuspendedQueueRef = useRef<AudioRxData[]>([]);
  const rxActiveSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const activeAudibleTgRef = useRef<number | null>(null);
  const lastAudiblePacketTimeRef = useRef<number>(0);
  const [audibleTg, setAudibleTg] = useState<number | null>(null);

  const stopAllScheduledRxSources = () => {
    try {
      const sources = rxActiveSourcesRef.current;
      rxActiveSourcesRef.current = [];
      for (const s of sources) {
        try {
          s.stop();
          s.disconnect();
        } catch {}
      }
    } catch {}
    rxNextTimeRef.current = 0;
    rxSuspendedQueueRef.current = [];
  };

  const scheduleDashboardRxInt16 = (int16: Int16Array) => {
    try {
      const ctx = rxAudioCtxRef.current;
      if (!ctx || int16.length < 2) return;

      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768.0;
      }

      // Micro-cosine envelope on chunk boundaries (8 samples = 1ms @ 8kHz) to prevent audio clicks and crackle
      const fadeLen = Math.min(8, Math.floor(float32.length / 4));
      for (let i = 0; i < fadeLen; i++) {
        const factor = 0.5 * (1 - Math.cos((Math.PI * i) / fadeLen));
        float32[i] *= factor;
        float32[float32.length - 1 - i] *= factor;
      }

      const now = ctx.currentTime;
      if (!rxNextTimeRef.current || rxNextTimeRef.current < now) {
        rxNextTimeRef.current = now + 0.22;
      } else if (rxNextTimeRef.current > now + 1.2) {
        rxNextTimeRef.current = now + 0.22;
      }

      const audioBuffer = ctx.createBuffer(1, float32.length, 8000);
      audioBuffer.copyToChannel(float32, 0);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.onended = () => {
        rxActiveSourcesRef.current = rxActiveSourcesRef.current.filter((s) => s !== source);
      };
      rxActiveSourcesRef.current.push(source);

      if (rxInputNodeRef.current) {
        source.connect(rxInputNodeRef.current);
      } else {
        source.connect(ctx.destination);
      }
      source.start(rxNextTimeRef.current);
      rxNextTimeRef.current += audioBuffer.duration;
    } catch (e) {
      console.warn("Dashboard audio playback note:", e);
    }
  };

  const scheduleDashboardRxChunk = (audioChunk: AudioRxData) => {
    try {
      const ctx = rxAudioCtxRef.current;
      if (!ctx) return;

      const binaryStr = atob(audioChunk.pcm);
      const len = binaryStr.length;
      const safeLen = len - (len % 2);
      if (safeLen < 2) return;

      const bytes = new Uint8Array(safeLen);
      for (let i = 0; i < safeLen; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const int16 = new Int16Array(bytes.buffer, 0, safeLen / 2);
      scheduleDashboardRxInt16(int16);
    } catch (e) {
      console.warn("Dashboard audio playback note:", e);
    }
  };

  const isDashHubConnectedRef = useRef<boolean>(false);

  const { isHubConnected: isDashHubConnected } = useBinaryAudioHub({
    tg: 0, // All-TG Monitor stream for Dashboard
    slot: 2,
    callsign: "DASHBOARD",
    dmrId: 0,
    mode: "radio",
    enabled: true,
    onRxAudio: (frame) => {
      if (isMutedRef.current) return;
      const chunkTg = Number(frame.tg || 0);
      const now = Date.now();

      if (selectedTgFilterRef.current !== null) {
        const lockedTg = Number(selectedTgFilterRef.current);
        if (chunkTg !== lockedTg) return;
        if (activeAudibleTgRef.current !== lockedTg) {
          stopAllScheduledRxSources();
          activeAudibleTgRef.current = lockedTg;
          setAudibleTg(lockedTg);
        }
        lastAudiblePacketTimeRef.current = now;
      } else {
        const isIncomingBgPeer = chunkTg === 555 || chunkTg === 200;
        const isCurrentBgPeer = activeAudibleTgRef.current === 555 || activeAudibleTgRef.current === 200;
        const hangoverMs = isCurrentBgPeer ? 600 : 2200;
        const isLockActive =
          activeAudibleTgRef.current !== null &&
          (now - lastAudiblePacketTimeRef.current < hangoverMs || (!isCurrentBgPeer && rxActiveSourcesRef.current.length > 0));
        if (isLockActive) {
          if (chunkTg !== activeAudibleTgRef.current) {
            if (isCurrentBgPeer && !isIncomingBgPeer) {
              stopAllScheduledRxSources();
              activeAudibleTgRef.current = chunkTg;
              setAudibleTg(chunkTg);
              lastAudiblePacketTimeRef.current = now;
            } else {
              return;
            }
          } else {
            lastAudiblePacketTimeRef.current = now;
          }
        } else {
          if (activeAudibleTgRef.current !== null && activeAudibleTgRef.current !== chunkTg && isCurrentBgPeer) {
            stopAllScheduledRxSources();
          }
          activeAudibleTgRef.current = chunkTg;
          setAudibleTg(chunkTg);
          lastAudiblePacketTimeRef.current = now;
        }
      }

      ensureAudioUnlocked();
      const ctx = rxAudioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      scheduleDashboardRxInt16(frame.pcm16);
    },
  });

  useEffect(() => {
    isDashHubConnectedRef.current = isDashHubConnected;
  }, [isDashHubConnected]);

  const flushDashboardRxQueue = () => {
    if (rxSuspendedQueueRef.current.length === 0) return;
    const queued = rxSuspendedQueueRef.current.splice(0, rxSuspendedQueueRef.current.length);
    for (const chunk of queued) {
      scheduleDashboardRxChunk(chunk);
    }
  };

  // Real-time Audio Dispatcher (Anti-Collision Priority Gate & Dynamic Hangover Lock)
  const playAudioChunk = (audioChunk: AudioRxData) => {
    if (isDashHubConnectedRef.current) return;
    if (!audioChunk || !audioChunk.pcm || isMutedRef.current) return;

    const chunkTg = Number(audioChunk.tg || 0);
    const now = Date.now();

    // 1. If user locked a specific TG (via filter chips below or LOCK TG button), ONLY play that TG!
    if (selectedTgFilterRef.current !== null) {
      const lockedTg = Number(selectedTgFilterRef.current);
      if (chunkTg !== lockedTg) {
        return; // Strictly reject any audio from other TGs
      }
      if (activeAudibleTgRef.current !== lockedTg) {
        stopAllScheduledRxSources();
        activeAudibleTgRef.current = lockedTg;
        setAudibleTg(lockedTg);
      }
      lastAudiblePacketTimeRef.current = now;
    } else {
      // 2. Multi-TG Anti-Collision Priority Lock & Background Peer Preemption
      // Primary server talkgroups always take priority over background external peer streams (e.g. TG 555 / 200 from dmrid.online).
      const isIncomingBgPeer = chunkTg === 555 || chunkTg === 200;
      const isCurrentBgPeer = activeAudibleTgRef.current === 555 || activeAudibleTgRef.current === 200;
      const hangoverMs = isCurrentBgPeer ? 600 : 2200;
      const isLockActive =
        activeAudibleTgRef.current !== null &&
        (now - lastAudiblePacketTimeRef.current < hangoverMs || (!isCurrentBgPeer && rxActiveSourcesRef.current.length > 0));

      if (isLockActive) {
        if (chunkTg !== activeAudibleTgRef.current) {
          // If currently playing background peer (TG 555/200) and a primary channel keys up, preempt TG 555/200 immediately!
          if (isCurrentBgPeer && !isIncomingBgPeer) {
            stopAllScheduledRxSources();
            activeAudibleTgRef.current = chunkTg;
            setAudibleTg(chunkTg);
            lastAudiblePacketTimeRef.current = now;
          } else {
            return; // Drop secondary overlapping TG bursts so active primary channel stays clean and uninterrupted
          }
        } else {
          lastAudiblePacketTimeRef.current = now;
        }
      } else {
        // Lock expired or fresh transmission: switch lock to this incoming TG
        if (activeAudibleTgRef.current !== null && activeAudibleTgRef.current !== chunkTg && isCurrentBgPeer) {
          stopAllScheduledRxSources();
        }
        activeAudibleTgRef.current = chunkTg;
        setAudibleTg(chunkTg);
        lastAudiblePacketTimeRef.current = now;
      }
    }

    try {
      ensureAudioUnlocked();
      const ctx = rxAudioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === "suspended") {
        if (rxSuspendedQueueRef.current.length < 50) {
          rxSuspendedQueueRef.current.push(audioChunk);
        }
        ctx.resume().then(() => {
          flushDashboardRxQueue();
        }).catch(() => {});
        return;
      }

      flushDashboardRxQueue();
      scheduleDashboardRxChunk(audioChunk);
    } catch (e) {
      console.warn("Dashboard audio playback note:", e);
    }
  };

  useEffect(() => {
    const unsub = registerAudioRxListener(playAudioChunk);
    return () => unsub();
  }, []);

  const [searchTerm, setSearchTerm] = useState<string>("");
  const [filterMode, setFilterMode] = useState<string>("ALL");
  const [selectedTgFilter, setSelectedTgFilter] = useState<number | null>(null);
  const selectedTgFilterRef = useRef<number | null>(null);

  const NATIVE_DV_TG_MAP: Record<string, number> = {
    YSF: 990001,
    M17: 990002,
    P25: 990003,
    NXDN: 990004,
    "D-STAR": 990005,
  };
  const NATIVE_DV_TG_LABELS: Record<number, string> = {
    990001: "YSF Native",
    990002: "M17 Native",
    990003: "P25 Native",
    990004: "NXDN Native",
    990005: "D-STAR Native",
  };
  const isNativeDvTg = (tg: number | string | undefined) => {
    const n = Number(tg);
    return n === 0 || n in NATIVE_DV_TG_LABELS;
  };
  const formatTgBadge = (tg: number) => NATIVE_DV_TG_LABELS[tg] || `TG ${tg}`;

  // Dynamic DV Room / TG / Module Manager (per DV tab, zero hardcoding)
  const [dvPanelOpen, setDvPanelOpen] = useState<boolean>(false);
  const [dvLoading, setDvLoading] = useState<boolean>(false);
  const [dvSaving, setDvSaving] = useState<boolean>(false);
  const [dvStatusMsg, setDvStatusMsg] = useState<string>("");
  const [ysfCfg, setYsfCfg] = useState<any>(null);
  const [m17Cfg, setM17Cfg] = useState<any>(null);
  const [multiDvCfg, setMultiDvCfg] = useState<any>(null);
  const [dvEntryType, setDvEntryType] = useState<"native" | "bridge">("native");
  const [dvNewKey, setDvNewKey] = useState<string>("");
  const [dvNewTargetTg, setDvNewTargetTg] = useState<string>("1025");
  const [dvNewDesc, setDvNewDesc] = useState<string>("");

  const isManagedDvMode = ["YSF", "M17", "P25", "NXDN", "D-STAR"].includes(filterMode);

  const loadDvConfig = async (mode: string) => {
    setDvLoading(true);
    setDvStatusMsg("");
    try {
      const url =
        mode === "YSF"
          ? "/api/ysf/config"
          : mode === "M17"
          ? "/api/m17/config"
          : "/api/multidv/config";
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const cfg = data?.config || data;
        if (mode === "YSF") setYsfCfg(cfg);
        else if (mode === "M17") setM17Cfg(cfg);
        else setMultiDvCfg(cfg);
      }
    } catch {
      setDvStatusMsg("❌ Gagal memuat konfigurasi DV");
    } finally {
      setDvLoading(false);
    }
  };

  useEffect(() => {
    setDvStatusMsg("");
    setDvEntryType("native");
    setDvNewKey("");
    setDvNewTargetTg("1025");
    setDvNewDesc("");
    if (["YSF", "M17", "P25", "NXDN", "D-STAR"].includes(filterMode)) {
      loadDvConfig(filterMode);
    } else {
      setDvPanelOpen(false);
    }
  }, [filterMode]);

  const saveDvConfig = async (mode: string, nextCfg: any) => {
    setDvSaving(true);
    setDvStatusMsg("");
    try {
      const url =
        mode === "YSF"
          ? "/api/ysf/config"
          : mode === "M17"
          ? "/api/m17/config"
          : "/api/multidv/config";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextCfg),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (mode === "YSF") setYsfCfg(nextCfg);
        else if (mode === "M17") setM17Cfg(nextCfg);
        else setMultiDvCfg(nextCfg);
        setDvStatusMsg(`✅ ${data.message || "Tersimpan!"}`);
      } else {
        setDvStatusMsg(`❌ ${data.detail || "Gagal menyimpan"}`);
      }
    } catch (e: any) {
      setDvStatusMsg(`❌ ${e?.message || "Error"}`);
    } finally {
      setDvSaving(false);
    }
  };

  const handleAddDvEntry = async () => {
    const keyTrim = dvNewKey.trim().toUpperCase();
    if (!keyTrim) {
      setDvStatusMsg("❌ Isi nomor TG / DG-ID / Modul terlebih dahulu");
      return;
    }
    const targetTgNum =
      dvEntryType === "native"
        ? NATIVE_DV_TG_MAP[filterMode] || 990001
        : Number(dvNewTargetTg) || 0;
    if (dvEntryType === "bridge" && targetTgNum <= 0) {
      setDvStatusMsg("❌ Isi Target DMR TG (angka > 0) untuk mode Bridge ke DMR");
      return;
    }
    const descVal = dvNewDesc.trim() || (dvEntryType === "native" ? `${filterMode} Original` : `TG ${targetTgNum}`);

    if (filterMode === "YSF" && ysfCfg) {
      const dgid = Number(keyTrim);
      if (isNaN(dgid) || dgid < 0 || dgid > 99) {
        setDvStatusMsg("❌ DG-ID harus angka 0–99");
        return;
      }
      const rooms = Array.isArray(ysfCfg.dgid_rooms) ? [...ysfCfg.dgid_rooms] : [];
      const filtered = rooms.filter((r: any) => Number(r.dgid) !== dgid);
      filtered.push({ dgid, target_tg: targetTgNum, description: descVal });
      await saveDvConfig("YSF", { ...ysfCfg, dgid_rooms: filtered });
    } else if (filterMode === "M17" && m17Cfg) {
      const mod = keyTrim.slice(0, 1);
      if (!/^[A-Z]$/.test(mod)) {
        setDvStatusMsg("❌ Modul M17 harus huruf A–Z");
        return;
      }
      const mods = Array.isArray(m17Cfg.modules) ? [...m17Cfg.modules] : [];
      const filtered = mods.filter((m: any) => (m.module || "").toUpperCase() !== mod);
      filtered.push({ module: mod, target_tg: targetTgNum, slot: 2, description: descVal });
      await saveDvConfig("M17", { ...m17Cfg, modules: filtered });
    } else if (filterMode === "P25" && multiDvCfg) {
      const p25Tg = Number(keyTrim);
      if (isNaN(p25Tg) || p25Tg <= 0) {
        setDvStatusMsg("❌ P25 TG harus angka positif");
        return;
      }
      const rooms = Array.isArray(multiDvCfg.p25_tg_rooms) ? [...multiDvCfg.p25_tg_rooms] : [];
      const filtered = rooms.filter((r: any) => Number(r.p25_tg) !== p25Tg);
      filtered.push({ p25_tg: p25Tg, target_tg: targetTgNum, description: descVal });
      await saveDvConfig("P25", { ...multiDvCfg, p25_tg_rooms: filtered });
    } else if (filterMode === "NXDN" && multiDvCfg) {
      const nxdnTg = Number(keyTrim);
      if (isNaN(nxdnTg) || nxdnTg <= 0 || nxdnTg > 65535) {
        setDvStatusMsg("❌ NXDN TG harus angka 1–65535");
        return;
      }
      const rooms = Array.isArray(multiDvCfg.nxdn_tg_rooms) ? [...multiDvCfg.nxdn_tg_rooms] : [];
      const filtered = rooms.filter((r: any) => Number(r.nxdn_tg) !== nxdnTg);
      filtered.push({ nxdn_tg: nxdnTg, target_tg: targetTgNum, description: descVal });
      await saveDvConfig("NXDN", { ...multiDvCfg, nxdn_tg_rooms: filtered });
    } else if (filterMode === "D-STAR" && multiDvCfg) {
      const mod = keyTrim.slice(0, 1);
      if (!/^[A-Z]$/.test(mod)) {
        setDvStatusMsg("❌ Modul D-STAR harus huruf A–Z");
        return;
      }
      const mods = { ...(multiDvCfg.dstar_modules || {}), [mod]: targetTgNum };
      await saveDvConfig("D-STAR", { ...multiDvCfg, dstar_modules: mods });
    }
    setDvNewKey("");
    setDvNewTargetTg("1025");
    setDvNewDesc("");
  };

  const handleDeleteDvEntry = async (keyToRemove: string | number) => {
    if (filterMode === "YSF" && ysfCfg) {
      const rooms = (ysfCfg.dgid_rooms || []).filter((r: any) => Number(r.dgid) !== Number(keyToRemove));
      await saveDvConfig("YSF", { ...ysfCfg, dgid_rooms: rooms });
    } else if (filterMode === "M17" && m17Cfg) {
      const mods = (m17Cfg.modules || []).filter((m: any) => (m.module || "").toUpperCase() !== String(keyToRemove).toUpperCase());
      await saveDvConfig("M17", { ...m17Cfg, modules: mods });
    } else if (filterMode === "P25" && multiDvCfg) {
      const rooms = (multiDvCfg.p25_tg_rooms || []).filter((r: any) => Number(r.p25_tg) !== Number(keyToRemove));
      await saveDvConfig("P25", { ...multiDvCfg, p25_tg_rooms: rooms });
    } else if (filterMode === "NXDN" && multiDvCfg) {
      const rooms = (multiDvCfg.nxdn_tg_rooms || []).filter((r: any) => Number(r.nxdn_tg) !== Number(keyToRemove));
      await saveDvConfig("NXDN", { ...multiDvCfg, nxdn_tg_rooms: rooms });
    } else if (filterMode === "D-STAR" && multiDvCfg) {
      const mods = { ...(multiDvCfg.dstar_modules || {}) };
      delete mods[String(keyToRemove).toUpperCase()];
      await saveDvConfig("D-STAR", { ...multiDvCfg, dstar_modules: mods });
    }
  };

  const handleSelectTgFilter = (newTg: number | null) => {
    stopAllScheduledRxSources();
    selectedTgFilterRef.current = newTg;
    activeAudibleTgRef.current = newTg;
    setAudibleTg(newTg);
    setSelectedTgFilter(newTg);
    if (typeof window !== "undefined") {
      if (newTg !== null) {
        localStorage.setItem("ninjaradio_dashboard_audio_tg", newTg.toString());
      } else {
        localStorage.removeItem("ninjaradio_dashboard_audio_tg");
      }
    }
  };

  useEffect(() => {
    selectedTgFilterRef.current = selectedTgFilter;
  }, [selectedTgFilter]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedTg = localStorage.getItem("ninjaradio_dashboard_audio_tg");
      if (savedTg && !isNaN(Number(savedTg))) {
        const parsed = Number(savedTg);
        selectedTgFilterRef.current = parsed;
        setSelectedTgFilter(parsed);
      }
    }
  }, []);
  const [vizMode, setVizMode] = useState<"oscilloscope" | "smeter" | "bars">("oscilloscope");
  const [stats, setStats] = useState({
    server_callsign: "ONLINE",
    server_id: 510,
    uptime: "0s",
    active_transmissions: 0,
    connected_hotspots: 0,
    connected_peers: 0,
    active_bridges: 0,
    cpu_usage: 0,
    ram_usage: 0,
    web_clients: 1,
    svxlink_clients: 0,
    teamspeak_clients: 0,
    mumble_clients: 0,
    total_clients: 0,
    outgoing_peers: 0,
    crisscross_bridges: 0,
  });

  const [showClientsModal, setShowClientsModal] = useState(false);
  const [clientList, setClientList] = useState<any[]>([]);
  const [isLoadingClients, setIsLoadingClients] = useState(false);
  const [clientProtocolFilter, setClientProtocolFilter] = useState<string>("ALL");

  const [showPeersModal, setShowPeersModal] = useState(false);
  const [peerList, setPeerList] = useState<any[]>([]);
  const [isLoadingPeers, setIsLoadingPeers] = useState(false);

  const fetchPeers = () => {
    setIsLoadingPeers(true);
    fetch("/api/peers")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setPeerList(data);
        setIsLoadingPeers(false);
      })
      .catch(() => setIsLoadingPeers(false));
  };

  const handleOpenPeersModal = () => {
    setShowPeersModal(true);
    fetchPeers();
  };

  const fetchClients = () => {
    setIsLoadingClients(true);
    fetch("/api/clients")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setClientList(data);
        setIsLoadingClients(false);
      })
      .catch(() => setIsLoadingClients(false));
  };

  const handleOpenClientsModal = () => {
    setShowClientsModal(true);
    fetchClients();
  };

  useEffect(() => {
    const fetchStatus = () => {
      fetch("/api/status")
        .then((res) => res.json())
        .then((data) => setStats(data))
        .catch(() => {});
    };
    fetchStatus();
    const interval = setInterval(fetchStatus, 4000);
    return () => clearInterval(interval);
  }, []);

  const matchesModeFilter = (modeStr: string | undefined, filter: string) => {
    const modeUpper = (modeStr || "").toUpperCase();
    const filterUpper = filter.toUpperCase();
    if (filterUpper === "ALL") return true;
    if (filterUpper === "SVX/SDR") return modeUpper.includes("SVX") || modeUpper.includes("SDR");
    if (filterUpper === "D-STAR") return modeUpper.includes("D-STAR") || modeUpper.includes("DSTAR") || modeUpper.includes("XLX") || modeUpper.includes("DCS");
    if (filterUpper === "YSF") return modeUpper.includes("YSF") || modeUpper.includes("FUSION");
    if (filterUpper === "DVSWITCH") return modeUpper.includes("DVSWITCH") || modeUpper.includes("USRP");
    if (filterUpper === "ECHOLINK") return modeUpper.includes("ECHOLINK") || modeUpper.includes("USRP");
    return modeUpper.includes(filterUpper);
  };

  const modeFilteredLastHeard = lastHeard.filter((item) => matchesModeFilter(item.mode, filterMode));
  const activeTgs = Array.from(new Set(modeFilteredLastHeard.map((item) => item.talkgroup))).filter(Boolean);

  const filteredLastHeard = modeFilteredLastHeard.filter((item) => {
    const matchesTg = selectedTgFilter === null || item.talkgroup === selectedTgFilter;
    const matchesSearch =
      item.callsign.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.talkgroup.toString().includes(searchTerm);
    return matchesTg && matchesSearch;
  });

  return (
    <div className="min-h-screen pb-20 md:pb-8 flex flex-col bg-[#07090e] bg-grid-pattern">
      <Navbar isConnected={isConnected} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 py-4 space-y-4">
        {/* Photosensitive-Safe / Anti-Flicker Toggle Bar */}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              ensureAudioUnlocked();
              const next = !isMuted;
              setIsMuted(next);
              if (!next) handleSelectTgFilter(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors ${
              isMuted
                ? "bg-rose-950/80 border-rose-500/70 text-rose-300"
                : "bg-slate-900/80 border-slate-700/70 text-slate-300 hover:border-rose-500/60 hover:text-rose-300"
            }`}
            title="Bisukan / aktifkan suara dari semua Talkgroup sekaligus"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isMuted ? "MUTE ALL TG: AKTIF" : "Mute All TG"}</span>
          </button>
          <button
            type="button"
            onClick={toggleAntiFlicker}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-mono font-bold border transition-colors ${
              antiFlickerMode
                ? "bg-emerald-950/80 border-emerald-500/70 text-emerald-300"
                : "bg-slate-900/80 border-slate-700/70 text-slate-300 hover:border-cyan-500/60 hover:text-cyan-300"
            }`}
            title="Matikan animasi berkedip/flicker pada indikator TX untuk kenyamanan mata (Photosensitive-Safe)"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{antiFlickerMode ? "Anti-Flicker: AKTIF (Tenang)" : "Anti-Flicker: OFF"}</span>
          </button>
        </div>

        {/* Active Transmissions Flight Deck */}
        {antiFlickerMode ? (() => {
          // Fixed-position Multi-TG Grid: cards NEVER appear/disappear or shift layout; they simply light up GREEN when TX!
          const tgMap = new Map<number, { tg: number; name: string; active?: typeof activeTxList[number] }>();
          // Seed from recent Last Heard & active TX so every active/monitored TG has a permanent fixed slot
          for (const lh of lastHeard || []) {
            const t = Number(lh.talkgroup || 0);
            if (t > 0 && !tgMap.has(t)) {
              tgMap.set(t, { tg: t, name: lh.tg_name || `Talkgroup ${t}` });
            }
          }
          for (const tx of activeTxList || []) {
            const t = Number(tx.talkgroup || 0);
            if (t > 0) {
              const prev = tgMap.get(t);
              tgMap.set(t, { tg: t, name: tx.tg_name || prev?.name || `Talkgroup ${t}`, active: tx });
            }
          }
          if (tgMap.size === 0) {
            [1025, 510, 5109, 51024, 510990, 510991].forEach((t) => {
              tgMap.set(t, { tg: t, name: `Talkgroup ${t}` });
            });
          }
          const fixedCards = Array.from(tgMap.values()).sort((a, b) => a.tg - b.tg);

          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {fixedCards.map((slot) => {
                const tx = slot.active;
                const isTxNow = !!tx;
                const isCardAudible =
                  isTxNow &&
                  !isMuted &&
                  (selectedTgFilter !== null
                    ? Number(selectedTgFilter) === slot.tg
                    : audibleTg !== null
                    ? Number(audibleTg) === slot.tg
                    : true);

                return (
                  <div
                    key={`fixed_tg_${slot.tg}`}
                    onClick={() => {
                      ensureAudioUnlocked();
                      handleSelectTgFilter(selectedTgFilter === slot.tg ? null : slot.tg);
                      setIsMuted(false);
                    }}
                    className={`rounded-2xl p-4 border-2 cursor-pointer select-none ${
                      isTxNow
                        ? "bg-emerald-950/90 border-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.28)]"
                        : selectedTgFilter === slot.tg
                        ? "bg-[#0c1524] border-cyan-500/70"
                        : "bg-[#0a101b]/90 border-slate-800/90 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            isTxNow ? "bg-emerald-400" : "bg-slate-600"
                          }`}
                        />
                        <span className={`font-mono font-black text-base ${isTxNow ? "text-emerald-300" : "text-cyan-300"}`}>
                          TG {slot.tg}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                          isTxNow
                            ? "bg-emerald-400 text-slate-950"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {isTxNow ? (isCardAudible ? "● TX • AUDIO" : "● TX") : "STANDBY"}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{slot.name}</div>

                    <div className="mt-2.5 pt-2 border-t border-slate-800/70 min-h-[42px] flex flex-col justify-center">
                      {isTxNow && tx ? (
                        <>
                          <div className="text-sm font-heading font-black text-white truncate">
                            {tx.callsign} {tx.name && tx.name !== tx.callsign ? `• ${tx.name}` : ""}
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-emerald-200/90 mt-0.5">
                            <span className="truncate">{tx.mode}</span>
                            <span className="shrink-0 ml-2">TS{tx.slot}</span>
                          </div>
                        </>
                      ) : (
                        <div className="text-[11px] font-mono text-slate-500">
                          {selectedTgFilter === slot.tg ? "🔒 Terkunci di speaker • Menunggu TX..." : "Hening • Klik untuk kunci TG"}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })() : (() => {
          const sortedActiveTx = [...(activeTxList || [])].sort(
            (a, b) => Number(a.talkgroup) - Number(b.talkgroup)
          );
          const displayedTxList = sortedActiveTx;

          return displayedTxList.length > 0 ? (
          <div className="space-y-3 min-h-[124px]">
            {displayedTxList.map((tx, idx) => {
              const firstIdxForThisTg = displayedTxList.findIndex(t => Number(t.talkgroup) === Number(tx.talkgroup));
              const isCardAudible =
                !isMuted &&
                idx === firstIdxForThisTg &&
                (selectedTgFilter !== null
                  ? Number(selectedTgFilter) === Number(tx.talkgroup)
                  : (audibleTg !== null ? Number(audibleTg) === Number(tx.talkgroup) : idx === 0));

              return (
              <div
                key={tx.id || `${tx.dmr_id}_${tx.talkgroup}_${tx.slot}`}
                className={`relative overflow-hidden rounded-2xl p-4 sm:p-5 ${antiFlickerMode ? "" : "transition-all duration-300"} border-2 shadow-lg ${
                  isCardAudible
                    ? "bg-gradient-to-r from-emerald-950/90 via-[#0a121e] to-slate-950 border-emerald-500/80 shadow-[0_0_25px_rgba(16,185,129,0.25)]"
                    : "bg-gradient-to-r from-slate-950/90 via-[#080d17] to-slate-950 border-slate-700/60 opacity-90 shadow-sm"
                }`}
              >
                <div
                  className={`absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl pointer-events-none ${
                    idx === 0 ? "bg-emerald-500/10" : "bg-cyan-500/10"
                  }`}
                />
                
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 relative z-10">
                  {/* Left Info */}
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border-2 flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? "bg-emerald-500/20 border-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.35)]"
                          : "bg-cyan-500/20 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.35)]"
                      }`}
                    >
                      <Radio
                        className={`w-7 h-7 sm:w-8 sm:h-8 ${
                          idx === 0
                            ? `text-emerald-400 ${antiFlickerMode ? "" : "animate-bounce"}`
                            : `text-cyan-400 ${antiFlickerMode ? "" : "animate-pulse"}`
                        }`}
                      />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded font-heading font-black text-[11px] sm:text-xs uppercase tracking-wider shadow-sm ${
                            idx === 0
                              ? "bg-emerald-400 text-slate-950"
                              : "bg-cyan-400 text-slate-950"
                          }`}
                        >
                          ● RX #{idx + 1} • TRANSMITTING
                        </span>
                        <span className="text-xs text-slate-200 font-mono font-bold px-2 py-0.5 rounded bg-slate-900/90 border border-slate-700">
                          {tx.mode}
                        </span>
                        <span className="text-xs text-cyan-300 font-mono">
                          SLOT {tx.slot}
                        </span>
                        <button
                          onClick={() => {
                            ensureAudioUnlocked();
                            if (!isCardAudible && selectedTgFilter !== tx.talkgroup) {
                              // If this card was on standby, clicking it immediately locks audio to this TG!
                              handleSelectTgFilter(tx.talkgroup);
                              setIsMuted(false);
                              beepPlayer?.playTalkGrant();
                            } else {
                              setIsMuted(!isMuted);
                            }
                          }}
                          className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-mono font-bold transition-all ${
                            isMuted 
                              ? "bg-rose-950/80 border border-rose-500/50 text-rose-300 hover:bg-rose-900" 
                              : isCardAudible
                              ? "bg-cyan-950/80 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900 shadow-[0_0_10px_rgba(6,182,212,0.3)]"
                              : "bg-amber-950/60 border border-amber-500/40 text-amber-300 hover:bg-amber-900/60"
                          }`}
                          title={
                            isCardAudible
                              ? "Speaker aktif memainkan audio stream ini. Klik untuk Mute."
                              : "Audio stream ini sedang ditahan karena stream lain aktif. Klik untuk mendengarkan TG ini!"
                          }
                        >
                          {isMuted ? (
                            <VolumeX className="w-3 h-3 text-rose-400" />
                          ) : isCardAudible ? (
                            <Volume2 className="w-3 h-3 text-cyan-400 animate-pulse" />
                          ) : (
                            <VolumeX className="w-3 h-3 text-amber-400" />
                          )}
                          <span>
                            {isMuted
                              ? "SPEAKER: MUTE"
                              : isCardAudible
                              ? "SPEAKER: ON"
                              : "AUDIO: STANDBY"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const newTg = selectedTgFilter === tx.talkgroup ? null : tx.talkgroup;
                            handleSelectTgFilter(newTg);
                            if (newTg) {
                              beepPlayer?.playTalkGrant();
                            } else {
                              beepPlayer?.playRogerBeep();
                            }
                          }}
                          className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                            selectedTgFilter === tx.talkgroup
                              ? "bg-amber-950/80 border border-amber-500/60 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.35)]"
                              : "bg-slate-900/80 border border-slate-700 text-slate-300 hover:text-cyan-300 hover:border-cyan-600"
                          }`}
                          title={
                            selectedTgFilter === tx.talkgroup
                              ? "Audio saat ini terkunci di TG ini. Klik untuk membuka kunci (dengarkan semua TG)."
                              : `Kunci audio hanya pada TG ${tx.talkgroup}`
                          }
                        >
                          <span>{selectedTgFilter === tx.talkgroup ? `🔒 LOCK TG ${tx.talkgroup}` : "🔓 LOCK TG"}</span>
                        </button>
                      </div>
                      <div className="flex items-baseline gap-3 mt-1.5">
                        <h2 className="text-2xl sm:text-4xl font-heading font-black text-white tracking-wider">
                          {tx.callsign}
                        </h2>
                        <span className="text-sm sm:text-base font-medium text-slate-300 hidden sm:inline">
                          {tx.name}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-emerald-400/90 mt-1 flex items-center gap-3">
                        <span>DMR ID: {tx.dmr_id}</span>
                        <span>•</span>
                        <span>RSSI: <strong className="text-emerald-300 font-bold">{tx.rssi}</strong></span>
                        <span>•</span>
                        <span>LOSS: <strong className="text-emerald-300 font-bold">{tx.loss || "0.0%"}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Right Visualizer & TG Target */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 w-full lg:w-auto justify-between border-t lg:border-t-0 border-slate-800/60 pt-3 lg:pt-0">
                    <div className="text-left sm:text-right">
                      <div className="text-[10px] font-mono text-slate-400 uppercase tracking-widest font-bold">Target Route</div>
                      <div className={`text-xl sm:text-2xl font-mono font-black ${idx === 0 ? "text-cyan-300 glow-cyan" : "text-emerald-300"}`}>
                        TG {tx.talkgroup}
                      </div>
                      <div className="text-xs font-medium text-slate-300">
                        {tx.tg_name}
                      </div>
                    </div>

                    <div className="w-full sm:w-64 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 shadow-inner">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1.5">
                        <span>RF SPECTRUM</span>
                        <div className="flex gap-1">
                          <button 
                            onClick={() => setVizMode("oscilloscope")} 
                            className={`px-1.5 py-0.5 rounded text-[9px] ${vizMode === "oscilloscope" ? "bg-emerald-500 text-slate-950 font-bold" : "text-slate-400"}`}
                          >
                            OSC
                          </button>
                          <button 
                            onClick={() => setVizMode("smeter")} 
                            className={`px-1.5 py-0.5 rounded text-[9px] ${vizMode === "smeter" ? "bg-emerald-500 text-slate-950 font-bold" : "text-slate-400"}`}
                          >
                            S-MTR
                          </button>
                          <button 
                            onClick={() => setVizMode("bars")} 
                            className={`px-1.5 py-0.5 rounded text-[9px] ${vizMode === "bars" ? "bg-emerald-500 text-slate-950 font-bold" : "text-slate-400"}`}
                          >
                            VU
                          </button>
                        </div>
                      </div>
                      {antiFlickerMode ? (
                        <div className="h-10 flex items-center justify-between px-3 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] font-mono">
                          <span className={isCardAudible ? "text-emerald-400 font-bold" : "text-slate-400"}>
                            {isCardAudible ? "● AUDIO AKTIF (TENANG)" : "○ STANDBY"}
                          </span>
                          <span className="text-slate-400">{tx.rssi || "Digital IP"}</span>
                        </div>
                      ) : (
                        <AudioVisualizer 
                          isActive={isCardAudible} 
                          mode={vizMode} 
                          color={isCardAudible ? "bg-emerald-400" : "bg-slate-500"} 
                          barsCount={16} 
                          rssiValue={tx.rssi}
                          analyserNode={rxAnalyser}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
            })}
          </div>
        ) : (
          <div className="bg-[#0b121e]/90 border border-cyan-900/40 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3 text-slate-300 text-xs sm:text-sm">
              <div className="relative flex h-3 w-3">
                {!antiFlickerMode && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
              </div>
              <span className="font-mono text-xs text-slate-300">
                STANDBY RECEIVER • Memonitor seluruh Talkgroup & Jembatan Cross-Network...
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono text-cyan-400">
              <span className="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/80">
                MASTER: {stats.server_callsign} ({stats.server_id})
              </span>
            </div>
          </div>
        );
        })()}

        {/* Cockpit Avionics Telemetry Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div 
            onClick={handleOpenClientsModal}
            className="bg-[#0c1322] border border-cyan-900/40 hover:border-cyan-400 rounded-2xl p-4 flex flex-col justify-between shadow-lg transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span className="font-bold group-hover:text-cyan-300 transition-colors">KLIEN & PERANGKAT TERHUBUNG</span>
              <Wifi className="w-4 h-4 text-cyan-400 group-hover:animate-pulse" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-3xl font-black text-white font-mono">
                {(stats as any).total_clients || (stats as any).web_clients || stats.connected_hotspots || 1}
              </span>
              <span className="text-[10px] text-cyan-300 font-mono font-bold px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-800 flex items-center gap-1 group-hover:bg-cyan-900 transition-colors">
                🔍 Cek Detail
              </span>
            </div>
            <div className="text-[10px] text-slate-500 font-mono mt-1">
              {(stats as any).total_clients || (stats as any).web_clients || 1} Sesi (Web, MMDVM, SVX, TS3, Mumble)
            </div>
          </div>

          <div className="bg-[#0c1322] border border-cyan-900/40 rounded-2xl p-4 flex flex-col justify-between shadow-lg hover:border-cyan-500/50 transition-all">
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span className="font-bold">CROSS-BRIDGES</span>
              <Layers className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-3xl font-black text-white font-mono">
                {(stats as any).crisscross_bridges || stats.active_bridges}
              </span>
              <span className="text-[11px] text-purple-400 font-mono font-bold px-1.5 py-0.5 rounded bg-purple-950/60 border border-purple-800">
                ACTIVE
              </span>
            </div>
            <div className="text-[10px] text-slate-500 font-mono mt-1">SvxLink · TS3 · Mumble · Zello · DMR</div>
          </div>

          <div
            onClick={handleOpenPeersModal}
            className="bg-[#0c1322] border border-cyan-900/40 rounded-2xl p-4 flex flex-col justify-between shadow-lg hover:border-amber-500/60 cursor-pointer transition-all group"
            title="Klik untuk melihat daftar server upstream DMR luar yang terkoneksi"
          >
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span className="font-bold group-hover:text-amber-300 transition-colors">PEERS & OUTGOING LINKS</span>
              <Globe className="w-4 h-4 text-amber-400 group-hover:rotate-12 transition-transform" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-3xl font-black text-white font-mono">
                {(stats.connected_peers || 0) + ((stats as any).outgoing_peers || 0)}
              </span>
              <span className="text-[11px] text-amber-400 font-mono font-bold px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-800">
                LINKED
              </span>
            </div>
            <div className="text-[10px] text-slate-500 font-mono mt-1">
              FreeDMR ({stats.connected_peers || 0}) · Outgoing ({ (stats as any).outgoing_peers || 0}) · Klik detail
            </div>
          </div>

          <div className="bg-[#0c1322] border border-cyan-900/40 rounded-2xl p-4 flex flex-col justify-between shadow-lg hover:border-cyan-500/50 transition-all">
            <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
              <span className="font-bold">UPTIME & TELEMETRY</span>
              <Clock className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-xl font-black text-white font-mono truncate">{stats.uptime}</span>
            </div>
            <div className="text-[10px] text-slate-400 font-mono mt-1 flex items-center justify-between">
              <span>CPU: <strong className="text-cyan-400">{stats.cpu_usage}%</strong></span>
              <span>RAM: <strong className="text-cyan-400">{stats.ram_usage}%</strong></span>
            </div>
          </div>
        </div>

        {/* Live Last Heard Table & Cyberdeck Feed */}
        <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl overflow-hidden shadow-2xl">
          
          {/* Table Header Controls */}
          <div className="p-4 border-b border-cyan-900/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[#080d17]">
            <div>
              <h3 className="font-heading font-black text-base text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                LIVE LAST HEARD FEED
              </h3>
              <p className="text-xs font-mono text-slate-400 mt-0.5">
                Riwayat transmisi radio real-time (DMR, YSF, NXDN, M17, P25, D-STAR, DVSwitch, EchoLink USRP, SVX, Mumble & Analog)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Search */}
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari Callsign / TG / ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-[#05080f] border border-cyan-900/60 rounded-xl text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-cyan-400"
                />
              </div>

              {/* Mode Filters (Mini-Dashboard Tabs) */}
              <div className="flex flex-wrap items-center gap-1 bg-[#05080f] p-1 rounded-xl border border-cyan-900/60 text-xs font-mono">
                {["ALL", "DMR", "YSF", "NXDN", "M17", "P25", "D-STAR", "SVX/SDR", "MUMBLE", "DVSWITCH", "ECHOLINK", "ANALOG"].map((mode) => {
                  const modeCount = mode === "ALL" ? lastHeard.length : lastHeard.filter((item) => matchesModeFilter(item.mode, mode)).length;
                  return (
                    <button
                      key={mode}
                      onClick={() => setFilterMode(mode)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all inline-flex items-center gap-1 ${
                        filterMode === mode
                          ? mode === "SVX/SDR"
                            ? "bg-amber-400 text-slate-950 shadow-sm"
                            : "bg-cyan-400 text-slate-950 shadow-sm"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <span>{mode === "SVX/SDR" ? "📡 SVX/SDR" : mode === "ECHOLINK" ? "ECHOLINK/USRP" : mode}</span>
                      {mode !== "ALL" && modeCount > 0 && (
                        <span
                          className={`px-1 rounded text-[9px] ${
                            filterMode === mode
                              ? "bg-slate-950/30 text-slate-950"
                              : "bg-cyan-950 text-cyan-400"
                          }`}
                        >
                          {modeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mini-Dashboard Mode Summary Strip */}
          {filterMode !== "ALL" && (
            <div className="px-4 py-2 bg-[#070d19] border-b border-cyan-900/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-cyan-950/90 border border-cyan-500/60 text-cyan-300 font-black">
                  MODE: {filterMode === "ECHOLINK" ? "ECHOLINK / USRP" : filterMode}
                </span>
                <span className="text-slate-400">
                  Transmisi: <b className="text-white">{modeFilteredLastHeard.length}</b>
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400">
                  Operator Unik: <b className="text-emerald-400">{new Set(modeFilteredLastHeard.map((i) => i.callsign)).size}</b>
                </span>
                <span className="text-slate-600">•</span>
                <span className="text-slate-400">
                  TG/Room Aktif: <b className="text-cyan-300">{activeTgs.length}</b>
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isManagedDvMode && (
                  <button
                    type="button"
                    onClick={() => setDvPanelOpen((prev) => !prev)}
                    className={`text-[10px] px-2.5 py-0.5 rounded border font-bold transition-colors ${
                      dvPanelOpen
                        ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                        : "bg-slate-900 hover:bg-cyan-950/60 border-cyan-800/80 text-cyan-300"
                    }`}
                  >
                    ⚙️ {dvPanelOpen ? "Tutup" : "Kelola"} Room / Modul {filterMode}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilterMode("ALL")}
                  className="text-[10px] px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition-colors"
                >
                  ✕ Tampilkan Semua Mode
                </button>
              </div>
            </div>
          )}

          {/* Dynamic DV Room / TG / Module Manager Drawer (Per DV Tab) */}
          {isManagedDvMode && dvPanelOpen && (
            <div className="px-4 py-3 bg-[#050a14] border-b border-cyan-900/50 space-y-3 text-xs font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-cyan-300 font-bold">
                  🎛️ Pengaturan Room / TG / Modul {filterMode}{" "}
                  <span className="text-slate-400 font-normal">
                    (Pilih <b className="text-emerald-400">Original (Native)</b> agar terisolasi otomatis tanpa DMR, atau <b className="text-cyan-300">Bridge ke DMR</b>)
                  </span>
                </div>
                {dvStatusMsg && <span className="text-[11px] font-bold text-amber-300">{dvStatusMsg}</span>}
              </div>

              {dvLoading ? (
                <div className="text-slate-400 text-[11px]">Memuat daftar {filterMode}...</div>
              ) : (
                <>
                  {/* Existing Rooms / Modules */}
                  <div className="flex flex-wrap gap-2">
                    {filterMode === "YSF" &&
                      (ysfCfg?.dgid_rooms || []).map((r: any) => (
                        <div key={r.dgid} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b1322] border border-indigo-700/60 text-[11px]">
                          <span className="font-black text-indigo-300">DG-ID {r.dgid}</span>
                          <span className="text-slate-400">→</span>
                          <span className={isNativeDvTg(r.target_tg) ? "text-emerald-400 font-bold" : "text-cyan-300"}>
                            {isNativeDvTg(r.target_tg) ? "Original (Native)" : `DMR TG ${r.target_tg}`}
                          </span>
                          {r.description && <span className="text-slate-500">({r.description})</span>}
                          <button
                            type="button"
                            disabled={dvSaving}
                            onClick={() => handleDeleteDvEntry(r.dgid)}
                            className="ml-1 text-rose-400 hover:text-rose-300 font-bold"
                            title="Hapus DG-ID ini"
                          >
                            ✕
                          </button>
                        </div>
                      ))}

                    {filterMode === "M17" &&
                      (m17Cfg?.modules || []).map((m: any) => (
                        <div key={m.module} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b1322] border border-fuchsia-700/60 text-[11px]">
                          <span className="font-black text-fuchsia-300">Modul {m.module}</span>
                          <span className="text-slate-400">→</span>
                          <span className={isNativeDvTg(m.target_tg) ? "text-emerald-400 font-bold" : "text-cyan-300"}>
                            {isNativeDvTg(m.target_tg) ? "Original (Native)" : `DMR TG ${m.target_tg}`}
                          </span>
                          {m.description && <span className="text-slate-500">({m.description})</span>}
                          <button
                            type="button"
                            disabled={dvSaving}
                            onClick={() => handleDeleteDvEntry(m.module)}
                            className="ml-1 text-rose-400 hover:text-rose-300 font-bold"
                            title="Hapus Modul ini"
                          >
                            ✕
                          </button>
                        </div>
                      ))}

                    {filterMode === "P25" &&
                      (multiDvCfg?.p25_tg_rooms || []).map((r: any) => (
                        <div key={r.p25_tg} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b1322] border border-orange-700/60 text-[11px]">
                          <span className="font-black text-orange-300">P25 TG {r.p25_tg}</span>
                          <span className="text-slate-400">→</span>
                          <span className={isNativeDvTg(r.target_tg) ? "text-emerald-400 font-bold" : "text-cyan-300"}>
                            {isNativeDvTg(r.target_tg) ? "Original (Native)" : `DMR TG ${r.target_tg}`}
                          </span>
                          {r.description && <span className="text-slate-500">({r.description})</span>}
                          <button
                            type="button"
                            disabled={dvSaving}
                            onClick={() => handleDeleteDvEntry(r.p25_tg)}
                            className="ml-1 text-rose-400 hover:text-rose-300 font-bold"
                            title="Hapus P25 TG ini"
                          >
                            ✕
                          </button>
                        </div>
                      ))}

                    {filterMode === "NXDN" &&
                      (multiDvCfg?.nxdn_tg_rooms || []).map((r: any) => (
                        <div key={r.nxdn_tg} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b1322] border border-teal-700/60 text-[11px]">
                          <span className="font-black text-teal-300">NXDN TG {r.nxdn_tg}</span>
                          <span className="text-slate-400">→</span>
                          <span className={isNativeDvTg(r.target_tg) ? "text-emerald-400 font-bold" : "text-cyan-300"}>
                            {isNativeDvTg(r.target_tg) ? "Original (Native)" : `DMR TG ${r.target_tg}`}
                          </span>
                          {r.description && <span className="text-slate-500">({r.description})</span>}
                          <button
                            type="button"
                            disabled={dvSaving}
                            onClick={() => handleDeleteDvEntry(r.nxdn_tg)}
                            className="ml-1 text-rose-400 hover:text-rose-300 font-bold"
                            title="Hapus NXDN TG ini"
                          >
                            ✕
                          </button>
                        </div>
                      ))}

                    {filterMode === "D-STAR" &&
                      Object.entries(multiDvCfg?.dstar_modules || {}).map(([mod, tg]) => (
                        <div key={mod} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0b1322] border border-violet-700/60 text-[11px]">
                          <span className="font-black text-violet-300">
                            {multiDvCfg?.dstar_reflector || "DCS510"} {mod}
                          </span>
                          <span className="text-slate-400">→</span>
                          <span className={isNativeDvTg(tg as any) ? "text-emerald-400 font-bold" : "text-cyan-300"}>
                            {isNativeDvTg(tg as any) ? "Original (Native)" : `DMR TG ${String(tg)}`}
                          </span>
                          <button
                            type="button"
                            disabled={dvSaving}
                            onClick={() => handleDeleteDvEntry(mod)}
                            className="ml-1 text-rose-400 hover:text-rose-300 font-bold"
                            title="Hapus Modul D-STAR ini"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                  </div>

                  {/* Add New Form */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <div className="inline-flex rounded-lg bg-[#070c16] p-0.5 border border-cyan-900/70">
                      <button
                        type="button"
                        onClick={() => setDvEntryType("native")}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-colors ${
                          dvEntryType === "native"
                            ? "bg-emerald-500 text-slate-950"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Original (Native)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDvEntryType("bridge")}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-colors ${
                          dvEntryType === "bridge"
                            ? "bg-cyan-400 text-slate-950"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Bridge ke DMR
                      </button>
                    </div>
                    <input
                      type="text"
                      value={dvNewKey}
                      onChange={(e) => setDvNewKey(e.target.value)}
                      placeholder={
                        filterMode === "YSF"
                          ? "DG-ID (0-99)"
                          : filterMode === "M17" || filterMode === "D-STAR"
                          ? "Modul (A-Z)"
                          : `${filterMode} TG`
                      }
                      className="w-32 px-2.5 py-1 bg-[#070c16] border border-cyan-900/70 rounded-lg text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                    {dvEntryType === "bridge" && (
                      <input
                        type="number"
                        min={1}
                        value={dvNewTargetTg}
                        onChange={(e) => setDvNewTargetTg(e.target.value)}
                        placeholder="Target DMR TG"
                        className="w-36 px-2.5 py-1 bg-[#070c16] border border-cyan-900/70 rounded-lg text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    )}
                    {filterMode !== "D-STAR" && (
                      <input
                        type="text"
                        value={dvNewDesc}
                        onChange={(e) => setDvNewDesc(e.target.value)}
                        placeholder="Nama / Deskripsi"
                        className="w-44 px-2.5 py-1 bg-[#070c16] border border-cyan-900/70 rounded-lg text-[11px] text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                      />
                    )}
                    <button
                      type="button"
                      disabled={dvSaving}
                      onClick={handleAddDvEntry}
                      className="px-3 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-[11px] transition-colors"
                    >
                      {dvSaving ? "Menyimpan..." : "+ Tambah & Simpan"}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Active Talkgroups Filter Chips Bar & Audio Speaker Gate */}
          <div className="px-4 py-2.5 bg-[#060a12] border-b border-cyan-900/30 flex items-center gap-2 overflow-x-auto text-xs font-mono">
            <span className="text-[10px] text-slate-400 uppercase font-bold shrink-0">
              Filter TG & Audio:
            </span>
            <button
              onClick={() => handleSelectTgFilter(null)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 transition-all ${
                selectedTgFilter === null
                  ? "bg-cyan-400 text-slate-950 font-black shadow-sm"
                  : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              Semua TG ({modeFilteredLastHeard.length})
            </button>
            {activeTgs.map((tg) => {
              const count = modeFilteredLastHeard.filter((i) => i.talkgroup === tg).length;
              const isSelected = selectedTgFilter === tg;
              return (
                <button
                  key={tg}
                  onClick={() => handleSelectTgFilter(isSelected ? null : tg)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 flex items-center gap-1.5 transition-all ${
                    isSelected
                      ? "bg-cyan-400 text-slate-950 font-black shadow-sm"
                      : "bg-[#0b1322] border border-cyan-900/60 text-cyan-300 hover:border-cyan-400"
                  }`}
                  title={`Klik untuk memonitor hanya TG ${tg}`}
                >
                  <span>{formatTgBadge(tg)}</span>
                  <span className={`px-1 py-0.2 rounded text-[9px] ${isSelected ? "bg-slate-900 text-cyan-300" : "bg-cyan-950 text-cyan-400"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
            {selectedTgFilter !== null ? (
              <button
                type="button"
                onClick={() => {
                  handleSelectTgFilter(null);
                  beepPlayer?.playRogerBeep();
                }}
                className="ml-auto text-[11px] text-amber-300 font-bold bg-amber-950/80 hover:bg-rose-950/90 border border-amber-600/80 hover:border-rose-500/80 px-3 py-1 rounded-lg shrink-0 flex items-center gap-1.5 shadow-sm transition-all cursor-pointer group"
                title="Audio saat ini terkunci hanya pada TG ini. Klik di sini untuk membuka kunci (Dengarkan semua TG)"
              >
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span>🔒 Lock Audio: {formatTgBadge(selectedTgFilter)}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-900/80 group-hover:bg-rose-900 text-amber-200 group-hover:text-rose-200 font-mono flex items-center gap-1 ml-1 border border-amber-700/60 group-hover:border-rose-600/60">
                  <span>✕</span>
                  <span>Buka Kunci</span>
                </span>
              </button>
            ) : (
              <div 
                className="ml-auto text-[11px] text-emerald-400 font-bold bg-emerald-950/60 border border-emerald-800/80 px-3 py-1 rounded-lg shrink-0 flex items-center gap-1.5 shadow-sm"
                title="Audio terbuka: Mendengarkan seluruh Talkgroup"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>🔊 Audio: Semua TG (Terbuka)</span>
              </div>
            )}
          </div>

          {/* Table Body */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-cyan-900/40 bg-[#070c16] text-slate-400 font-mono text-[10px] uppercase tracking-wider">
                  <th className="py-3 px-3">WAKTU</th>
                  <th className="py-3 px-3">CALLSIGN</th>
                  <th className="py-3 px-3">NAMA OPERATOR</th>
                  <th className="py-3 px-3">DMR ID</th>
                  <th className="py-3 px-3">TARGET TG</th>
                  <th className="py-3 px-3">SLOT</th>
                  <th className="py-3 px-3">MODE</th>
                  <th className="py-3 px-3">DURASI</th>
                  <th className="py-3 px-3">SIGNAL / RSSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-950/60 font-mono">
                {filteredLastHeard.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-slate-500 font-mono text-xs">
                      Belum ada aktivitas transmisi yang cocok.
                    </td>
                  </tr>
                ) : (
                  filteredLastHeard.map((item, idx) => (
                    <tr
                      key={item.id || idx}
                      className="hover:bg-cyan-950/20 transition-colors group"
                    >
                      <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                        {formatLastHeardTime(item.timestamp)}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-white tracking-wide">
                        <span className="text-cyan-400 group-hover:underline cursor-pointer font-black text-sm">
                          {item.callsign}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 font-sans font-medium max-w-[150px] truncate">
                        {item.name || "-"}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400">{item.dmr_id}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-200">
                        <button
                          type="button"
                          onClick={() => handleSelectTgFilter(selectedTgFilter === item.talkgroup ? null : item.talkgroup)}
                          className={`px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                            selectedTgFilter === item.talkgroup
                              ? "bg-cyan-500 text-slate-950 font-black border-cyan-400"
                              : "bg-slate-900 border-slate-700 text-cyan-300 hover:border-cyan-400"
                          }`}
                          title={`Klik untuk filter TG ${item.talkgroup}`}
                        >
                          {formatTgBadge(item.talkgroup)}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-400">TS{item.slot}</td>
                      <td className="py-2.5 px-3">
                        {(() => {
                          const mUp = (item.mode || "").toUpperCase();
                          const isSvxSdr = mUp.includes("SVX") || mUp.includes("SDR");
                          const isMumble = mUp.includes("MUMBLE");
                          const isYsf = mUp.includes("YSF") || mUp.includes("FUSION");
                          const isNxdn = mUp.includes("NXDN");
                          const isM17 = mUp.includes("M17");
                          const isP25 = mUp.includes("P25");
                          const isDstar = mUp.includes("D-STAR") || mUp.includes("DSTAR") || mUp.includes("XLX") || mUp.includes("DCS");
                          const isEcho = mUp.includes("ECHOLINK");
                          const isDvs = mUp.includes("DVSWITCH") || mUp.includes("USRP");
                          return (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 ${
                                isSvxSdr
                                  ? "bg-amber-950/90 text-amber-300 border border-amber-500/70 shadow-[0_0_10px_rgba(245,158,11,0.25)]"
                                  : isMumble
                                  ? "bg-purple-950/90 text-purple-300 border border-purple-700"
                                  : isYsf
                                  ? "bg-indigo-950/90 text-indigo-300 border border-indigo-600/80"
                                  : isNxdn
                                  ? "bg-teal-950/90 text-teal-300 border border-teal-600/80"
                                  : isM17
                                  ? "bg-fuchsia-950/90 text-fuchsia-300 border border-fuchsia-600/80"
                                  : isP25
                                  ? "bg-orange-950/90 text-orange-300 border border-orange-600/80"
                                  : isDstar
                                  ? "bg-violet-950/90 text-violet-300 border border-violet-600/80"
                                  : isEcho
                                  ? "bg-lime-950/90 text-lime-300 border border-lime-600/80"
                                  : isDvs
                                  ? "bg-blue-950/90 text-blue-300 border border-blue-700"
                                  : item.mode === "DMR"
                                  ? "bg-cyan-950 text-cyan-300 border border-cyan-800"
                                  : "bg-emerald-950 text-emerald-300 border border-emerald-800"
                              }`}
                            >
                              {isSvxSdr ? "📡 SVX / SDR" : item.mode}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 font-bold">{item.duration}</td>
                      <td className="py-2.5 px-3 text-emerald-400 text-[11px] font-bold">
                        {item.rssi}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </main>

      {/* CONNECTED CLIENTS & HOTSPOTS MODAL */}
      {showClientsModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0e1626] border-2 border-cyan-500/60 rounded-3xl max-w-4xl w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-cyan-900/40 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500 flex items-center justify-center">
                  <Wifi className="w-5 h-5 text-cyan-400" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-sm text-white">Daftar Klien & Perangkat Terhubung (Multi-Protocol)</h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    {clientList.length} sesi & link terhubung (Web, MMDVM, SvxLink, TeamSpeak, Mumble, DVSwitch, Outgoing)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchClients}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 transition-colors"
                  title="Refresh Daftar"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingClients ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowClientsModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Protocol Filter Tabs */}
            <div className="flex flex-wrap gap-1.5 pb-1">
              {[
                { id: "ALL", label: `Semua (${clientList.length})` },
                { id: "Web", label: `🌐 Web (${clientList.filter(c => (c.protocol || "Web") === "Web").length})` },
                { id: "MMDVM", label: `📡 MMDVM (${clientList.filter(c => c.protocol === "MMDVM").length})` },
                { id: "SvxLink", label: `📻 SvxLink (${clientList.filter(c => c.protocol === "SvxLink").length})` },
                { id: "TeamSpeak", label: `🎧 TeamSpeak (${clientList.filter(c => c.protocol === "TeamSpeak").length})` },
                { id: "Mumble", label: `🎙️ Mumble (${clientList.filter(c => c.protocol === "Mumble").length})` },
                { id: "DVSwitch", label: `📱 DVSwitch (${clientList.filter(c => c.protocol === "DVSwitch").length})` },
                { id: "Outgoing", label: `🔗 Outgoing Link (${clientList.filter(c => c.protocol === "Outgoing").length})` },
              ].map((tab) => {
                const isActive = clientProtocolFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setClientProtocolFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all ${
                      isActive
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/60 font-bold shadow"
                        : "bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Client List Table */}
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              {(() => {
                const filteredClients = clientProtocolFilter === "ALL"
                  ? clientList
                  : clientList.filter(c => (c.protocol || "Web") === clientProtocolFilter);

                const getProtocolBadge = (proto: string = "Web") => {
                  switch (proto) {
                    case "MMDVM":
                      return "bg-emerald-950/80 text-emerald-300 border-emerald-800";
                    case "SvxLink":
                      return "bg-indigo-950/80 text-indigo-300 border-indigo-800";
                    case "TeamSpeak":
                      return "bg-purple-950/80 text-purple-300 border-purple-800";
                    case "Mumble":
                      return "bg-pink-950/80 text-pink-300 border-pink-800";
                    case "DVSwitch":
                      return "bg-blue-950/80 text-blue-300 border-blue-800";
                    case "Outgoing":
                      return "bg-amber-950/80 text-amber-300 border-amber-800";
                    default:
                      return "bg-cyan-950/80 text-cyan-300 border-cyan-800";
                  }
                };

                const getCountryFlag = (dmrId: number | string | undefined): string => {
                  if (!dmrId) return "🌐";
                  const idStr = String(dmrId).trim();
                  if (idStr.startsWith("510")) return "🇮🇩";
                  if (idStr.startsWith("202")) return "🇬🇷";
                  if (idStr.startsWith("204")) return "🇳🇱";
                  if (idStr.startsWith("525")) return "🇸🇬";
                  if (idStr.startsWith("502")) return "🇲🇾";
                  if (idStr.startsWith("520")) return "🇹🇭";
                  if (idStr.startsWith("505")) return "🇦🇺";
                  if (idStr.startsWith("302")) return "🇨🇦";
                  if (/^31[0-6]/.test(idStr)) return "🇺🇸";
                  if (/^23[45]/.test(idStr)) return "🇬🇧";
                  if (/^26[23]/.test(idStr)) return "🇩🇪";
                  if (idStr.startsWith("208")) return "🇫🇷";
                  if (idStr.startsWith("222")) return "🇮🇹";
                  if (idStr.startsWith("214")) return "🇪🇸";
                  if (idStr.startsWith("440")) return "🇯🇵";
                  if (idStr.startsWith("460")) return "🇨🇳";
                  if (idStr.startsWith("454")) return "🇭🇰";
                  if (idStr.startsWith("416")) return "🇸🇦";
                  if (idStr.startsWith("250")) return "🇷🇺";
                  if (idStr.startsWith("260")) return "🇵🇱";
                  if (idStr.startsWith("228")) return "🇨🇭";
                  if (idStr.startsWith("232")) return "🇦🇹";
                  if (idStr.startsWith("206")) return "🇧🇪";
                  if (idStr.startsWith("724")) return "🇧🇷";
                  return "🌐";
                };

                const getHardwareBadge = (brand: string = "", hardware: string = "") => {
                  const combined = `${brand} ${hardware}`.toUpperCase();
                  if (combined.includes("HYTERA")) {
                    return "bg-rose-950/70 text-rose-300 border-rose-800";
                  }
                  if (combined.includes("MOTOROLA")) {
                    return "bg-blue-950/70 text-blue-300 border-blue-800";
                  }
                  if (combined.includes("OPENSPOT") || combined.includes("SHARKRF")) {
                    return "bg-amber-950/70 text-amber-300 border-amber-800";
                  }
                  if (combined.includes("PI-STAR")) {
                    return "bg-pink-950/70 text-pink-300 border-pink-800";
                  }
                  if (combined.includes("WPSD")) {
                    return "bg-cyan-950/70 text-cyan-300 border-cyan-800";
                  }
                  if (combined.includes("DROIDSTAR")) {
                    return "bg-emerald-950/70 text-emerald-300 border-emerald-800";
                  }
                  if (combined.includes("BLUEDV")) {
                    return "bg-sky-950/70 text-sky-300 border-sky-800";
                  }
                  return "bg-slate-800 text-slate-300 border-slate-700";
                };

                return (
                  <table className="w-full text-left text-xs font-mono">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 text-[11px]">
                        <th className="py-2 px-2">Protokol</th>
                        <th className="py-2 px-2">Identitas / Callsign</th>
                        <th className="py-2 px-2">Hardware (BrandMeister)</th>
                        <th className="py-2 px-2">Firmware / Software</th>
                        <th className="py-2 px-2">Target / Saluran</th>
                        <th className="py-2 px-2">Host / Endpoint</th>
                        <th className="py-2 px-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 text-slate-300">
                      {filteredClients.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-500">
                            Tidak ada sesi aktif untuk kategori protokol ini.
                          </td>
                        </tr>
                      ) : (
                        filteredClients.map((client, idx) => {
                          const proto = client.protocol || "Web";
                          const flag = getCountryFlag(client.dmr_id || client.callsign);
                          const hwName = client.hardware || client.device || client.type || "-";
                          const fwName = client.firmware || client.software || "-";
                          const brand = client.brand || "";

                          return (
                            <tr key={client.id || idx} className="hover:bg-slate-800/30">
                              <td className="py-2.5 px-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getProtocolBadge(proto)}`}>
                                  {proto === "Outgoing" ? "🔗 Outgoing" : proto}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 font-bold">
                                <div className="flex items-center gap-1.5">
                                  {proto === "MMDVM" && <span className="text-sm select-none">{flag}</span>}
                                  <span className={proto === "MMDVM" ? "text-rose-400 font-black text-sm" : "text-white text-sm"}>
                                    {client.callsign || client.name || "-"}
                                  </span>
                                </div>
                                {client.name && client.name !== client.callsign && (
                                  <div className="text-[10px] text-slate-400 font-normal">
                                    {client.name}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-block ${getHardwareBadge(brand, hwName)}`}>
                                  {hwName}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 font-mono text-slate-300 text-[11px]">
                                <code>{fwName}</code>
                              </td>
                              <td className="py-2.5 px-2 font-bold text-cyan-300">
                                {client.target || client.app || "-"}
                              </td>
                              <td className="py-2.5 px-2 font-mono text-slate-400">
                                <code>{client.ip || "-"}</code>
                              </td>
                              <td className="py-2.5 px-2">
                                {client.status === "ONLINE" ? (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-400 border border-emerald-800">
                                    🟢 Online
                                  </span>
                                ) : client.status === "TALKING" ? (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-950 text-rose-400 border border-rose-800 animate-pulse">
                                    🔴 PTT TX
                                  </span>
                                ) : client.status === "LINKED" ? (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-950 text-amber-400 border border-amber-800">
                                    🔵 Linked
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                                    🟡 {client.status || "Standby"}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                );
              })()}
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[10px] font-mono text-slate-500">
                Multi-protocol aggregated telemetry (Live DMR · SvxLink · TS3 · Mumble · Web · Outgoing Links)
              </span>
              <button
                type="button"
                onClick={() => setShowClientsModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONNECTED EXTERNAL UPSTREAM PEERS MODAL */}
      {showPeersModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0e1626] border-2 border-amber-500/60 rounded-3xl max-w-3xl w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-amber-900/40 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500 flex items-center justify-center">
                  <Globe className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-sm text-white">Status Interkoneksi DMR Upstream ke Luar</h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    {peerList.filter((p: any) => p.is_connected || p.state === "CONNECTED").length} dari {peerList.length} server luar terhubung
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchPeers}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 transition-colors"
                  title="Refresh Daftar"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoadingPeers ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowPeersModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed bg-amber-950/20 border border-amber-500/30 rounded-xl p-3">
              ℹ️ Daftar ini murni menampilkan interkoneksi <b>server DMR upstream eksternal ke luar</b> (BrandMeister, FreeDMR, BRIDI, tombolptt, dmrid.online). <span className="text-amber-300 font-semibold">Tidak mencakup bot internal</span> (seperti bot Mumble, TS3, atau SvxLink lokal).
            </p>

            <div className="max-h-[60vh] overflow-y-auto space-y-2.5 pr-1">
              {peerList.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500 font-mono">
                  {isLoadingPeers ? "Memuat status server peer..." : "Belum ada peer upstream eksternal yang terdaftar."}
                </div>
              ) : (
                peerList.map((p: any) => {
                  const isConn = p.is_connected || p.state === "CONNECTED";
                  return (
                    <div
                      key={p.id || p.name}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        isConn
                          ? "bg-[#06111f] border-emerald-500/50 shadow-md shadow-emerald-950/20"
                          : p.state === "STANDBY"
                          ? "bg-[#11160d] border-amber-500/40"
                          : "bg-slate-900/50 border-slate-800 opacity-70"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${isConn ? "bg-emerald-400 animate-pulse" : p.state === "STANDBY" ? "bg-amber-400" : "bg-slate-500"}`} />
                          <span className="font-bold text-sm text-white font-mono">{p.name}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isConn
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                              : p.state === "STANDBY"
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                              : "bg-slate-800 text-slate-400 border-slate-700"
                          }`}>
                            {isConn ? "TERHUBUNG (CONNECTED)" : p.state === "STANDBY" ? "STANDBY" : "NONAKTIF"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 font-mono flex flex-wrap items-center gap-3">
                          <span>Endpoint: <strong className="text-white">{p.host}:{p.port}</strong></span>
                          <span>Callsign Keluar: <strong className="text-cyan-300">{p.callsign}</strong> (ID: {p.dmr_id})</span>
                        </div>
                        {p.subscribed_tgs && (
                          <div className="text-[11px] text-slate-400 font-mono">
                            Talkgroups: <span className="text-amber-200/80">{p.subscribed_tgs}</span>
                          </div>
                        )}
                      </div>
                      <div className="text-right text-[11px] font-mono text-slate-400 flex sm:flex-col justify-between sm:justify-center items-end">
                        <span>Paket RX: <strong className="text-emerald-400">{p.packets_rx || 0}</strong></span>
                        <span>Paket TX: <strong className="text-cyan-400">{p.packets_tx || 0}</strong></span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowPeersModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
