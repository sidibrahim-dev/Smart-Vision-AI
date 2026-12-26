import type { Lang } from '../lib/knowledge';
import { written, type LineId } from './lines';

/** Plays the recorded guide. If a recording cannot be played, the device's own voice reads the line. */
export class Speaker {
  muted = false;
  /** One element for all lines: phones only let a page play sound through an element first used during a tap. */
  private readonly audio = new Audio();
  private finish: () => void = () => {};

  /** Call during a tap. */
  unlock() { this.audio.src = '/voice/silence.mp3'; void this.audio.play().catch(() => {}); if ('speechSynthesis' in window) speechSynthesis.getVoices(); }
  say(id: LineId, lang: Lang) { return this.play(`/voice/${lang}/${id}.mp3`, written(id, lang), lang); }
  private voice(lang: Lang) { return 'speechSynthesis' in window ? speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang)) : undefined; }
  /** What the AI wrote: spoken by the device's voice, which answers at once; without one, by the server's voice. */
  async sayText(text: string, lang: Lang) {
    let url = '';
    if (!this.muted && !this.voice(lang)) try {
      const r = await fetch('/api/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang }) });
      if (r.ok) url = URL.createObjectURL(await r.blob());
    } catch { /* the device's voice is used */ }
    await this.play(url, text, lang);
    if (url) URL.revokeObjectURL(url);
  }
  stop() { this.audio.pause(); if ('speechSynthesis' in window) speechSynthesis.cancel(); this.finish(); }

  private play(src: string, text: string, lang: Lang): Promise<void> {
    this.stop();
    const reading = 1200 + text.length * 55;
    return new Promise((done) => {
      let timer = 0;
      const end = () => { clearTimeout(timer); this.audio.onended = this.audio.onerror = this.audio.onloadedmetadata = null; if (this.finish === end) this.finish = () => {}; done(); };
      this.finish = end;
      timer = window.setTimeout(end, reading * 3); // never wait forever for a sound
      const device = () => {
        const v = this.voice(lang);
        if (!v) { clearTimeout(timer); timer = window.setTimeout(end, reading); return; } // time to read the caption
        const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 0.95; u.onend = u.onerror = end;
        speechSynthesis.speak(u);
      };
      if (this.muted) { clearTimeout(timer); timer = window.setTimeout(end, reading); return; }
      if (!src) return device();
      let failed = false;
      const fail = () => { if (!failed && this.finish === end) { failed = true; device(); } };
      this.audio.onended = end; this.audio.onerror = fail;
      this.audio.src = src;
      this.audio.play().catch(fail);
    });
  }
}
