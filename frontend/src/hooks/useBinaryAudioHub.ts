"use client";

import { useEffect, useRef, useState, useCallback } from "react";

const MAGIC_RX_AUDIO = 0xa1;
const MAGIC_TX_AUDIO = 0xa2;
const MAGIC_UNKEY = 0xa3;
const MAGIC_HEARTBEAT = 0xa4;

const FLAG_HAS_CALLSIGN = 0x01;
const FLAG_GATEWAY_MODE = 0x02;

export interface BinaryAudioRxFrame {
  tg: number;
  srcId: number;
  slot: number;
  callsign: string;
  pcm16: Int16Array;
}

export interface BinaryAudioHubOptions {
  tg: number;
  slot: 1 | 2;
  callsign: string;
  dmrId: number;
  mode?: "radio" | "gateway";
  enabled?: boolean;
  onRxAudio?: (frame: BinaryAudioRxFrame) => void;
  onRxUnkey?: (tg: number, srcId: number) => void;
  onTxRejected?: (reason: string, tg: number) => void;
}

export function useBinaryAudioHub(opts: BinaryAudioHubOptions) {
  const {
    tg,
    slot,
    callsign,
    dmrId,
    mode = "radio",
    enabled = true,
    onRxAudio,
    onRxUnkey,
    onTxRejected,
  } = opts;

  const [isHubConnected, setIsHubConnected] = useState(false);
  const [activeHubTalker, setActiveHubTalker] = useState<{
    tg: number;
    srcId: number;
    slot: number;
    callsign: string;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const seqRef = useRef<number>(0);
  const lastCallsignBySrcRef = useRef<Map<number, string>>(new Map());
  const talkerWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onRxAudioRef = useRef(onRxAudio);
  onRxAudioRef.current = onRxAudio;
  const onRxUnkeyRef = useRef(onRxUnkey);
  onRxUnkeyRef.current = onRxUnkey;
  const onTxRejectedRef = useRef(onTxRejected);
  onTxRejectedRef.current = onTxRejected;

  const paramsRef = useRef({ tg, slot, callsign, dmrId, mode });
  paramsRef.current = { tg, slot, callsign, dmrId, mode };

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const host = process.env.NEXT_PUBLIC_WS_HOST || window.location.host;
      const p = paramsRef.current;
      const qs = new URLSearchParams({
        tg: String(p.tg || 1025),
        slot: String(p.slot || 2),
        callsign: p.callsign || "SWL-MONITOR",
        dmr_id: String(p.dmrId || 0),
        mode: p.mode,
      });

      try {
        const ws = new WebSocket(`${protocol}//${host}/ws/audio?${qs.toString()}`);
        ws.binaryType = "arraybuffer";
        wsRef.current = ws;

        ws.onopen = () => {
          if (disposed) return;
          setIsHubConnected(true);
          const cur = paramsRef.current;
          try {
            ws.send(
              JSON.stringify({
                op: "sub",
                tg: cur.tg,
                slot: cur.slot,
                callsign: cur.callsign,
                dmr_id: cur.dmrId,
                mode: cur.mode,
              })
            );
          } catch {}

          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ op: "ping" }));
              } catch {}
            }
          }, 18000);
        };

        ws.onmessage = (ev) => {
          if (typeof ev.data === "string") {
            try {
              const msg = JSON.parse(ev.data);
              if (msg.type === "TX_REJECTED") {
                onTxRejectedRef.current?.(
                  msg.reason || "Akses TX ditolak oleh TX Firewall.",
                  Number(msg.tg || paramsRef.current.tg)
                );
              } else if (msg.op === "ready" && msg.active_talker) {
                const at = msg.active_talker;
                setActiveHubTalker({
                  tg: Number(at.tg),
                  srcId: Number(at.src_id),
                  slot: Number(at.slot || 2),
                  callsign: String(at.callsign || `ID-${at.src_id}`),
                });
              }
            } catch {}
            return;
          }

          if (ev.data instanceof ArrayBuffer) {
            const buf = ev.data;
            if (buf.byteLength < 16) return;
            const dv = new DataView(buf);
            const magic = dv.getUint8(0);
            const flags = dv.getUint8(1);
            const frameSlot = dv.getUint8(2) || 2;
            const frameTg = dv.getUint32(4, false);
            const srcId = dv.getUint32(8, false);
            const pcmLen = dv.getUint16(12, false);

            if (magic === MAGIC_RX_AUDIO) {
              let offset = 16;
              let callStr = lastCallsignBySrcRef.current.get(srcId) || `ID-${srcId}`;
              if ((flags & FLAG_HAS_CALLSIGN) !== 0 && buf.byteLength >= 40) {
                const callBytes = new Uint8Array(buf, 16, 24);
                let end = 0;
                while (end < 24 && callBytes[end] !== 0) end++;
                if (end > 0) {
                  callStr = new TextDecoder("ascii").decode(callBytes.subarray(0, end)).trim() || callStr;
                  lastCallsignBySrcRef.current.set(srcId, callStr);
                }
                offset = 40;
              }
              if (buf.byteLength < offset + pcmLen || pcmLen < 2) return;

              const sampleCount = Math.floor(pcmLen / 2);
              const pcmBytes = buf.slice(offset, offset + sampleCount * 2);
              const pcm16 = new Int16Array(pcmBytes);

              setActiveHubTalker((prev) => {
                if (prev && prev.srcId === srcId && prev.tg === frameTg && prev.callsign === callStr) {
                  return prev;
                }
                return { tg: frameTg, srcId, slot: frameSlot, callsign: callStr };
              });

              if (talkerWatchdogRef.current) clearTimeout(talkerWatchdogRef.current);
              talkerWatchdogRef.current = setTimeout(() => {
                setActiveHubTalker(null);
              }, 1200);

              onRxAudioRef.current?.({
                tg: frameTg,
                srcId,
                slot: frameSlot,
                callsign: callStr,
                pcm16,
              });
            } else if (magic === MAGIC_UNKEY) {
              if (talkerWatchdogRef.current) {
                clearTimeout(talkerWatchdogRef.current);
                talkerWatchdogRef.current = null;
              }
              setActiveHubTalker(null);
              onRxUnkeyRef.current?.(frameTg, srcId);
            }
          }
        };

        ws.onclose = () => {
          setIsHubConnected(false);
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!disposed) {
            retryTimer = setTimeout(connect, 2000);
          }
        };

        ws.onerror = () => {
          try {
            ws.close();
          } catch {}
        };
      } catch {
        if (!disposed) {
          retryTimer = setTimeout(connect, 2500);
        }
      }
    };

    connect();

    return () => {
      disposed = true;
      if (pingTimer) clearInterval(pingTimer);
      if (retryTimer) clearTimeout(retryTimer);
      if (talkerWatchdogRef.current) clearTimeout(talkerWatchdogRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
    };
  }, [enabled]);

  // Dynamically re-subscribe when TG, Slot, Callsign, DMR ID, or Mode changes without reconnecting TCP/TLS!
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(
          JSON.stringify({
            op: "sub",
            tg,
            slot,
            callsign,
            dmr_id: dmrId,
            mode,
          })
        );
      } catch {}
    }
  }, [tg, slot, callsign, dmrId, mode]);

  const sendBinaryTxPcm = useCallback(
    (
      pcm16: Int16Array,
      overrideTg?: number,
      overrideSlot?: number,
      overrideCallsign?: string,
      overrideDmrId?: number,
      includeCallsignHeader: boolean = false
    ): boolean => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;

      const cur = paramsRef.current;
      const targetTg = overrideTg ?? cur.tg;
      const targetSlot = overrideSlot ?? cur.slot;
      const targetCall = overrideCallsign ?? cur.callsign;
      const targetId = overrideDmrId ?? cur.dmrId;

      const seq = (seqRef.current = (seqRef.current + 1) & 0xff);
      const sendCall = includeCallsignHeader || seq % 25 === 1;
      const extraCall = sendCall ? 24 : 0;
      const pcmByteLen = pcm16.byteLength;

      const frame = new ArrayBuffer(16 + extraCall + pcmByteLen);
      const dv = new DataView(frame);
      let flags = cur.mode === "gateway" ? FLAG_GATEWAY_MODE : 0;
      if (sendCall) flags |= FLAG_HAS_CALLSIGN;

      dv.setUint8(0, MAGIC_TX_AUDIO);
      dv.setUint8(1, flags);
      dv.setUint8(2, targetSlot);
      dv.setUint8(3, seq);
      dv.setUint32(4, targetTg, false);
      dv.setUint32(8, targetId, false);
      dv.setUint16(12, pcmByteLen, false);
      dv.setUint16(14, 0, false);

      let offset = 16;
      if (sendCall) {
        const callOut = new Uint8Array(frame, 16, 24);
        for (let i = 0; i < Math.min(23, targetCall.length); i++) {
          callOut[i] = targetCall.charCodeAt(i) & 0x7f;
        }
        offset = 40;
      }

      new Uint8Array(frame, offset, pcmByteLen).set(
        new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcmByteLen)
      );
      ws.send(frame);
      return true;
    },
    []
  );

  const sendBinaryHeartbeat = useCallback(
    (overrideTg?: number, overrideSlot?: number, overrideDmrId?: number): boolean => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      const cur = paramsRef.current;
      const frame = new ArrayBuffer(16);
      const dv = new DataView(frame);
      dv.setUint8(0, MAGIC_HEARTBEAT);
      dv.setUint8(1, cur.mode === "gateway" ? FLAG_GATEWAY_MODE : 0);
      dv.setUint8(2, overrideSlot ?? cur.slot);
      dv.setUint8(3, (seqRef.current = (seqRef.current + 1) & 0xff));
      dv.setUint32(4, overrideTg ?? cur.tg, false);
      dv.setUint32(8, overrideDmrId ?? cur.dmrId, false);
      dv.setUint16(12, 0, false);
      dv.setUint16(14, 0, false);
      ws.send(frame);
      return true;
    },
    []
  );

  const sendBinaryUnkey = useCallback(
    (overrideTg?: number, overrideSlot?: number, overrideDmrId?: number): boolean => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      const cur = paramsRef.current;
      const frame = new ArrayBuffer(16);
      const dv = new DataView(frame);
      dv.setUint8(0, MAGIC_UNKEY);
      dv.setUint8(1, cur.mode === "gateway" ? FLAG_GATEWAY_MODE : 0);
      dv.setUint8(2, overrideSlot ?? cur.slot);
      dv.setUint8(3, (seqRef.current = (seqRef.current + 1) & 0xff));
      dv.setUint32(4, overrideTg ?? cur.tg, false);
      dv.setUint32(8, overrideDmrId ?? cur.dmrId, false);
      dv.setUint16(12, 0, false);
      dv.setUint16(14, 0, false);
      ws.send(frame);
      return true;
    },
    []
  );

  return {
    isHubConnected,
    activeHubTalker,
    sendBinaryTxPcm,
    sendBinaryHeartbeat,
    sendBinaryUnkey,
  };
}
