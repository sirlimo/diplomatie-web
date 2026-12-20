// Chat vocal de proximité en pair-à-pair (WebRTC), signalisation via Socket.IO.
// Chaque diplomate n'envoie sa voix qu'aux diplomates du même espace et à portée ; le volume baisse avec la distance.
import { VOICE_RANGE, type Avatar, type Power } from '@diplo/shared';
import { socket } from './api';
import { local } from './localDiplomat';

const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };

interface Peer {
  pc: RTCPeerConnection;
  sender: RTCRtpSender | null;
  audio: HTMLAudioElement;
  sending: boolean;
}

class Voice {
  private peers = new Map<string, Peer>();
  private stream: MediaStream | null = null;
  private track: MediaStreamTrack | null = null;
  private analyser: AnalyserNode | null = null;
  private avatars: Avatar[] = [];
  /** tous les diplomates connectés, même ceux qu'on ne voit pas */
  private roster: { sid: string; power: Power; speaking?: boolean }[] = [];
  /** conférence de presse : les puissances qui ont la parole, entendues de tous */
  private press: Power[] | null = null;
  private lvl = 0;
  private mySid = '';
  private speaking = false;
  enabled = false;
  /** Sourdine : on n'entend plus personne. */
  deafened = false;
  micId = localStorage.getItem('voice.mic') ?? '';
  outId = localStorage.getItem('voice.out') ?? '';
  listeners = new Set<() => void>();

  constructor() {
    socket.on('rtc:signal', (m: { from: string; data: { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit } }) => this.onSignal(m.from, m.data));
    socket.on('rtc:bye', (m: { sid: string }) => this.drop(m.sid));
    setInterval(() => this.tick(), 250);
  }

  private emit() { this.listeners.forEach((f) => f()); }

  async enable() {
    if (this.enabled) return;
    await this.openMic();
    this.enabled = true;
    for (const p of this.peers.values()) p.sending = false; // forcer la réévaluation
    this.tick();
    this.emit();
  }

