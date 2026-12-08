/**
 * NinjaRadio Real-Time RF Cable Gateway AudioWorkletProcessor
 * Runs off-main-thread for zero UI jitter 24/7:
 *  - DC-offset removal + voice bandpass (300 Hz - 3300 Hz)
 *  - True AC RMS dBFS metering + Dual-Threshold Schmitt Trigger Squelch (Attack / Release / Debounce / Hangover)
 *  - Anti-Ping-Pong RX Lockout (blanks HT/Rig speaker->mic squelch tail bounce!)
 *  - Anti-aliased decimation to 8kHz Int16 60ms Superframes (480 samples = 960 bytes = 3x20ms DMR Superframe)
 */
class NinjaGatewayProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.attackDb = -34.0;
    this.releaseDb = -40.0;
    this.hangoverMs = 480;
    this.inputGain = 1.3;
    this.armed = false;
    this.forceCosActive = false; // Hardware COS override from WebSerial CTS/DCD
    this.useHardwareCosOnly = false;
    this.lockoutUntilFrame = 0;

    // Filter state (1st-order DC blocker + 2nd-order HPF 300Hz + 2nd-order LPF 3300Hz)
    this.dcPrevX = 0;
    this.dcPrevY = 0;
    this.hp = this._makeBiquad("highpass", 300.0, 0.7071, sampleRate);
    this.lp = this._makeBiquad("lowpass", 3300.0, 0.7071, sampleRate);

    // Resampler & 60ms Superframe accumulator (480 samples @ 8kHz)
    this.ratio = sampleRate / 8000.0;
    this.accSum = 0;
    this.accCount = 0;
    this.nextOutPos = this.ratio;
    this.inCursor = 0;
    this.pcmBuf = new Int16Array(480);
    this.pcmIdx = 0;

    // Squelch state machine
    this.isSquelchOpen = false;
    this.attackConsecutive = 0;
    this.hangRemainingSamples = 0;
    this.totalSamplesProcessed = 0;
    this.meterCounter = 0;
    this.rmsAccum = 0;
    this.rmsSamples = 0;

    this.port.onmessage = (ev) => {
      const d = ev.data || {};
      if (typeof d.attackDb === "number") this.attackDb = d.attackDb;
      if (typeof d.releaseDb === "number") this.releaseDb = d.releaseDb;
      if (typeof d.hangoverMs === "number") this.hangoverMs = d.hangoverMs;
      if (typeof d.inputGain === "number") this.inputGain = d.inputGain;
      if (typeof d.armed === "boolean") {
        if (!d.armed && this.isSquelchOpen) {
          this.isSquelchOpen = false;
          this.pcmIdx = 0;
          this.port.postMessage({ type: "squelch", open: false });
        }
        this.armed = d.armed;
      }
      if (typeof d.forceCosActive === "boolean") this.forceCosActive = d.forceCosActive;
      if (typeof d.useHardwareCosOnly === "boolean") this.useHardwareCosOnly = d.useHardwareCosOnly;
      if (typeof d.lockoutMs === "number" && d.lockoutMs > 0) {
        const lockSamples = Math.floor((d.lockoutMs / 1000.0) * sampleRate);
        this.lockoutUntilFrame = Math.max(
          this.lockoutUntilFrame,
          this.totalSamplesProcessed + lockSamples
        );
        if (this.isSquelchOpen) {
          this.isSquelchOpen = false;
          this.pcmIdx = 0;
          this.attackConsecutive = 0;
          this.port.postMessage({ type: "squelch", open: false });
        }
      }
    };
  }

  _makeBiquad(type, freq, q, fs) {
    const w0 = (2 * Math.PI * freq) / fs;
    const cosw0 = Math.cos(w0);
    const sinw0 = Math.sin(w0);
    const alpha = sinw0 / (2 * q);
    let b0, b1, b2;
    if (type === "highpass") {
      b0 = (1 + cosw0) / 2;
      b1 = -(1 + cosw0);
      b2 = (1 + cosw0) / 2;
    } else {
      b0 = (1 - cosw0) / 2;
      b1 = 1 - cosw0;
      b2 = (1 - cosw0) / 2;
    }
    const a0 = 1 + alpha;
    const a1 = -2 * cosw0;
    const a2 = 1 - alpha;
    return {
      b0: b0 / a0,
      b1: b1 / a0,
      b2: b2 / a0,
      a1: a1 / a0,
      a2: a2 / a0,
      x1: 0,
      x2: 0,
      y1: 0,
      y2: 0,
    };
  }

  _runBiquad(f, x) {
    const y = f.b0 * x + f.b1 * f.x1 + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
    f.x2 = f.x1;
    f.x1 = x;
    f.y2 = f.y1;
    f.y1 = y;
    return y;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const chan = input[0];
    const n = chan.length;

    const inLockout = this.totalSamplesProcessed < this.lockoutUntilFrame;
    this.totalSamplesProcessed += n;

    let blockSumSq = 0;
    const filtered = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      // 1. DC Offset Blocker
      const raw = chan[i];
      const dcOut = raw - this.dcPrevX + 0.995 * this.dcPrevY;
      this.dcPrevX = raw;
      this.dcPrevY = dcOut;

      // 2. Voice Bandpass (300 - 3300 Hz)
      const hpOut = this._runBiquad(this.hp, dcOut);
      const bpOut = this._runBiquad(this.lp, hpOut);
      filtered[i] = bpOut;
      blockSumSq += bpOut * bpOut;
    }

    this.rmsAccum += blockSumSq;
    this.rmsSamples += n;
    this.meterCounter += n;

    // Evaluate level & squelch every ~20ms (sampleRate * 0.02)
    const evalWindow = Math.max(128, Math.floor(sampleRate * 0.02));
    if (this.rmsSamples >= evalWindow) {
      const acRms = Math.sqrt(this.rmsAccum / this.rmsSamples);
      const db = acRms > 1e-6 ? Math.max(-100, 20 * Math.log10(acRms)) : -100;
      this.rmsAccum = 0;
      this.rmsSamples = 0;

      // Emit meter update ~15x/sec so UI stays ultra light
      if (this.meterCounter >= Math.floor(sampleRate * 0.065)) {
        this.meterCounter = 0;
        this.port.postMessage({ type: "meter", db, lockedOut: inLockout });
      }

      if (this.armed && !inLockout) {
        const signalHot = this.useHardwareCosOnly
          ? this.forceCosActive
          : this.forceCosActive || db >= this.attackDb;
        const signalHold = this.useHardwareCosOnly
          ? this.forceCosActive
          : this.forceCosActive || db >= this.releaseDb;

        if (!this.isSquelchOpen) {
          if (signalHot) {
            this.attackConsecutive += 1;
            // 3 consecutive 20ms windows (~60ms) clean voice energy before keying TX
            const needed = this.forceCosActive ? 1 : 3;
            if (this.attackConsecutive >= needed) {
              this.isSquelchOpen = true;
              this.hangRemainingSamples = Math.floor((this.hangoverMs / 1000.0) * sampleRate);
              this.pcmIdx = 0;
              this.port.postMessage({ type: "squelch", open: true, db });
            }
          } else {
            this.attackConsecutive = 0;
          }
        } else {
          if (signalHold) {
            this.hangRemainingSamples = Math.floor((this.hangoverMs / 1000.0) * sampleRate);
          }
        }
      } else {
        this.attackConsecutive = 0;
      }
    }

    if (this.isSquelchOpen && this.armed && !inLockout) {
      // Hangover countdown
      this.hangRemainingSamples -= n;

      // Anti-aliased boxcar/averaging decimation to 8000 Hz -> 480-sample (60ms) superframe
      const gain = this.inputGain;
      for (let i = 0; i < n; i++) {
        this.accSum += filtered[i];
        this.accCount += 1;
        this.inCursor += 1;

        if (this.inCursor >= this.nextOutPos) {
          const avg = this.accCount > 0 ? this.accSum / this.accCount : filtered[i];
          this.accSum = 0;
          this.accCount = 0;
          this.nextOutPos += this.ratio;
          if (this.inCursor > 480000) {
            this.nextOutPos -= this.inCursor;
            this.inCursor = 0;
          }

          // Soft limiter @ 24000 Int16 ceiling for clean AMBE+2 encoding
          let s = avg * gain * 32767.0;
          if (s > 20000.0) {
            s = 20000.0 + 6000.0 * Math.tanh((s - 20000.0) / 8000.0);
          } else if (s < -20000.0) {
            s = -20000.0 - 6000.0 * Math.tanh((-s - 20000.0) / 8000.0);
          }
          this.pcmBuf[this.pcmIdx++] = Math.max(-32767, Math.min(32767, Math.round(s)));

          if (this.pcmIdx >= 480) {
            const outCopy = new Int16Array(this.pcmBuf);
            this.port.postMessage({ type: "pcm60", pcm16: outCopy }, [outCopy.buffer]);
            this.pcmIdx = 0;
          }
        }
      }

      if (this.hangRemainingSamples <= 0) {
        if (this.pcmIdx >= 160) {
          const validFrames = Math.floor(this.pcmIdx / 160) * 160;
          const tail = new Int16Array(this.pcmBuf.subarray(0, validFrames));
          this.port.postMessage({ type: "pcm60", pcm16: tail }, [tail.buffer]);
        }
        this.pcmIdx = 0;
        this.isSquelchOpen = false;
        this.attackConsecutive = 0;
        this.port.postMessage({ type: "squelch", open: false });
      }
    }

    return true;
  }
}

registerProcessor("ninja-gateway-processor", NinjaGatewayProcessor);
