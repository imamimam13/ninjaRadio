"use client";

import PocPeersManager from "@/components/PocPeersManager";
import ZelloMultiBotManager from "@/components/ZelloMultiBotManager";
import FreeDvAslManager from "@/components/FreeDvAslManager";

import React, { useState, useEffect } from "react";
import { Navbar } from "@/components/Navbar";
import { useLiveMonitor } from "@/hooks/useLiveMonitor";
import { usePhysicalPTT } from "@/hooks/usePhysicalPTT";
import { beepPlayer } from "@/components/BeepPlayer";
import { AdminGuard } from "@/components/AdminGuard";
import { getIsAdminUnlocked, setAdminUnlocked, verifyAdminPin, getSavedAdminPin, ADMIN_AUTH_EVENT } from "@/lib/adminAuth";
import { 
  Settings, 
  Key, 
  Volume2, 
  Server, 
  Radio, 
  Layers, 
  Globe, 
  Save, 
  Check, 
  Download, 
  Upload, 
  Wifi, 
  Sliders,
  Lock,
  Unlock,
  ShieldCheck,
  AlertTriangle,
  Terminal,
  Plus,
  Trash2,
  Power,
  X,
  Copy,
  Edit2,
  Bot,
  ArrowRightLeft,
  RefreshCw,
  Smartphone,
  Headphones
} from "lucide-react";

