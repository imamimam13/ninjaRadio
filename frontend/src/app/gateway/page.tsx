"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useBinaryAudioHub, BinaryAudioRxFrame } from "@/hooks/useBinaryAudioHub";
import { ProfileSwitcher, UserProfile, DEFAULT_MONITOR_PROFILE } from "@/components/ProfileSwitcher";
import {
  Radio,
  Cable,
  Usb,
  ShieldCheck,
  Activity,
  Volume2,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Power,
  Zap,
  RefreshCw,
  Info,
} from "lucide-react";

const DEFAULT_PRESET_TGS = [
  { id: 1025, name: "Nusantara Link 1 (Bridi)", slot: 2 as 1 | 2 },
  { id: 510, name: "Indo National DMR", slot: 2 as 1 | 2 },
  { id: 5109, name: "RAPI Nusantara", slot: 1 as 1 | 2 },
  { id: 5108, name: "11M CB Digital Gateway", slot: 1 as 1 | 2 },
  { id: 1023, name: "TombolPTT Link", slot: 2 as 1 | 2 },
  { id: 555, name: "K2pi Nusantara", slot: 1 as 1 | 2 },
  { id: 91, name: "WorldWide", slot: 1 as 1 | 2 },
  { id: 9990, name: "Echo Test / Parrot", slot: 2 as 1 | 2 },
];

type HardwareMode = "ht_trrs" | "rig_serial";
type SerialPttPin = "RTS" | "DTR" | "BOTH";
type SerialCosMode = "AUDIO" | "CTS" | "DSR" | "DCD";

