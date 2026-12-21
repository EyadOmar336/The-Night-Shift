// Real browser microphone amplitude monitor + peer-to-peer WebRTC proximity voice chat.
// Feeds RMS audio levels (including small sounds/whispers) into the monster hearing AI
// and attenuates teammate voice volume smoothly by world distance.

export interface MicCallbacks {
  onLevel: (active: boolean, level: number) => void;
  onSignal: (targetId: string, signal: unknown) => void;
  onError: (reason: 'denied' | 'unavailable') => void;
}

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  gain: GainNode | null;
  source: MediaStreamAudioSourceNode | null;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class MicrophoneManager {
  private callbacks: MicCallbacks;
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timeData: Float32Array<ArrayBuffer> | null = null;
  private sampleTimer = 0;
  private lastSentAt = 0;
  private active = false;
  private smoothLevel = 0;
  private peers = new Map<string, PeerEntry>();
  private disposed = false;

  constructor(callbacks: MicCallbacks) {
    this.callbacks = callbacks;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getLevel(): number {
    return this.smoothLevel;
  }

  public async toggle(): Promise<boolean> {
    if (this.active) {
      this.stopCapture();
      return false;
    }
    return this.startCapture();
  }

  public async startCapture(): Promise<boolean> {
    if (this.disposed) return false;
    if (this.active && this.stream) return true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onError('unavailable');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
        video: false,
      });

      if (this.disposed) {
        stream.getTracks().forEach((tr) => tr.stop());
        return false;
      }

      this.stream = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.audioCtx && AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      if (this.audioCtx) {
        const src = this.audioCtx.createMediaStreamSource(stream);
        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.45;
        src.connect(analyser);
        this.analyser = analyser;
        this.timeData = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      }

      // Attach live microphone track to any existing WebRTC peer connections
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        for (const entry of this.peers.values()) {
          const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'audio');
          if (sender) {
            void sender.replaceTrack(audioTrack);
          } else {
            entry.pc.addTrack(audioTrack, stream);
          }
        }
      }

      this.active = true;
      this.smoothLevel = 0;
      this.callbacks.onLevel(true, 0);
      this.startSampling();
      return true;
    } catch {
      this.callbacks.onError('denied');
      this.active = false;
      this.smoothLevel = 0;
      this.callbacks.onLevel(false, 0);
      return false;
    }
  }

  public stopCapture(): void {
    this.active = false;
    this.smoothLevel = 0;
    if (this.sampleTimer) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = 0;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((tr) => tr.stop());
      this.stream = null;
    }
    this.analyser = null;
    this.timeData = null;
    // Detach outgoing audio tracks cleanly
    for (const entry of this.peers.values()) {
      const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'audio');
      if (sender) {
        void sender.replaceTrack(null);
      }
    }
    this.callbacks.onLevel(false, 0);
  }

  private startSampling(): void {
    if (this.sampleTimer) clearInterval(this.sampleTimer);
    this.sampleTimer = window.setInterval(() => {
      if (!this.active || !this.analyser || !this.timeData) return;
      this.analyser.getFloatTimeDomainData(this.timeData);
      let sumSq = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const s = this.timeData[i];
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / this.timeData.length);
      // Scale delicately so whispers (~0.008–0.025 raw RMS) map cleanly above 0.04 threshold
      const scaled = Math.min(1, Math.max(0, (rms - 0.004) * 5.2));
      this.smoothLevel = this.smoothLevel * 0.45 + scaled * 0.55;
      const now = performance.now();
      if (now - this.lastSentAt >= 120) {
        this.lastSentAt = now;
        this.callbacks.onLevel(true, Number(this.smoothLevel.toFixed(3)));
      }
    }, 60);
  }

  // Ensures WebRTC peer connections exist for connected teammates and updates proximity gain
  public syncTeammates(
    localId: string,
    players: Array<{ id: string; connected: boolean; x: number; z: number }>,
    localX: number,
    localZ: number,
  ): void {
    if (this.disposed) return;
    const validIds = new Set<string>();
    for (const p of players) {
      if (p.id === localId || !p.connected) continue;
      validIds.add(p.id);
      if (!this.peers.has(p.id) && localId < p.id && typeof RTCPeerConnection !== 'undefined') {
        void this.createOfferForPeer(p.id);
      }
      const entry = this.peers.get(p.id);
      if (entry) {
        const dist = Math.hypot(p.x - localX, p.z - localZ);
        // Full clarity within 3m, smooth linear-ish falloff to 0 at 18m proximity range
        const volume = dist <= 3 ? 1 : Math.max(0, 1 - (dist - 3) / 15);
        if (entry.gain && this.audioCtx) {
          entry.gain.gain.setTargetAtTime(volume, this.audioCtx.currentTime, 0.08);
        } else {
          entry.audioEl.volume = volume;
        }
      }
    }

    for (const [peerId, entry] of this.peers.entries()) {
      if (!validIds.has(peerId)) {
        this.closePeer(entry);
        this.peers.delete(peerId);
      }
    }
  }

  private getOrCreatePeer(peerId: string): PeerEntry {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const audioEl = new Audio();
    audioEl.autoplay = true;
    const entry: PeerEntry = { pc, audioEl, gain: null, source: null };

    if (this.stream) {
      const track = this.stream.getAudioTracks()[0];
      if (track) pc.addTrack(track, this.stream);
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.callbacks.onSignal(peerId, { candidate: ev.candidate });
      }
    };

    pc.ontrack = (ev) => {
      const remoteStream = ev.streams[0];
      if (!remoteStream) return;
      audioEl.srcObject = remoteStream;
      void audioEl.play().catch(() => {});
      if (this.audioCtx) {
        try {
          if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
          const source = this.audioCtx.createMediaStreamSource(remoteStream);
          const gain = this.audioCtx.createGain();
          gain.gain.value = 0.8;
          source.connect(gain).connect(this.audioCtx.destination);
          audioEl.muted = true; // routed via Web Audio GainNode for smooth attenuation
          entry.source = source;
          entry.gain = gain;
        } catch {
          audioEl.muted = false;
        }
      }
    };

    this.peers.set(peerId, entry);
    return entry;
  }

  private async createOfferForPeer(peerId: string): Promise<void> {
    try {
      const entry = this.getOrCreatePeer(peerId);
      const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
      await entry.pc.setLocalDescription(offer);
      this.callbacks.onSignal(peerId, { sdp: entry.pc.localDescription });
    } catch {
      // ignore transient negotiation errors
    }
  }

  public async handleSignal(fromId: string, rawSignal: unknown): Promise<void> {
    if (this.disposed || typeof RTCPeerConnection === 'undefined') return;
    const signal = rawSignal as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    if (!signal) return;
    const entry = this.getOrCreatePeer(fromId);
    try {
      if (signal.sdp) {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === 'offer') {
          const answer = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(answer);
          this.callbacks.onSignal(fromId, { sdp: entry.pc.localDescription });
        }
      } else if (signal.candidate) {
        await entry.pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch {
      // ignore out-of-order ICE candidates
    }
  }

  private closePeer(entry: PeerEntry): void {
    try {
      entry.source?.disconnect();
      entry.gain?.disconnect();
      entry.pc.close();
      entry.audioEl.srcObject = null;
    } catch {
      // ignore cleanup errors
    }
  }

  public clearPeers(): void {
    for (const entry of this.peers.values()) {
      this.closePeer(entry);
    }
    this.peers.clear();
  }

  public dispose(): void {
    this.disposed = true;
    this.stopCapture();
    this.clearPeers();
    try {
      void this.audioCtx?.close();
    } catch {
      // ignore
    }
    this.audioCtx = null;
  }
}