export default function SettingsPage() {
  const { isConnected } = useLiveMonitor();
  const { pttKey, saveCustomKey } = usePhysicalPTT();
  const [activeTab, setActiveTab] = useState<"general" | "hotspot" | "peering" | "crossmode" | "mumble" | "teamspeak" | "zello" | "qlink" | "hardware">("general");
  const [isListeningKey, setIsListeningKey] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Admin PIN Lock Security
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);

  // Change Admin PIN State
  const [showChangePinModal, setShowChangePinModal] = useState(false);
  const [oldPinInput, setOldPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [changePinError, setChangePinError] = useState<string | null>(null);
  const [changePinSuccess, setChangePinSuccess] = useState<string | null>(null);
  const [isChangingPin, setIsChangingPin] = useState(false);

  // Zello Channel Bridge State
  const [zelloEnabled, setZelloEnabled] = useState(true);
  const [zelloChannel, setZelloChannel] = useState("");
  const [zelloUsername, setZelloUsername] = useState("");
  const [zelloPassword, setZelloPassword] = useState("");
  const [zelloIssuer, setZelloIssuer] = useState("");
  const [zelloTargetTg, setZelloTargetTg] = useState<number | string>("");
  const [zelloSlot, setZelloSlot] = useState(2);
  const [zelloBotCallsign, setZelloBotCallsign] = useState("NINJA-ZELLO");
  const [zelloPrivateKey, setZelloPrivateKey] = useState("");
  const [zelloUserMappings, setZelloUserMappings] = useState("");
  const [zelloHasKey, setZelloHasKey] = useState(false);
  const [showZelloKeyInput, setShowZelloKeyInput] = useState(false);
  const [zelloStatus, setZelloStatus] = useState<any>(null);
  const [zelloLogs, setZelloLogs] = useState<string[]>([]);
  const [isSavingZello, setIsSavingZello] = useState(false);
  const [zelloSaveSuccess, setZelloSaveSuccess] = useState(false);

  const fetchZelloConfig = async () => {
    try {
      const res = await fetch("/api/zello/config");
      if (res.ok) {
        const data = await res.json();
        if (data.channel) setZelloChannel(data.channel);
        if (data.username) setZelloUsername(data.username);
        if (data.issuer) setZelloIssuer(data.issuer);
        if (data.target_tg !== undefined) setZelloTargetTg(data.target_tg);
        if (data.slot !== undefined) setZelloSlot(data.slot);
        if (data.bot_callsign) setZelloBotCallsign(data.bot_callsign);
        if (data.enabled !== undefined) setZelloEnabled(data.enabled);
        if (data.user_mappings && typeof data.user_mappings === "object") {
          const mapStr = Object.entries(data.user_mappings)
            .map(([k, v]) => `${k}: ${v}`)
            .join("\n");
          setZelloUserMappings(mapStr);
        }
        setZelloHasKey(!!data.has_key);
      }
    } catch {}
    await fetchZelloLiveState();
  };

  const fetchZelloLiveState = async () => {
    try {
      const resStatus = await fetch("/api/zello/status");
      if (resStatus.ok) {
        const sdata = await resStatus.json();
        setZelloStatus(sdata);
      }
    } catch {}
    try {
      const resLogs = await fetch("/api/zello/logs");
      if (resLogs.ok) {
        const ldata = await resLogs.json();
        if (Array.isArray(ldata.recent_logs)) setZelloLogs(ldata.recent_logs);
      }
    } catch {}
  };

  const handleSaveZello = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isAdminUnlocked) {
      handleToggleAdminMode();
      return;
    }
    setIsSavingZello(true);
    setZelloSaveSuccess(false);
    try {
      const payload: any = {
        enabled: zelloEnabled,
        channel: zelloChannel,
        username: zelloUsername.trim(),
        password: zelloPassword,
        issuer: zelloIssuer,
        target_tg: Number(zelloTargetTg) || 1025,
        slot: zelloSlot,
        bot_callsign: (zelloBotCallsign || "NINJA-ZELLO").toUpperCase().trim(),
        user_mappings: zelloUserMappings.trim()
      };
      if (zelloPrivateKey.trim()) {
        payload.private_key = zelloPrivateKey.trim();
      }
      const res = await fetch("/api/zello/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        setZelloSaveSuccess(true);
        setZelloPrivateKey("");
        setShowZelloKeyInput(false);
        beepPlayer?.playTalkGrant();
        fetchZelloConfig();
        setTimeout(() => setZelloSaveSuccess(false), 3000);
      } else {
        beepPlayer?.playRogerBeep();
      }
    } catch (err) {
      console.error("Failed to save Zello config:", err);
      beepPlayer?.playRogerBeep();
    } finally {
      setIsSavingZello(false);
    }
  };

  // 1. General Server Identity
  const [serverCallsign, setServerCallsign] = useState("N1NJA");
  const [serverDmrId, setServerDmrId] = useState(5109999);
  const [serverName, setServerName] = useState("NinjaRadio Indonesia Master Core");
  const [serverLocation, setServerLocation] = useState("Jakarta, Indonesia");
  const [defaultTg, setDefaultTg] = useState(510);
  const [serverTxFreq, setServerTxFreq] = useState("438.8000");
  const [serverRxFreq, setServerRxFreq] = useState("438.8000");
  const [serverColorCode, setServerColorCode] = useState(1);
  const [serverTxPwr, setServerTxPwr] = useState(25);

  // Telegram QSO Blackbox (Zero-Disk Cloud Voice Recorder)
  const [tbEnabled, setTbEnabled] = useState(false);
  const [tbBotToken, setTbBotToken] = useState("");
  const [tbChatId, setTbChatId] = useState("");
  const [tbThreadId, setTbThreadId] = useState("");
  const [tbTgs, setTbTgs] = useState("*");
  const [tbMinDur, setTbMinDur] = useState(2.0);
  const [tbSaving, setTbSaving] = useState(false);
  const [tbTesting, setTbTesting] = useState(false);
  const [tbMsg, setTbMsg] = useState("");

  // M17 Digital Voice Multi-Module (UDP 17000 — Codec2 3200)
  const [m17Enabled, setM17Enabled] = useState(true);
  const [m17Callsign, setM17Callsign] = useState("M17-NJA");
  const [m17Modules, setM17Modules] = useState<Array<{ module: string; target_tg: number; slot: number; description: string }>>([
    { module: "A", target_tg: 1025, slot: 2, description: "BRIDISV / Utama" },
    { module: "B", target_tg: 510, slot: 2, description: "Nasional" },
    { module: "C", target_tg: 51024, slot: 2, description: "ROIPM" },
    { module: "D", target_tg: 510991, slot: 2, description: "Sahabat Nusantara" },
  ]);
  const [m17ExtEnabled, setM17ExtEnabled] = useState(false);
  const [m17ExtHost, setM17ExtHost] = useState("");
  const [m17ExtPort, setM17ExtPort] = useState(17000);
  const [m17ExtModule, setM17ExtModule] = useState("A");
  const [m17Clients, setM17Clients] = useState<any[]>([]);
  const [m17ExtConnected, setM17ExtConnected] = useState(false);
  const [m17Saving, setM17Saving] = useState(false);
  const [m17Msg, setM17Msg] = useState("");

  // YSF Digital Voice Reflector & Gateway (UDP 42000)
  const [ysfEnabled, setYsfEnabled] = useState(true);
  const [ysfId, setYsfId] = useState("51099");
  const [ysfName, setYsfName] = useState("ID-NINJARADIO");
  const [ysfDesc, setYsfDesc] = useState("NinjaRadio YSF");
  const [ysfDgids, setYsfDgids] = useState<Array<{ dgid: number; target_tg: number; description: string }>>([
    { dgid: 0, target_tg: 1025, description: "BRIDISV / Utama" },
    { dgid: 10, target_tg: 510, description: "Nasional" },
    { dgid: 24, target_tg: 51024, description: "ROIPM" },
    { dgid: 91, target_tg: 510991, description: "Sahabat Nusantara" },
  ]);
  const [ysfExtEnabled, setYsfExtEnabled] = useState(false);
  const [ysfExtHost, setYsfExtHost] = useState("");
  const [ysfExtPort, setYsfExtPort] = useState(42000);
  const [ysfClients, setYsfClients] = useState<any[]>([]);
  const [ysfExtConnected, setYsfExtConnected] = useState(false);
  const [ysfSaving, setYsfSaving] = useState(false);
  const [ysfMsg, setYsfMsg] = useState("");

  // Multi-DV Native Engine (P25 :41000 | NXDN :41400 | D-STAR DCS :30051 / REF :20001)
  const [crossSubTab, setCrossSubTab] = useState<"general" | "m17" | "ysf" | "p25" | "nxdn" | "dstar">("general");
  const [p25Enabled, setP25Enabled] = useState(true);
  const [p25Tg, setP25Tg] = useState(1025);
  const [p25Rooms, setP25Rooms] = useState<Array<{ p25_tg: number; target_tg: number; description: string }>>([
    { p25_tg: 1025, target_tg: 1025, description: "BRIDI / Utama" },
    { p25_tg: 510, target_tg: 510, description: "Nasional" },
    { p25_tg: 51024, target_tg: 51024, description: "ROIPM" },
    { p25_tg: 510991, target_tg: 510991, description: "Sahabat Nusantara" },
  ]);
  const [nxdnEnabled, setNxdnEnabled] = useState(true);
  const [nxdnTg, setNxdnTg] = useState(1025);
  const [nxdnRooms, setNxdnRooms] = useState<Array<{ nxdn_tg: number; target_tg: number; description: string }>>([
    { nxdn_tg: 1025, target_tg: 1025, description: "BRIDI / Utama" },
    { nxdn_tg: 510, target_tg: 510, description: "Nasional" },
  ]);
  const [dstarEnabled, setDstarEnabled] = useState(true);
  const [dstarReflector, setDstarReflector] = useState("DCS510");
  const [dstarModules, setDstarModules] = useState<Record<string, number>>({ A: 1025, B: 510, C: 51024, D: 510991 });
  const [mdvStatus, setMdvStatus] = useState<{ p25: number; nxdn: number; dstar: number }>({ p25: 0, nxdn: 0, dstar: 0 });
  const [mdvSaving, setMdvSaving] = useState(false);
  const [mdvMsg, setMdvMsg] = useState("");

  // Fixed 6-Digit Gateway DMR ID (Non-DMR + Dynamic DMR Talker Alias)
  const [gwIdEnabled, setGwIdEnabled] = useState(true);
  const [gwIdRows, setGwIdRows] = useState<Array<{ tg: string; dmr_id: string }>>([
    { tg: "1025", dmr_id: "501025" },
    { tg: "510", dmr_id: "500510" },
    { tg: "51024", dmr_id: "551024" },
    { tg: "510991", dmr_id: "510991" },
  ]);
  const [gwIdSaving, setGwIdSaving] = useState(false);
  const [gwIdMsg, setGwIdMsg] = useState("");

  useEffect(() => {
    fetch("/api/gateway-ids/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) {
          setGwIdEnabled(!!d.config.enabled);
          const entries = Object.entries(d.config.tg_map || {}).map(([tg, dmr_id]) => ({
            tg: String(tg),
            dmr_id: String(dmr_id),
          }));
          if (entries.length > 0) setGwIdRows(entries);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveGwIds = async () => {
    setGwIdSaving(true);
    setGwIdMsg("");
    try {
      const tg_map: Record<string, number> = {};
      for (const r of gwIdRows) {
        const t = r.tg.trim();
        const v = Number(r.dmr_id.trim());
        if (t && v >= 100000) tg_map[t] = v;
      }
      const res = await fetch("/api/gateway-ids/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: gwIdEnabled, tg_map }),
      });
      const data = await res.json();
      setGwIdMsg(res.ok ? `✅ ${data.message || "Tersimpan!"}` : `❌ ${data.detail || "Gagal"}`);
    } catch (e: any) {
      setGwIdMsg(`❌ ${e?.message || e}`);
    } finally {
      setGwIdSaving(false);
    }
  };

  useEffect(() => {
    fetch("/api/ysf/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) {
          setYsfEnabled(!!d.config.enabled);
          setYsfId(d.config.reflector_id || "51099");
          setYsfName(d.config.reflector_name || "ID-NINJARADIO");
          setYsfDesc(d.config.description || "NinjaRadio YSF");
          if (Array.isArray(d.config.dgid_rooms) && d.config.dgid_rooms.length > 0) {
            setYsfDgids(d.config.dgid_rooms);
          }
          setYsfExtEnabled(!!d.config.ext_enabled);
          setYsfExtHost(d.config.ext_host || "");
          setYsfExtPort(Number(d.config.ext_port || 42000));
        }
      })
      .catch(() => {});
    fetch("/api/multidv/config")
      .then((r) => r.json())
      .then((d) => {
        if (d.status === "SUCCESS" && d.config) {
          setP25Enabled(!!d.config.p25_enabled);
          setP25Tg(Number(d.config.p25_tg || 1025));
          if (Array.isArray(d.config.p25_tg_rooms) && d.config.p25_tg_rooms.length > 0) {
            setP25Rooms(d.config.p25_tg_rooms);
          }
          setNxdnEnabled(!!d.config.nxdn_enabled);
          setNxdnTg(Number(d.config.nxdn_tg || 1025));
          if (Array.isArray(d.config.nxdn_tg_rooms) && d.config.nxdn_tg_rooms.length > 0) {
            setNxdnRooms(d.config.nxdn_tg_rooms);
          }
          setDstarEnabled(!!d.config.dstar_enabled);
          setDstarReflector(d.config.dstar_reflector || "DCS510");
          if (d.config.dstar_modules && typeof d.config.dstar_modules === "object") {
            setDstarModules(d.config.dstar_modules);
          }
        }
      })
      .catch(() => {});
    fetch("/api/multidv/status")
      .then((r) => r.json())
      .then((d) => {
        if (d && d.status === "SUCCESS") {
          setMdvStatus({
            p25: Number(d.counts?.p25 ?? 0),
            nxdn: Number(d.counts?.nxdn ?? 0),
            dstar: Number((d.counts?.dstar_dcs ?? 0) + (d.counts?.dstar_ref ?? 0)),
          });
        }
      })
      .catch(() => {});
    fetch("/api/ysf/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setYsfClients(d.clients || []);
          setYsfExtConnected(!!d.ext_connected);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveYsf = async () => {
    setYsfSaving(true);
    setYsfMsg("");
    try {
      const res = await fetch("/api/ysf/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: ysfEnabled,
          reflector_id: ysfId.trim() || "51099",
          reflector_name: ysfName.trim().toUpperCase() || "ID-NINJARADIO",
          description: ysfDesc.trim() || "NinjaRadio YSF",
          dgid_rooms: ysfDgids,
          ext_enabled: ysfExtEnabled,
          ext_host: ysfExtHost.trim(),
          ext_port: Number(ysfExtPort) || 42000,
        }),
      });
      const data = await res.json();
      setYsfMsg(res.ok ? `✅ ${data.message || "Tersimpan!"}` : `❌ ${data.detail || "Gagal"}`);
    } catch (e: any) {
      setYsfMsg(`❌ ${e?.message || e}`);
    } finally {
      setYsfSaving(false);
    }
  };

  useEffect(() => {
    fetch("/api/m17/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) {
          setM17Enabled(!!d.config.enabled);
          setM17Callsign(d.config.reflector_callsign || "M17-NJA");
          if (Array.isArray(d.config.modules) && d.config.modules.length > 0) {
            setM17Modules(d.config.modules);
          }
          setM17ExtEnabled(!!d.config.ext_enabled);
          setM17ExtHost(d.config.ext_host || "");
          setM17ExtPort(Number(d.config.ext_port || 17000));
          setM17ExtModule(d.config.ext_module || "A");
        }
      })
      .catch(() => {});
    fetch("/api/m17/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setM17Clients(d.clients || []);
          setM17ExtConnected(!!d.ext_connected);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveM17 = async () => {
    setM17Saving(true);
    setM17Msg("");
    try {
      const res = await fetch("/api/m17/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: m17Enabled,
          reflector_callsign: m17Callsign.trim().toUpperCase() || "M17-NJA",
          modules: m17Modules,
          ext_enabled: m17ExtEnabled,
          ext_host: m17ExtHost.trim(),
          ext_port: Number(m17ExtPort) || 17000,
          ext_module: m17ExtModule.trim().toUpperCase() || "A",
        }),
      });
      const data = await res.json();
      if (res.ok && data?.config?.modules) {
        setM17Modules(data.config.modules);
      }
      setM17Msg(res.ok ? `✅ ${data.message || "Pengaturan M17 tersimpan!"}` : `❌ ${data.detail || "Gagal"}`);
    } catch (e: any) {
      setM17Msg(`❌ ${e?.message || e}`);
    } finally {
      setM17Saving(false);
    }
  };

  useEffect(() => {
    fetch("/api/telegram-blackbox/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) {
          setTbEnabled(!!d.config.enabled);
          setTbBotToken(d.config.bot_token || "");
          setTbChatId(d.config.chat_id || "");
          setTbThreadId(d.config.thread_id || "");
          setTbTgs(d.config.tgs || "*");
          setTbMinDur(Number(d.config.min_duration ?? 2.0));
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveTelegramBlackbox = async () => {
    setTbSaving(true);
    setTbMsg("");
    try {
      const res = await fetch("/api/telegram-blackbox/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: tbEnabled,
          bot_token: tbBotToken.trim(),
          chat_id: tbChatId.trim(),
          thread_id: tbThreadId.trim(),
          tgs: tbTgs.trim() || "*",
          min_duration: tbMinDur,
        }),
      });
      const data = await res.json();
      setTbMsg(res.ok ? "✅ Pengaturan Telegram QSO Blackbox tersimpan!" : `❌ ${data.detail || "Gagal menyimpan"}`);
    } catch (e: any) {
      setTbMsg(`❌ Error: ${e?.message || e}`);
    } finally {
      setTbSaving(false);
    }
  };

  const handleTestTelegramBlackbox = async () => {
    setTbTesting(true);
    setTbMsg("");
    try {
      const res = await fetch("/api/telegram-blackbox/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bot_token: tbBotToken.trim(),
          chat_id: tbChatId.trim(),
          thread_id: tbThreadId.trim(),
        }),
      });
      const data = await res.json();
      setTbMsg(res.ok ? `✅ ${data.message || "Pesan tes terkirim ke Telegram!"}` : `❌ ${data.detail || "Gagal kirim tes"}`);
    } catch (e: any) {
      setTbMsg(`❌ Error: ${e?.message || e}`);
    } finally {
      setTbTesting(false);
    }
  };

  // 2. Hotspot MMDVM Master Config
  const [hotspotPort, setHotspotPort] = useState(62031);
  const [hotspotPassword, setHotspotPassword] = useState("ninjaradio_pass");
  const [maxHotspots, setMaxHotspots] = useState(128);
  const [allowLoop, setAllowLoop] = useState(false);
  const [parrotTgs, setParrotTgs] = useState("9990, 99990");
  const [parrotDelay, setParrotDelay] = useState(1.2);

  // 3. Multi-Peer OpenBridge & HBLink / OpenDMR Peering
  const [peerList, setPeerList] = useState<Array<{
    id: string;
    name: string;
    host: string;
    port: number;
    password: string;
    subscribedTgs: string;
    isActive: boolean;
    mode?: "homebrew" | "openbridge";
    dmrId?: number;
    callsign?: string;
    colorCode?: number;
    slots?: "both" | "1" | "2";
  }>>([]);
  const [showAddPeerModal, setShowAddPeerModal] = useState(false);
  const [editingPeerId, setEditingPeerId] = useState<string | null>(null);
  const [newPeerName, setNewPeerName] = useState("");
  const [newPeerHost, setNewPeerHost] = useState("");
  const [newPeerPort, setNewPeerPort] = useState(62031);
  const [newPeerPassword, setNewPeerPassword] = useState("");
  const [newPeerMode, setNewPeerMode] = useState<"homebrew" | "openbridge">("homebrew");
  const [newPeerDmrId, setNewPeerDmrId] = useState("");
  const [newPeerCallsign, setNewPeerCallsign] = useState("");
  const [newPeerTs1, setNewPeerTs1] = useState("");
  const [newPeerTs2, setNewPeerTs2] = useState("");
  const [newPeerOptions, setNewPeerOptions] = useState("");
  const [newPeerColorCode, setNewPeerColorCode] = useState(1);
  const [newPeerSlots, setNewPeerSlots] = useState<"both" | "1" | "2">("both");
  const [showCfgPreview, setShowCfgPreview] = useState(false);
  const [cfgCopied, setCfgCopied] = useState(false);

  const [coreStatus, setCoreStatus] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Admin Peer Identity Mapping State
  interface AdminPeerMapping {
    id: number;
    user_id?: number;
    source_identifier: string;
    source_type: string;
    target_peer_id: string;
    outbound_dmr_id: number;
    outbound_callsign: string;
    enabled: boolean;
    description?: string;
  }
  const [adminPeerMappings, setAdminPeerMappings] = useState<AdminPeerMapping[]>([]);

  const fetchAdminPeerMappings = async () => {
    try {
      const pin = getSavedAdminPin();
      const res = await fetch("/api/admin/peer-identities", {
        headers: { "X-Admin-Pin": pin },
      });
      if (res.ok) {
        const data = await res.json();
        setAdminPeerMappings(data);
      }
    } catch {}
  };

  const handleAdminToggleMapping = async (m: AdminPeerMapping) => {
    try {
      const pin = getSavedAdminPin();
      const res = await fetch(`/api/selfcare/peer-identities/${m.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Admin-Pin": pin },
        body: JSON.stringify({ enabled: !m.enabled }),
      });
      if (res.ok) fetchAdminPeerMappings();
    } catch {}
  };

  const handleAdminDeleteMapping = async (id: number) => {
    if (!confirm("Hapus aturan delegasi peer ini?")) return;
    try {
      const pin = getSavedAdminPin();
      const res = await fetch(`/api/selfcare/peer-identities/${id}`, {
        method: "DELETE",
        headers: { "X-Admin-Pin": pin },
      });
      if (res.ok) fetchAdminPeerMappings();
    } catch {}
  };

  // Helper to build standard MMDVM / FreeDMR / BrandMeister multi-TG options string
  const buildOptionsString = (ts1: string, ts2: string) => {
    const parts: string[] = [];
    const p1 = Array.from(new Set(ts1.split(/[,; ]+/).map((x) => x.trim()).filter((x) => /^\d+$/.test(x))));
    if (p1.length > 0) {
      parts.push(`TS1=${p1.join(",")}`);
      p1.forEach((tg, idx) => {
        parts.push(`TS1_${idx + 1}=${tg}`);
      });
    }
    const p2 = Array.from(new Set(ts2.split(/[,; ]+/).map((x) => x.trim()).filter((x) => /^\d+$/.test(x))));
    if (p2.length > 0) {
      parts.push(`TS2=${p2.join(",")}`);
      p2.forEach((tg, idx) => {
        parts.push(`TS2_${idx + 1}=${tg}`);
      });
    }
    return parts.length > 0 ? `${parts.join(";")};` : "";
  };

  // Load server configuration and live peer status from Backend API
  const loadSystemConfig = async () => {
    try {
      const res = await fetch("/api/config");
      if (res.ok) {
        const data = await res.json();
        if (data.server_callsign) setServerCallsign(data.server_callsign);
        if (data.server_dmr_id) setServerDmrId(data.server_dmr_id);
        if (data.server_name) setServerName(data.server_name);
        if (data.server_location) setServerLocation(data.server_location);
        if (data.default_tg) setDefaultTg(data.default_tg);
        if (data.tx_freq) setServerTxFreq(data.tx_freq);
        if (data.rx_freq) setServerRxFreq(data.rx_freq);
        if (data.color_code !== undefined) setServerColorCode(data.color_code);
        if (data.tx_pwr !== undefined) setServerTxPwr(data.tx_pwr);
        if (data.hotspot_port) setHotspotPort(data.hotspot_port);
        if (data.hotspot_password) setHotspotPassword(data.hotspot_password);
        if (data.parrot_tgs) {
          setParrotTgs(Array.isArray(data.parrot_tgs) ? data.parrot_tgs.join(", ") : String(data.parrot_tgs));
        }
        if (data.parrot_delay !== undefined) setParrotDelay(Number(data.parrot_delay));
        if (Array.isArray(data.mumble_rooms)) {
          setMumbleRooms(data.mumble_rooms);
        }
        if (Array.isArray(data.mumble_bots)) {
          setMumbleBots(data.mumble_bots);
        }
        if (Array.isArray(data.teamspeak_rooms)) {
          setTs3Rooms(data.teamspeak_rooms);
        }
        if (Array.isArray(data.teamspeak_bots)) {
          setTs3Bots(data.teamspeak_bots);
        }
        if (Array.isArray(data.peering) && data.peering.length > 0) {
          setPeerList(data.peering);
        }
        if (data._core_status) {
          setCoreStatus(data._core_status);
        }
        fetchAdminPeerMappings();
      }
    } catch (err) {
      console.warn("Failed to load /api/config:", err);
    }
  };

  useEffect(() => {
    setIsAdminUnlocked(getIsAdminUnlocked());
    const handleAuth = () => {
      setIsAdminUnlocked(getIsAdminUnlocked());
    };
    window.addEventListener(ADMIN_AUTH_EVENT, handleAuth);
    window.addEventListener("storage", handleAuth);

    // Initial load on mount
    if (getIsAdminUnlocked()) {
      loadSystemConfig();
      fetchMumbleBots();
      fetchZelloConfig();
    }

    // Only poll lightweight status/logs periodically without overwriting user form inputs
    const interval = setInterval(() => {
      if (getIsAdminUnlocked()) {
        fetchZelloLiveState();
      }
    }, 5000);

    return () => {
      clearInterval(interval);
      window.removeEventListener(ADMIN_AUTH_EVENT, handleAuth);
      window.removeEventListener("storage", handleAuth);
    };
  }, []);

  const savePeers = async (updated: typeof peerList) => {
    setPeerList(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("ninjaradio_peers", JSON.stringify(updated));
    }
    // Auto-save to backend if unlocked or user changed peers
    try {
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          server_callsign: serverCallsign,
          server_dmr_id: Number(serverDmrId),
          server_name: serverName,
          server_location: serverLocation,
          default_tg: Number(defaultTg),
          tx_freq: serverTxFreq,
          rx_freq: serverRxFreq,
          color_code: Number(serverColorCode) || 1,
          tx_pwr: Number(serverTxPwr) || 25,
          hotspot_port: Number(hotspotPort),
          hotspot_password: hotspotPassword,
          max_hotspots: Number(maxHotspots),
          peering: updated,
        })
      });
      loadSystemConfig();
    } catch {}
  };

  const handleOpenAddModal = () => {
    setEditingPeerId(null);
    setNewPeerName("");
    setNewPeerHost("");
    setNewPeerPort(62031);
    setNewPeerPassword("");
    setNewPeerMode("homebrew");
    setNewPeerDmrId("");
    setNewPeerCallsign("");
    setNewPeerTs1("");
    setNewPeerTs2("");
    setNewPeerOptions("");
    setNewPeerColorCode(1);
    setNewPeerSlots("both");
    setShowCfgPreview(false);
    setShowAddPeerModal(true);
  };

  const handleEditPeer = (peer: typeof peerList[0]) => {
    setEditingPeerId(peer.id);
    setNewPeerName(peer.name);
    setNewPeerHost(peer.host);
    setNewPeerPort(peer.port || (peer.mode === "openbridge" ? 62030 : 62031));
    setNewPeerPassword(peer.password || "");
    setNewPeerMode(peer.mode || "homebrew");
    setNewPeerDmrId(peer.dmrId ? String(peer.dmrId) : (peer as any).dmr_id ? String((peer as any).dmr_id) : "");
    setNewPeerCallsign(peer.callsign || "");
    setNewPeerColorCode(peer.colorCode || 1);
    setNewPeerSlots(peer.slots || "both");

    const raw = (peer.subscribedTgs || "").trim();

    // Extract ALL TS1 and TS2 static talkgroups across TS1=..., TS1_1=..., TS1_2=..., etc.
    const ts1Set = new Set<string>();
    const ts2Set = new Set<string>();

    const regex1 = /TS1(?:_\d+)?\s*[=:]\s*([0-9, ]+)/gi;
    let m1: RegExpExecArray | null;
    while ((m1 = regex1.exec(raw)) !== null) {
      m1[1]
        .split(/[, ]+/)
        .map((s) => s.trim())
        .filter((s) => /^\d+$/.test(s))
        .forEach((tg) => ts1Set.add(tg));
    }

    const regex2 = /TS2(?:_\d+)?\s*[=:]\s*([0-9, ]+)/gi;
    let m2: RegExpExecArray | null;
    while ((m2 = regex2.exec(raw)) !== null) {
      m2[1]
        .split(/[, ]+/)
        .map((s) => s.trim())
        .filter((s) => /^\d+$/.test(s))
        .forEach((tg) => ts2Set.add(tg));
    }

    let parsedTs1 = Array.from(ts1Set).join(", ");
    let parsedTs2 = Array.from(ts2Set).join(", ");

    if (!parsedTs1 && !parsedTs2 && raw) {
      const parts = raw.split(/[,; ]+/).filter((s) => /^\d+$/.test(s));
      if (parts.length === 1) parsedTs1 = parts[0];
      else if (parts.length >= 2) {
        parsedTs1 = parts[0];
        parsedTs2 = parts.slice(1).join(", ");
      }
    }
    setNewPeerTs1(parsedTs1);
    setNewPeerTs2(parsedTs2);
    setNewPeerOptions(buildOptionsString(parsedTs1, parsedTs2) || raw);
    setShowCfgPreview(false);
    setShowAddPeerModal(true);
  };

  const handleAddPeer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPeerName.trim() || !newPeerHost.trim()) return;

    let finalTgs = "";
    if (newPeerMode === "openbridge") {
      finalTgs = newPeerTs1.trim() || newPeerOptions.trim();
    } else {
      if (newPeerTs1.trim() || newPeerTs2.trim()) {
        finalTgs = buildOptionsString(newPeerTs1, newPeerTs2);
      } else if (newPeerOptions.trim()) {
        finalTgs = newPeerOptions.trim();
      }
    }

    const peerData = {
      name: newPeerName.trim(),
      host: newPeerHost.trim(),
      port: Number(newPeerPort) || (newPeerMode === "openbridge" ? 62030 : 62031),
      password: newPeerPassword.trim(),
      subscribedTgs: finalTgs,
      mode: newPeerMode,
      dmrId: newPeerDmrId ? Number(newPeerDmrId) : undefined,
      dmr_id: newPeerDmrId ? Number(newPeerDmrId) : undefined,
      callsign: newPeerCallsign ? newPeerCallsign.toUpperCase().trim() : undefined,
      colorCode: Number(newPeerColorCode) || 1,
      slots: newPeerSlots,
    };

    if (editingPeerId) {
      const updated = peerList.map((p) =>
        p.id === editingPeerId
          ? {
              ...p,
              ...peerData
            }
          : p
      );
      savePeers(updated);
    } else {
      const newPeer = {
        id: `peer_${Date.now()}`,
        ...peerData,
        isActive: true,
      };
      savePeers([...peerList, newPeer]);
    }

    setShowAddPeerModal(false);
    setEditingPeerId(null);
    beepPlayer?.playTalkGrant();
  };

  const handleTogglePeer = (id: string) => {
    const updated = peerList.map((p) => (p.id === id ? { ...p, isActive: !p.isActive } : p));
    savePeers(updated);
  };

  const handleDeletePeer = (id: string) => {
    if (confirm("Hapus server peer ini dari daftar koneksi?")) {
      savePeers(peerList.filter((p) => p.id !== id));
    }
  };

  // 4. Cross-Mode & DVSwitch Config
  const [usrpPort, setUsrpPort] = useState(32345);
  const [ysfRoomId, setYsfRoomId] = useState(51000);
  const [aslNode, setAslNode] = useState(59123);
  const [xlxReflector, setXlxReflector] = useState("XLX510 B");

  // 5. Mumble VoIP Server & Multi-Room Bridge Config
  const [mumbleHost, setMumbleHost] = useState("mumble-server");
  const [mumblePort, setMumblePort] = useState(64738);
  const [mumbleChannel, setMumbleChannel] = useState("NinjaRadio-Nasional");
  const [mumbleTargetTg, setMumbleTargetTg] = useState(510);
  const [copiedMumla, setCopiedMumla] = useState(false);

  interface MumbleRoomBridge {
    id: string;
    name: string;
    targetTg: number;
    description: string;
    isActive: boolean;
  }

  const [mumbleRooms, setMumbleRooms] = useState<MumbleRoomBridge[]>([]);
  const [showAddMumbleModal, setShowAddMumbleModal] = useState(false);
  const [editingMumbleRoomId, setEditingMumbleRoomId] = useState<string | null>(null);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomTg, setNewRoomTg] = useState(510);
  const [newRoomDesc, setNewRoomDesc] = useState("");

  const [isLoadingRooms, setIsLoadingRooms] = useState(false);
  const [isCustomBotChannel, setIsCustomBotChannel] = useState(false);
  const [isCustomMoveChannel, setIsCustomMoveChannel] = useState(false);

  const fetchMumbleRooms = async () => {
    setIsLoadingRooms(true);
    try {
      const res = await fetch("/api/mumla/channels");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.channels)) {
          const formatted: MumbleRoomBridge[] = data.channels.map((c: any, idx: number) => ({
            id: c.id || `mroom_${idx}`,
            name: c.name || c.channel,
            targetTg: Number(c.targetTg !== undefined ? c.targetTg : c.tg) || 510,
            description: c.description || `DMR TG ${c.targetTg || c.tg || 510}`,
            isActive: c.isActive !== false
          }));
          setMumbleRooms(formatted);
          if (typeof window !== "undefined") {
            localStorage.setItem("ninjaradio_mumble_rooms", JSON.stringify(formatted));
          }
        }
      }
    } catch (e) {
      console.error("Failed to fetch mumble channels:", e);
    } finally {
      setIsLoadingRooms(false);
    }
  };

  // Load live mumble rooms and bots from server on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("ninjaradio_mumble_rooms");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) setMumbleRooms(parsed);
        } catch {}
      }
    }
    fetchMumbleRooms();
    fetchMumbleBots();
    fetchTs3Rooms();
    fetchTs3Bots();
  }, []);

  const [mumbleBots, setMumbleBots] = useState<Array<{
    name: string;
    channel: string;
    server?: string;
    password?: string;
    tg: number;
    slot: number;
    status: string;
  }>>([]);
  const [showAddBotModal, setShowAddBotModal] = useState(false);
  const [showMoveBotModal, setShowMoveBotModal] = useState(false);
  const [selectedBotForMove, setSelectedBotForMove] = useState<any>(null);
  const [newBotName, setNewBotName] = useState("");
  const [newBotServer, setNewBotServer] = useState("");
  const [newBotPassword, setNewBotPassword] = useState("");
  const [newBotChannel, setNewBotChannel] = useState("");
  const [newBotTg, setNewBotTg] = useState(510);
  const [newBotSlot, setNewBotSlot] = useState(2);
  const [moveBotChannel, setMoveBotChannel] = useState("");
  const [moveBotTg, setMoveBotTg] = useState(510);

  const fetchMumbleBots = async () => {
    try {
      const res = await fetch("/api/mumla/bots");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.bots)) setMumbleBots(data.bots);
      }
    } catch {}
  };

  const saveMumbleRooms = async (updated: MumbleRoomBridge[]) => {
    setMumbleRooms(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("ninjaradio_mumble_rooms", JSON.stringify(updated));
    }
    try {
      await fetch("/api/mumla/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels: updated.map(r => ({
            id: r.id,
            name: r.name,
            channel: r.name,
            targetTg: r.targetTg,
            tg: r.targetTg,
            slot: 2,
            description: r.description,
            isActive: r.isActive
          }))
        })
      });
      fetchMumbleRooms();
    } catch {}
  };

  const handleOpenAddBotModal = async () => {
    if (!isAdminUnlocked) {
      handleToggleAdminMode();
      return;
    }
    setIsCustomBotChannel(false);
    setNewBotName("");
    setNewBotServer("");
    setNewBotPassword("");
    setNewBotSlot(2);
    setShowAddBotModal(true);
    try {
      const res = await fetch("/api/mumla/channels");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.channels) && data.channels.length > 0) {
          const formatted: MumbleRoomBridge[] = data.channels.map((c: any, idx: number) => ({
            id: c.id || `mroom_${idx}`,
            name: c.name || c.channel,
            targetTg: Number(c.targetTg !== undefined ? c.targetTg : c.tg) || 510,
            description: c.description || `DMR TG ${c.targetTg || c.tg || 510}`,
            isActive: c.isActive !== false
          }));
          setMumbleRooms(formatted);
          const def = formatted[0];
          setNewBotChannel(def.name);
          setNewBotTg(def.targetTg);
          return;
        }
      }
    } catch {}
    const def = mumbleRooms.length > 0 ? mumbleRooms[0] : null;
    setNewBotChannel(def ? def.name : "");
    setNewBotTg(def ? def.targetTg : 510);
  };

  const handleAddBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBotName.trim() || !newBotChannel.trim()) return;
    try {
      const res = await fetch("/api/mumla/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newBotName.trim(),
          channel: newBotChannel.trim(),
          server: newBotServer.trim(),
          password: newBotPassword.trim(),
          tg: Number(newBotTg) || 510,
          slot: Number(newBotSlot) || 2
        })
      });
      if (res.ok) {
        setShowAddBotModal(false);
        fetchMumbleBots();
        fetchMumbleRooms();
        beepPlayer?.playTalkGrant();
      }
    } catch {}
  };

  const handleOpenMoveBotModal = async (bot: any) => {
    if (!isAdminUnlocked) {
      handleToggleAdminMode();
      return;
    }
    setSelectedBotForMove(bot);
    setMoveBotChannel(bot.channel);
    setMoveBotTg(bot.tg);
    setShowMoveBotModal(true);
    try {
      await fetchMumbleRooms();
    } catch {}
  };

  const handleMoveBot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBotForMove || !moveBotChannel.trim()) return;
    try {
      const res = await fetch("/api/mumla/bots/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: selectedBotForMove.name,
          target_channel: moveBotChannel.trim(),
          tg: Number(moveBotTg) || 510
        })
      });
      if (res.ok) {
        setShowMoveBotModal(false);
        setSelectedBotForMove(null);
        fetchMumbleBots();
        beepPlayer?.playTalkGrant();
      }
    } catch {}
  };

  const handleDeleteBot = async (botName: string) => {
    if (!isAdminUnlocked) {
      handleToggleAdminMode();
      return;
    }
    if (!confirm(`Hapus user bot '${botName}' dari server Mumble?`)) return;
    try {
      const res = await fetch(`/api/mumla/bots/${encodeURIComponent(botName)}`, {
        method: "DELETE"
      });
      if (res.ok) {
        fetchMumbleBots();
        beepPlayer?.playTalkGrant();
      }
    } catch {}
  };

  const handleOpenAddMumbleModal = () => {
    setEditingMumbleRoomId(null);
    setNewRoomName("");
    setNewRoomTg(510);
    setNewRoomDesc("");
    setShowAddMumbleModal(true);
  };

  const handleEditMumbleRoom = (room: MumbleRoomBridge) => {
    setEditingMumbleRoomId(room.id);
    setNewRoomName(room.name);
    setNewRoomTg(room.targetTg);
    setNewRoomDesc(room.description || "");
    setShowAddMumbleModal(true);
  };

  const handleAddMumbleRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;

    const cleanName = newRoomName.trim().replace(/\s+/g, "-");
    const cleanTg = Number(newRoomTg) || 510;
    const cleanDesc = newRoomDesc.trim() || `DMR TG ${cleanTg}`;

    let updatedRooms: MumbleRoomBridge[] = [];
    if (editingMumbleRoomId) {
      updatedRooms = mumbleRooms.map((r) =>
        r.id === editingMumbleRoomId
          ? {
              ...r,
              name: cleanName,
              targetTg: cleanTg,
              description: cleanDesc,
            }
          : r
      );
    } else {
      const newRoom: MumbleRoomBridge = {
        id: `mroom_${Date.now()}`,
        name: cleanName,
        targetTg: cleanTg,
        description: cleanDesc,
        isActive: true,
      };
      updatedRooms = [...mumbleRooms.filter(r => r.name !== cleanName), newRoom];
    }

    setMumbleRooms(updatedRooms);
    try {
      const res = await fetch("/api/mumla/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels: updatedRooms.map(r => ({
            id: r.id,
            name: r.name,
            channel: r.name,
            targetTg: r.targetTg,
            tg: r.targetTg,
            slot: 2,
            description: r.description,
            isActive: r.isActive
          }))
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.channels)) {
          const formatted: MumbleRoomBridge[] = data.channels.map((c: any, idx: number) => ({
            id: c.id || `mroom_${idx}`,
            name: c.name || c.channel,
            targetTg: Number(c.targetTg !== undefined ? c.targetTg : c.tg) || 510,
            description: c.description || `DMR TG ${c.targetTg || c.tg || 510}`,
            isActive: c.isActive !== false
          }));
          setMumbleRooms(formatted);
          if (typeof window !== "undefined") {
            localStorage.setItem("ninjaradio_mumble_rooms", JSON.stringify(formatted));
          }
        }
      }
      fetchMumbleRooms();
      fetchMumbleBots();
    } catch (e) {
      console.error("Failed to save mumble channels:", e);
    }

    setShowAddMumbleModal(false);
    setEditingMumbleRoomId(null);
    setNewRoomName("");
    setNewRoomDesc("");
    beepPlayer?.playTalkGrant();
  };

  const handleToggleMumbleRoom = (id: string) => {
    const updated = mumbleRooms.map((r) => (r.id === id ? { ...r, isActive: !r.isActive } : r));
    saveMumbleRooms(updated);
  };

  const handleDeleteMumbleRoom = async (room: MumbleRoomBridge) => {
    if (!confirm(`Hapus permanen room '${room.name}' dari server Mumble & konfigurasi?`)) {
      return;
    }
    setMumbleRooms(prev => prev.filter(r => r.name !== room.name && r.id !== room.id));
    try {
      const res = await fetch(`/api/mumla/channels/${encodeURIComponent(room.name)}`, {
        method: "DELETE"
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.channels)) {
          const formatted: MumbleRoomBridge[] = data.channels.map((c: any, idx: number) => ({
            id: c.id || `mroom_${idx}`,
            name: c.name || c.channel,
            targetTg: Number(c.targetTg !== undefined ? c.targetTg : c.tg) || 510,
            description: c.description || `DMR TG ${c.targetTg || c.tg || 510}`,
            isActive: c.isActive !== false
          }));
          setMumbleRooms(formatted);
          if (typeof window !== "undefined") {
            localStorage.setItem("ninjaradio_mumble_rooms", JSON.stringify(formatted));
          }
        }
      }
      beepPlayer?.playRogerBeep();
      fetchMumbleRooms();
      fetchMumbleBots();
    } catch (e) {
      console.error("Failed to delete mumble channel:", e);
    }
  };

  // 5b. TeamSpeak 3 Server & Multi-Room / Bot Bridge State
  interface TeamSpeakRoomBridge {
    cid: number;
    id: string;
    name: string;
    channel?: string;
    targetTg: number;
    tg?: number;
    slot: number;
    description: string;
    topic?: string;
    total_clients?: number;
    clients?: string[];
    isActive: boolean;
  }

  interface TeamSpeakBotBridge {
    name: string;
    channel: string;
    tg: number;
    slot: number;
    server?: string;
    server_password?: string;
    channel_password?: string;
    svx_bot?: string;
    static_name?: boolean;
    status: string;
  }

  const [ts3Rooms, setTs3Rooms] = useState<TeamSpeakRoomBridge[]>([]);
  const [ts3Bots, setTs3Bots] = useState<TeamSpeakBotBridge[]>([]);
  const [isLoadingTs3, setIsLoadingTs3] = useState(false);
  const [showAddTs3RoomModal, setShowAddTs3RoomModal] = useState(false);
  const [editingTs3Cid, setEditingTs3Cid] = useState<number | null>(null);
  const [ts3RoomName, setTs3RoomName] = useState("");
  const [ts3RoomTg, setTs3RoomTg] = useState(1025);
  const [ts3RoomSlot, setTs3RoomSlot] = useState(2);
  const [ts3RoomTopic, setTs3RoomTopic] = useState("");

  const [showAddTs3BotModal, setShowAddTs3BotModal] = useState(false);
  const [editingTs3BotOriginalName, setEditingTs3BotOriginalName] = useState<string | null>(null);
  const [newTs3BotName, setNewTs3BotName] = useState("");
  const [newTs3BotServer, setNewTs3BotServer] = useState("127.0.0.1:9987");
  const [newTs3BotServerPw, setNewTs3BotServerPw] = useState("");
  const [newTs3BotChannelPw, setNewTs3BotChannelPw] = useState("");
  const [newTs3BotChannel, setNewTs3BotChannel] = useState("");
  const [newTs3BotTg, setNewTs3BotTg] = useState(1025);
  const [newTs3BotSlot, setNewTs3BotSlot] = useState(2);
  const [newTs3BotSvx, setNewTs3BotSvx] = useState("");
  const [newTs3BotStaticName, setNewTs3BotStaticName] = useState(false);
  const [availableSvxBots, setAvailableSvxBots] = useState<any[]>([]);

  // 1-Click Live Room Switcher
  const [quickMoveBot, setQuickMoveBot] = useState<TeamSpeakBotBridge | null>(null);
  const [quickMoveServerChannels, setQuickMoveServerChannels] = useState<Array<[number, string]>>([]);

  useEffect(() => {
    if (!quickMoveBot) {
      setQuickMoveServerChannels([]);
      return;
    }
    fetch("/api/teamspeak/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const bots: any[] = d?.bots || [];
        const match = bots.find(
          (b) =>
            (b.name || "").trim().toLowerCase() === (quickMoveBot.name || "").trim().toLowerCase() ||
            (b.server || "").trim().toLowerCase() === (quickMoveBot.server || "").trim().toLowerCase()
        );
        if (match && Array.isArray(match.channels) && match.channels.length > 0) {
          setQuickMoveServerChannels(match.channels);
        } else {
          setQuickMoveServerChannels([]);
        }
      })
      .catch(() => setQuickMoveServerChannels([]));
  }, [quickMoveBot]);
  const [quickMoveCustomRoom, setQuickMoveCustomRoom] = useState("");
  const [isMovingLive, setIsMovingLive] = useState(false);

  const fetchAvailableSvxBots = async () => {
    try {
      const res = await fetch("/api/svxlink/bots");
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d.bots)) setAvailableSvxBots(d.bots);
      }
    } catch {}
  };

  const fetchTs3Rooms = async () => {
    setIsLoadingTs3(true);
    try {
      const res = await fetch("/api/teamspeak/rooms");
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d.rooms)) setTs3Rooms(d.rooms);
      }
    } catch {} finally {
      setIsLoadingTs3(false);
    }
  };

  const fetchTs3Bots = async () => {
    try {
      fetchAvailableSvxBots();
      const res = await fetch("/api/teamspeak/bots");
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d.bots)) setTs3Bots(d.bots);
      }
    } catch {}
  };

  const handleSaveTs3Room = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/teamspeak/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cid: editingTs3Cid,
          name: ts3RoomName,
          targetTg: ts3RoomTg,
          slot: ts3RoomSlot,
          topic: ts3RoomTopic
        }),
      });
      if (res.ok) {
        setShowAddTs3RoomModal(false);
        fetchTs3Rooms();
        beepPlayer?.playTalkGrant();
      }
    } catch {}
  };

  const handleDeleteTs3Room = async (cid: number) => {
    if (!window.confirm("Yakin ingin menghapus channel TS3 ini?")) return;
    try {
      const res = await fetch(`/api/teamspeak/rooms/${cid}`, { method: "DELETE" });
      if (res.ok) {
        fetchTs3Rooms();
        beepPlayer?.playRogerBeep();
      }
    } catch {}
  };

  const handleAddTs3Bot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/teamspeak/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTs3BotName,
          original_name: editingTs3BotOriginalName || newTs3BotName,
          channel: newTs3BotChannel,
          tg: newTs3BotTg,
          slot: newTs3BotSlot,
          svx_bot: newTs3BotSvx,
          server: newTs3BotServer || "127.0.0.1:9987",
          server_password: newTs3BotServerPw,
          channel_password: newTs3BotChannelPw,
          static_name: newTs3BotStaticName
        }),
      });
      if (res.ok) {
        setShowAddTs3BotModal(false);
        fetchTs3Bots();
        beepPlayer?.playTalkGrant();
      }
    } catch {}
  };

  const handleDeleteTs3Bot = async (botName: string) => {
    if (!window.confirm(`Hapus bot audio ${botName}?`)) return;
    try {
      const res = await fetch(`/api/teamspeak/bots/${encodeURIComponent(botName)}`, { method: "DELETE" });
      if (res.ok) {
        fetchTs3Bots();
        beepPlayer?.playRogerBeep();
      }
    } catch {}
  };

  const handleToggleTs3BotStatic = async (bot: TeamSpeakBotBridge) => {
    if (!isAdminUnlocked) {
      handleToggleAdminMode();
      return;
    }
    const targetStatic = !Boolean(bot.static_name);
    // Optimistic UI update so button flips immediately
    setTs3Bots(prev => prev.map(x => (x.name || "").toUpperCase() === (bot.name || "").toUpperCase() ? { ...x, static_name: targetStatic } : x));
    try {
      const res = await fetch("/api/teamspeak/bots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: bot.name,
          channel: bot.channel,
          tg: bot.tg,
          slot: bot.slot,
          svx_bot: bot.svx_bot || "",
          server: bot.server || "127.0.0.1:9987",
          server_password: bot.server_password || "",
          channel_password: bot.channel_password || "",
          static_name: targetStatic
        }),
      });
      if (res.ok) {
        fetchTs3Bots();
        beepPlayer?.playTalkGrant();
      } else {
        // Rollback on failure
        fetchTs3Bots();
      }
    } catch {
      fetchTs3Bots();
    }
  };

  const handleQuickMoveTs3Bot = async (botName: string, channelName: string, password: string = "") => {
    if (!botName || !channelName) return;
    setIsMovingLive(true);
    // Optimistic UI update so room reflects immediately on screen
    setTs3Bots((prev) =>
      prev.map((b) => ((b.name || "").toUpperCase() === botName.toUpperCase() ? { ...b, channel: channelName } : b))
    );
    try {
      const res = await fetch(`/api/teamspeak/bots/${encodeURIComponent(botName)}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: channelName, password }),
      });
      if (res.ok) {
        beepPlayer?.playTalkGrant();
        setQuickMoveBot(null);
        setQuickMoveCustomRoom("");
        fetchTs3Bots();
      } else {
        fetchTs3Bots();
      }
    } catch {
      fetchTs3Bots();
    } finally {
      setIsMovingLive(false);
    }
  };

  useEffect(() => {
    if (!isListeningKey) return;

    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      const detected = e.code || e.key || `KeyCode_${e.keyCode}`;
      saveCustomKey(detected);
      setIsListeningKey(false);
      beepPlayer?.playTalkGrant();
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isListeningKey, saveCustomKey]);

  const handleToggleAdminMode = () => {
    if (isAdminUnlocked) {
      setAdminUnlocked(false);
      setIsAdminUnlocked(false);
      beepPlayer?.playRogerBeep();
    } else {
      setPinInput("");
      setPinError(false);
      setShowPinModal(true);
    }
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = await verifyAdminPin(pinInput);
    if (valid) {
      setIsAdminUnlocked(true);
      setShowPinModal(false);
      setPinError(false);
      beepPlayer?.playTalkGrant();
    } else {
      setPinError(true);
      beepPlayer?.playRogerBeep();
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPinInput || !newPinInput) return;
    setIsChangingPin(true);
    setChangePinError(null);
    setChangePinSuccess(null);
    try {
      const res = await fetch("/api/auth/change-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ old_pin: oldPinInput, new_pin: newPinInput }),
      });
      const data = await res.json();
      if (res.ok && data.status === "SUCCESS") {
        setAdminUnlocked(true, newPinInput.trim());
        setChangePinSuccess("✓ PIN Admin berhasil diperbarui!");
        beepPlayer?.playTalkGrant();
        setTimeout(() => setShowChangePinModal(false), 2000);
      } else {
        setChangePinError(data.detail || "Gagal mengubah PIN. Pastikan PIN lama benar.");
        beepPlayer?.playRogerBeep();
      }
    } catch (err: any) {
      setChangePinError(`Error: ${err.message}`);
    } finally {
      setIsChangingPin(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminUnlocked) {
      handleToggleAdminMode();
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        server_callsign: serverCallsign,
        server_dmr_id: Number(serverDmrId),
        server_name: serverName,
        server_location: serverLocation,
        default_tg: Number(defaultTg),
        tx_freq: serverTxFreq,
        rx_freq: serverRxFreq,
        color_code: Number(serverColorCode) || 1,
        hotspot_port: Number(hotspotPort),
        hotspot_password: hotspotPassword,
        max_hotspots: Number(maxHotspots),
        parrot_tgs: parrotTgs.split(/[,; ]+/).filter(Boolean).map(x => Number(x)),
        parrot_delay: Number(parrotDelay) || 1.2,
        peering: peerList,
        usrp_port: Number(usrpPort) || 32001,
        ysf_room_id: Number(ysfRoomId) || 0,
        asl_node: Number(aslNode) || 0,
        xlx_reflector: xlxReflector || "",
        mumble_host: mumbleHost || "mumble-server",
        mumble_port: Number(mumblePort) || 64738,
        mumble_rooms: mumbleRooms,
        mumble_bots: mumbleBots,
      };

      const res = await fetch("/api/config", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "X-Admin-Pin": pinInput || (typeof window !== "undefined" ? localStorage.getItem("ninjaradio_admin_pin") || "1234" : "1234")
        },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setSavedSuccess(true);
        beepPlayer?.playTalkGrant();
        setTimeout(() => {
          loadSystemConfig();
          setSavedSuccess(false);
        }, 1500);
      }
    } catch (err) {
      console.error("Save config error:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportJson = () => {
    const configData = {
      serverCallsign,
      serverDmrId,
      serverName,
      serverLocation,
      defaultTg,
      hotspot: { hotspotPort, hotspotPassword, maxHotspots, allowLoop },
      peering: peerList,
      crossmode: { usrpPort, ysfRoomId, aslNode, xlxReflector },
      mumble: { mumbleHost, mumblePort, mumbleChannel, mumbleTargetTg },
      hardware: { pttKey },
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(configData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ninjadmr_config_${serverCallsign}.json`;
    a.click();
  };

  return (
    <div className="min-h-screen pb-20 md:pb-8 flex flex-col bg-[#07090e] bg-grid-pattern">
      <Navbar isConnected={isConnected} />

      <AdminGuard
        title="SYSTEM CONFIG & PARAMETERS"
        description="Halaman ini memuat kredensial peering DMR, master password, port USRP, dan konfigurasi sensitif daemon core."
        tag="SYSTEM CONFIG"
      >
        <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-4 py-4 space-y-4">
        
        {/* Header */}
        <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xl">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-heading font-black text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-cyan-400" />
                SYSTEM CONFIG & PARAMETERS
              </h2>
              {isAdminUnlocked ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  🔓 Mode Edit Admin (Aktif)
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-900 text-slate-300 border border-slate-700 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-amber-400" />
                  👀 Mode Publik (Read-Only)
                </span>
              )}
            </div>
            <p className="text-xs font-mono text-slate-400 mt-1">
              {isAdminUnlocked 
                ? "Mode Admin Aktif: Anda dapat mengubah konfigurasi server, membuka koneksi peering, dan merubah port."
                : "Mode Publik: Anda dapat melihat parameter koneksi Hotspot Pi-Star, Mumble & DVSwitch. Masukkan PIN Admin untuk mengubah."}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleToggleAdminMode}
              className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-heading font-black rounded-xl shadow-lg transition-all ${
                isAdminUnlocked
                  ? "bg-rose-950/80 hover:bg-rose-900 border border-rose-700 text-rose-300"
                  : "bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-500/20"
              }`}
            >
              {isAdminUnlocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              <span>{isAdminUnlocked ? "Kunci Kembali Admin" : "Buka Mode Edit Admin"}</span>
            </button>

            {isAdminUnlocked && (
              <button
                type="button"
                onClick={() => {
                  setOldPinInput("");
                  setNewPinInput("");
                  setChangePinError(null);
                  setChangePinSuccess(null);
                  setShowChangePinModal(true);
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-[#05080f] hover:bg-slate-900 border border-amber-500/60 text-amber-300 text-xs font-mono font-bold rounded-xl transition-all shadow-md"
              >
                <Key className="w-3.5 h-3.5 text-amber-400" />
                <span>Ganti PIN</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-[#05080f] border border-cyan-900/60 hover:border-cyan-400 text-cyan-300 text-xs font-mono font-bold rounded-xl transition-all"
            >
              <Download className="w-4 h-4 text-cyan-400" />
              <span className="hidden sm:inline">Backup JSON</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-cyan-900/40 pb-2">
          {[
            { id: "general", label: "🏷️ Identitas Server", icon: Server },
            { id: "hotspot", label: "📻 Hotspot MMDVM", icon: Wifi },
            { id: "peering", label: "🌐 Peering FreeDMR / BM", icon: Globe },
            { id: "crossmode", label: "🔀 DVSwitch & Cross-Mode", icon: Layers },
            { id: "mumble", label: "🎙️ Mumble VoIP Server", icon: Radio },
            { id: "teamspeak", label: "🎧 TeamSpeak 3 Server", icon: Headphones },
            { id: "zello", label: "📱 Zello PTT Bridge", icon: Smartphone },
            { id: "qlink", label: "📡 QRadioLink & SvxLink SDR", icon: Radio },
            { id: "hardware", label: "🎛️ Tombol PTT & Audio", icon: Key },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all ${
                activeTab === tab.id
                  ? "bg-cyan-400 text-slate-950 shadow-[0_0_12px_rgba(6,182,212,0.3)]"
                  : "bg-[#0b121e] border border-cyan-900/40 text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Form Content */}
        <form onSubmit={handleSaveConfig} className="space-y-4">

          {/* TAB 1: GENERAL SERVER IDENTITY */}
          {activeTab === "general" && (
            <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-4 shadow-xl">
              <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                <Server className="w-4 h-4 text-cyan-400" />
                Informasi & Identitas Master Server
              </h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Server Callsign (ORARI / Master)</label>
                  <input
                    type="text"
                    required
                    readOnly={!isAdminUnlocked}
                    value={serverCallsign}
                    onChange={(e) => setServerCallsign(e.target.value.toUpperCase())}
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-cyan-300"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Callsign yang dipancarkan saat identifikasi repeater/server.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Server Master DMR ID (7 Digit)</label>
                  <input
                    type="number"
                    required
                    readOnly={!isAdminUnlocked}
                    value={serverDmrId}
                    onChange={(e) => setServerDmrId(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-cyan-300"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">DMR ID resmi dari RadioID.net untuk server ini.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Nama Network / Komunitas</label>
                  <input
                    type="text"
                    readOnly={!isAdminUnlocked}
                    value={serverName}
                    onChange={(e) => setServerName(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-white"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Default Talkgroup Utama (TG)</label>
                  <input
                    type="number"
                    readOnly={!isAdminUnlocked}
                    value={defaultTg}
                    onChange={(e) => setDefaultTg(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-cyan-300"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Frekuensi TX Master / Hotspot (MHz)</label>
                  <input
                    type="text"
                    readOnly={!isAdminUnlocked}
                    value={serverTxFreq}
                    onChange={(e) => setServerTxFreq(e.target.value)}
                    placeholder="Contoh: 438.8000"
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-cyan-300"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Frekuensi transmit DMR (disiarkan ke Master & Dashboard DMR).</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Frekuensi RX Master / Hotspot (MHz)</label>
                  <input
                    type="text"
                    readOnly={!isAdminUnlocked}
                    value={serverRxFreq}
                    onChange={(e) => setServerRxFreq(e.target.value)}
                    placeholder="Contoh: 438.8000"
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-cyan-300"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Frekuensi receive DMR (sama dengan TX untuk mode Simplex).</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">DMR Color Code (CC 1 - 15)</label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    readOnly={!isAdminUnlocked}
                    value={serverColorCode}
                    onChange={(e) => setServerColorCode(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-cyan-300"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Standar Color Code DMR (default: 1).</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Transmit Power (Watt)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    readOnly={!isAdminUnlocked}
                    value={serverTxPwr}
                    onChange={(e) => setServerTxPwr(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-cyan-300"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                </div>
              </div>

              {/* Telegram QSO Blackbox (Zero-Disk Cloud Audio Recorder) */}
              <div className="mt-6 pt-5 border-t border-cyan-900/40 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-black text-sm text-sky-300 flex items-center gap-2">
                      📨 Telegram QSO Blackbox (Rekaman Percakapan ke Telegram)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Otomatis rekam QSO di RAM (0% disk VPS) dan kirim langsung sebagai audio playable ke Grup/Channel Telegram.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-900 border border-sky-800/50 text-xs font-bold text-sky-200">
                    <input
                      type="checkbox"
                      checked={tbEnabled}
                      onChange={(e) => setTbEnabled(e.target.checked)}
                      className="accent-sky-400 w-4 h-4"
                    />
                    {tbEnabled ? "AKTIF" : "NONAKTIF"}
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Telegram Bot Token (dari @BotFather)</label>
                    <input
                      type="password"
                      placeholder="123456789:AAH..."
                      value={tbBotToken}
                      onChange={(e) => setTbBotToken(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-sky-800/60 text-sky-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Chat ID / Channel ID</label>
                    <input
                      type="text"
                      placeholder="-1001234567890"
                      value={tbChatId}
                      onChange={(e) => setTbChatId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-sky-800/60 text-sky-200"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Filter Talkgroup (`*` = semua, atau `51024,510991`)</label>
                    <input
                      type="text"
                      placeholder="*"
                      value={tbTgs}
                      onChange={(e) => setTbTgs(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-sky-800/60 text-sky-200"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-400 mb-1 font-semibold">Durasi Min (detik)</label>
                      <input
                        type="number"
                        step="0.5"
                        min={0.5}
                        max={30}
                        value={tbMinDur}
                        onChange={(e) => setTbMinDur(Number(e.target.value))}
                        className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-sky-800/60 text-sky-200"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400 mb-1 font-semibold">Topic ID (opsional)</label>
                      <input
                        type="text"
                        placeholder="Kosongkan jika bukan Forum"
                        value={tbThreadId}
                        onChange={(e) => setTbThreadId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-sky-800/60 text-sky-200"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={tbSaving}
                    onClick={handleSaveTelegramBlackbox}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold shadow"
                  >
                    {tbSaving ? "Menyimpan..." : "Simpan Telegram Blackbox"}
                  </button>
                  <button
                    type="button"
                    disabled={tbTesting}
                    onClick={handleTestTelegramBlackbox}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-700/50 disabled:opacity-50 text-sky-200 text-xs font-bold"
                  >
                    {tbTesting ? "Mengirim Tes..." : "Tes Kirim Telegram"}
                  </button>
                  {tbMsg && <span className="text-xs font-semibold text-sky-200">{tbMsg}</span>}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: HOTSPOT MMDVM SERVER */}
          {activeTab === "hotspot" && (
            <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-4 shadow-xl">
              <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-400" />
                Pengaturan Master Hotspot (Pi-Star / OpenGD77 / WPSD)
              </h3>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Listen Port UDP (MMDVM Protocol - Isi di Pi-Star)</label>
                  <input
                    type="number"
                    readOnly={!isAdminUnlocked}
                    value={hotspotPort}
                    onChange={(e) => setHotspotPort(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl text-emerald-400 font-mono text-sm font-bold ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Port default: 62031 (digunakan di menu DMR Gateway Pi-Star).</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Password Koneksi Hotspot (Isi di Pi-Star)</label>
                  <input
                    type="text"
                    readOnly={!isAdminUnlocked}
                    value={hotspotPassword}
                    onChange={(e) => setHotspotPassword(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl text-white font-mono ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Password yang harus diisi oleh pengguna di Pi-Star mereka.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Kapasitas Maksimal Hotspot Terhubung</label>
                  <input
                    type="number"
                    readOnly={!isAdminUnlocked}
                    value={maxHotspots}
                    onChange={(e) => setMaxHotspots(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl text-white font-mono ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Batas jumlah hotspot MMDVM yang dapat terkoneksi bersamaan.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Parrot Echo Talkgroups (Pisahkan dengan Koma)</label>
                  <input
                    type="text"
                    readOnly={!isAdminUnlocked}
                    value={parrotTgs}
                    onChange={(e) => setParrotTgs(e.target.value)}
                    placeholder="9990, 99990"
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm font-bold text-purple-400 ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Daftar TG Parrot echo test untuk pengujian audio DMR.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Parrot PTT Turnaround / Delay (Detik)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="5.0"
                    readOnly={!isAdminUnlocked}
                    value={parrotDelay}
                    onChange={(e) => setParrotDelay(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl font-mono text-sm ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400 text-white"
                        : "bg-[#080d17] border border-slate-800 text-slate-300 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Jeda waktu sebelum master memutar kembali rekaman suara pengguna.</p>
                </div>
              </div>

              {/* FreeDMR Talkgroup Matrix Shortcut */}
              <div className="p-4 bg-gradient-to-r from-cyan-950/60 via-slate-900 to-blue-950/60 border border-cyan-800/60 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mt-2">
                <div>
                  <div className="text-white font-bold text-xs flex items-center gap-1.5 font-mono">
                    <Layers className="w-4 h-4 text-cyan-400" />
                    <span>FREEDMR TALKGROUP MATRIX & RULES (rules.py)</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                    Atur matriks bridging Talkgroup (Slot 1 / Slot 2), timeout, dan kode rules.py FreeDMR langsung di Server DMR.
                  </div>
                </div>
                <a
                  href="/serverdmr"
                  className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-mono font-black transition-all shrink-0 shadow-md"
                >
                  BUKA TG MATRIX →
                </a>
              </div>
            </div>
          )}

          {/* TAB 3: FREEDMR & BRANDMEISTER MULTI-PEERING */}
          {activeTab === "peering" && (
            <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/30 pb-3">
                <div>
                  <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-purple-400" />
                    Interkoneksi OpenBridge Multi-Peering ({peerList.length} Server Terdaftar)
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Hubungkan ke banyak server DMR (BrandMeister, FreeDMR, & server teman di berbagai kota) secara simultan.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!isAdminUnlocked ? (
                    <span className="text-[11px] text-amber-400 font-mono flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Peering Terkunci
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="px-3 py-1.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white font-mono font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-purple-500/20"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Server Peer
                    </button>
                  )}
                </div>
              </div>

              {/* LIVE CORE ENGINE STATUS BANNER */}
              <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono transition-all ${
                coreStatus?.status === "ONLINE"
                  ? "bg-emerald-950/20 border-emerald-500/30 text-emerald-300"
                  : "bg-rose-950/30 border-rose-500/40 text-rose-300"
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-3.5 h-3.5 rounded-full flex-shrink-0 ${
                    coreStatus?.status === "ONLINE" ? "bg-emerald-400 animate-pulse shadow-md shadow-emerald-400/50" : "bg-rose-500 animate-ping"
                  }`} />
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span className="text-white">Status DMR Core Engine:</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-black tracking-wider ${
                        coreStatus?.status === "ONLINE"
                          ? "bg-emerald-900/80 text-emerald-200 border border-emerald-600"
                          : "bg-rose-900/80 text-rose-200 border border-rose-600"
                      }`}>
                        {coreStatus?.status === "ONLINE" ? "ONLINE (BERJALAN)" : "OFFLINE / TIDAK TERHUBUNG"}
                      </span>
                      {coreStatus?.dvswitch_daemons && (
                        <div className="flex items-center gap-1.5 ml-2">
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${coreStatus.dvswitch_daemons.md380_emu === 'RUNNING' ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800' : 'bg-amber-950/80 text-amber-400 border-amber-800'}`}>
                            {coreStatus.dvswitch_daemons.md380_emu === 'RUNNING' ? '✓ Vocoder (AMBE)' : '⏳ Vocoder'}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${coreStatus.dvswitch_daemons.analog_bridge === 'RUNNING' ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800' : 'bg-amber-950/80 text-amber-400 border-amber-800'}`}>
                            {coreStatus.dvswitch_daemons.analog_bridge === 'RUNNING' ? '✓ Analog_Bridge' : '⏳ Analog_Bridge'}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${coreStatus.dvswitch_daemons.mmdvm_bridge === 'RUNNING' ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800' : 'bg-amber-950/80 text-amber-400 border-amber-800'}`}>
                            {coreStatus.dvswitch_daemons.mmdvm_bridge === 'RUNNING' ? '✓ MMDVM_Bridge' : '⏳ MMDVM_Bridge'}
                          </span>
                        </div>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {coreStatus?.status === "ONLINE"
                        ? `Port Internal 5000 Aktif • Master Server: UDP ${coreStatus?.master_server?.port || 62031} (${coreStatus?.master_server?.connected_hotspots || 0} Hotspot Terhubung) • USRP: UDP 32345`
                        : `Peringatan: ${coreStatus?.error || "Container core tidak merespons di port 5000. Periksa container dengan: docker compose up -d core"}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[10px] flex-shrink-0 bg-[#05080f] px-3 py-1.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400">Peer Terhubung:</span>
                  <span className="font-bold text-white font-mono">
                    {coreStatus?.peers?.filter((p: any) => p.state === "CONNECTED").length || 0} / {peerList.length}
                  </span>
                </div>
              </div>

              {/* Grid of Peer Server Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {peerList.map((peer) => (
                  <div
                    key={peer.id}
                    className={`p-4 rounded-xl border transition-all ${
                      peer.isActive
                        ? "bg-[#05080f] border-purple-500/40 shadow-lg shadow-purple-950/20"
                        : "bg-[#080d17]/60 border-slate-800 opacity-60"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${peer.isActive ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
                        <h4 className="font-heading font-bold text-xs text-white">{peer.name}</h4>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg border ${
                          peer.isActive
                            ? "bg-emerald-950 text-emerald-400 border-emerald-800"
                            : "bg-slate-900 text-slate-500 border-slate-800"
                        }`}>
                          {peer.isActive ? "AKTIF" : "OFF"}
                        </span>
                        {isAdminUnlocked && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEditPeer(peer)}
                              title="Edit Parameter Server Peer"
                              className="p-1 rounded-lg bg-cyan-950/60 hover:bg-cyan-900 text-cyan-400 border border-cyan-800/40"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePeer(peer.id)}
                              title={peer.isActive ? "Nonaktifkan Peer" : "Aktifkan Peer"}
                              className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                            >
                              <Power className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePeer(peer.id)}
                              title="Hapus Peer"
                              className="p-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-400 border border-rose-800/40"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-slate-400 space-y-1 bg-[#0b121e]/80 p-2.5 rounded-lg border border-slate-800/60">
                      <div className="flex justify-between">
                        <span>Host / IP:</span>
                        <strong className="text-cyan-300">{peer.host}:{peer.port}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Secret Key:</span>
                        <span className="text-slate-500">{peer.password ? "••••••••" : "Tanpa Password"}</span>
                      </div>
                      {/* Live Core Connection Status */}
                      {(() => {
                        const isCoreOnline = coreStatus?.status === "ONLINE";
                        if (!isCoreOnline) {
                          return (
                            <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-[10px]">
                              <span>Status DMR Engine:</span>
                              <span className="px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-rose-950 text-rose-400 border border-rose-800">
                                🔴 CORE OFFLINE
                              </span>
                            </div>
                          );
                        }

                        const live = coreStatus?.peers?.find((p: any) => 
                          (p.host?.toLowerCase().trim() === peer.host?.toLowerCase().trim() && Number(p.port) === Number(peer.port)) ||
                          (p.name?.toLowerCase().trim() === peer.name?.toLowerCase().trim())
                        );
                        const isConnected = live?.state === "CONNECTED";
                        const isHandshaking = live?.state === "LOGIN_SENT" || live?.state === "KEY_SENT" || live?.state === "LOGGING_IN" || live?.state === "RESOLVING";
                        const isAuthFailed = live?.state === "AUTH_FAILED";
                        return (
                          <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-[10px]">
                            <span>Status DMR Engine:</span>
                            <span className={`px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                              isConnected
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-700 shadow-sm"
                                : isHandshaking
                                ? "bg-amber-950 text-amber-300 border border-amber-700 animate-pulse"
                                : isAuthFailed
                                ? "bg-red-950 text-red-400 border border-red-700 animate-pulse"
                                : peer.isActive
                                ? "bg-cyan-950 text-cyan-300 border border-cyan-800"
                                : "bg-slate-900 text-slate-500"
                            }`}>
                              {live ? `${live.state} (RX: ${live.packets_rx || 0})` : (peer.isActive ? "INITIALIZING..." : "NONAKTIF")}
                            </span>
                          </div>
                        );
                      })()}
                      <div className="pt-1.5 border-t border-slate-800">
                        <span className="text-slate-500 block mb-1">Subscribed Talkgroups:</span>
                        <div className="flex flex-wrap gap-1">
                          {(() => {
                            const raw = (peer.subscribedTgs || "").trim();
                            if (!raw) return <span className="text-[10px] text-slate-500 italic">Semua TG (Dynamic / Pass-through)</span>;

                            const tsRegex = /TS([12])(?:_\d+)?\s*[=:;_]\s*([0-9, ]+)/gi;
                            const matches = Array.from(raw.matchAll(tsRegex));
                            if (matches.length > 0) {
                              return matches.map((m, mIdx) => {
                                const slot = m[1];
                                const tgs = m[2].split(/[,; ]+/).filter(Boolean);
                                return tgs.map((tg, tIdx) => (
                                  <span
                                    key={`${mIdx}-${tIdx}`}
                                    className={`px-1.5 py-0.5 rounded font-bold text-[10px] border ${
                                      slot === "1"
                                        ? "bg-cyan-950/80 border-cyan-700/60 text-cyan-300"
                                        : "bg-purple-950/80 border-purple-700/60 text-purple-300"
                                    }`}
                                  >
                                    TS{slot}: TG {tg.trim()}
                                  </span>
                                ));
                              });
                            }

                            return raw.split(/[,; ]+/).filter(Boolean).map((tg, i) => (
                              <span key={i} className="px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-800/60 text-cyan-300 font-bold text-[10px]">
                                TG {tg.trim()}
                              </span>
                            ));
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* ADMIN PEER IDENTITY MASQUERADE SECTION */}
              <div className="mt-6 pt-5 border-t border-cyan-900/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-heading font-black text-xs text-white flex items-center gap-2">
                      <ArrowRightLeft className="w-4 h-4 text-purple-400" />
                      Delegasi Identitas Upstream Peer (Peer Masquerade) ({adminPeerMappings.length} Terdaftar)
                    </h4>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Pemetaan callsign & DMR ID dinamis per-operator saat transmisi keluar ke server peer upstream.
                    </p>
                  </div>
                  {isAdminUnlocked && (
                    <button
                      type="button"
                      onClick={fetchAdminPeerMappings}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono rounded-lg flex items-center gap-1 border border-slate-700"
                    >
                      <RefreshCw className="w-3 h-3" /> Refresh
                    </button>
                  )}
                </div>

                {adminPeerMappings.length === 0 ? (
                  <div className="text-center py-4 text-xs font-mono text-slate-500 border border-dashed border-cyan-950/60 rounded-xl">
                    Belum ada aturan delegasi identitas upstream terdaftar.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {adminPeerMappings.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs font-mono transition ${
                          m.enabled ? "bg-slate-950/80 border-cyan-900/40" : "bg-slate-950/40 border-slate-900 opacity-60"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-950 border border-purple-700/60 text-purple-300 uppercase">
                              PEER: {m.target_peer_id}
                            </span>
                            <span className="text-white font-bold">
                              ➔ {m.outbound_callsign} (ID: {m.outbound_dmr_id})
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${
                              m.enabled ? "bg-emerald-950 border border-emerald-700 text-emerald-300" : "bg-slate-800 text-slate-400"
                            }`}>
                              {m.enabled ? "AKTIF" : "NONAKTIF"}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-2">
                            <span>Sumber: <b>{m.source_identifier || "*"}</b></span>
                            {m.source_type && m.source_type !== "ALL" && <span>• Tipe: {m.source_type}</span>}
                            {m.description && <span>• <i>{m.description}</i></span>}
                          </div>
                        </div>
                        {isAdminUnlocked && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAdminToggleMapping(m)}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold ${
                                m.enabled
                                  ? "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
                                  : "bg-emerald-600/20 border-emerald-500/40 text-emerald-300"
                              }`}
                            >
                              {m.enabled ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAdminDeleteMapping(m.id)}
                              className="p-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: DVSWITCH & CROSS-MODE */}
          {activeTab === "crossmode" && (
            <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-400" />
                  DVSwitch Mobile & Cross-Mode Gateway
                </h3>
                {!isAdminUnlocked && (
                  <span className="text-[11px] text-amber-400 font-mono flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Gateway Terkunci
                  </span>
                )}
              </div>

              {/* Sub-Tab Selector untuk DVS CrossSwitch (Agar tidak perlu scroll panjang) */}
              <div className="flex flex-wrap gap-2 pb-3 border-b border-cyan-900/40">
                {[
                  { id: "general" as const, label: "⚙️ Umum & Gateway ID", activeCls: "bg-cyan-600/30 border-cyan-400 text-cyan-200" },
                  { id: "m17" as const, label: `📻 M17 (${m17Clients.length})`, activeCls: "bg-emerald-600/30 border-emerald-400 text-emerald-200" },
                  { id: "ysf" as const, label: `📡 YSF (${ysfClients.length})`, activeCls: "bg-amber-600/30 border-amber-400 text-amber-200" },
                  { id: "p25" as const, label: `🛡️ P25 (${mdvStatus.p25})`, activeCls: "bg-sky-600/30 border-sky-400 text-sky-200" },
                  { id: "nxdn" as const, label: `📶 NXDN (${mdvStatus.nxdn})`, activeCls: "bg-indigo-600/30 border-indigo-400 text-indigo-200" },
                  { id: "dstar" as const, label: `⭐ D-STAR (${mdvStatus.dstar})`, activeCls: "bg-violet-600/30 border-violet-400 text-violet-200" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCrossSubTab(t.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                      crossSubTab === t.id
                        ? t.activeCls
                        : "bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              
              {crossSubTab === "general" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Port UDP USRP (Untuk DVSwitch Mobile Android)</label>
                  <input
                    type="number"
                    readOnly={!isAdminUnlocked}
                    value={usrpPort}
                    onChange={(e) => setUsrpPort(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl text-emerald-400 font-mono text-sm font-bold ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 cursor-default"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1">Masukkan IP server & port ini pada aplikasi DVSwitch Mobile.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">YSF (System Fusion) Room ID</label>
                  <input
                    type="number"
                    readOnly={!isAdminUnlocked}
                    value={ysfRoomId}
                    onChange={(e) => setYsfRoomId(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl text-white font-mono ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 text-slate-400 cursor-default"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">AllStarLink (ASL) Node Analog</label>
                  <input
                    type="number"
                    readOnly={!isAdminUnlocked}
                    value={aslNode}
                    onChange={(e) => setAslNode(Number(e.target.value))}
                    className={`w-full px-3 py-2.5 rounded-xl text-white font-mono ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 text-slate-400 cursor-default"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">D-STAR XLX Reflector & Modul</label>
                  <input
                    type="text"
                    readOnly={!isAdminUnlocked}
                    value={xlxReflector}
                    onChange={(e) => setXlxReflector(e.target.value)}
                    className={`w-full px-3 py-2.5 rounded-xl text-white font-mono ${
                      isAdminUnlocked
                        ? "bg-[#05080f] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 text-slate-400 cursor-default"
                    }`}
                  />
                </div>
              </div>
              )}

              {/* M17 Digital Voice Native Engine (UDP 17000 — Codec2 3200) */}
              {crossSubTab === "m17" && (
              <div className="pt-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-black text-sm text-emerald-300 flex items-center gap-2">
                      📻 M17 Digital Voice Gateway & Reflector (UDP 17000 • Codec2 3200)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Terima hotspot MMDVM / DroidStar / DudeStar di port UDP 17000 & bridge 2 arah ke Talkgroup DMR/TS3/SvxLink/Mumble.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-900 border border-emerald-800/50 text-emerald-300">
                      Klien M17: {m17Clients.length} {m17ExtEnabled ? (m17ExtConnected ? "• Ext: ONLINE" : "• Ext: CONNECTING") : ""}
                    </span>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-900 border border-emerald-800/50 text-xs font-bold text-emerald-200">
                      <input type="checkbox" checked={m17Enabled} onChange={(e) => setM17Enabled(e.target.checked)} className="accent-emerald-400 w-4 h-4" />
                      {m17Enabled ? "AKTIF" : "NONAKTIF"}
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Reflector Callsign (M17)</label>
                    <input type="text" value={m17Callsign} onChange={(e) => setM17Callsign(e.target.value)} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-emerald-800/60 text-emerald-200" />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => {
                        const used = new Set(m17Modules.map((m) => m.module.toUpperCase()));
                        const nextMod = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((c) => !used.has(c)) || "Z";
                        setM17Modules([...m17Modules, { module: nextMod, target_tg: 1025, slot: 2, description: "" }]);
                      }}
                      className="px-3 py-2 rounded-xl bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-600/50 text-emerald-200 text-xs font-bold"
                    >
                      + Tambah Module M17 (A–Z)
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {m17Modules.map((m, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-950/60 border border-slate-800 rounded-xl p-2 text-xs">
                      <div className="col-span-2">
                        <input
                          type="text"
                          maxLength={1}
                          value={m.module}
                          onChange={(e) => {
                            const copy = [...m17Modules];
                            copy[idx] = { ...copy[idx], module: e.target.value.toUpperCase() };
                            setM17Modules(copy);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg font-mono text-center font-bold bg-[#05080f] border border-emerald-800/60 text-emerald-300"
                          title="Module (A-Z)"
                        />
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        {m.target_tg === 990002 || m.target_tg === 0 ? (
                          <span className="flex-1 px-2 py-1.5 rounded-lg font-mono text-[11px] font-bold bg-emerald-950/80 border border-emerald-600/70 text-emerald-300 text-center">
                            Original (Native)
                          </span>
                        ) : (
                          <input
                            type="number"
                            value={m.target_tg}
                            onChange={(e) => {
                              const copy = [...m17Modules];
                              copy[idx] = { ...copy[idx], target_tg: Number(e.target.value) };
                              setM17Modules(copy);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-slate-700 text-white"
                            placeholder="TG"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const copy = [...m17Modules];
                            const isNat = copy[idx].target_tg === 990002 || copy[idx].target_tg === 0;
                            copy[idx] = { ...copy[idx], target_tg: isNat ? ("" as any) : 0 };
                            setM17Modules(copy);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold shrink-0 border transition-colors ${
                            m.target_tg === 990002 || m.target_tg === 0
                              ? "bg-slate-800 border-slate-600 text-slate-300 hover:text-white"
                              : "bg-emerald-950/70 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/70"
                          }`}
                          title="Ubah antara Original (Native tanpa DMR) atau Bridge ke DMR TG"
                        >
                          {m.target_tg === 990002 || m.target_tg === 0 ? "DMR" : "Native"}
                        </button>
                      </div>
                      <div className="col-span-2">
                        <select
                          value={m.slot}
                          onChange={(e) => {
                            const copy = [...m17Modules];
                            copy[idx] = { ...copy[idx], slot: Number(e.target.value) };
                            setM17Modules(copy);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-slate-700 text-white"
                        >
                          <option value={1}>TS1</option>
                          <option value={2}>TS2</option>
                        </select>
                      </div>
                      <div className="col-span-4">
                        <input
                          type="text"
                          value={m.description}
                          onChange={(e) => {
                            const copy = [...m17Modules];
                            copy[idx] = { ...copy[idx], description: e.target.value };
                            setM17Modules(copy);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-[#05080f] border border-slate-700 text-slate-200"
                          placeholder="Label / Nama TG"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setM17Modules(m17Modules.filter((_, i) => i !== idx))}
                          className="px-2 py-1 rounded-lg bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 font-bold"
                          title="Hapus module"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-300">
                    <input type="checkbox" checked={m17ExtEnabled} onChange={(e) => setM17ExtEnabled(e.target.checked)} className="accent-emerald-400 w-4 h-4" />
                    Hubungkan juga ke M17 Reflector Eksternal (Client Link)
                  </label>
                  {m17ExtEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block text-slate-400 mb-1">Host / IP Reflector Luar</label>
                        <input type="text" placeholder="contoh: m17.indonesia.id" value={m17ExtHost} onChange={(e) => setM17ExtHost(e.target.value)} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-slate-700 text-white" />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Port UDP</label>
                        <input type="number" value={m17ExtPort} onChange={(e) => setM17ExtPort(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-slate-700 text-white" />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Module Tujuan</label>
                        <input type="text" maxLength={1} value={m17ExtModule} onChange={(e) => setM17ExtModule(e.target.value.toUpperCase())} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-slate-700 text-white" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" disabled={m17Saving} onClick={handleSaveM17} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow">
                    {m17Saving ? "Menyimpan..." : "Simpan Pengaturan M17"}
                  </button>
                  {m17Msg && <span className="text-xs font-semibold text-emerald-300">{m17Msg}</span>}
                </div>
              </div>
              )}

              {/* YSF Digital Voice Reflector & Gateway (UDP 42000) */}
              {crossSubTab === "ysf" && (
              <div className="pt-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-black text-sm text-amber-300 flex items-center gap-2">
                      📡 YSF Digital Voice Reflector & Gateway (UDP 42000 • Yaesu System Fusion)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Terima HT Yaesu / Pi-Star / WPSD / DroidStar di port UDP 42000 & hubungkan ke YSF Reflector eksternal.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-900 border border-amber-800/50 text-amber-300">
                      Klien YSF: {ysfClients.length} {ysfExtEnabled ? (ysfExtConnected ? "• Ext: ONLINE" : "• Ext: CONNECTING") : ""}
                    </span>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-900 border border-amber-800/50 text-xs font-bold text-amber-200">
                      <input type="checkbox" checked={ysfEnabled} onChange={(e) => setYsfEnabled(e.target.checked)} className="accent-amber-400 w-4 h-4" />
                      {ysfEnabled ? "AKTIF" : "NONAKTIF"}
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">YSF Reflector ID (5 digit)</label>
                    <input type="text" maxLength={5} value={ysfId} onChange={(e) => setYsfId(e.target.value)} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-800/60 text-amber-200" />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Nama Reflector</label>
                    <input type="text" maxLength={16} value={ysfName} onChange={(e) => setYsfName(e.target.value)} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-800/60 text-amber-200" />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Deskripsi</label>
                    <input type="text" maxLength={14} value={ysfDesc} onChange={(e) => setYsfDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-800/60 text-amber-200" />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-200">Mapping DG-ID (00–99) → Talkgroup (Port 42000):</span>
                    <button
                      type="button"
                      onClick={() => {
                        const used = new Set(ysfDgids.map((r) => r.dgid));
                        let nextDgid = 1;
                        while (used.has(nextDgid) && nextDgid < 99) nextDgid++;
                        setYsfDgids([...ysfDgids, { dgid: nextDgid, target_tg: 1025, description: "" }]);
                      }}
                      className="px-3 py-1 rounded-lg bg-amber-900/40 hover:bg-amber-800/60 border border-amber-600/50 text-amber-200 text-xs font-bold"
                    >
                      + Tambah DG-ID (00–99)
                    </button>
                  </div>
                  {ysfDgids.map((r, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-950/60 border border-slate-800 rounded-xl p-2 text-xs">
                      <div className="col-span-2">
                        <input
                          type="number"
                          min={0}
                          max={99}
                          value={r.dgid}
                          onChange={(e) => {
                            const copy = [...ysfDgids];
                            copy[idx] = { ...copy[idx], dgid: Math.max(0, Math.min(99, Number(e.target.value))) };
                            setYsfDgids(copy);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg font-mono text-center font-bold bg-[#05080f] border border-amber-800/60 text-amber-300"
                          title="DG-ID (00-99)"
                        />
                      </div>
                      <div className="col-span-4 flex items-center gap-1">
                        {r.target_tg === 990001 || r.target_tg === 0 ? (
                          <span className="flex-1 px-2 py-1.5 rounded-lg font-mono text-[11px] font-bold bg-emerald-950/80 border border-emerald-600/70 text-emerald-300 text-center">
                            Original (Native)
                          </span>
                        ) : (
                          <input
                            type="number"
                            value={r.target_tg}
                            onChange={(e) => {
                              const copy = [...ysfDgids];
                              copy[idx] = { ...copy[idx], target_tg: Number(e.target.value) };
                              setYsfDgids(copy);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-slate-700 text-white"
                            placeholder="TG"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const copy = [...ysfDgids];
                            const isNat = copy[idx].target_tg === 990001 || copy[idx].target_tg === 0;
                            copy[idx] = { ...copy[idx], target_tg: isNat ? ("" as any) : 0 };
                            setYsfDgids(copy);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold shrink-0 border transition-colors ${
                            r.target_tg === 990001 || r.target_tg === 0
                              ? "bg-slate-800 border-slate-600 text-slate-300 hover:text-white"
                              : "bg-emerald-950/70 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/70"
                          }`}
                          title="Ubah antara Original (Native tanpa DMR) atau Bridge ke DMR TG"
                        >
                          {r.target_tg === 990001 || r.target_tg === 0 ? "DMR" : "Native"}
                        </button>
                      </div>
                      <div className="col-span-5">
                        <input
                          type="text"
                          value={r.description}
                          onChange={(e) => {
                            const copy = [...ysfDgids];
                            copy[idx] = { ...copy[idx], description: e.target.value };
                            setYsfDgids(copy);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-[#05080f] border border-slate-700 text-slate-200"
                          placeholder="Label / Nama TG"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setYsfDgids(ysfDgids.filter((_, i) => i !== idx))}
                          className="px-2 py-1 rounded-lg bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 font-bold"
                          title="Hapus DG-ID"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-300">
                    <input type="checkbox" checked={ysfExtEnabled} onChange={(e) => setYsfExtEnabled(e.target.checked)} className="accent-amber-400 w-4 h-4" />
                    Hubungkan juga ke YSF Reflector Eksternal (Client Link)
                  </label>
                  {ysfExtEnabled && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-slate-400 mb-1">Host / IP YSF Reflector Luar</label>
                        <input type="text" placeholder="contoh: ysf.indonesia.id" value={ysfExtHost} onChange={(e) => setYsfExtHost(e.target.value)} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-slate-700 text-white" />
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Port UDP</label>
                        <input type="number" value={ysfExtPort} onChange={(e) => setYsfExtPort(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-slate-700 text-white" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" disabled={ysfSaving} onClick={handleSaveYsf} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold shadow">
                    {ysfSaving ? "Menyimpan..." : "Simpan Pengaturan YSF"}
                  </button>
                  {ysfMsg && <span className="text-xs font-semibold text-amber-300">{ysfMsg}</span>}
                </div>
              </div>
              )}

              {/* P25 Multi-TG Native Engine (UDP 41000 • IMBE 88-bit) */}
              {crossSubTab === "p25" && (
              <div className="pt-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-black text-sm text-sky-300 flex items-center gap-2">
                      🛡️ P25 Multi-TG Reflector & Gateway (UDP 41000 • IMBE 88-bit)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Bridge 2 arah Multi-TG P25 (LDU1/LDU2 0x65 24-bit TG) ke Talkgroup DMR/Audio-Hub.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-900 border border-sky-800/50 text-sky-300">
                      Klien P25: {mdvStatus.p25}
                    </span>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-900 border border-sky-800/50 text-xs font-bold text-sky-200">
                      <input type="checkbox" checked={p25Enabled} onChange={(e) => setP25Enabled(e.target.checked)} className="accent-sky-400 w-4 h-4" />
                      {p25Enabled ? "AKTIF" : "NONAKTIF"}
                    </label>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">Matriks Multi-TG P25 (P25 TG ↔ DMR TG)</span>
                    <button
                      type="button"
                      onClick={() => setP25Rooms([...p25Rooms, { p25_tg: 10200, target_tg: 1025, description: "" }])}
                      className="px-3 py-1.5 rounded-xl bg-sky-900/40 hover:bg-sky-800/60 border border-sky-600/50 text-sky-200 font-bold"
                    >
                      + Tambah P25 TG
                    </button>
                  </div>
                  {p25Rooms.map((r, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl bg-slate-950/60 border border-slate-800">
                      <div className="col-span-3">
                        <input
                          type="number"
                          value={r.p25_tg}
                          onChange={(e) => {
                            const next = [...p25Rooms];
                            next[idx] = { ...next[idx], p25_tg: Number(e.target.value) };
                            setP25Rooms(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-sky-800/60 text-sky-200"
                          placeholder="P25 TG"
                        />
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        {r.target_tg === 990003 || r.target_tg === 0 ? (
                          <span className="flex-1 px-2 py-1.5 rounded-lg font-mono text-[11px] font-bold bg-emerald-950/80 border border-emerald-600/70 text-emerald-300 text-center">
                            Original (Native)
                          </span>
                        ) : (
                          <input
                            type="number"
                            value={r.target_tg}
                            onChange={(e) => {
                              const next = [...p25Rooms];
                              next[idx] = { ...next[idx], target_tg: Number(e.target.value) };
                              setP25Rooms(next);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-slate-700 text-emerald-300"
                            placeholder="DMR TG"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...p25Rooms];
                            const isNat = next[idx].target_tg === 990003 || next[idx].target_tg === 0;
                            next[idx] = { ...next[idx], target_tg: isNat ? ("" as any) : 0 };
                            setP25Rooms(next);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold shrink-0 border transition-colors ${
                            r.target_tg === 990003 || r.target_tg === 0
                              ? "bg-slate-800 border-slate-600 text-slate-300 hover:text-white"
                              : "bg-emerald-950/70 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/70"
                          }`}
                          title="Ubah antara Original (Native tanpa DMR) atau Bridge ke DMR TG"
                        >
                          {r.target_tg === 990003 || r.target_tg === 0 ? "DMR" : "Native"}
                        </button>
                      </div>
                      <div className="col-span-5">
                        <input
                          type="text"
                          value={r.description}
                          onChange={(e) => {
                            const next = [...p25Rooms];
                            next[idx] = { ...next[idx], description: e.target.value };
                            setP25Rooms(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-[#05080f] border border-slate-700 text-slate-200"
                          placeholder="Nama Room / TG"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button type="button" onClick={() => setP25Rooms(p25Rooms.filter((_, i) => i !== idx))} className="px-2 py-1 rounded-lg bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 font-bold">×</button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={mdvSaving}
                    onClick={async () => {
                      setMdvSaving(true); setMdvMsg("");
                      try {
                        const res = await fetch("/api/multidv/config", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ p25_enabled: p25Enabled, p25_tg: p25Rooms[0]?.p25_tg || p25Tg, p25_tg_rooms: p25Rooms, nxdn_enabled: nxdnEnabled, nxdn_tg: nxdnRooms[0]?.nxdn_tg || nxdnTg, nxdn_tg_rooms: nxdnRooms, dstar_enabled: dstarEnabled, dstar_reflector: dstarReflector, dstar_modules: dstarModules }),
                        });
                        const d = await res.json();
                        setMdvMsg(d.message || "Tersimpan!");
                      } catch { setMdvMsg("Gagal menyimpan."); } finally { setMdvSaving(false); }
                    }}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold shadow"
                  >
                    {mdvSaving ? "Menyimpan..." : "Simpan Pengaturan P25"}
                  </button>
                  {mdvMsg && <span className="text-xs font-semibold text-sky-300">{mdvMsg}</span>}
                </div>
              </div>
              )}

              {/* NXDN Multi-TG Native Engine (UDP 41400) */}
              {crossSubTab === "nxdn" && (
              <div className="pt-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-black text-sm text-indigo-300 flex items-center gap-2">
                      📶 NXDN Multi-TG Reflector & Gateway (UDP 41400 • AMBE+2)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Bridge Multi-TG NXDN (16-bit NXDN TG) ke Talkgroup DMR/Audio-Hub.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-900 border border-indigo-800/50 text-indigo-300">
                      Klien NXDN: {mdvStatus.nxdn}
                    </span>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-900 border border-indigo-800/50 text-xs font-bold text-indigo-200">
                      <input type="checkbox" checked={nxdnEnabled} onChange={(e) => setNxdnEnabled(e.target.checked)} className="accent-indigo-400 w-4 h-4" />
                      {nxdnEnabled ? "AKTIF" : "NONAKTIF"}
                    </label>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">Matriks Multi-TG NXDN (NXDN TG ↔ DMR TG)</span>
                    <button
                      type="button"
                      onClick={() => setNxdnRooms([...nxdnRooms, { nxdn_tg: 5100, target_tg: 1025, description: "" }])}
                      className="px-3 py-1.5 rounded-xl bg-indigo-900/40 hover:bg-indigo-800/60 border border-indigo-600/50 text-indigo-200 font-bold"
                    >
                      + Tambah NXDN TG
                    </button>
                  </div>
                  {nxdnRooms.map((r, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl bg-slate-950/60 border border-slate-800">
                      <div className="col-span-3">
                        <input
                          type="number"
                          value={r.nxdn_tg}
                          onChange={(e) => {
                            const next = [...nxdnRooms];
                            next[idx] = { ...next[idx], nxdn_tg: Number(e.target.value) };
                            setNxdnRooms(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-indigo-800/60 text-indigo-200"
                          placeholder="NXDN TG"
                        />
                      </div>
                      <div className="col-span-3 flex items-center gap-1">
                        {r.target_tg === 990004 || r.target_tg === 0 ? (
                          <span className="flex-1 px-2 py-1.5 rounded-lg font-mono text-[11px] font-bold bg-emerald-950/80 border border-emerald-600/70 text-emerald-300 text-center">
                            Original (Native)
                          </span>
                        ) : (
                          <input
                            type="number"
                            value={r.target_tg}
                            onChange={(e) => {
                              const next = [...nxdnRooms];
                              next[idx] = { ...next[idx], target_tg: Number(e.target.value) };
                              setNxdnRooms(next);
                            }}
                            className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-slate-700 text-emerald-300"
                            placeholder="DMR TG"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...nxdnRooms];
                            const isNat = next[idx].target_tg === 990004 || next[idx].target_tg === 0;
                            next[idx] = { ...next[idx], target_tg: isNat ? ("" as any) : 0 };
                            setNxdnRooms(next);
                          }}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold shrink-0 border transition-colors ${
                            r.target_tg === 990004 || r.target_tg === 0
                              ? "bg-slate-800 border-slate-600 text-slate-300 hover:text-white"
                              : "bg-emerald-950/70 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/70"
                          }`}
                          title="Ubah antara Original (Native tanpa DMR) atau Bridge ke DMR TG"
                        >
                          {r.target_tg === 990004 || r.target_tg === 0 ? "DMR" : "Native"}
                        </button>
                      </div>
                      <div className="col-span-5">
                        <input
                          type="text"
                          value={r.description}
                          onChange={(e) => {
                            const next = [...nxdnRooms];
                            next[idx] = { ...next[idx], description: e.target.value };
                            setNxdnRooms(next);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-[#05080f] border border-slate-700 text-slate-200"
                          placeholder="Nama Room / TG"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button type="button" onClick={() => setNxdnRooms(nxdnRooms.filter((_, i) => i !== idx))} className="px-2 py-1 rounded-lg bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 font-bold">×</button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={mdvSaving}
                    onClick={async () => {
                      setMdvSaving(true); setMdvMsg("");
                      try {
                        const res = await fetch("/api/multidv/config", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ p25_enabled: p25Enabled, p25_tg: p25Rooms[0]?.p25_tg || p25Tg, p25_tg_rooms: p25Rooms, nxdn_enabled: nxdnEnabled, nxdn_tg: nxdnRooms[0]?.nxdn_tg || nxdnTg, nxdn_tg_rooms: nxdnRooms, dstar_enabled: dstarEnabled, dstar_reflector: dstarReflector, dstar_modules: dstarModules }),
                        });
                        const d = await res.json();
                        setMdvMsg(d.message || "Tersimpan!");
                      } catch { setMdvMsg("Gagal menyimpan."); } finally { setMdvSaving(false); }
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow"
                  >
                    {mdvSaving ? "Menyimpan..." : "Simpan Pengaturan NXDN"}
                  </button>
                  {mdvMsg && <span className="text-xs font-semibold text-indigo-300">{mdvMsg}</span>}
                </div>
              </div>
              )}

              {/* D-STAR Multi-Module Native Engine (DCS :30051 | REF :20001) */}
              {crossSubTab === "dstar" && (
              <div className="pt-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-black text-sm text-violet-300 flex items-center gap-2">
                      ⭐ D-STAR Multi-Module Reflector (DCS :30051 • REF :20001)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Pemetaan Modul D-STAR (A, B, C, D) ke Talkgroup DMR/Audio-Hub.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-900 border border-violet-800/50 text-violet-300">
                      Klien D-STAR: {mdvStatus.dstar}
                    </span>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-900 border border-violet-800/50 text-xs font-bold text-violet-200">
                      <input type="checkbox" checked={dstarEnabled} onChange={(e) => setDstarEnabled(e.target.checked)} className="accent-violet-400 w-4 h-4" />
                      {dstarEnabled ? "AKTIF" : "NONAKTIF"}
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Reflector D-STAR (misal DCS510 / XLX510)</label>
                    <input type="text" value={dstarReflector} onChange={(e) => setDstarReflector(e.target.value.toUpperCase())} className="w-full px-3 py-2 rounded-xl font-mono text-sm bg-[#05080f] border border-violet-800/60 text-violet-200" />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => {
                        const used = new Set(Object.keys(dstarModules).map((k) => k.toUpperCase()));
                        const nextMod = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((c) => !used.has(c));
                        if (nextMod) {
                          setDstarModules({ ...dstarModules, [nextMod]: 1025 });
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-violet-900/40 hover:bg-violet-800/60 border border-violet-600/50 text-violet-200 text-xs font-bold"
                    >
                      + Tambah Modul (A–Z)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                  {Object.entries(dstarModules)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([m, tgVal]) => (
                      <div key={m} className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-violet-900/50">
                        <span className="font-mono font-black text-violet-300 px-2 py-1 rounded-lg bg-violet-950/60 border border-violet-800/50">
                          {m}
                        </span>
                        {Number(tgVal) === 990005 || Number(tgVal) === 0 ? (
                          <span className="flex-1 px-2 py-1.5 rounded-lg font-mono text-[11px] font-bold bg-emerald-950/80 border border-emerald-600/70 text-emerald-300 text-center">
                            Original
                          </span>
                        ) : (
                          <input
                            type="number"
                            value={tgVal}
                            onChange={(e) => setDstarModules({ ...dstarModules, [m]: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 rounded-lg font-mono text-sm bg-[#05080f] border border-violet-800/60 text-violet-200"
                            placeholder="DMR TG"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const isNat = Number(tgVal) === 990005 || Number(tgVal) === 0;
                            setDstarModules({ ...dstarModules, [m]: isNat ? ("" as any) : 0 });
                          }}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold shrink-0 border transition-colors ${
                            Number(tgVal) === 990005 || Number(tgVal) === 0
                              ? "bg-slate-800 border-slate-600 text-slate-300 hover:text-white"
                              : "bg-emerald-950/70 border-emerald-700/70 text-emerald-300 hover:bg-emerald-900/70"
                          }`}
                          title="Ubah antara Original (Native tanpa DMR) atau Bridge ke DMR TG"
                        >
                          {Number(tgVal) === 990005 || Number(tgVal) === 0 ? "DMR" : "Native"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...dstarModules };
                            delete next[m];
                            setDstarModules(next);
                          }}
                          className="px-2 py-1 rounded-lg bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 font-bold"
                          title={`Hapus Modul ${m}`}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={mdvSaving}
                    onClick={async () => {
                      setMdvSaving(true); setMdvMsg("");
                      try {
                        const res = await fetch("/api/multidv/config", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ p25_enabled: p25Enabled, p25_tg: p25Rooms[0]?.p25_tg || p25Tg, p25_tg_rooms: p25Rooms, nxdn_enabled: nxdnEnabled, nxdn_tg: nxdnRooms[0]?.nxdn_tg || nxdnTg, nxdn_tg_rooms: nxdnRooms, dstar_enabled: dstarEnabled, dstar_reflector: dstarReflector, dstar_modules: dstarModules }),
                        });
                        const d = await res.json();
                        setMdvMsg(d.message || "Tersimpan!");
                      } catch { setMdvMsg("Gagal menyimpan."); } finally { setMdvSaving(false); }
                    }}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-bold shadow"
                  >
                    {mdvSaving ? "Menyimpan..." : "Simpan Pengaturan D-STAR"}
                  </button>
                  {mdvMsg && <span className="text-xs font-semibold text-violet-300">{mdvMsg}</span>}
                </div>
              </div>
              )}

              {/* Fixed 6-Digit Gateway DMR ID + Dynamic Talker Alias (Non-DMR) */}
              {crossSubTab === "general" && (
              <div className="mt-6 pt-5 border-t border-cyan-900/40 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-heading font-black text-sm text-cyan-300 flex items-center gap-2">
                      🆔 Fixed 6-Digit Gateway DMR ID + Dynamic Talker Alias (Non-DMR)
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      User Non-DMR (TS3/Mumble/SvxLink/M17/Zello) memakai DMR ID 6 digit tetap per TG, sementara callsign aslinya tampil di HT DMR via Talker Alias.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-800/50 text-xs font-bold text-cyan-200">
                    <input type="checkbox" checked={gwIdEnabled} onChange={(e) => setGwIdEnabled(e.target.checked)} className="accent-cyan-400 w-4 h-4" />
                    {gwIdEnabled ? "AKTIF" : "NONAKTIF"}
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300">Custom 6-Digit DMR ID per TG (TG lain otomatis 6 digit dari nomor TG):</span>
                    <button
                      type="button"
                      onClick={() => setGwIdRows([...gwIdRows, { tg: "", dmr_id: "500000" }])}
                      className="px-3 py-1 rounded-lg bg-cyan-900/40 hover:bg-cyan-800/60 border border-cyan-600/50 text-cyan-200 text-xs font-bold"
                    >
                      + Tambah TG
                    </button>
                  </div>
                  {gwIdRows.map((r, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-950/60 border border-slate-800 rounded-xl p-2 text-xs">
                      <div className="col-span-5">
                        <input
                          type="text"
                          value={r.tg}
                          onChange={(e) => {
                            const copy = [...gwIdRows];
                            copy[idx] = { ...copy[idx], tg: e.target.value };
                            setGwIdRows(copy);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-slate-700 text-white"
                          placeholder="Nomor TG (misal 1025)"
                        />
                      </div>
                      <div className="col-span-6">
                        <input
                          type="text"
                          value={r.dmr_id}
                          onChange={(e) => {
                            const copy = [...gwIdRows];
                            copy[idx] = { ...copy[idx], dmr_id: e.target.value };
                            setGwIdRows(copy);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg font-mono bg-[#05080f] border border-cyan-800/60 text-cyan-300"
                          placeholder="DMR ID 6 Digit (misal 501025)"
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setGwIdRows(gwIdRows.filter((_, i) => i !== idx))}
                          className="px-2 py-1 rounded-lg bg-rose-900/40 hover:bg-rose-800/60 text-rose-300 font-bold"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" disabled={gwIdSaving} onClick={handleSaveGwIds} className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold shadow">
                    {gwIdSaving ? "Menyimpan..." : "Simpan Fixed Gateway DMR ID"}
                  </button>
                  {gwIdMsg && <span className="text-xs font-semibold text-cyan-300">{gwIdMsg}</span>}
                </div>
              </div>
              )}
              <FreeDvAslManager />
            </div>
          )}

          {/* TAB 5: MUMBLE VOIP SERVER & MULTI-ROOM GATEWAY */}
          {activeTab === "mumble" && (
            <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/30 pb-3">
                <div>
                  <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-400" />
                    Mumble VoIP Server (Murmur) & Multi-Room Gateway ({mumbleRooms.length} Room)
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Kumpulkan semua channel & room Mumble / Mumla dalam satu tempat. Tiap room terhubung otomatis ke Talkgroup DMR masing-masing.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoadingRooms}
                    onClick={() => { fetchMumbleRooms(); fetchMumbleBots(); beepPlayer?.playTalkGrant(); }}
                    title="Sinkronisasi Ulang Room dari Server Mumble"
                    className="px-2.5 py-1.5 bg-[#05080f] hover:bg-[#131f33] text-cyan-400 border border-cyan-800/60 font-mono text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-sm"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingRooms ? "animate-spin" : ""}`} /> Sync Mumble
                  </button>
                  {!isAdminUnlocked ? (
                    <span className="text-[11px] text-amber-400 font-mono flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Gateway Terkunci
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenAddMumbleModal}
                      className="px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-mono font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-500/20"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Room Mumble
                    </button>
                  )}
                </div>
              </div>

              {/* Murmur Server Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono bg-[#05080f]/60 p-3.5 rounded-xl border border-slate-800">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Mumble Server Hostname / IP (Internal Docker)</label>
                  <input
                    type="text"
                    readOnly={!isAdminUnlocked}
                    value={mumbleHost}
                    onChange={(e) => setMumbleHost(e.target.value)}
                    className={`w-full px-3 py-2 rounded-xl text-white font-mono text-xs ${
                      isAdminUnlocked
                        ? "bg-[#0b121e] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 text-slate-400 cursor-default"
                    }`}
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">Default internal: <code>mumble-server</code>.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Port Murmur Server (TCP & UDP)</label>
                  <input
                    type="number"
                    readOnly={!isAdminUnlocked}
                    value={mumblePort}
                    onChange={(e) => setMumblePort(Number(e.target.value))}
                    className={`w-full px-3 py-2 rounded-xl text-emerald-400 font-mono text-xs font-bold ${
                      isAdminUnlocked
                        ? "bg-[#0b121e] border border-cyan-400"
                        : "bg-[#080d17] border border-slate-800 cursor-default"
                    }`}
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">Port standar client Mumble / Mumla: 64738.</p>
                </div>
              </div>

              {/* Multi-Room Gateway Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                  <span className="font-bold flex items-center gap-1.5">
                    <span>🎙️</span> Saluran Room Mumla & Bridging DMR Talkgroup:
                  </span>
                  <span className="text-[11px] text-emerald-400">
                    🟢 {mumbleRooms.filter((r) => r.isActive).length} Room Aktif
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {mumbleRooms.map((room) => (
                    <div
                      key={room.id}
                      className={`p-3.5 rounded-xl border transition-all ${
                        room.isActive
                          ? "bg-[#05080f] border-emerald-500/40 shadow-lg shadow-emerald-950/20"
                          : "bg-[#080d17]/60 border-slate-800 opacity-60"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${room.isActive ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
                          <h4 className="font-heading font-bold text-xs text-white">{room.name}</h4>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg bg-cyan-950/80 text-cyan-300 border border-cyan-800">
                            TG {room.targetTg}
                          </span>
                          {isAdminUnlocked && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEditMumbleRoom(room)}
                                title="Edit Channel Mumble & Talkgroup"
                                className="p-1 rounded-lg bg-cyan-950/60 hover:bg-cyan-900 text-cyan-400 border border-cyan-800/40"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleMumbleRoom(room.id)}
                                title={room.isActive ? "Nonaktifkan Room" : "Aktifkan Room"}
                                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                              >
                                <Power className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMumbleRoom(room)}
                                title="Hapus Room"
                                className="p-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-400 border border-rose-800/40"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] font-mono text-slate-400 mb-2">
                        {room.description}
                      </p>

                      <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between pt-1.5 border-t border-slate-800">
                        <span>Arah Audio:</span>
                        <span className="text-emerald-400 font-bold">⇄ Dua Arah (Full Duplex VoIP)</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* User Bot Router Management */}
              <div className="space-y-3 pt-3 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                  <div className="flex items-center gap-2">
                    <Bot className="w-4 h-4 text-cyan-400" />
                    <div>
                      <h4 className="font-heading font-bold text-xs text-white">
                        Pengelola User Bot Mumble (Dynamic Bot Router)
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        Bot gateway yang standby di setiap room Mumble dan meneruskan audio ke DMR.
                      </p>
                    </div>
                  </div>

                  <div>
                    {!isAdminUnlocked ? (
                      <button
                        type="button"
                        onClick={handleToggleAdminMode}
                        className="px-2.5 py-1 bg-amber-950/60 hover:bg-amber-900/60 text-amber-300 border border-amber-800/60 rounded-xl text-[10px] font-mono font-bold flex items-center gap-1"
                      >
                        <Lock className="w-3 h-3" /> Buka Kunci Admin untuk Kelola Bot
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleOpenAddBotModal}
                        className="px-3 py-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-mono font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-cyan-500/20"
                      >
                        <Plus className="w-3.5 h-3.5" /> + Buat User Bot Baru
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {mumbleBots && mumbleBots.length > 0 ? (
                    mumbleBots.map((bot, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl border border-cyan-900/40 bg-[#05080f] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Bot className="w-4 h-4 text-cyan-400" />
                            <span className="font-heading font-black text-xs text-white">{bot.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg bg-emerald-950 text-emerald-400 border border-emerald-800">
                              {bot.status || "STATIONED"}
                            </span>
                            {isAdminUnlocked && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenMoveBotModal(bot)}
                                  title="Pindahkan Bot ke Channel Lain"
                                  className="p-1 rounded-lg bg-cyan-950/60 hover:bg-cyan-900 text-cyan-400 border border-cyan-800/40 flex items-center gap-1 text-[10px] font-mono font-bold px-2"
                                >
                                  <ArrowRightLeft className="w-3 h-3" />
                                  <span>Pindah</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBot(bot.name)}
                                  title="Hapus Bot"
                                  className="p-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-400 border border-rose-800/40"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 pt-1 border-t border-slate-800/80">
                          <span className="text-slate-400">Server Mumble:</span>
                          <span className="text-emerald-300 font-bold truncate max-w-[60%]">
                            {bot.server ? bot.server : "Server Lokal (64738)"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                          <span className="text-slate-400">Ruangan Aktif:</span>
                          <span className="text-purple-300 font-bold flex items-center gap-1">
                            <Volume2 className="w-3 h-3 text-purple-400" />
                            {bot.channel}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                          <span className="text-slate-400">Target DMR:</span>
                          <span className="text-cyan-400 font-bold">
                            TG {bot.tg} (Slot {bot.slot || 2})
                          </span>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-2 p-6 text-center text-xs font-mono text-slate-500 bg-[#05080f]/50 rounded-xl border border-slate-800">
                      Belum ada user bot yang aktif. Buka kunci admin untuk menambahkan bot.
                    </div>
                  )}
                </div>
              </div>

              {/* Mumla Client Quick Connect */}
              <div className="bg-[#05080f] border border-cyan-900/60 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading font-black text-xs text-amber-400 flex items-center gap-1.5">
                    <span>📱</span> Panduan Klien HP (Mumla Android & iOS)
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        const host = window.location.hostname || "127.0.0.1";
                        navigator.clipboard.writeText(`mumble://${host}:64738`);
                        setCopiedMumla(true);
                        beepPlayer?.playTalkGrant();
                        setTimeout(() => setCopiedMumla(false), 2000);
                      }
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-mono font-bold"
                  >
                    {copiedMumla ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedMumla ? "Tersalin!" : "Salin URL Mumla"}</span>
                  </button>
                </div>
                <div className="text-[11px] font-mono text-slate-300 space-y-1">
                  <p>1. Download aplikasi <b>Mumla</b> (Android) dari Google Play / F-Droid, atau <b>Mumble</b> (iOS/PC).</p>
                  <p>2. Tambah Server: <b>Address:</b> <code>{typeof window !== "undefined" ? window.location.hostname : "IP-SERVER"}</code>, <b>Port:</b> <code>64738</code>, <b>Username:</b> Callsign atau Nama Anda.</p>
                  <p>3. Di layar HP, Anda akan melihat semua room di atas! Masuk ke room mana saja yang ingin Anda pantau dan gunakan tombol PTT di layar HP untuk bicara langsung ke HT DMR!</p>
                </div>
              </div>
            </div>
          )}

          
          {/* TAB: TEAMSPEAK 3 SERVER */}
          {activeTab === "teamspeak" && (
            <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/30 pb-3">
                <div>
                  <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-cyan-400" />
                    TeamSpeak 3 Server & Multi-Room Matrix ({ts3Rooms.length} Channel)
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Kelola room & channel TeamSpeak 3. Setiap channel terhubung ke Talkgroup DMR dan mendukung Callsign Carry-Over otomatis.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoadingTs3}
                    onClick={() => { fetchTs3Rooms(); fetchTs3Bots(); beepPlayer?.playTalkGrant(); }}
                    title="Sinkronisasi Ulang Room dari Server TS3"
                    className="px-2.5 py-1.5 bg-[#05080f] hover:bg-[#131f33] text-cyan-400 border border-cyan-800/60 font-mono text-xs rounded-xl flex items-center gap-1.5 transition-all shadow-sm"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingTs3 ? "animate-spin" : ""}`} /> Sync TS3
                  </button>
                  {!isAdminUnlocked ? (
                    <span className="text-[11px] text-amber-400 font-mono flex items-center gap-1">
                      <Lock className="w-3 h-3" /> Pengaturan Terkunci
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTs3Cid(null);
                        setTs3RoomName("");
                        setTs3RoomTg(1025);
                        setTs3RoomSlot(2);
                        setTs3RoomTopic("");
                        setShowAddTs3RoomModal(true);
                      }}
                      className="px-3 py-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-mono font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-cyan-500/20"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Channel TS3
                    </button>
                  )}
                </div>
              </div>

              {/* TS3 Server Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono bg-[#05080f]/60 p-3.5 rounded-xl border border-slate-800">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">TS3 Hostname / Server IP</label>
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== "undefined" ? window.location.hostname : ""}
                    className="w-full px-3 py-2 rounded-xl text-white font-mono text-xs bg-[#080d17] border border-slate-800 cursor-default"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">Alamat IP Server TeamSpeak 3 publik (otomatis mengikuti host VPS).</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Voice Port (UDP)</label>
                  <input
                    type="text"
                    readOnly
                    value="9987"
                    className="w-full px-3 py-2 rounded-xl text-cyan-400 font-mono text-xs font-bold bg-[#080d17] border border-slate-800 cursor-default"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">Port standar koneksi suara klien TS3.</p>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">ServerQuery Port (TCP)</label>
                  <input
                    type="text"
                    readOnly
                    value="10011"
                    className="w-full px-3 py-2 rounded-xl text-emerald-400 font-mono text-xs font-bold bg-[#080d17] border border-slate-800 cursor-default"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">Port otomatisasi Carry-Over & Telemetri.</p>
                </div>
              </div>

              {/* Channels List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                  <span className="font-bold flex items-center gap-1.5">
                    <span>🎧</span> Daftar Channel TS3 & Bridging DMR Talkgroup:
                  </span>
                  <span className="text-[11px] text-cyan-400">
                    🟢 {ts3Rooms.length} Channel Terdaftar
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ts3Rooms.map((room) => (
                    <div
                      key={room.cid || room.id}
                      className="bg-[#05080f] border border-slate-800 hover:border-cyan-500/50 rounded-xl p-3.5 space-y-2.5 transition-all"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          <h4 className="font-heading font-black text-xs text-white">
                            {room.name}
                          </h4>
                          <span className="px-1.5 py-0.5 bg-slate-800 text-[10px] text-slate-400 font-mono rounded">
                            CID {room.cid}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`ts3server://${typeof window !== "undefined" ? window.location.hostname : "127.0.0.1"}?port=9987&channel=${encodeURIComponent(room.name)}`}
                            className="px-2 py-1 rounded-lg bg-cyan-600/20 text-cyan-300 hover:bg-cyan-600/30 text-[10px] font-semibold flex items-center gap-1"
                          >
                            Join
                          </a>
                          {isAdminUnlocked && room.cid > 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTs3Cid(room.cid);
                                  setTs3RoomName(room.name);
                                  setTs3RoomTg(room.targetTg || room.tg || 510);
                                  setTs3RoomSlot(room.slot || 2);
                                  setTs3RoomTopic(room.topic || room.description || "");
                                  setShowAddTs3RoomModal(true);
                                }}
                                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-400"
                                title="Edit Channel"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTs3Room(room.cid)}
                                className="p-1 rounded bg-slate-800 hover:bg-rose-900/50 text-rose-400"
                                title="Hapus Channel"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-800/80">
                        <div>
                          Target TG: <span className="text-cyan-300 font-bold">TG {room.targetTg || room.tg}</span>
                        </div>
                        <div>
                          Timeslot: <span className="text-amber-300 font-bold">Slot {room.slot || 2}</span>
                        </div>
                      </div>

                      {room.topic && (
                        <p className="text-[10px] font-mono text-slate-400 truncate bg-[#080d17] px-2 py-1 rounded border border-slate-800/50">
                          {room.topic}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Bot Audio Bridge Section */}
              <div className="pt-4 border-t border-cyan-900/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-heading font-black text-xs text-white flex items-center gap-2">
                      <Bot className="w-4 h-4 text-purple-400" />
                      Stationed Bot Audio Bridge TeamSpeak 3 &lt;-&gt; DMR
                    </h4>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Bot Virtual Client yang disiagakan di tiap channel untuk menjembatani audio dua arah secara otomatis.
                    </p>
                  </div>
                  {isAdminUnlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTs3BotOriginalName(null);
                        setNewTs3BotName("");
                        setNewTs3BotServer("127.0.0.1:9987");
                        setNewTs3BotServerPw("");
                        setNewTs3BotChannelPw("");
                        setNewTs3BotChannel(ts3Rooms[0]?.name || "TG 1025 - BRIDISV");
                        setNewTs3BotTg(1025);
                        setNewTs3BotSlot(2);
                        setNewTs3BotSvx("auto");
                        setNewTs3BotStaticName(false);
                        fetchAvailableSvxBots();
                        setShowAddTs3BotModal(true);
                      }}
                      className="px-3 py-1.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white font-mono font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-purple-500/20"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Bot TS3
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {ts3Bots.map((b, idx) => (
                    <div
                      key={idx}
                      className="bg-[#05080f] border border-slate-800 rounded-xl p-3 flex items-center justify-between"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-purple-400" />
                          <span className="font-bold text-xs text-white font-mono">{b.name}</span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-1.5">
                          <span>{b.channel} • <span className="text-cyan-400 font-bold">TG {b.tg}</span> (Slot {b.slot})</span>
                          {b.server && !b.server.startsWith("127.0.0.1") && !b.server.startsWith("localhost") && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-950/80 text-purple-300 border border-purple-800 text-[9px] font-mono font-semibold">
                              🌐 {b.server}
                            </span>
                          )}
                          {b.svx_bot && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-800 text-[9px] font-mono flex items-center gap-1 font-semibold">
                              <Radio className="w-2.5 h-2.5 text-cyan-400" /> Paired: {b.svx_bot}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setQuickMoveBot(b);
                              setQuickMoveCustomRoom(b.channel || "");
                            }}
                            className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-cyan-950/90 text-cyan-300 border border-cyan-600 hover:bg-cyan-800 transition-all flex items-center gap-1 cursor-pointer select-none shadow-sm"
                            title="Pindah Ruangan Live (1-Klik)"
                          >
                            🚀 Pindah Room
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleTs3BotStatic(b)}
                            title={b.static_name ? "Klik untuk ubah ke Dinamis (Nama berganti saat transmit)" : "Klik untuk ubah ke Statis (Nama tetap permanen)"}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold border transition-all flex items-center gap-1 cursor-pointer select-none ${
                              b.static_name
                                ? "bg-emerald-950/90 text-emerald-300 border-emerald-600 hover:bg-emerald-800 shadow-sm"
                                : "bg-indigo-950/90 text-indigo-300 border-indigo-600 hover:bg-indigo-800 shadow-sm"
                            }`}
                          >
                            {b.static_name ? "🔒 Statis (Klik Ubah)" : "🔄 Dinamis (Klik Ubah)"}
                          </button>
                        </div>
                      </div>
                      {isAdminUnlocked && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTs3BotOriginalName(b.name || "");
                              setNewTs3BotName(b.name || "");
                              setNewTs3BotServer(b.server || "127.0.0.1:9987");
                              setNewTs3BotServerPw(b.server_password || "");
                              setNewTs3BotChannelPw(b.channel_password || "");
                              setNewTs3BotChannel(b.channel || "");
                              setNewTs3BotTg(b.tg || 1025);
                              setNewTs3BotSlot(b.slot || 2);
                              setNewTs3BotSvx(b.svx_bot || "");
                              setNewTs3BotStaticName(Boolean(b.static_name));
                              fetchAvailableSvxBots();
                              setShowAddTs3BotModal(true);
                            }}
                            className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-400"
                            title="Edit Bot"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTs3Bot(b.name)}
                            className="p-1 rounded bg-slate-800 hover:bg-rose-900/50 text-rose-400"
                            title="Hapus Bot"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5C: ZELLO CHANNELS API PTT BRIDGE */}
          {activeTab === "zello" && (
            <div className="space-y-4">
              {/* Top Overview Banner */}
              <div className="bg-[#0b121e] border border-amber-500/40 rounded-2xl p-5 shadow-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/50 flex items-center justify-center">
                      <Smartphone className="w-6 h-6 text-amber-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-heading font-black text-sm text-white">
                          Zello Channels API PTT Bridge
                        </h3>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider ${
                          zelloEnabled && zelloHasKey
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                        }`}>
                          {zelloEnabled && zelloHasKey ? "READY / ACTIVE" : "CONFIG REQUIRED"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">
                        Jalur dua arah Zello Channel API (WebSocket + Opus) ke DMR / SvxLink USRP Talkgroup
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fetchZelloConfig()}
                      className="px-3 py-1.5 bg-[#05080f] border border-amber-900/60 hover:border-amber-400 text-amber-300 text-xs font-mono font-bold rounded-xl transition-all flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveZello()}
                      disabled={isSavingZello}
                      className="px-4 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-mono font-black rounded-xl shadow-lg transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {zelloSaveSuccess ? <Check className="w-4 h-4 text-slate-950" /> : <Save className="w-4 h-4" />}
                      <span>{isSavingZello ? "Menyimpan..." : zelloSaveSuccess ? "Tersimpan!" : "Simpan Config Zello"}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Form Settings */}
              <div className="bg-[#0b121e] border border-amber-900/40 rounded-2xl p-5 space-y-4 shadow-xl">
                <div className="flex items-center justify-between pb-3 border-b border-amber-900/30">
                  <div className="flex items-center gap-2 text-xs font-mono font-bold text-slate-300">
                    <Sliders className="w-4 h-4 text-amber-400" />
                    <span>Parameter Koneksi Zello Channel API</span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <span className="text-xs font-mono text-slate-400">Status Bridge:</span>
                    <input
                      type="checkbox"
                      checked={zelloEnabled}
                      onChange={(e) => setZelloEnabled(e.target.checked)}
                      className="w-4 h-4 text-amber-500 rounded border-amber-900 bg-slate-900 focus:ring-amber-500"
                    />
                    <span className={`text-xs font-mono font-bold ${zelloEnabled ? "text-emerald-400" : "text-slate-500"}`}>
                      {zelloEnabled ? "ENABLED" : "DISABLED"}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs font-mono">
                  {/* Channel Name */}
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Nama Channel Zello</label>
                    <input
                      type="text"
                      required
                      value={zelloChannel}
                      onChange={(e) => setZelloChannel(e.target.value.trim())}
                      placeholder="e.g. NINJARADIOZL"
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-amber-300"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">Nama channel resmi di aplikasi Zello.</p>
                  </div>

                  {/* Target Talkgroup */}
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Target DMR / SvxLink Talkgroup (TG)</label>
                    <input
                      type="text"
                      required
                      value={zelloTargetTg}
                      onChange={(e) => setZelloTargetTg(e.target.value.replace(/\D/g, ""))}
                      placeholder="e.g. 1025"
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-amber-300"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">TG yang dijembatani audio-nya (misal 510, 5109, 1025).</p>
                  </div>

                  {/* Bot Callsign */}
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Gateway / Bot Callsign</label>
                    <input
                      type="text"
                      value={zelloBotCallsign}
                      onChange={(e) => setZelloBotCallsign(e.target.value)}
                      placeholder="e.g. NINJA-ZELLO"
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-amber-300 uppercase"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">Identitas yang dipancarkan ke DMR/SvxLink saat transmisi.</p>
                  </div>

                  {/* Zello Username */}
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Zello Account Username</label>
                    <input
                      type="text"
                      value={zelloUsername}
                      onChange={(e) => setZelloUsername(e.target.value.trim())}
                      placeholder="e.g. ninjaradio_gateway"
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-amber-300"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">Username akun terdaftar di aplikasi Zello (wajib agar lolos dari Error 3002).</p>
                  </div>

                  {/* Zello Password */}
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Zello Account Password</label>
                    <input
                      type="password"
                      value={zelloPassword}
                      onChange={(e) => setZelloPassword(e.target.value)}
                      placeholder="Password akun Zello (opsional jika token JWT)"
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-amber-300"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">Password akun Zello jika channel memerlukan otentikasi login.</p>
                  </div>

                  {/* Timeslot */}
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">DMR Timeslot</label>
                    <select
                      value={zelloSlot}
                      onChange={(e) => setZelloSlot(Number(e.target.value) || 2)}
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-sm bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-amber-300"
                    >
                      <option value={1}>Timeslot 1 (TS 1 - Wide Area / Roaming)</option>
                      <option value={2}>Timeslot 2 (TS 2 - Local / Repeater Default)</option>
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">Standar slot DMR (umumnya TS 2 untuk room lokal/nasional).</p>
                  </div>

                  {/* Issuer ID */}
                  <div className="sm:col-span-2">
                    <label className="block text-slate-400 mb-1 font-semibold">Zello Developer Issuer ID</label>
                    <input
                      type="text"
                      required
                      value={zelloIssuer}
                      onChange={(e) => setZelloIssuer(e.target.value.trim())}
                      placeholder="WkM6..."
                      className="w-full px-3 py-2.5 rounded-xl font-mono text-xs bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-amber-300"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">Dihasilkan dari tab 'Keys' di developers.zello.com.</p>
                  </div>

                  {/* Zello User Mappings */}
                  <div className="sm:col-span-2">
                    <label className="block text-slate-400 mb-1 font-semibold flex items-center justify-between">
                      <span>Pemetaan Akun Zello ke Callsign (User Mappings)</span>
                      <span className="text-[10px] text-cyan-400 font-normal">Format: username: CALLSIGN</span>
                    </label>
                    <textarea
                      rows={3}
                      value={zelloUserMappings}
                      onChange={(e) => setZelloUserMappings(e.target.value)}
                      placeholder={"sk8pper13: BD62CAN\nuser_zello_lain: YB0ABC"}
                      className="w-full px-3 py-2 rounded-xl font-mono text-xs bg-[#05080f] border border-amber-900/60 focus:border-amber-400 text-cyan-300 placeholder-slate-600 outline-none"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Kaitkan username Zello ke Callsign (satu baris per akun). Alternatif lainnya: Anda juga bisa cukup mengisi username Zello pada kolom <b>Catatan / Remarks</b> di menu <b>Callbook</b>.
                    </p>
                  </div>
                </div>

                {/* Private Key Status & Editor */}
                <div className="pt-3 border-t border-amber-900/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Key className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-mono font-bold text-slate-300">RSA Private Key (.key)</span>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                        zelloHasKey
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                          : "bg-rose-500/20 text-rose-400 border border-rose-500/40"
                      }`}>
                        {zelloHasKey ? "✓ TERPASANG & TERENKRIPSI" : "✗ BELUM TERPASANG"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowZelloKeyInput(!showZelloKeyInput)}
                      className="text-xs font-mono text-amber-400 hover:text-amber-300 flex items-center gap-1 underline underline-offset-4"
                    >
                      {showZelloKeyInput ? "Tutup Editor Key" : zelloHasKey ? "Ganti / Perbarui Key" : "Masukkan Key"}
                    </button>
                  </div>

                  {showZelloKeyInput && (
                    <div className="mt-3 space-y-2">
                      <p className="text-[11px] font-mono text-slate-400">
                        Paste isi file private key (.key / .pem format) yang didownload dari Zello Developer Console:
                      </p>
                      <textarea
                        rows={6}
                        value={zelloPrivateKey}
                        onChange={(e) => setZelloPrivateKey(e.target.value)}
                        placeholder="-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQ...\n-----END PRIVATE KEY-----"
                        className="w-full p-3 rounded-xl font-mono text-[11px] bg-[#05080f] border border-amber-500/60 focus:border-amber-400 text-amber-200"
                      />
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
                        <p className="text-[10px] font-mono text-amber-400/80">
                          🔒 Key disimpan secara lokal pada volume server dengan hak akses 0600 dan otomatis di-exclude dari Git repository.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleSaveZello()}
                          disabled={isSavingZello || !zelloPrivateKey.trim()}
                          className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-mono font-black rounded-xl shadow-lg transition-all flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap self-end sm:self-auto"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSavingZello ? "Menyimpan..." : zelloSaveSuccess ? "Tersimpan!" : "Simpan Key Sekarang"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Console & Event Logs */}
              <div className="bg-[#0b121e] border border-amber-900/40 rounded-2xl p-5 space-y-3 shadow-xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-amber-400" />
                    <h4 className="font-heading font-black text-xs text-white">Log Aktivitas Zello Channel WebSocket</h4>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">Auto-refresh live stream</span>
                </div>

                <div className="bg-[#05080f] border border-amber-950 rounded-xl p-3 max-h-48 overflow-y-auto font-mono text-[11px] text-slate-400 space-y-1">
                  {zelloLogs.length > 0 ? (
                    zelloLogs.map((log, idx) => (
                      <div key={idx} className="leading-relaxed">
                        <span className="text-slate-600">[{idx + 1}]</span>{" "}
                        <span className={log.includes("ERROR") ? "text-rose-400" : log.includes("CONNECTED") || log.includes("ONLINE") ? "text-emerald-400" : "text-amber-300"}>
                          {log}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-600 italic">Belum ada riwayat aktivitas Zello.</div>
                  )}
                </div>
              </div>
              <ZelloMultiBotManager />
              <PocPeersManager />
            </div>
          )}

          {/* TAB 5B: QRADIOLINK & SVXLINK SDR TRANSCEIVER GATEWAY */}
          {activeTab === "qlink" && (
            <div className="space-y-4">
              {/* Top Overview Banner */}
              <div className="bg-[#0b121e] border border-emerald-500/40 rounded-2xl p-5 shadow-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/50 flex items-center justify-center">
                      <Radio className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-heading font-black text-base text-white">
                          QRADIOLINK & SVXLINK SDR TRANSCEIVER GATEWAY
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-950 text-emerald-400 border border-emerald-800">
                          CALLBOOK TX VERIFIED
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-400 mt-0.5">
                        Integrasi 2-Arah (TX & RX) Perangkat SDR (PlutoSDR, LimeSDR, HackRF, RTL-SDR) ke Multi-TG NinjaRadio
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href="/svxlink"
                      className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-heading font-black text-xs shadow-lg hover:opacity-90 transition-all"
                    >
                      📡 Buka Matrix SvxLink (/svxlink)
                    </a>
                  </div>
                </div>

                {/* Security Policy Notice */}
                <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/40 text-xs font-mono text-amber-200 flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-amber-300 block">
                      Protokol Otorisasi &amp; Verifikasi Stasiun Terdaftar (TX Firewall):
                    </span>
                    Setiap stasiun gateway dan operator (QRadioLink, SvxLink, Mumble, maupun DVSwitch) yang melakukan transmisi (PTT) <strong>wajib menggunakan Callsign resmi yang telah terdaftar dan terverifikasi di pangkalan data Callbook (/callbook) server</strong>. Stasiun yang belum terdaftar secara otomatis dibatasi hanya pada mode Monitor (RX-Only).
                  </div>
                </div>
              </div>

              {/* 2 Connection Methods Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 font-mono text-xs">
                {/* Method 1: QRadioLink Built-in VoIP / Mumble Radio Forwarding */}
                <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <span className="font-heading font-black text-sm text-cyan-300 flex items-center gap-2">
                      <Wifi className="w-4 h-4 text-cyan-400" />
                      JALUR 1: QRADIOLINK NATIVE VOIP FORWARDING (PLUG & PLAY)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800 text-[10px] font-bold">
                      PORT 64738
                    </span>
                  </div>

                  <p className="text-slate-400 leading-relaxed">
                    Gunakan tab <strong>Network / VoIP</strong> bawaan di aplikasi <strong>QRadioLink</strong> (Linux / Raspberry Pi / Android) untuk langsung menghubungkan modulator/demodulator SDR (FM, NFM, USB, LSB, AM, FreeDV) ke Talkgroup DMR:
                  </p>

                  <div className="bg-[#05080f] border border-slate-800 rounded-xl p-3 space-y-2 text-slate-300">
                    <div className="flex justify-between">
                      <span className="text-slate-500">VoIP Server Host:</span>
                      <span className="text-white font-bold">
                        {typeof window !== "undefined" ? window.location.hostname : "127.0.0.1"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">VoIP Port:</span>
                      <span className="text-cyan-400 font-bold">64738</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Username / Callsign:</span>
                      <span className="text-emerald-400 font-bold">Callsign Terdaftar di Callbook (e.g. {serverCallsign})</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Opsi QRadioLink:</span>
                      <span className="text-amber-300 font-bold">Aktifkan &quot;VOIP Forwarding&quot; &amp; &quot;Duplex&quot;</span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-400 space-y-1 pt-1">
                    <p>• <strong>RX Udara ➔ Server:</strong> Sinyal RF yang membuka Squelch di QRadioLink otomatis dikirim ke TG room yang dipilih.</p>
                    <p>• <strong>TX Server ➔ Udara:</strong> Saat user DVSwitch / DMR bicara di TG tersebut, QRadioLink otomatis menekan PTT TX pada SDR (PlutoSDR / LimeSDR / HackRF) ke frekuensi udara.</p>
                  </div>
                </div>

                {/* Method 2: QRadioLink + SvxLink UDP Audio & PTY Bridge */}
                <div className="bg-[#0b121e] border border-emerald-900/40 rounded-2xl p-5 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <span className="font-heading font-black text-sm text-emerald-300 flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-emerald-400" />
                      JALUR 2: QRADIOLINK + SVXLINK UDP AUDIO STREAM (PORT 5300)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 text-[10px] font-bold">
                      UDP 16kHz PCM
                    </span>
                  </div>

                  <p className="text-slate-400 leading-relaxed">
                    Sesuai standar <code className="text-emerald-300">qradiolink.org/docs/svxlink.html</code>, QRadioLink dapat di-pipe via UDP 16kHz (<code className="text-cyan-300">udp:127.0.0.1:10000</code>) ke node SvxLink lokal lalu masuk ke <strong>SvxReflector NinjaRadio (Port 5300)</strong>:
                  </p>

                  <pre className="p-3 rounded-xl bg-[#05080f] border border-slate-800 text-[10px] text-emerald-300 overflow-x-auto leading-relaxed">
{`# /etc/svxlink/svxlink.conf (di PC / Raspberry Pi SDR QRadioLink)
[ReflectorLogic]
TYPE=Reflector
HOST=${typeof window !== "undefined" ? window.location.hostname : "127.0.0.1"}
PORT=5300
CALLSIGN=${serverCallsign}
AUTH_KEY="ninjaradio_svx"
DEFAULT_TG=1025
MONITOR_TGS=510,1025,5109

[Rx1]
TYPE=Local
AUDIO_DEV=udp:127.0.0.1:10000
SQL_DET=VOX

[Tx1]
TYPE=Local
AUDIO_DEV=udp:127.0.0.1:10001
PTT_TYPE=NONE`}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: HARDWARE PTT & AUDIO BEEP */}
          {activeTab === "hardware" && (
            <div className="space-y-4">
              <div className="bg-[#0b121e] border-2 border-cyan-500/50 rounded-2xl p-5 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-heading font-black text-sm text-white flex items-center gap-2">
                    <Key className="w-4 h-4 text-cyan-400" />
                    Perekam Tombol Fisik PTT (Hardware Key Learning)
                  </h4>
                  <span className="text-xs px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 font-mono">
                    [{pttKey}]
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-300">
                  Klik tombol di bawah lalu tekan tombol PTT samping di radio Android Anda:
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsListeningKey(true)}
                    className={`px-4 py-2.5 rounded-xl font-heading font-black text-xs transition-all ${
                      isListeningKey ? "bg-rose-600 text-white animate-pulse" : "bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                    }`}
                  >
                    {isListeningKey ? "👉 TEKAN TOMBOL PTT FISIK SEKARANG..." : "🎯 Rekam Tombol PTT Samping"}
                  </button>
                  <button
                    type="button"
                    onClick={() => saveCustomKey("Space")}
                    className="px-3 py-2 bg-[#05080f] hover:bg-slate-800 text-slate-300 text-xs font-mono font-semibold rounded-xl border border-cyan-900/40"
                  >
                    Reset ke Spacebar
                  </button>
                </div>
              </div>

              <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-5 space-y-3">
                <h4 className="font-heading font-black text-sm text-white flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                  Uji Nada Beep Telemetri DMR
                </h4>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => beepPlayer?.playTalkGrant()}
                    className="px-3.5 py-2 bg-[#05080f] hover:bg-slate-800 border border-cyan-900/40 text-xs font-mono font-bold text-emerald-400 rounded-xl"
                  >
                    🎵 Test Talk Grant (TX ON)
                  </button>
                  <button
                    type="button"
                    onClick={() => beepPlayer?.playRogerBeep()}
                    className="px-3.5 py-2 bg-[#05080f] hover:bg-slate-800 border border-cyan-900/40 text-xs font-mono font-bold text-cyan-300 rounded-xl"
                  >
                    🎵 Test Roger Beep (TX OFF)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Save Bar */}
          <div className="bg-[#0b121e] border border-cyan-900/40 rounded-2xl p-4 flex items-center justify-between shadow-2xl">
            <div className="text-xs font-mono text-slate-400 hidden sm:block">
              {isAdminUnlocked 
                ? "✓ Anda berada dalam Mode Admin. Klik simpan untuk menerapkan konfigurasi."
                : "🔒 Mode Publik (Read-Only). Klik tombol untuk memasukkan PIN Admin jika ingin mengubah."}
            </div>

            <button
              type="submit"
              className={`w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 font-heading font-black text-sm rounded-xl transition-all shadow-lg ${
                isAdminUnlocked
                  ? "bg-cyan-400 text-slate-950 hover:bg-cyan-300 shadow-cyan-500/25 cursor-pointer"
                  : "bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-amber-500/20 cursor-pointer"
              }`}
            >
              {isAdminUnlocked ? (
                <>
                  {savedSuccess ? <Check className="w-4 h-4 text-slate-950" /> : <Save className="w-4 h-4" />}
                  <span>{savedSuccess ? "Konfigurasi Berhasil Disimpan!" : "Simpan & Terapkan Perubahan"}</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Buka Kunci Admin (PIN) untuk Mengubah</span>
                </>
              )}
            </button>
          </div>

        </form>

      </main>
      </AdminGuard>

      {/* ADMIN PIN MODAL */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#121721] border-2 border-amber-500/70 rounded-3xl max-w-xs w-full p-5 space-y-4 shadow-2xl text-center">
            <div className="w-12 h-12 bg-amber-500/20 border border-amber-500 rounded-2xl flex items-center justify-center mx-auto text-2xl">
              🔒
            </div>
            <div>
              <h3 className="font-heading font-black text-base text-white">Menu Admin Terkunci</h3>
              <p className="text-xs text-slate-400 mt-1">
                Masukkan PIN Admin untuk mengubah parameter server:
              </p>
            </div>
            <form onSubmit={handleVerifyPin} className="space-y-3">
              <div>
                <input
                  type="password"
                  autoFocus
                  maxLength={8}
                  placeholder="PIN: 1234"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="w-full text-center text-xl tracking-widest px-3 py-2.5 bg-[#05080f] border border-slate-700 rounded-xl text-white font-mono font-bold focus:border-amber-400 outline-none"
                />
                {pinError && (
                  <p className="text-[11px] text-rose-400 mt-1 font-bold font-mono">
                    ❌ PIN Salah! Silakan coba lagi.
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold text-xs hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl font-black text-xs shadow-lg"
                >
                  Buka Kunci
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT PEER MODAL ALIGNED WITH STANDARD DMR CFG */}
      {showAddPeerModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#101622] border-2 border-purple-500/70 rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[92vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-purple-900/40 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500 flex items-center justify-center">
                  <Globe className="w-5 h-5 text-purple-400" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-sm sm:text-base text-white">
                    {editingPeerId ? "Edit Konfigurasi DMR Network / Peer" : "Tambah Koneksi DMR Network / Peer"}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    Format generik sesuai standar <code className="text-cyan-300">MMDVM.ini</code>, <code className="text-purple-300">hblink.cfg</code>, dan <code className="text-emerald-300">FreeDMR</code>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setShowAddPeerModal(false); setEditingPeerId(null); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleAddPeer} className="space-y-3.5 text-xs font-mono overflow-y-auto pr-1 flex-1">
              
              {/* 1. PROTOCOL MODE SELECTOR */}
              <div>
                <label className="block text-slate-400 mb-1 font-semibold flex items-center justify-between">
                  <span>Tipe Mode Protokol DMR</span>
                  <span className="text-[10px] text-purple-400 font-normal">Pilih jenis koneksi yang sesuai dengan server tujuan</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewPeerMode("homebrew");
                      if (newPeerPort === 62030) setNewPeerPort(62031);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      newPeerMode === "homebrew"
                        ? "bg-purple-600/30 border-purple-400 text-white shadow"
                        : "bg-[#05080f] border-slate-800 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5 text-xs text-white">
                      <span>📡 HomeBrew / MMDVM</span>
                      {newPeerMode === "homebrew" && <span className="text-[9px] bg-purple-500 text-white px-1.5 py-0.2 rounded font-black">AKTIF</span>}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Mode Client / Outbound Peer (Port standar: <strong className="text-cyan-300">62031</strong>). Untuk BrandMeister, FreeDMR, HBlink Master.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewPeerMode("openbridge");
                      if (newPeerPort === 62031) setNewPeerPort(62030);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      newPeerMode === "openbridge"
                        ? "bg-purple-600/30 border-purple-400 text-white shadow"
                        : "bg-[#05080f] border-slate-800 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5 text-xs text-white">
                      <span>🌐 OpenBridge Peering</span>
                      {newPeerMode === "openbridge" && <span className="text-[9px] bg-purple-500 text-white px-1.5 py-0.2 rounded font-black">AKTIF</span>}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Trunk antar-server DMR Master (Port standar: <strong className="text-cyan-300">62030</strong>). Interkoneksi server-to-server.
                    </div>
                  </button>
                </div>
              </div>

              {/* 2. SERVER CONNECTION DETAILS */}
              <div className="p-3 rounded-2xl bg-[#090d16] border border-slate-800/80 space-y-2.5">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Server className="w-3 h-3 text-cyan-400" />
                  Informasi Server & Jaringan
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Nama / Label Koneksi</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: FreeDMR Indonesia, BrandMeister BM-5101, dll."
                    value={newPeerName}
                    onChange={(e) => setNewPeerName(e.target.value)}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-slate-400 mb-1 font-semibold">Host / IP Master Server</label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: master.freedmr.uk atau IP address"
                      value={newPeerHost}
                      onChange={(e) => setNewPeerHost(e.target.value)}
                      className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold flex items-center justify-between">
                      <span>Port UDP</span>
                      <span className="text-[9px] text-slate-500">{newPeerMode === "homebrew" ? "62031" : "62030"}</span>
                    </label>
                    <input
                      type="number"
                      required
                      value={newPeerPort}
                      onChange={(e) => setNewPeerPort(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-emerald-400 font-bold outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 3. RADIO IDENTITY & AUTHENTICATION */}
              <div className="p-3 rounded-2xl bg-[#090d16] border border-slate-800/80 space-y-2.5">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Radio className="w-3 h-3 text-purple-400" />
                  Identitas Repeater & Autentikasi
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Radio / Repeater DMR ID</label>
                    <input
                      type="number"
                      placeholder={`Default: ${serverDmrId}`}
                      value={newPeerDmrId}
                      onChange={(e) => setNewPeerDmrId(e.target.value)}
                      className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none font-mono"
                    />
                    <span className="text-[9px] text-slate-500 mt-0.5 block">7 digit Radio ID atau 9 digit dengan SSID</span>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Callsign Repeater</label>
                    <input
                      type="text"
                      placeholder={`Default: ${serverCallsign}`}
                      value={newPeerCallsign}
                      onChange={(e) => setNewPeerCallsign(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none font-mono uppercase"
                    />
                    <span className="text-[9px] text-slate-500 mt-0.5 block">Callsign yang terdaftar di database DMR</span>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Password / Secret Passphrase</label>
                  <input
                    type="password"
                    placeholder="Password hotspot / key autentikasi master (kosongkan jika server tanpa password)"
                    value={newPeerPassword}
                    onChange={(e) => setNewPeerPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none"
                  />
                  <span className="text-[9px] text-slate-500 mt-0.5 block">Sesuai dengan hotspot password di SelfCare atau konfigurasi Master</span>
                </div>
              </div>

              {/* 4. TALKGROUPS & TIMESLOT CONFIGURATION (STANDAR MMDVM & FREEDMR) */}
              <div className="p-3 rounded-2xl bg-[#090d16] border border-slate-800/80 space-y-2.5">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sliders className="w-3 h-3 text-emerald-400" />
                    Routing Talkgroup & Timeslot (Options CFG)
                  </div>
                  <span className="text-[10px] text-emerald-400 font-mono font-normal">Sesuai MMDVM / FreeDMR</span>
                </div>

                {newPeerMode === "homebrew" ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-slate-400 mb-1 font-semibold flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 bg-cyan-950 border border-cyan-700 text-cyan-300 rounded text-[9px] font-black">TS1</span>
                          <span>Talkgroups Timeslot 1</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 1023 (atau 1023, 91)"
                          value={newPeerTs1}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewPeerTs1(val);
                            setNewPeerOptions(buildOptionsString(val, newPeerTs2));
                          }}
                          className="w-full px-3 py-2 bg-[#05080f] border border-cyan-800/80 focus:border-cyan-400 rounded-xl text-cyan-300 font-bold outline-none font-mono"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">Static TG untuk Timeslot 1</span>
                      </div>

                      <div>
                        <label className="block text-slate-400 mb-1 font-semibold flex items-center gap-1.5">
                          <span className="px-1.5 py-0.2 bg-purple-950 border border-purple-700 text-purple-300 rounded text-[9px] font-black">TS2</span>
                          <span>Talkgroups Timeslot 2</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Contoh: 1025 (atau 1025, 510)"
                          value={newPeerTs2}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewPeerTs2(val);
                            setNewPeerOptions(buildOptionsString(newPeerTs1, val));
                          }}
                          className="w-full px-3 py-2 bg-[#05080f] border border-purple-800/80 focus:border-purple-400 rounded-xl text-purple-300 font-bold outline-none font-mono"
                        />
                        <span className="text-[9px] text-slate-500 mt-0.5 block">Static TG untuk Timeslot 2</span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-400 font-semibold flex items-center gap-1.5">
                          <span>Options String Generik (MMDVM / FreeDMR)</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setNewPeerOptions(buildOptionsString(newPeerTs1, newPeerTs2))}
                          className="text-[10px] text-purple-400 hover:text-purple-300 underline"
                        >
                          ⚡ Sinkronisasi Ulang
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="Contoh: TS1_1=1023;TS2_1=1025; atau TS1;1023,TS2;1025"
                        value={newPeerOptions}
                        onChange={(e) => setNewPeerOptions(e.target.value)}
                        className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-emerald-300 font-mono text-[11px] outline-none"
                      />
                      <p className="text-[10px] text-slate-400 mt-1">
                        String <code className="text-emerald-300 font-bold">Options=</code> dikirim dalam paket handshake <code className="text-cyan-300 font-mono">RPTC</code> ke DMR Master untuk mengunci static talkgroup agar tidak tertukar antara TS1 dan TS2.
                      </p>
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Subscribed Talkgroups (OpenBridge Streams)</label>
                    <input
                      type="text"
                      placeholder="Contoh: 1023, 1025, 510, 91"
                      value={newPeerTs1}
                      onChange={(e) => {
                        setNewPeerTs1(e.target.value);
                        setNewPeerOptions(e.target.value);
                      }}
                      className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-cyan-300 font-bold outline-none font-mono"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Daftar Talkgroup yang dilewatkan melalui OpenBridge trunk (pisahkan dengan koma).
                    </p>
                  </div>
                )}
              </div>

              {/* 5. OPTIONAL REPEATER PARAMETERS */}
              <div className="p-3 rounded-2xl bg-[#090d16] border border-slate-800/80 space-y-2">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3 h-3 text-amber-400" />
                  Parameter Repeater Tambahan (Opsional)
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Color Code</label>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={newPeerColorCode}
                      onChange={(e) => setNewPeerColorCode(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 rounded-xl text-white outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Mode Timeslot</label>
                    <select
                      value={newPeerSlots}
                      onChange={(e) => setNewPeerSlots(e.target.value as any)}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 rounded-xl text-white outline-none font-mono"
                    >
                      <option value="both">Duplex (TS1 & TS2 Aktif)</option>
                      <option value="1">Simplex (TS1 Saja)</option>
                      <option value="2">Simplex (TS2 Saja)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 6. LIVE CFG STANZA PREVIEW (ACCORDION) */}
              <div className="p-3 rounded-2xl bg-[#090d16] border border-slate-800/80">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setShowCfgPreview(!showCfgPreview)}
                    className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-400 hover:text-cyan-300"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>{showCfgPreview ? "Sembunyikan Preview Format File CFG" : "📄 Lihat Preview Stanza File .CFG / .INI Generik"}</span>
                  </button>

                  {showCfgPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        const effId = newPeerDmrId || serverDmrId;
                        const effCall = newPeerCallsign || serverCallsign;
                        const effHost = newPeerHost || "example-server.dmr.net";
                        const effPort = newPeerPort || (newPeerMode === "openbridge" ? 62030 : 62031);
                        const effPass = newPeerPassword || "password";
                        const effOpts = newPeerOptions || (newPeerTs1 || newPeerTs2 ? buildOptionsString(newPeerTs1, newPeerTs2) : "TS1_1=1023;TS2_1=1025;");
                        
                        let text = "";
                        if (newPeerMode === "openbridge") {
                          text = `[OPENBRIDGE-${newPeerName ? newPeerName.replace(/\\s+/g, '_').toUpperCase() : 'TRUNK'}]\nMODE: OPENBRIDGE\nENABLED: True\nTARGET_IP: ${effHost}\nTARGET_PORT: ${effPort}\nNETWORK_ID: ${effId}\nPASSPHRASE: ${effPass}\nSTREAMS: ${newPeerTs1 || '1023, 1025'}`;
                        } else {
                          text = `[DMR Network]\nEnabled = 1\nAddress = ${effHost}\nPort = ${effPort}\nID = ${effId}\nPassword = ${effPass}\nOptions = ${effOpts}\nLocal = 62032\nDebug = 0\n\n[OUTBOUND-${newPeerName ? newPeerName.replace(/\\s+/g, '_').toUpperCase() : 'PEER'}]\nMODE: OUTBOUND\nMASTER_IP: ${effHost}\nMASTER_PORT: ${effPort}\nRADIO_ID: ${effId}\nCALLSIGN: ${effCall}\nPASSPHRASE: ${effPass}`;
                        }
                        navigator.clipboard?.writeText(text);
                        setCfgCopied(true);
                        setTimeout(() => setCfgCopied(false), 2000);
                      }}
                      className="px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 text-[10px] flex items-center gap-1 hover:bg-cyan-900"
                    >
                      {cfgCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{cfgCopied ? "Tersalin!" : "Salin CFG"}</span>
                    </button>
                  )}
                </div>

                {showCfgPreview && (
                  <div className="mt-2.5 p-2.5 rounded-xl bg-[#05080f] border border-slate-800 font-mono text-[10px] text-slate-300 overflow-x-auto">
                    {newPeerMode === "openbridge" ? (
                      <pre className="text-purple-300 leading-relaxed">
{`# Format Stanza hblink.cfg / freedmr.cfg (OpenBridge Trunk)
[OPENBRIDGE-${newPeerName ? newPeerName.replace(/\s+/g, '_').toUpperCase() : 'TRUNK'}]
MODE: OPENBRIDGE
ENABLED: True
TARGET_IP: ${newPeerHost || "example-server.dmr.net"}
TARGET_PORT: ${newPeerPort || 62030}
NETWORK_ID: ${newPeerDmrId || serverDmrId}
PASSPHRASE: ${newPeerPassword || "password"}
STREAMS: ${newPeerTs1 || "1023, 1025"}`}
                      </pre>
                    ) : (
                      <pre className="text-cyan-300 leading-relaxed">
{`# 1. Format MMDVM.ini [DMR Network]
[DMR Network]
Enabled = 1
Address = ${newPeerHost || "example-server.dmr.net"}
Port = ${newPeerPort || 62031}
ID = ${newPeerDmrId || serverDmrId}
Password = ${newPeerPassword || "password"}
Options = ${newPeerOptions || (newPeerTs1 || newPeerTs2 ? buildOptionsString(newPeerTs1, newPeerTs2) : "TS1_1=1023;TS2_1=1025;")}
Local = 62032
Debug = 0

# 2. Format hblink.cfg [OUTBOUND]
[OUTBOUND-${newPeerName ? newPeerName.replace(/\s+/g, '_').toUpperCase() : 'PEER'}]
MODE: OUTBOUND
MASTER_IP: ${newPeerHost || "example-server.dmr.net"}
MASTER_PORT: ${newPeerPort || 62031}
RADIO_ID: ${newPeerDmrId || serverDmrId}
CALLSIGN: ${newPeerCallsign || serverCallsign}
PASSPHRASE: ${newPeerPassword || "password"}`}
                      </pre>
                    )}
                  </div>
                )}
              </div>

              {/* Form Buttons */}
              <div className="flex gap-2 pt-2 border-t border-purple-900/30">
                <button
                  type="button"
                  onClick={() => { setShowAddPeerModal(false); setEditingPeerId(null); }}
                  className="flex-1 py-2.5 bg-slate-800 text-slate-300 rounded-xl font-bold text-xs hover:bg-slate-700 transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white rounded-xl font-black text-xs shadow-lg shadow-purple-500/20 transition-all"
                >
                  {editingPeerId ? "Simpan Perubahan Peer" : "Simpan & Tambah Peer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD MUMBLE ROOM MODAL */}
      {showAddMumbleModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#121721] border-2 border-emerald-500/70 rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-emerald-900/40 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500 flex items-center justify-center">
                  <Radio className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-heading font-black text-sm text-white">
                    {editingMumbleRoomId ? "Edit Channel Mumble & Talkgroup" : "Tambah Saluran / Room Mumble"}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    {editingMumbleRoomId ? "Ubah nama room atau nomor Talkgroup DMR yang di-bridge" : "Hubungkan room Mumla ke Talkgroup DMR"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setShowAddMumbleModal(false); setEditingMumbleRoomId(null); }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddMumbleRoom} className="space-y-3 text-xs font-mono">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Nama Room / Channel Mumble</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: NinjaRadio-Regional-Jabar"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-emerald-400 rounded-xl text-white outline-none"
                />
                <p className="text-[10px] text-slate-500 mt-0.5">Nama room yang akan tampil di aplikasi Mumla HP pengguna.</p>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Target Talkgroup DMR yang Di-Bridge</label>
                <input
                  type="number"
                  required
                  placeholder="Contoh: 5101"
                  value={newRoomTg}
                  onChange={(e) => setNewRoomTg(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-emerald-400 rounded-xl text-cyan-300 font-bold outline-none"
                />
                <p className="text-[10px] text-slate-500 mt-0.5">Audio dari room ini akan disiarkan ke TG DMR ini secara bolak-balik.</p>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Keterangan Singkat Room</label>
                <input
                  type="text"
                  placeholder="Contoh: Kanal Khusus Koordinasi Daerah Jawa Barat"
                  value={newRoomDesc}
                  onChange={(e) => setNewRoomDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-emerald-400 rounded-xl text-slate-300 outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowAddMumbleModal(false); setEditingMumbleRoomId(null); }}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold text-xs hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 rounded-xl font-black text-xs shadow-lg shadow-emerald-500/20"
                >
                  {editingMumbleRoomId ? "Simpan Perubahan Room" : "Simpan & Buat Room"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD MUMBLE BOT MODAL */}
      {showAddBotModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#101622] border-2 border-cyan-500/70 rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-cyan-400" />
                Buat User Bot Mumble Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBotModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddBot} className="space-y-3 text-xs font-mono">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Nama User Bot</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: NinjaBot-Regional"
                  value={newBotName}
                  onChange={(e) => setNewBotName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white outline-none"
                />
                <p className="text-[10px] text-slate-500 mt-0.5">Nama bot yang akan tampil di aplikasi Mumla / Mumble.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Server Mumble Tujuan (Opsional)</label>
                  <input
                    type="text"
                    placeholder="Kosongkan = Lokal | contoh: mumble.komunitas.id:64738"
                    value={newBotServer}
                    onChange={(e) => {
                      setNewBotServer(e.target.value);
                      if (e.target.value.trim()) setIsCustomBotChannel(true);
                    }}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-emerald-400 rounded-xl text-emerald-300 outline-none"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">Isi host:port untuk menanam bot ke server Mumble luar.</p>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Password Server (Opsional)</label>
                  <input
                    type="password"
                    placeholder="Kosongkan jika tanpa password"
                    value={newBotPassword}
                    onChange={(e) => setNewBotPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-400 font-semibold">Ruangan / Channel Standby</label>
                  <button
                    type="button"
                    onClick={() => setIsCustomBotChannel(!isCustomBotChannel)}
                    className="text-[10px] text-cyan-400 hover:text-cyan-300 font-semibold hover:underline"
                  >
                    {isCustomBotChannel ? "📋 Pilih dari Daftar" : "✏️ Ketik Manual"}
                  </button>
                </div>
                {isCustomBotChannel ? (
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Nama channel yang ada di server Mumble"
                    value={newBotChannel}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewBotChannel(val);
                      const m = val.match(/\d+/);
                      if (m) setNewBotTg(Number(m[0]));
                    }}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white outline-none"
                  />
                ) : (
                  <select
                    value={newBotChannel}
                    onChange={(e) => {
                      const sel = e.target.value;
                      if (sel === "__custom__") {
                        setIsCustomBotChannel(true);
                        return;
                      }
                      const r = mumbleRooms.find(x => x.name === sel);
                      setNewBotChannel(sel);
                      if (r) setNewBotTg(r.targetTg);
                    }}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white outline-none"
                  >
                    {mumbleRooms.map((r, i) => (
                      <option key={i} value={r.name}>
                        {r.name} (TG {r.targetTg})
                      </option>
                    ))}
                    <option value="__custom__">➕ Ketik Nama Channel Manual...</option>
                  </select>
                )}
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {isCustomBotChannel
                    ? "Ketik nama channel yang ada di server Mumble / Mumla."
                    : "Pilih channel Mumble yang aktif atau klik 'Ketik Manual' jika channel baru dibuat di Mumla."}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">DMR Talkgroup</label>
                  <input
                    type="number"
                    required
                    value={newBotTg}
                    onChange={(e) => setNewBotTg(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-cyan-300 font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Timeslot DMR</label>
                  <select
                    value={newBotSlot}
                    onChange={(e) => setNewBotSlot(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white outline-none"
                  >
                    <option value={1}>Slot 1</option>
                    <option value={2}>Slot 2</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddBotModal(false)}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold text-xs hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 rounded-xl font-black text-xs shadow-lg shadow-cyan-500/20"
                >
                  Buat Bot Sekarang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MOVE MUMBLE BOT MODAL */}
      {showMoveBotModal && selectedBotForMove && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#101622] border-2 border-purple-500/70 rounded-3xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-purple-400" />
                Pindahkan Bot: {selectedBotForMove.name}
              </h3>
              <button
                type="button"
                onClick={() => { setShowMoveBotModal(false); setSelectedBotForMove(null); }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleMoveBot} className="space-y-3 text-xs font-mono">
              <div className="p-3 bg-[#05080f] rounded-xl border border-slate-800 space-y-1">
                <span className="text-slate-500 text-[10px] block">Posisi Bot Saat Ini:</span>
                <div className="text-white font-bold flex justify-between">
                  <span>Room: {selectedBotForMove.channel}</span>
                  <span className="text-purple-400">TG {selectedBotForMove.tg}</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-400 font-semibold">Pilih Channel / Room Tujuan</label>
                  <button
                    type="button"
                    onClick={() => setIsCustomMoveChannel(!isCustomMoveChannel)}
                    className="text-[10px] text-purple-400 hover:text-purple-300 font-semibold hover:underline"
                  >
                    {isCustomMoveChannel ? "📋 Pilih dari Daftar" : "✏️ Ketik Manual"}
                  </button>
                </div>
                {isCustomMoveChannel ? (
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Nama channel tujuan di Mumble"
                    value={moveBotChannel}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMoveBotChannel(val);
                      const m = val.match(/\d+/);
                      if (m) setMoveBotTg(Number(m[0]));
                    }}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none"
                  />
                ) : (
                  <select
                    value={moveBotChannel}
                    onChange={(e) => {
                      const sel = e.target.value;
                      if (sel === "__custom__") {
                        setIsCustomMoveChannel(true);
                        return;
                      }
                      const r = mumbleRooms.find(x => x.name === sel);
                      setMoveBotChannel(sel);
                      if (r) setMoveBotTg(r.targetTg);
                    }}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none"
                  >
                    {mumbleRooms.map((r, i) => (
                      <option key={i} value={r.name}>
                        {r.name} (DMR TG {r.targetTg})
                      </option>
                    ))}
                    <option value="__custom__">➕ Ketik Nama Channel Manual...</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Mapped DMR Talkgroup</label>
                <input
                  type="number"
                  required
                  value={moveBotTg}
                  onChange={(e) => setMoveBotTg(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-emerald-400 font-bold outline-none"
                />
                <p className="text-[10px] text-slate-500 mt-0.5">Bot akan langsung berpindah di Mumble dan audio dihubungkan ke TG ini.</p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowMoveBotModal(false); setSelectedBotForMove(null); }}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold text-xs hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white rounded-xl font-black text-xs shadow-lg shadow-purple-500/20"
                >
                  Pindahkan Bot Sekarang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL GANTI PIN ADMIN */}
      {showChangePinModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#101726] border-2 border-amber-500/70 rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between border-b border-amber-900/50 pb-2">
              <div>
                <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                  <Key className="w-4 h-4 text-amber-400" />
                  Ganti PIN Keamanan Admin
                </h3>
                <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                  Ubah kode PIN untuk mengunci menu admin, izin transmit, dan konfigurasi sistem.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePinModal(false)}
                className="text-slate-500 hover:text-white font-bold"
              >
                ✕
              </button>
            </div>

            {changePinSuccess && (
              <div className="p-3 bg-emerald-950/60 border border-emerald-800 rounded-xl text-xs font-mono text-emerald-300 animate-pulse">
                {changePinSuccess}
              </div>
            )}
            {changePinError && (
              <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs font-mono text-rose-300">
                {changePinError}
              </div>
            )}

            <form onSubmit={handleChangePin} className="space-y-3 font-mono text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-bold">
                  PIN Lama / Saat Ini <span className="text-amber-400">*</span>
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  placeholder="Masukkan PIN lama (default: 1234)"
                  value={oldPinInput}
                  onChange={(e) => setOldPinInput(e.target.value)}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-amber-400 rounded-xl text-white tracking-widest outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-bold">
                  PIN Baru (Minimal 4 Karakter) <span className="text-amber-400">*</span>
                </label>
                <input
                  type="password"
                  required
                  placeholder="Masukkan PIN baru"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-amber-400 rounded-xl text-amber-300 font-bold tracking-widest outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowChangePinModal(false)}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isChangingPin}
                  className="flex-1 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-heading font-black rounded-xl shadow-lg shadow-amber-500/25 transition-all"
                >
                  {isChangingPin ? "Menyimpan..." : "Simpan PIN Baru"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ADD/EDIT TS3 ROOM MODAL */}
      {showAddTs3RoomModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#0b121e] border-2 border-cyan-500/50 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-cyan-900/30 pb-3">
              <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                <Headphones className="w-4 h-4 text-cyan-400" />
                {editingTs3Cid ? `Edit Channel TS3 (CID ${editingTs3Cid})` : "Tambah Channel TS3 Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddTs3RoomModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTs3Room} className="space-y-3 text-xs font-mono">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Nama Channel</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: TG 1025 - BRIDISV"
                  value={ts3RoomName}
                  onChange={(e) => setTs3RoomName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Target Talkgroup (TG)</label>
                  <input
                    type="number"
                    required
                    value={ts3RoomTg}
                    onChange={(e) => setTs3RoomTg(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-cyan-300 font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Timeslot DMR</label>
                  <select
                    value={ts3RoomSlot}
                    onChange={(e) => setTs3RoomSlot(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-amber-300 font-bold outline-none"
                  >
                    <option value={1}>Slot 1</option>
                    <option value={2}>Slot 2</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Topik Standby Channel</label>
                <input
                  type="text"
                  placeholder="DMR TG 1025 Slot 2"
                  value={ts3RoomTopic}
                  onChange={(e) => setTs3RoomTopic(e.target.value)}
                  className="w-full px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddTs3RoomModal(false)}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-heading font-black rounded-xl shadow-lg shadow-cyan-500/25 transition-all"
                >
                  Simpan Channel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD TS3 BOT MODAL */}
      {showAddTs3BotModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#0b121e] border-2 border-purple-500/50 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col p-4 shadow-2xl">
            {/* FIXED HEADER */}
            <div className="flex items-center justify-between border-b border-purple-900/30 pb-2.5 shrink-0">
              <h3 className="font-heading font-black text-sm text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-purple-400" />
                {editingTs3BotOriginalName ? "Edit Bot Stationed TeamSpeak 3" : "Tambah Bot Stationed TeamSpeak 3"}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddTs3BotModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* FORM CONTAINER (HEADER & FOOTER ARE PINNED, ONLY BODY SCROLLS) */}
            <form onSubmit={handleAddTs3Bot} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* SCROLLABLE FORM BODY */}
              <div className="overflow-y-auto pr-1.5 space-y-3 text-xs font-mono flex-1 min-h-0 py-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Nama Bot TS3</label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: TS3-GW-BRIDISV"
                      value={newTs3BotName}
                      onChange={(e) => setNewTs3BotName(e.target.value.toUpperCase())}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none uppercase"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold flex items-center justify-between">
                      <span>Server (Host:Port)</span>
                      <button
                        type="button"
                        onClick={() => setNewTs3BotServer("127.0.0.1:9987")}
                        className="text-[10px] text-cyan-400 hover:underline cursor-pointer"
                        title="Set ke Server Lokal"
                      >
                        [Lokal]
                      </button>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="127.0.0.1:9987 atau domain:port"
                      value={newTs3BotServer}
                      onChange={(e) => setNewTs3BotServer(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Channel Standby</label>
                  <input
                    type="text"
                    required
                    list="ts3_rooms_datalist"
                    placeholder="Contoh: 15 (Channel ID) atau Nama Channel"
                    value={newTs3BotChannel}
                    onChange={(e) => {
                      const sel = e.target.value;
                      setNewTs3BotChannel(sel);
                      const r = ts3Rooms.find((x) => x.name === sel);
                      if (r) {
                        setNewTs3BotTg(r.targetTg || r.tg || 510);
                        setNewTs3BotSlot(r.slot || 2);
                      }
                    }}
                    className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-white outline-none"
                  />
                  <datalist id="ts3_rooms_datalist">
                    {ts3Rooms.map((r, i) => (
                      <option key={i} value={r.name}>
                        TG {r.targetTg || r.tg} (Slot {r.slot || 2})
                      </option>
                    ))}
                  </datalist>
                  {ts3Rooms && ts3Rooms.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      <span className="text-[10px] text-slate-400 font-semibold">Cepat:</span>
                      {ts3Rooms.slice(0, 6).map((r, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setNewTs3BotChannel(r.name);
                            setNewTs3BotTg(r.targetTg || r.tg || 510);
                            setNewTs3BotSlot(r.slot || 2);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border transition-all cursor-pointer ${
                            newTs3BotChannel === r.name
                              ? "bg-purple-900/80 border-purple-400 text-purple-200 ring-1 ring-purple-400"
                              : "bg-slate-800 hover:bg-slate-700 text-cyan-300 border-slate-700"
                          }`}
                        >
                          📻 {r.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-slate-500 mt-1">
                    💡 Tips: Masukkan <strong>Channel ID</strong> (angka, misal: <code>15</code>) jika channel berada di dalam subchannel/folder.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Password Server (Opsional)</label>
                    <input
                      type="password"
                      placeholder="Kosongkan jika publik"
                      value={newTs3BotServerPw}
                      onChange={(e) => setNewTs3BotServerPw(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-slate-300 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Password Channel (Opsional)</label>
                    <input
                      type="password"
                      placeholder="Kosongkan jika tanpa pw"
                      value={newTs3BotChannelPw}
                      onChange={(e) => setNewTs3BotChannelPw(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-slate-300 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-cyan-400 font-bold">
                      <Radio className="w-3.5 h-3.5" /> Pasangkan ke Bot SvxLink
                    </span>
                    <span className="text-[10px] text-emerald-400 font-mono font-bold">Auto-Sync TG 2 Arah</span>
                  </label>
                  <select
                    value={newTs3BotSvx}
                    onChange={(e) => {
                      const selBot = e.target.value;
                      setNewTs3BotSvx(selBot);
                      const b = availableSvxBots.find((x) => x.name === selBot);
                      if (b) {
                        setNewTs3BotTg(b.tg || 1025);
                        setNewTs3BotSlot(b.slot || 2);
                        if (!newTs3BotName || newTs3BotName.startsWith("TS3-GW-")) {
                          setNewTs3BotName(`TS3-GW-${b.name.replace("SVX-GW-", "").replace("SVX-", "")}`);
                        }
                      }
                    }}
                    className="w-full px-3 py-1.5 bg-[#05080f] border border-cyan-800/80 focus:border-cyan-400 rounded-xl text-cyan-300 font-bold outline-none"
                  >
                    <option value="auto">✨ Otomatis Buat &amp; Pasangkan Bot SvxLink (Sinkron TG {newTs3BotTg})</option>
                    <option value="">-- Manual (Tanpa Pairing SvxLink) --</option>
                    {availableSvxBots.map((sb, i) => (
                      <option key={i} value={sb.name}>
                        📡 {sb.name} (TG {sb.tg} · Slot {sb.slot} · Reflector: {sb.channel})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Target Talkgroup (TG)</label>
                    <input
                      type="number"
                      required
                      value={newTs3BotTg}
                      onChange={(e) => setNewTs3BotTg(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-cyan-300 font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1 font-semibold">Timeslot DMR</label>
                    <select
                      value={newTs3BotSlot}
                      onChange={(e) => setNewTs3BotSlot(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-[#05080f] border border-slate-700 focus:border-purple-400 rounded-xl text-amber-300 font-bold outline-none"
                    >
                      <option value={1}>Slot 1</option>
                      <option value={2}>Slot 2</option>
                    </select>
                  </div>
                </div>

                {/* LIVE CROSS-BRIDGE VISUAL ROUTE PREVIEW */}
                <div className="p-2.5 rounded-xl bg-[#05080f] border border-cyan-900/60 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold font-mono">
                    <span className="text-cyan-400 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-cyan-400" /> JALUR CROSS-BRIDGE
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800">
                      SINKRON OTOMATIS
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono bg-slate-900/70 p-2 rounded-lg border border-slate-800">
                    <div className="text-purple-300 font-bold truncate">
                      🎧 TS3: <span className="text-white">{newTs3BotChannel || "Room"}</span>
                    </div>
                    <div className="text-cyan-400 font-black flex items-center gap-1">
                      ⇆ <span className="px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">TG {newTs3BotTg} (S{newTs3BotSlot})</span> ⇆
                    </div>
                    <div className="text-emerald-300 font-bold truncate">
                      📡 SvxLink: <span className="text-white">{newTs3BotSvx && newTs3BotSvx !== "auto" ? newTs3BotSvx : `SVX-${(newTs3BotChannel || `${newTs3BotTg}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase() || "AUTO"}`}</span>
                    </div>
                  </div>
                </div>

                <div className="p-2.5 bg-purple-950/30 border border-purple-800/40 rounded-xl space-y-1">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newTs3BotStaticName}
                      onChange={(e) => setNewTs3BotStaticName(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-700 text-purple-600 focus:ring-purple-500 bg-[#05080f] accent-purple-500"
                    />
                    <span className="font-bold text-white text-xs flex items-center gap-1.5">
                      <span>🔒 Mode Nama Statis</span>
                      <span className="text-[10px] text-purple-300 font-normal">(Anti Berubah-ubah)</span>
                    </span>
                  </label>
                  <p className="text-[10px] text-slate-400 pl-6 leading-relaxed">
                    Bot tetap memakai nama aslinya dan tidak berubah menjadi <code>[DMR] CALLSIGN</code> saat ada yang berbicara.
                  </p>
                </div>
              </div>

              {/* ALWAYS VISIBLE PINNED FOOTER (NEVER CUT OFF) */}
              <div className="flex gap-2 pt-3 border-t border-purple-900/40 shrink-0 bg-[#0b121e]">
                <button
                  type="button"
                  onClick={() => setShowAddTs3BotModal(false)}
                  className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl font-bold hover:bg-slate-700 text-xs transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-purple-600 hover:bg-purple-500 text-white font-heading font-black rounded-xl shadow-lg shadow-purple-500/25 transition-all text-xs cursor-pointer"
                >
                  {editingTs3BotOriginalName ? "Simpan Perubahan" : "Simpan Bot"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LIVE ROOM SWITCHER (1-KLIK PINDAH ROOM) */}
      {quickMoveBot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#0b121e] border border-cyan-500/50 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-500/50 flex items-center justify-center text-cyan-400 font-bold">
                  🚀
                </div>
                <div>
                  <h3 className="font-heading font-bold text-white text-base">Live Switcher: Pindah Room</h3>
                  <p className="text-[10px] text-slate-400 font-mono">
                    Bot: <span className="text-cyan-300 font-bold">{quickMoveBot.name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickMoveBot(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800 text-xs space-y-1">
              <div className="flex justify-between text-slate-400">
                <span>Server TS3:</span>
                <span className="font-mono text-purple-300 font-semibold">{quickMoveBot.server || "127.0.0.1:9987"}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Room Aktif Saat Ini:</span>
                <span className="font-mono text-emerald-400 font-bold">{quickMoveBot.channel}</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <span>
                  {quickMoveServerChannels.length > 0
                    ? `⚡ Daftar Room Server Tujuan (${quickMoveBot.server || "TS3"}) — 1-Klik Pindah:`
                    : "⚡ Pilih Ruangan Tersimpan (1-Klik Langsung Pindah):"}
                </span>
              </label>
              {quickMoveServerChannels.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {quickMoveServerChannels.map(([cid, cname]) => {
                    const isCurrent =
                      String(quickMoveBot.channel) === String(cid) ||
                      (quickMoveBot.channel || "").trim().toLowerCase() === cname.trim().toLowerCase();
                    return (
                      <button
                        key={cid}
                        type="button"
                        disabled={isMovingLive}
                        onClick={() => handleQuickMoveTs3Bot(quickMoveBot.name, String(cid))}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                          isCurrent
                            ? "bg-cyan-950/80 border-cyan-400 text-cyan-200 ring-1 ring-cyan-400"
                            : "bg-[#05080f] border-slate-800 hover:border-cyan-500/70 hover:bg-slate-850 text-slate-300"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-bold text-xs flex items-center gap-1.5 text-white truncate">
                            <span>📻</span> {cname}
                          </span>
                          {isCurrent && (
                            <span className="text-[9px] px-1 py-0.2 bg-cyan-500 text-black font-black rounded ml-1">AKTIF</span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 mt-1 font-mono">Channel ID: {cid}</span>
                      </button>
                    );
                  })}
                </div>
              ) : ts3Rooms && ts3Rooms.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                  {ts3Rooms.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      disabled={isMovingLive}
                      onClick={() => handleQuickMoveTs3Bot(quickMoveBot.name, r.name)}
                      className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
                        quickMoveBot.channel === r.name
                          ? "bg-cyan-950/80 border-cyan-400 text-cyan-200 ring-1 ring-cyan-400"
                          : "bg-[#05080f] border-slate-800 hover:border-cyan-500/70 hover:bg-slate-850 text-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-bold text-xs flex items-center gap-1.5 text-white truncate">
                          <span>📻</span> {r.name}
                        </span>
                        {quickMoveBot.channel === r.name && (
                          <span className="text-[9px] px-1 py-0.2 bg-cyan-500 text-black font-black rounded ml-1">AKTIF</span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1">TG {r.targetTg || r.tg} (Slot {r.slot || 2})</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 italic">Belum ada daftar ruangan tersimpan. Ketik nama ruangan manual di bawah.</p>
              )}
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <label className="text-xs font-semibold text-slate-300">
                ✏️ Atau Ketik Nama / Channel ID Manual:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Contoh: INDONESIA, 24, atau Nama/Subchannel"
                  value={quickMoveCustomRoom}
                  onChange={(e) => setQuickMoveCustomRoom(e.target.value)}
                  className="flex-1 px-3 py-2 bg-[#05080f] border border-slate-700 focus:border-cyan-400 rounded-xl text-white font-mono text-xs outline-none"
                />
                <button
                  type="button"
                  disabled={isMovingLive || !quickMoveCustomRoom.trim()}
                  onClick={() => handleQuickMoveTs3Bot(quickMoveBot.name, quickMoveCustomRoom.trim())}
                  className="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black font-bold text-xs rounded-xl transition-all shadow-md shadow-cyan-500/20 cursor-pointer"
                >
                  {isMovingLive ? "Pindah..." : "Pindah"}
                </button>
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Bot akan langsung melompat ke channel yang dipilih secara instan tanpa perlu restart daemon.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
