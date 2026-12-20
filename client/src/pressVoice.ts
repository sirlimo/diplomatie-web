// Voix des bots pendant la conférence de presse : la synthèse vocale du navigateur, en français,
// une voix un peu différente par puissance. Chaque écran la joue pour lui : tout le monde l'entend.
import type { Power } from '@diplo/shared';

const PITCH: Record<Power, number> = { AUS: 0.8, ENG: 1.15, FRA: 1.0, GER: 0.7, ITA: 1.3, RUS: 0.6, TUR: 0.9 };
const RATE: Record<Power, number> = { AUS: 1.0, ENG: 1.05, FRA: 1.08, GER: 0.95, ITA: 1.15, RUS: 0.9, TUR: 1.0 };

class PressVoice {
  /** puissances dont la phrase est en train d'être dite */
  speaking = new Set<Power>();
  /** puissances qui n'ont pas encore fini leur phrase (en attente ou en train de la dire) */
  private queued = new Set<Power>();
  private sayAt = 0;
  /** (au plus 15 s : certains navigateurs oublient de signaler la fin d'une phrase) */
  busy(p: Power) { return (this.queued.has(p) || this.speaking.has(p)) && Date.now() - this.sayAt < 15000; }
  on = localStorage.getItem('press.tts') !== '0';
  private voices: SpeechSynthesisVoice[] = [];
  constructor() {
    const load = () => { this.voices = window.speechSynthesis?.getVoices().filter((v) => v.lang.toLowerCase().startsWith('fr')) ?? []; };
    load();
    window.speechSynthesis?.addEventListener?.('voiceschanged', load);
  }
  get available() { return typeof window !== 'undefined' && 'speechSynthesis' in window; }
  setOn(on: boolean) { this.on = on; localStorage.setItem('press.tts', on ? '1' : '0'); if (!on) this.stop(); }
  /** Dit les phrases l'une après l'autre ; sans synthèse vocale, la bouche bouge quand même le temps de la phrase. */
  say(lines: { power: Power; text: string }[]) {
    this.stop();
    this.sayAt = Date.now();
    for (const { power, text } of lines) {
      if (!this.on || !this.available) {
        this.speaking.add(power);
        setTimeout(() => this.speaking.delete(power), Math.min(4000, 400 + text.length * 60));
        continue;
      }
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'fr-FR';
      const v = this.voices[Object.keys(PITCH).indexOf(power) % Math.max(1, this.voices.length)];
      if (v) u.voice = v;
      u.pitch = PITCH[power]; u.rate = RATE[power];
      this.queued.add(power);
      u.onstart = () => this.speaking.add(power);
      u.onend = u.onerror = () => { this.speaking.delete(power); this.queued.delete(power); };
      window.speechSynthesis.speak(u);
    }
  }
  stop() {
    this.speaking.clear();
    this.queued.clear();
    if (this.available) window.speechSynthesis.cancel();
  }
}

export const pressVoice = new PressVoice();