export default function DedicatedRfGatewayPage() {
  const [activeProfile, setActiveProfile] = useState<UserProfile>(DEFAULT_MONITOR_PROFILE);
  const [presetTgs, setPresetTgs] = useState(DEFAULT_PRESET_TGS);
  const [isEditingPresets, setIsEditingPresets] = useState<boolean>(false);
  const [draftPresets, setDraftPresets] = useState(DEFAULT_PRESET_TGS);
  const [targetTg, setTargetTg] = useState<number>(1025);
  const [customTgInput, setCustomTgInput] = useState<string>("1025");
  const [targetSlot, setTargetSlot] = useState<1 | 2>(2);

  // Gateway Mode: Stock HT TRRS Audio Cable (No Soundcard, HT Built-in VOX) vs Rig USB-Serial Hardware PTT
  const [hwMode, setHwMode] = useState<HardwareMode>("ht_trrs");
  const [isGatewayArmed, setIsGatewayArmed] = useState<boolean>(false);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);

  // Audio Devices (Input & Output)
  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedInputId, setSelectedInputId] = useState<string>("");
  const [selectedOutputId, setSelectedOutputId] = useState<string>("");

  // Squelch & Audio DSP Parameters
  const [attackDb, setAttackDb] = useState<number>(-33);
  const [hysteresisDb, setHysteresisDb] = useState<number>(6);
  const [hangoverMs, setHangoverMs] = useState<number>(480);
  const [inputGain, setInputGain] = useState<number>(1.3);
  const [outputGain, setOutputGain] = useState<number>(1.15);
  const [totSeconds, setTotSeconds] = useState<number>(150);

  // HT TRRS VOX Helpers (Zero-Soundcard Stock Cable Mode!)
  const [voxPreToneMs, setVoxPreToneMs] = useState<number>(150); // 150ms wakes Baofeng/Quansheng/Kenwood VOX cleanly
  const [voxPreToneHz, setVoxPreToneHz] = useState<number>(1100);
  const [voxKeepAliveSubTone, setVoxKeepAliveSubTone] = useState<boolean>(true);
  const [antiPingPongMs, setAntiPingPongMs] = useState<number>(650);
  const [showPinoutGuide, setShowPinoutGuide] = useState<boolean>(false);

  // Rig WebSerial Hardware PTT & COS State
  const [serialConnected, setSerialConnected] = useState<boolean>(false);
  const [serialPttPin, setSerialPttPin] = useState<SerialPttPin>("RTS");
  const [serialPttInverted, setSerialPttInverted] = useState<boolean>(false);
  const [serialCosMode, setSerialCosMode] = useState<SerialCosMode>("AUDIO");
  const [serialCosInverted, setSerialCosInverted] = useState<boolean>(false);
  const [hwCosActive, setHwCosActive] = useState<boolean>(false);
  const [hwPttActive, setHwPttActive] = useState<boolean>(false);

  // Live Telemetry State
  const [liveMicDb, setLiveMicDb] = useState<number>(-100);
  const [isLockedOut, setIsLockedOut] = useState<boolean>(false);
  const [isRfToNetTx, setIsRfToNetTx] = useState<boolean>(false); // HT/Rig -> Server DMR
  const [isNetToRfRx, setIsNetToRfRx] = useState<boolean>(false); // Server DMR -> HT/Rig
  const [firewallAlert, setFirewallAlert] = useState<string | null>(null);
  const [calibrating, setCalibrating] = useState<boolean>(false);
  const [txFramesCount, setTxFramesCount] = useState<number>(0);
  const [rxFramesCount, setRxFramesCount] = useState<number>(0);

  // Persistent Audio / Serial / Timer Refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rxMasterGainRef = useRef<GainNode | null>(null);
  const rxDestElemRef = useRef<HTMLAudioElement | null>(null);
  const rxNextPlayTimeRef = useRef<number>(0);
  const rxSessionOpenRef = useRef<boolean>(false);
  const rxTailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subToneOscRef = useRef<OscillatorNode | null>(null);
  const subToneGainRef = useRef<GainNode | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const totTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLockRef = useRef<any>(null);

  const serialPortRef = useRef<any>(null);
  const serialCosPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isRfToNetTxRef = useRef<boolean>(false);
  isRfToNetTxRef.current = isRfToNetTx;
  const isNetToRfRxRef = useRef<boolean>(false);
  isNetToRfRxRef.current = isNetToRfRx;
  const hwModeRef = useRef<HardwareMode>(hwMode);
  hwModeRef.current = hwMode;
  const voxPreToneMsRef = useRef<number>(voxPreToneMs);
  voxPreToneMsRef.current = voxPreToneMs;
  const voxPreToneHzRef = useRef<number>(voxPreToneHz);
  voxPreToneHzRef.current = voxPreToneHz;
  const voxKeepAliveRef = useRef<boolean>(voxKeepAliveSubTone);
  voxKeepAliveRef.current = voxKeepAliveSubTone;
  const antiPingPongMsRef = useRef<number>(antiPingPongMs);
  antiPingPongMsRef.current = antiPingPongMs;
  const isGatewayArmedRef = useRef<boolean>(isGatewayArmed);
  isGatewayArmedRef.current = isGatewayArmed;

  // Load saved profile & settings
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const scToken = localStorage.getItem("ninjaradio_selfcare_token");
      if (scToken) {
        fetch("/api/selfcare/me", { headers: { Authorization: `Bearer ${scToken}` } })
          .then((r) => (r.ok ? r.json() : null))
          .then((u) => {
            if (u && u.status === "APPROVED" && u.dmr_id > 0) {
              const prof: UserProfile = {
                id: `sc_${u.id}`,
                callsign: u.callsign,
                displayName: u.name || u.callsign,
                dmrId: u.dmr_id,
                category: (u.organization || "Amatir") as any,
                allowedTalkgroups: [1025, 510, 5109, 5108, 1023, 555, 91, 9990],
                badgeColor: "bg-cyan-900 text-cyan-300",
                networkTag: "RF Gateway",
                isMonitorOnly: false,
                defaultTg: 1025,
              };
              setActiveProfile(prof);
            }
          })
          .catch(() => {});
      }
      const savedProf = localStorage.getItem("ninjaradio_active_profile");
      if (savedProf) {
        const p = JSON.parse(savedProf);
        if (p && p.dmrId > 0 && p.callsign !== "SWL-MONITOR") {
          setActiveProfile(p);
        }
      }
      const savedPresets = localStorage.getItem("ninjaradio_gw_presets");
      if (savedPresets) {
        const parsed = JSON.parse(savedPresets);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setPresetTgs(parsed);
          setDraftPresets(parsed);
        }
      }
      const savedGw = localStorage.getItem("ninjaradio_rf_gateway_cfg");
      if (savedGw) {
        const cfg = JSON.parse(savedGw);
        if (cfg.targetTg) {
          setTargetTg(Number(cfg.targetTg));
          setCustomTgInput(String(cfg.targetTg));
        }
        if (cfg.targetSlot === 1 || cfg.targetSlot === 2) setTargetSlot(cfg.targetSlot);
        if (cfg.hwMode === "ht_trrs" || cfg.hwMode === "rig_serial") setHwMode(cfg.hwMode);
        if (typeof cfg.attackDb === "number") setAttackDb(cfg.attackDb);
        if (typeof cfg.hysteresisDb === "number") setHysteresisDb(cfg.hysteresisDb);
        if (typeof cfg.hangoverMs === "number") setHangoverMs(cfg.hangoverMs);
        if (typeof cfg.inputGain === "number") setInputGain(cfg.inputGain);
        if (typeof cfg.outputGain === "number") setOutputGain(cfg.outputGain);
        if (typeof cfg.voxPreToneMs === "number") setVoxPreToneMs(cfg.voxPreToneMs);
        if (typeof cfg.antiPingPongMs === "number") setAntiPingPongMs(cfg.antiPingPongMs);
      }
    } catch {}
  }, []);

  // Persist gateway config
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        "ninjaradio_rf_gateway_cfg",
        JSON.stringify({
          targetTg,
          targetSlot,
          hwMode,
          attackDb,
          hysteresisDb,
          hangoverMs,
          inputGain,
          outputGain,
          voxPreToneMs,
          antiPingPongMs,
        })
      );
    } catch {}
  }, [
    targetTg,
    targetSlot,
    hwMode,
    attackDb,
    hysteresisDb,
    hangoverMs,
    inputGain,
    outputGain,
    voxPreToneMs,
    antiPingPongMs,
  ]);

  // Enumerate Audio Devices
  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const ins = list.filter((d) => d.kind === "audioinput");
      const outs = list.filter((d) => d.kind === "audiooutput");
      setInputDevices(ins);
      setOutputDevices(outs);
      if (ins.length > 0 && !selectedInputId) setSelectedInputId(ins[0].deviceId);
      if (outs.length > 0 && !selectedOutputId) setSelectedOutputId(outs[0].deviceId);
    } catch {}
  }, [selectedInputId, selectedOutputId]);

  useEffect(() => {
    refreshDevices();
  }, [refreshDevices]);

  // WebSerial Hardware PTT Control (for Rig Mode)
  const setSerialPtt = useCallback(
    async (engage: boolean) => {
      setHwPttActive(engage);
      const port = serialPortRef.current;
      if (!port || !port.setSignals) return;
      const level = serialPttInverted ? !engage : engage;
      try {
        if (serialPttPin === "RTS") {
          await port.setSignals({ requestToSend: level });
        } else if (serialPttPin === "DTR") {
          await port.setSignals({ dataTerminalReady: level });
        } else {
          await port.setSignals({ requestToSend: level, dataTerminalReady: level });
        }
      } catch {}
    },
    [serialPttPin, serialPttInverted]
  );

  const connectSerialPort = async () => {
    const nav = navigator as any;
    if (!nav.serial) {
      alert("Browser ini belum mendukung Web Serial API. Gunakan Google Chrome atau Microsoft Edge (Desktop / Android OTG).");
      return;
    }
    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 9600 });
      serialPortRef.current = port;
      setSerialConnected(true);
      await setSerialPtt(false);

      if (serialCosPollRef.current) clearInterval(serialCosPollRef.current);
      serialCosPollRef.current = setInterval(async () => {
        if (!serialPortRef.current || !serialPortRef.current.getSignals) return;
        try {
          const sig = await serialPortRef.current.getSignals();
          let rawCos = false;
          if (serialCosMode === "CTS") rawCos = !!sig.clearToSend;
          else if (serialCosMode === "DSR") rawCos = !!sig.dataSetReady;
          else if (serialCosMode === "DCD") rawCos = !!sig.dataCarrierDetect;
          const active = serialCosInverted ? !rawCos : rawCos;
          setHwCosActive(active);
          workletNodeRef.current?.port.postMessage({
            forceCosActive: serialCosMode !== "AUDIO" ? active : false,
            useHardwareCosOnly: serialCosMode !== "AUDIO",
          });
        } catch {}
      }, 25);
    } catch (e: any) {
      console.warn("WebSerial open cancelled/failed:", e);
    }
  };

  const disconnectSerialPort = async () => {
    if (serialCosPollRef.current) {
      clearInterval(serialCosPollRef.current);
      serialCosPollRef.current = null;
    }
    await setSerialPtt(false);
    try {
      await serialPortRef.current?.close();
    } catch {}
    serialPortRef.current = null;
    setSerialConnected(false);
    setHwCosActive(false);
  };

  // Ensure AudioContext & optional Output Sink Selection
  const ensureAudioContext = useCallback(async () => {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!audioCtxRef.current) {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = outputGain;
      rxMasterGainRef.current = masterGain;

      // Support custom speaker/USB soundcard output device via setSinkId if browser supports it
      if (selectedOutputId && typeof (ctx as any).setSinkId === "function") {
        try {
          await (ctx as any).setSinkId(selectedOutputId);
        } catch {}
      }
      masterGain.connect(ctx.destination);
      audioCtxRef.current = ctx;
    }
    if (audioCtxRef.current.state === "suspended") {
      await audioCtxRef.current.resume().catch(() => {});
    }
    setAudioUnlocked(audioCtxRef.current.state === "running");
    return audioCtxRef.current;
  }, [outputGain, selectedOutputId]);

  useEffect(() => {
    if (rxMasterGainRef.current) {
      rxMasterGainRef.current.gain.value = outputGain;
    }
  }, [outputGain]);

  // Stop Net->RF session cleanly + apply Anti-Ping-Pong Squelch-Tail Lockout!
  const endNetToRfSession = useCallback(() => {
    if (!rxSessionOpenRef.current) return;
    rxSessionOpenRef.current = false;
    setIsNetToRfRx(false);

    if (subToneOscRef.current) {
      try {
        subToneOscRef.current.stop();
        subToneOscRef.current.disconnect();
      } catch {}
      subToneOscRef.current = null;
    }
    if (subToneGainRef.current) {
      try {
        subToneGainRef.current.disconnect();
      } catch {}
      subToneGainRef.current = null;
    }

    if (hwModeRef.current === "rig_serial") {
      setSerialPtt(false);
    }

    // Apply Anti-Ping-Pong Lockout on mic input so HT/Rig squelch-tail "ksshh" doesn't bounce back to DMR!
    workletNodeRef.current?.port.postMessage({
      lockoutMs: antiPingPongMsRef.current,
    });
  }, [setSerialPtt]);

  // Handle Incoming Binary PCM 8kHz from Rust ninja-audio-hub -> Transmit out to HT / Rig!
  const handleRxBinaryAudio = useCallback(
    async (frame: BinaryAudioRxFrame) => {
      // Half-duplex protection: never feed audio into HT while HT itself is transmitting into server (except TG 9990 echo after unkey)
      if (isRfToNetTxRef.current) return;

      const ctx = await ensureAudioContext();
      if (!ctx || !rxMasterGainRef.current) return;

      setRxFramesCount((c) => c + 1);

      // Lock mic input while playing Net -> RF audio
      workletNodeRef.current?.port.postMessage({
        lockoutMs: 350 + antiPingPongMsRef.current,
      });

      const int16 = frame.pcm16;
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768.0;
      }
      // 1ms micro-cosine envelope
      const fade = Math.min(8, Math.floor(float32.length / 4));
      for (let i = 0; i < fade; i++) {
        const w = 0.5 * (1 - Math.cos((Math.PI * i) / fade));
        float32[i] *= w;
        float32[float32.length - 1 - i] *= w;
      }

      const now = ctx.currentTime;
      const isNewSession = !rxSessionOpenRef.current || rxNextPlayTimeRef.current < now;

      if (isNewSession) {
        rxSessionOpenRef.current = true;
        setIsNetToRfRx(true);

        if (hwModeRef.current === "rig_serial") {
          // Hardware RTS/DTR PTT opens rig transmitter in <5ms (no VOX pre-tone needed!)
          setSerialPtt(true);
          rxNextPlayTimeRef.current = now + 0.14;
        } else {
          // Stock HT TRRS Cable Mode (No Soundcard):
          // 1. Fire VOX Wake-Up Pilot Pre-Tone immediately so HT VOX relay keys up BEFORE speech starts!
          // 2. Delay actual speech by the exact Pre-Tone duration + 120ms jitter cushion -> ZERO clipped first syllable!
          const preSec = Math.max(0, voxPreToneMsRef.current) / 1000.0;
          if (preSec > 0.01 && isGatewayArmedRef.current) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(voxPreToneHzRef.current, now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.28, now + 0.015);
            g.gain.setValueAtTime(0.28, now + Math.max(0.02, preSec - 0.015));
            g.gain.linearRampToValueAtTime(0.001, now + preSec);
            osc.connect(g);
            g.connect(rxMasterGainRef.current);
            osc.start(now);
            osc.stop(now + preSec + 0.005);
          }

          // Optional ultra-soft 2500Hz/100Hz VOX Hold keep-alive tone between words so HT VOX doesn't drop mid-sentence
          if (voxKeepAliveRef.current && isGatewayArmedRef.current && !subToneOscRef.current) {
            const holdOsc = ctx.createOscillator();
            const holdGain = ctx.createGain();
            holdOsc.type = "sine";
            holdOsc.frequency.value = 210; // Gentle low-band energy above HT VOX detector, barely audible on small HT speaker
            holdGain.gain.value = 0.045;
            holdOsc.connect(holdGain);
            holdGain.connect(rxMasterGainRef.current);
            holdOsc.start(now);
            subToneOscRef.current = holdOsc;
            subToneGainRef.current = holdGain;
          }

          rxNextPlayTimeRef.current = now + preSec + 0.14;
        }
      } else if (rxNextPlayTimeRef.current > now + 1.1) {
        rxNextPlayTimeRef.current = now + 0.15;
      }

      const buf = ctx.createBuffer(1, float32.length, 8000);
      buf.copyToChannel(float32, 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(rxMasterGainRef.current);
      src.start(rxNextPlayTimeRef.current);
      rxNextPlayTimeRef.current += buf.duration;

      // Schedule clean session close after last scheduled audio finishes + 180ms cushion
      const remainingMs = Math.max(80, (rxNextPlayTimeRef.current - ctx.currentTime) * 1000 + 180);
      if (rxTailTimerRef.current) clearTimeout(rxTailTimerRef.current);
      rxTailTimerRef.current = setTimeout(() => {
        endNetToRfSession();
      }, remainingMs);
    },
    [ensureAudioContext, setSerialPtt, endNetToRfSession]
  );

  const handleRxUnkey = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) {
      endNetToRfSession();
      return;
    }
    const remainingMs = Math.max(40, (rxNextPlayTimeRef.current - ctx.currentTime) * 1000 + 90);
    if (rxTailTimerRef.current) clearTimeout(rxTailTimerRef.current);
    rxTailTimerRef.current = setTimeout(() => {
      endNetToRfSession();
    }, remainingMs);
  }, [endNetToRfSession]);

  const {
    isHubConnected,
    activeHubTalker,
    sendBinaryTxPcm,
    sendBinaryHeartbeat,
    sendBinaryUnkey,
  } = useBinaryAudioHub({
    tg: targetTg,
    slot: targetSlot,
    callsign: activeProfile.callsign,
    dmrId: activeProfile.dmrId,
    mode: "gateway",
    enabled: true,
    onRxAudio: handleRxBinaryAudio,
    onRxUnkey: handleRxUnkey,
    onTxRejected: (reason) => {
      setFirewallAlert(reason);
      setIsRfToNetTx(false);
    },
  });

  // Push live DSP parameters into AudioWorklet whenever sliders move
  useEffect(() => {
    workletNodeRef.current?.port.postMessage({
      attackDb,
      releaseDb: attackDb - hysteresisDb,
      hangoverMs,
      inputGain,
      armed: isGatewayArmed,
      useHardwareCosOnly: hwMode === "rig_serial" && serialCosMode !== "AUDIO",
    });
  }, [attackDb, hysteresisDb, hangoverMs, inputGain, isGatewayArmed, hwMode, serialCosMode]);

  // Arm / Disarm 24/7 AudioWorklet RF Ingest Pipeline + Screen WakeLock
  const toggleArmGateway = async () => {
    if (isGatewayArmed) {
      setIsGatewayArmed(false);
      if (isRfToNetTxRef.current) {
        setIsRfToNetTx(false);
        sendBinaryUnkey();
      }
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      if (totTimerRef.current) {
        clearTimeout(totTimerRef.current);
        totTimerRef.current = null;
      }
      workletNodeRef.current?.port.postMessage({ armed: false });
      try {
        await wakeLockRef.current?.release();
      } catch {}
      wakeLockRef.current = null;
      return;
    }

    if (
      activeProfile.isMonitorOnly ||
      activeProfile.callsign === "SWL-MONITOR" ||
      activeProfile.dmrId === 0
    ) {
      setFirewallAlert(
        "Pilih atau login Profil Callsign berlisensi terlebih dahulu di pojok kanan atas sebelum mengaktifkan RF Gateway."
      );
      return;
    }

    setFirewallAlert(null);
    const ctx = await ensureAudioContext();
    if (!ctx) return;

    // Start AudioWorklet if not initialized
    if (!workletNodeRef.current) {
      try {
        await ctx.audioWorklet.addModule("/gateway-worklet.js");
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            ...(selectedInputId ? { deviceId: { exact: selectedInputId } } : {}),
            channelCount: 1,
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        micStreamRef.current = stream;

        const src = ctx.createMediaStreamSource(stream);
        const worklet = new AudioWorkletNode(ctx, "ninja-gateway-processor");
        const zeroGain = ctx.createGain();
        zeroGain.gain.value = 0;

        worklet.port.onmessage = (ev) => {
          const msg = ev.data;
          if (!msg) return;
          if (msg.type === "meter") {
            setLiveMicDb(Math.round(msg.db));
            setIsLockedOut(!!msg.lockedOut);
          } else if (msg.type === "squelch") {
            if (msg.open) {
              setIsRfToNetTx(true);
              if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
              heartbeatTimerRef.current = setInterval(() => {
                if (isRfToNetTxRef.current) sendBinaryHeartbeat();
              }, 400);

              if (totTimerRef.current) clearTimeout(totTimerRef.current);
              totTimerRef.current = setTimeout(() => {
                // Hard Time-Out Timer (GEMINI.md Rule 7.3)
                workletNodeRef.current?.port.postMessage({ lockoutMs: 3000 });
                setIsRfToNetTx(false);
                sendBinaryUnkey();
              }, totSeconds * 1000);
            } else {
              setIsRfToNetTx(false);
              if (heartbeatTimerRef.current) {
                clearInterval(heartbeatTimerRef.current);
                heartbeatTimerRef.current = null;
              }
              if (totTimerRef.current) {
                clearTimeout(totTimerRef.current);
                totTimerRef.current = null;
              }
              sendBinaryUnkey();
            }
          } else if (msg.type === "pcm60") {
            const pcm16 = msg.pcm16 as Int16Array;
            if (pcm16 && pcm16.length > 0) {
              sendBinaryTxPcm(pcm16);
              setTxFramesCount((c) => c + 1);
            }
          }
        };

        src.connect(worklet);
        worklet.connect(zeroGain);
        zeroGain.connect(ctx.destination);
        workletNodeRef.current = worklet;
      } catch (err: any) {
        setFirewallAlert(`Gagal membuka perangkat audio kabel: ${err?.message || err}`);
        return;
      }
    }

    workletNodeRef.current?.port.postMessage({
      attackDb,
      releaseDb: attackDb - hysteresisDb,
      hangoverMs,
      inputGain,
      armed: true,
    });
    setIsGatewayArmed(true);

    // Acquire Screen WakeLock for 24/7 operation on Android/Laptop
    try {
      if ((navigator as any).wakeLock) {
        wakeLockRef.current = await (navigator as any).wakeLock.request("screen");
      }
    } catch {}
  };

  // Auto-Calibrate Idle Cable Noise Floor (+9 dB margin)
  const runAutoCalibrate = async () => {
    setCalibrating(true);
    if (!workletNodeRef.current) {
      const ctx = await ensureAudioContext();
      if (ctx) {
        try {
          await ctx.audioWorklet.addModule("/gateway-worklet.js");
        } catch {}
      }
    }
    const samples: number[] = [];
    const timer = setInterval(() => {
      if (liveMicDb > -99) samples.push(liveMicDb);
    }, 80);
    setTimeout(() => {
      clearInterval(timer);
      if (samples.length > 0) {
        const peakIdle = Math.max(...samples);
        const recommended = Math.min(-10, Math.max(-58, peakIdle + 9));
        setAttackDb(recommended);
      }
      setCalibrating(false);
    }, 1300);
  };

  // Clean teardown on unmount
  useEffect(() => {
    return () => {
      if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
      if (totTimerRef.current) clearTimeout(totTimerRef.current);
      if (rxTailTimerRef.current) clearTimeout(rxTailTimerRef.current);
      if (serialCosPollRef.current) clearInterval(serialCosPollRef.current);
      try {
        micStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {}
      try {
        audioCtxRef.current?.close();
      } catch {}
      try {
        wakeLockRef.current?.release();
      } catch {}
    };
  }, []);

  const releaseDb = attackDb - hysteresisDb;
  const meterPct = Math.max(0, Math.min(100, ((liveMicDb + 80) / 80) * 100));
  const attackPct = Math.max(0, Math.min(100, ((attackDb + 80) / 80) * 100));
  const releasePct = Math.max(0, Math.min(100, ((releaseDb + 80) / 80) * 100));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3 md:p-6 font-sans">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/radio"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="Kembali ke /radio"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <Cable className="w-5 h-5 text-emerald-400" />
                <h1 className="text-base md:text-lg font-bold tracking-wide text-white">
                  NINJARADIO RF LINK GATEWAY <span className="text-xs font-mono text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-800">NATIVE BINARY 60ms</span>
                </h1>
              </div>
              <p className="text-xs text-slate-400">
                Node Link 24/7 Ultra-Ringan untuk Kabel Audio Bawaan HT (TRRS Tanpa Soundcard) & Kabel Rig Base
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono border ${
                isHubConnected
                  ? "bg-emerald-950/70 border-emerald-700 text-emerald-300"
                  : "bg-amber-950/70 border-amber-700 text-amber-300"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isHubConnected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                }`}
              />
              {isHubConnected ? "AUDIO CORE: ONLINE" : "CONNECTING..."}
            </div>

            <ProfileSwitcher
              activeProfile={activeProfile}
              onProfileChange={(p) => {
                setActiveProfile(p);
                if (typeof window !== "undefined") {
                  localStorage.setItem("ninjaradio_active_profile", JSON.stringify(p));
                }
              }}
            />
          </div>
        </div>

        {firewallAlert && (
          <div className="flex items-center justify-between gap-3 bg-rose-950/80 border border-rose-700 text-rose-200 px-4 py-2.5 rounded-xl text-xs">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{firewallAlert}</span>
            </div>
            <button
              onClick={() => setFirewallAlert(null)}
              className="px-2 py-0.5 rounded bg-rose-900 hover:bg-rose-800 text-rose-100"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Live Status Banner + Master Arm Switch */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div
            className={`md:col-span-2 rounded-xl border p-4 flex flex-col justify-between transition ${
              isRfToNetTx
                ? "bg-rose-950/50 border-rose-600"
                : isNetToRfRx
                ? "bg-cyan-950/50 border-cyan-600"
                : isGatewayArmed
                ? "bg-emerald-950/25 border-emerald-800/80"
                : "bg-slate-900/80 border-slate-800"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span>Status Pancaran Link RF &lt;-&gt; DMR</span>
              </div>
              <span className="text-xs font-mono text-slate-400">
                TX: {txFramesCount} sf | RX: {rxFramesCount} pkt
              </span>
            </div>

            <div className="my-3">
              {isRfToNetTx ? (
                <div className="space-y-1">
                  <div className="text-xl font-bold text-rose-400 flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
                    RF RX -&gt; DMR TX AKTIF (TG {targetTg} TS{targetSlot})
                  </div>
                  <p className="text-xs text-rose-200/80">
                    Suara dari HT/Rig sedang dipancarkan ke jaringan DMR sebagai{" "}
                    <b>{activeProfile.callsign}</b> ({activeProfile.dmrId})
                  </p>
                </div>
              ) : isNetToRfRx || activeHubTalker ? (
                <div className="space-y-1">
                  <div className="text-xl font-bold text-cyan-300 flex items-center gap-2">
                    <Volume2 className="w-5 h-5 text-cyan-400 animate-pulse" />
                    DMR RX -&gt; PANCAR KE HT/RIG:{" "}
                    {activeHubTalker?.callsign || "STATION"}
                  </div>
                  <p className="text-xs text-cyan-200/80">
                    {hwMode === "ht_trrs"
                      ? `VOX Pre-Tone (${voxPreToneMs}ms) + Audio Delay aktif • Mic dikunci anti-pantul`
                      : `Hardware PTT (${serialPttPin}) aktif memancarkan audio ke Rig`}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="text-lg font-bold text-slate-200">
                    {isGatewayArmed
                      ? isLockedOut
                        ? "⏳ ANTI-PING-PONG SQUELCH LOCKOUT..."
                        : `🟢 STANDBY MONITOR TG ${targetTg} (TS${targetSlot})`
                      : "⚪ GATEWAY BELUM DIAKTIFKAN (DISARMED)"}
                  </div>
                  <p className="text-xs text-slate-400">
                    {isGatewayArmed
                      ? "Menunggu sinyal suara dari kabel HT/Rig atau trafik masuk dari Talkgroup DMR."
                      : "Pilih mode kabel & Talkgroup di bawah, lalu tekan tombol AKTIFKAN RF GATEWAY."}
                  </p>
                </div>
              )}
            </div>

            {/* Real-time AC dBFS Bar with Attack & Release Markers */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-slate-400">
                  Input Level:{" "}
                  <b className={liveMicDb >= attackDb ? "text-emerald-400" : "text-slate-200"}>
                    {liveMicDb <= -99 ? "-∞" : `${liveMicDb} dBFS`}
                  </b>
                </span>
                <span className="text-slate-400">
                  Open: <b className="text-amber-300">{attackDb} dB</b> | Hold:{" "}
                  <b className="text-cyan-300">{releaseDb} dB</b>
                </span>
              </div>
              <div className="relative h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    isLockedOut
                      ? "bg-amber-600/60"
                      : isRfToNetTx
                      ? "bg-rose-500"
                      : liveMicDb >= attackDb
                      ? "bg-emerald-400"
                      : "bg-cyan-600"
                  }`}
                  style={{ width: `${meterPct}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400"
                  style={{ left: `${attackPct}%` }}
                  title={`Attack Threshold: ${attackDb} dBFS`}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-cyan-400/80"
                  style={{ left: `${releasePct}%` }}
                  title={`Release Threshold: ${releaseDb} dBFS`}
                />
              </div>
            </div>
          </div>

          {/* Master Arm Button Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-slate-400 uppercase">Identitas Gateway</div>
              <div className="text-base font-bold text-white mt-0.5">
                {activeProfile.callsign}{" "}
                <span className="text-xs font-mono text-cyan-400">({activeProfile.dmrId})</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Mode:{" "}
                <b className="text-emerald-300">
                  {hwMode === "ht_trrs" ? "HT Kabel TRRS (Tanpa Soundcard)" : "Rig + USB Serial PTT"}
                </b>
              </div>
            </div>

            <button
              onClick={toggleArmGateway}
              className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg ${
                isGatewayArmed
                  ? "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-950/50"
                  : "bg-emerald-600 hover:bg-emerald-500 text-slate-950 shadow-emerald-950/50"
              }`}
            >
              <Power className="w-5 h-5" />
              {isGatewayArmed ? "MATIKAN RF GATEWAY" : "AKTIFKAN RF GATEWAY 24/7"}
            </button>
          </div>
        </div>

        {/* Talkgroup & Hardware Mode Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Talkgroup Selection */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-400" />
                Talkgroup & TimeSlot Tujuan
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!isEditingPresets) {
                      setDraftPresets(presetTgs.map((p) => ({ ...p })));
                      setIsEditingPresets(true);
                    } else {
                      setIsEditingPresets(false);
                    }
                  }}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono border transition ${
                    isEditingPresets
                      ? "bg-amber-600 border-amber-500 text-slate-950 font-bold"
                      : "bg-slate-950 border-slate-700 text-slate-300 hover:border-cyan-500"
                  }`}
                >
                  {isEditingPresets ? "Batal" : "✏️ Edit Preset"}
                </button>
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-mono">
                  <button
                    onClick={() => setTargetSlot(1)}
                    className={`px-2.5 py-1 rounded ${
                      targetSlot === 1 ? "bg-cyan-600 text-slate-950 font-bold" : "text-slate-400"
                    }`}
                  >
                    TS1
                  </button>
                  <button
                    onClick={() => setTargetSlot(2)}
                    className={`px-2.5 py-1 rounded ${
                      targetSlot === 2 ? "bg-cyan-600 text-slate-950 font-bold" : "text-slate-400"
                    }`}
                  >
                    TS2
                  </button>
                </div>
              </div>
            </div>

            {isEditingPresets ? (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {draftPresets.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-1.5 bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                      <input
                        type="number"
                        value={item.id || ""}
                        onChange={(e) => {
                          const next = [...draftPresets];
                          next[idx] = { ...next[idx], id: Number(e.target.value) || 0 };
                          setDraftPresets(next);
                        }}
                        className="w-20 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs font-mono text-cyan-300"
                        placeholder="TG"
                      />
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => {
                          const next = [...draftPresets];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setDraftPresets(next);
                        }}
                        className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-xs text-slate-200"
                        placeholder="Nama TG"
                      />
                      <select
                        value={item.slot}
                        onChange={(e) => {
                          const next = [...draftPresets];
                          next[idx] = { ...next[idx], slot: Number(e.target.value) === 1 ? 1 : 2 };
                          setDraftPresets(next);
                        }}
                        className="bg-slate-900 border border-slate-700 rounded px-1 py-1 text-[11px] font-mono text-slate-300"
                      >
                        <option value={1}>TS1</option>
                        <option value={2}>TS2</option>
                      </select>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setDraftPresets(DEFAULT_PRESET_TGS.map((p) => ({ ...p })))}
                    className="text-[11px] font-mono text-slate-400 hover:text-amber-300 underline"
                  >
                    Reset Default
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = draftPresets.map((p) => ({
                        id: Number(p.id) || 1025,
                        name: (p.name || `TG ${p.id}`).trim(),
                        slot: (p.slot === 1 ? 1 : 2) as 1 | 2,
                      }));
                      setPresetTgs(cleaned);
                      try {
                        localStorage.setItem("ninjaradio_gw_presets", JSON.stringify(cleaned));
                      } catch {}
                      setIsEditingPresets(false);
                    }}
                    className="px-3.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-xs font-bold"
                  >
                    Simpan Preset
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {presetTgs.map((t, i) => (
                  <button
                    key={`${t.id}_${i}`}
                    onClick={() => {
                      setTargetTg(t.id);
                      setCustomTgInput(String(t.id));
                      setTargetSlot(t.slot);
                    }}
                    className={`px-2.5 py-2 rounded-lg text-left border transition ${
                      targetTg === t.id
                        ? "bg-cyan-950/80 border-cyan-500 text-cyan-200"
                        : "bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-mono font-bold">TG {t.id}</div>
                    <div className="text-[10px] text-slate-400 truncate">{t.name}</div>
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="number"
                value={customTgInput}
                onChange={(e) => setCustomTgInput(e.target.value)}
                placeholder="Masukkan TG Manual..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-sm font-mono text-white"
              />
              <button
                onClick={() => {
                  const n = Number(customTgInput);
                  if (!isNaN(n) && n > 0) setTargetTg(n);
                }}
                className="px-4 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-bold"
              >
                Kunci TG
              </button>
            </div>
          </div>

          {/* Hardware Interface Mode Selector */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              Pilih Jenis Kabel Radio (HT vs Rig)
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setHwMode("ht_trrs")}
                className={`p-3 rounded-xl border text-left transition ${
                  hwMode === "ht_trrs"
                    ? "bg-emerald-950/70 border-emerald-500 text-emerald-200"
                    : "bg-slate-950/60 border-slate-800 text-slate-400"
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Cable className="w-4 h-4 text-emerald-400" />
                  Kabel Bawaan HT (TRRS)
                </div>
                <p className="text-[11px] mt-1 opacity-80">
                  Colok langsung ke jack headset HP/Laptop tanpa soundcard! Pakai VOX bawaan HT + Pre-Tone.
                </p>
              </button>

              <button
                onClick={() => setHwMode("rig_serial")}
                className={`p-3 rounded-xl border text-left transition ${
                  hwMode === "rig_serial"
                    ? "bg-cyan-950/70 border-cyan-500 text-cyan-200"
                    : "bg-slate-950/60 border-slate-800 text-slate-400"
                }`}
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Usb className="w-4 h-4 text-cyan-400" />
                  Kabel Rig (USB-Serial)
                </div>
                <p className="text-[11px] mt-1 opacity-80">
                  Hardware PTT presisi via pin RTS/DTR (CH340 / CP2102 / FTDI) + COS CTS/DCD.
                </p>
              </button>
            </div>

            {/* Audio Input / Output Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  Input Audio (Dari Speaker HT/Rig):
                </label>
                <select
                  value={selectedInputId}
                  onChange={(e) => setSelectedInputId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                >
                  {inputDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Audio Input ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  Output Audio (Menuju Mic HT/Rig):
                </label>
                <div className="flex gap-1">
                  <select
                    value={selectedOutputId}
                    onChange={(e) => setSelectedOutputId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    {outputDevices.length === 0 ? (
                      <option value="">Default System Output</option>
                    ) : (
                      outputDevices.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || `Audio Output ${i + 1}`}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    onClick={refreshDevices}
                    className="px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                    title="Refresh daftar perangkat audio"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mode-Specific Controls + DSP Squelch Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Squelch & Gain Tuning */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-400" />
                Kalibrasi Squelch & Audio Kabel
              </h2>
              <button
                onClick={runAutoCalibrate}
                disabled={calibrating}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-bold text-xs"
              >
                {calibrating ? "Mengukur Noise..." : "⚡ Auto-Kalibrasi Noise"}
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Ambang Buka Squelch (Attack Threshold)</span>
                  <span className="font-mono text-amber-300">{attackDb} dBFS</span>
                </div>
                <input
                  type="range"
                  min={-60}
                  max={-10}
                  step={1}
                  value={attackDb}
                  onChange={(e) => setAttackDb(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Hysteresis</span>
                    <span className="font-mono text-cyan-300">{hysteresisDb} dB</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={hysteresisDb}
                    onChange={(e) => setHysteresisDb(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Ekor Tahan (Hangover)</span>
                    <span className="font-mono text-cyan-300">{hangoverMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={200}
                    max={1000}
                    step={40}
                    value={hangoverMs}
                    onChange={(e) => setHangoverMs(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Gain Suara HT -&gt; Server</span>
                    <span className="font-mono text-emerald-300">{inputGain.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={3.0}
                    step={0.05}
                    value={inputGain}
                    onChange={(e) => setInputGain(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Volume Server -&gt; HT</span>
                    <span className="font-mono text-emerald-300">{outputGain.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.05}
                    value={outputGain}
                    onChange={(e) => setOutputGain(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Either HT TRRS VOX Assistant OR Rig WebSerial PTT */}
          {hwMode === "ht_trrs" ? (
            <div className="bg-slate-900/90 border border-emerald-900/70 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-emerald-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Pengaturan VOX HT Tanpa Soundcard (Anti-Potong & Anti-Pantul)
                </h2>
                <button
                  onClick={() => setShowPinoutGuide((v) => !v)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 flex items-center gap-1"
                >
                  <Info className="w-3.5 h-3.5" />
                  {showPinoutGuide ? "Tutup Pinout" : "Skema Kabel HT"}
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">
                      Nada Pemicu VOX HT + Kompensasi Delay Suara
                    </span>
                    <span className="font-mono text-emerald-300">{voxPreToneMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={260}
                    step={10}
                    value={voxPreToneMs}
                    onChange={(e) => setVoxPreToneMs(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                  <p className="text-[11px] text-slate-400">
                    Membuka VOX HT (setel menu <b>VOX = Level 1 atau 2</b> di HT) lalu menunda suara{" "}
                    {voxPreToneMs}ms agar kata pertama tidak terpotong!
                  </p>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">
                      Kunci Anti-Ping-Pong Ekor Squelch HT
                    </span>
                    <span className="font-mono text-amber-300">{antiPingPongMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={250}
                    max={1500}
                    step={50}
                    value={antiPingPongMs}
                    onChange={(e) => setAntiPingPongMs(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                  <p className="text-[11px] text-slate-400">
                    Menahan bunyi <i>&quot;ksshh&quot;</i> dari HT setelah selesai memancar agar tidak memicu PTT balik ke server.
                  </p>
                </div>

                <label className="flex items-center gap-2 pt-1 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={voxKeepAliveSubTone}
                    onChange={(e) => setVoxKeepAliveSubTone(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Tahan VOX HT tetap terbuka antar jeda kata (VOX Hold Carrier)</span>
                </label>
              </div>

              {showPinoutGuide && (
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-[11px] text-slate-300 space-y-1.5 font-mono">
                  <div className="font-bold text-emerald-300">
                    📌 Panduan Colok Kabel HT K-Plug (Baofeng/Quansheng/Kenwood) ke Jack 3.5mm TRRS HP/Laptop (CTIA):
                  </div>
                  <div>• Bisa langsung memakai kabel jadi <b>BTECH APRS-K1 / Kabel Audio HT TRRS</b> tanpa USB Soundcard!</div>
                  <div>• <b>K-Plug 2.5mm Sleeve + 3.5mm Sleeve (GND)</b> -&gt; <b>TRRS Ring-2 (GND)</b></div>
                  <div>• <b>K-Plug 2.5mm Tip (Speaker Out HT)</b> + attenuator/resistor 10k:1k -&gt; <b>TRRS Sleeve (Mic In HP/Laptop)</b></div>
                  <div>• <b>K-Plug 3.5mm Ring (Mic In HT)</b> -&gt; <b>TRRS Tip/Ring-1 (Speaker Out HP/Laptop)</b></div>
                  <div>• Aktifkan menu <b>VOX = 1</b> &amp; <b>STE (Squelch Tail) = OFF</b> di HT, volume HT sekitar 35%–45%.</div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-900/90 border border-cyan-900/70 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
                  <Usb className="w-4 h-4 text-cyan-400" />
                  Kontrol Hardware PTT & COS Rig (Web Serial)
                </h2>
                {serialConnected ? (
                  <button
                    onClick={disconnectSerialPort}
                    className="px-3 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold"
                  >
                    Putuskan COM
                  </button>
                ) : (
                  <button
                    onClick={connectSerialPort}
                    className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 text-xs font-bold"
                  >
                    🔌 Hubungkan USB-Serial
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Pin Trigger PTT Rig:</label>
                  <select
                    value={serialPttPin}
                    onChange={(e) => setSerialPttPin(e.target.value as SerialPttPin)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="RTS">RTS (Standar Optocoupler/Transistor)</option>
                    <option value="DTR">DTR</option>
                    <option value="BOTH">RTS + DTR Bersamaan</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Sumber Deteksi RX (COS):</label>
                  <select
                    value={serialCosMode}
                    onChange={(e) => setSerialCosMode(e.target.value as SerialCosMode)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="AUDIO">Deteksi Suara Kabel (AC dBFS)</option>
                    <option value="CTS">Hardware Pin CTS</option>
                    <option value="DSR">Hardware Pin DSR</option>
                    <option value="DCD">Hardware Pin DCD</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={serialPttInverted}
                    onChange={(e) => setSerialPttInverted(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  <span>Invert Polaritas PTT (Active-Low)</span>
                </label>

                {serialCosMode !== "AUDIO" && (
                  <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={serialCosInverted}
                      onChange={(e) => setSerialCosInverted(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    <span>Invert Polaritas COS (COR Active-Low)</span>
                  </label>
                )}
              </div>

              <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono">
                <span>
                  PORT:{" "}
                  <b className={serialConnected ? "text-emerald-400" : "text-slate-500"}>
                    {serialConnected ? "CONNECTED" : "DISCONNECTED"}
                  </b>
                </span>
                <span>
                  PTT:{" "}
                  <b className={hwPttActive ? "text-rose-400" : "text-slate-400"}>
                    {hwPttActive ? "TX ON" : "IDLE"}
                  </b>
                </span>
                <span>
                  COS:{" "}
                  <b className={hwCosActive ? "text-emerald-400" : "text-slate-400"}>
                    {serialCosMode === "AUDIO" ? "AUDIO-SQL" : hwCosActive ? "COR OPEN" : "CLOSED"}
                  </b>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