  private async openMic() {
    const constraints: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    if (this.micId) constraints.deviceId = { exact: this.micId };
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: constraints });
    } catch (e) {
      if (!this.micId) throw e;
      // le micro choisi a disparu : on reprend celui par défaut
      this.micId = '';
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    }
    this.track = this.stream.getAudioTracks()[0];
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(this.stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    src.connect(this.analyser);
  }

  /** Liste des micros et des sorties audio (les noms n'apparaissent qu'après l'autorisation du micro). */
  async devices(): Promise<{ inputs: MediaDeviceInfo[]; outputs: MediaDeviceInfo[] }> {
    const all = await navigator.mediaDevices.enumerateDevices();
    return { inputs: all.filter((d) => d.kind === 'audioinput'), outputs: all.filter((d) => d.kind === 'audiooutput') };
  }

  /** Change de micro, à chaud si le micro est ouvert. */
  async setMic(id: string) {
    this.micId = id;
    localStorage.setItem('voice.mic', id);
    if (!this.enabled) { this.emit(); return; }
    this.track?.stop();
    await this.openMic();
    for (const p of this.peers.values()) if (p.sending && p.sender) await p.sender.replaceTrack(this.track).catch(() => {});
    this.emit();
  }

  /** Change de sortie audio (casque, haut-parleurs…) quand le navigateur le permet. */
  async setOutput(id: string) {
    this.outId = id;
    localStorage.setItem('voice.out', id);
    for (const p of this.peers.values()) await this.applySink(p.audio);
    this.emit();
  }

  get canChooseOutput() { return typeof (HTMLMediaElement.prototype as { setSinkId?: unknown }).setSinkId === 'function'; }

  private async applySink(audio: HTMLAudioElement) {
    const a = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (a.setSinkId) await a.setSinkId(this.outId).catch(() => {});
  }

  setDeafened(on: boolean) {
    this.deafened = on;
    for (const p of this.peers.values()) p.audio.muted = on;
    this.emit();
  }

  disable() {
    this.enabled = false;
    this.track?.stop();
    this.stream = null; this.track = null; this.analyser = null;
    for (const p of this.peers.values()) { p.sender?.replaceTrack(null); p.sending = false; }
    socket.emit('voice:state', { mic: false, speaking: false });
    this.emit();
  }

  /** Appelé à chaque mise à jour de présence. */
  update(avatars: Avatar[], mySid: string, roster?: { sid: string; power: Power }[]) {
    this.avatars = avatars;
    this.mySid = mySid;
    if (roster) this.roster = roster;
  }

  /** Donne la parole à ces puissances, devant tout le monde (null : retour à la voix de proximité). */
  setPress(powers: Power[] | null) {
    this.press = powers && powers.length ? powers : null;
    this.tick();
  }

  /** Niveau de son propre micro (0..1), pour animer la bouche de son personnage. */
  level(): number {
    if (!this.analyser || !this.enabled) return 0;
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let s = 0; for (const x of buf) s += x * x;
    const lv = Math.min(1, Math.max(0, (Math.sqrt(s / buf.length) - 0.012) * 9));
    this.lvl = lv > this.lvl ? lv : this.lvl * 0.85;
    return this.lvl;
  }

  private me() { return this.avatars.find((a) => a.sid === this.mySid); }

  private audible(a: Avatar | { sid: string; power: Power }): number {
    const me = this.me();
    if (this.press && me && (this.press.includes(a.power) || this.press.includes(me.power))) return this.press.includes(a.power) ? 1 : 0.0001;
    if (!('space' in a)) return 0;
    if (!me || a.space !== me.space) return 0;
    if (me.place !== 'map') return 1;
    const d = Math.hypot(a.x - local.x, a.z - local.z);
    if (d > VOICE_RANGE) return 0;
    return d < VOICE_RANGE * 0.4 ? 1 : 1 - (d - VOICE_RANGE * 0.4) / (VOICE_RANGE * 0.6);
  }

  private tick() {
    const me = this.me();
    if (!me) return;
    // niveau du micro -> indicateur « parle »
    if (this.analyser && this.enabled) {
      const buf = new Uint8Array(this.analyser.fftSize);
      this.analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      const speaking = Math.sqrt(sum / buf.length) > 0.04;
      if (speaking !== this.speaking || Math.random() < 0.05) {
        this.speaking = speaking;
        socket.emit('voice:state', { mic: true, speaking });
      }
    }
    // les diplomates qu'on voit, plus ceux qu'on ne voit pas (dans un palais, un espace fermé) : seulement pour la presse
    const seen = new Set(this.avatars.map((a) => a.sid));
    const others: (Avatar | { sid: string; power: Power })[] = [
      ...this.avatars.filter((a) => a.sid !== this.mySid),
      ...this.roster.filter((r) => r.sid !== this.mySid && !seen.has(r.sid)),
    ];
    for (const a of others) {
      const vol = this.audible(a);
      const wantConnection = vol > 0 || (this.peers.has(a.sid) && this.audibleWide(a));
      if (wantConnection && !this.peers.has(a.sid) && this.mySid < a.sid) this.call(a.sid);
      const p = this.peers.get(a.sid);
      if (!p) continue;
      p.audio.volume = Math.max(0, Math.min(1, vol > 0.001 ? vol : 0));
      // en conférence de presse, celui qui a la parole est entendu de tous
      const shouldSend = this.enabled && (vol > 0.001 || (!!this.press && !!me && this.press.includes(me.power)));
      if (shouldSend !== p.sending && p.sender) {
        p.sending = shouldSend;
        p.sender.replaceTrack(shouldSend ? this.track : null).catch(() => {});
      }
    }
    for (const sid of this.peers.keys()) if (!others.some((a) => a.sid === sid)) this.drop(sid);
  }

  /** Garder la connexion un peu au-delà de la portée pour éviter de la recréer sans arrêt. */
  private audibleWide(a: Avatar | { sid: string; power: Power }) {
    const me = this.me();
    if (this.press) return true;
    if (!me || !('space' in a) || a.space !== me.space) return false;
    return me.place !== 'map' || Math.hypot(a.x - local.x, a.z - local.z) < VOICE_RANGE * 2;
  }

  private makePeer(sid: string): Peer {
    const pc = new RTCPeerConnection(ICE);
    const audio = new Audio();
    audio.autoplay = true;
    audio.muted = this.deafened;
    if (this.outId) void this.applySink(audio);
    pc.ontrack = (e) => { audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); audio.play().catch(() => {}); };
    pc.onicecandidate = (e) => { if (e.candidate) socket.emit('rtc:signal', { to: sid, data: { ice: e.candidate.toJSON() } }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.drop(sid); };
    const peer: Peer = { pc, sender: null, audio, sending: false };
    this.peers.set(sid, peer);
    return peer;
  }

  private async call(sid: string) {
    const p = this.makePeer(sid);
    const tr = p.pc.addTransceiver('audio', { direction: 'sendrecv', streams: [new MediaStream()] });
    p.sender = tr.sender;
    const offer = await p.pc.createOffer();
    await p.pc.setLocalDescription(offer);
    socket.emit('rtc:signal', { to: sid, data: { sdp: offer } });
  }

  private async onSignal(from: string, data: { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit }) {
    let p = this.peers.get(from);
    if (data.sdp?.type === 'offer') {
      if (p) this.drop(from);
      p = this.makePeer(from);
      await p.pc.setRemoteDescription(data.sdp);
      const tr = p.pc.getTransceivers()[0];
      if (tr) { tr.direction = 'sendrecv'; p.sender = tr.sender; }
      const answer = await p.pc.createAnswer();
      await p.pc.setLocalDescription(answer);
      socket.emit('rtc:signal', { to: from, data: { sdp: answer } });
    } else if (data.sdp?.type === 'answer' && p) {
      await p.pc.setRemoteDescription(data.sdp);
    } else if (data.ice && p) {
      await p.pc.addIceCandidate(data.ice).catch(() => {});
    }
  }

  private drop(sid: string) {
    const p = this.peers.get(sid);
    if (!p) return;
    p.pc.close();
    p.audio.srcObject = null;
    this.peers.delete(sid);
  }

  /** Diplomates qu'on entend en ce moment. */
  nearby(): Avatar[] {
    return this.avatars.filter((a) => a.sid !== this.mySid && this.audible(a) > 0.001);
  }
}

export const voice = new Voice();
