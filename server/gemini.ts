import { AI_ALLOWED } from './host.ts';
/** Minimal Gemini REST client. The key stays on the server. Tries each model in order. */
const BASE = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';
const MODELS = (process.env.GEMINI_MODELS || 'gemini-3.5-flash-lite,gemini-3.1-flash-lite').split(',').map((m) => m.trim()).filter(Boolean);
/** Models whose quota is used up, with the time they can be tried again. */
const restUntil = new Map<string, number>();
/** One attempt, and all attempts together, in ms. After that the page gives its local answer. */
const ATTEMPT = 10000, TOTAL = 20000;
export const aiReady = () => AI_ALLOWED && !!process.env.GEMINI_API_KEY;

export class AiError extends Error {
  readonly code: 'quota' | 'key' | 'network' | 'blocked';
  constructor(code: AiError['code']) { super(code); this.code = code; }
}

export async function generate(body: object): Promise<string> {
  let code: AiError['code'] = 'quota';
  const end = Date.now() + TOTAL;
  // Two rounds: a slow or overloaded model often answers on the second try.
  for (const model of [...MODELS, ...MODELS]) {
    if ((restUntil.get(model) ?? 0) > Date.now()) continue;
    const left = end - Date.now();
    if (left < 1000) break;
    try {
      const r = await fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(Math.min(ATTEMPT, left)),
      });
      if (!r.ok) {
        const text = await r.text();
        console.error(`gemini ${model}: HTTP ${r.status}`);
        if (r.status === 401 || r.status === 403 || (r.status === 400 && /API[_ ]KEY/i.test(text))) throw new AiError('key');
        if (r.status === 429) {
          const wait = Number(/"retryDelay":\s*"(\d+)/.exec(text)?.[1] ?? 30);
          restUntil.set(model, Date.now() + wait * 1000);
          code = 'quota';
        } else code = 'network';
        continue;
      }
      const j: any = await r.json();
      const out = (j.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('').trim();
      if (out) return out;
      code = 'blocked';
    } catch (e) {
      if (e instanceof AiError) throw e;
      console.error(`gemini ${model}: ${(e as Error).name}`);
      code = 'network';
    }
  }
  throw new AiError(code);
}

const VOICE_MODELS = (process.env.GEMINI_VOICE_MODELS || 'gemini-3.8-flash-lite-tts,gemini-3.1-flash-tts-preview').split(',').map((m) => m.trim()).filter(Boolean);
export const VOICE = 'Kore';
/** Reads a text aloud. Returns a WAV file. */
export async function speech(text: string, lang: 'ar' | 'fr', models = VOICE_MODELS, wait = 9000): Promise<ArrayBuffer> {
  for (const model of models) {
    if ((restUntil.get(model) ?? 0) > Date.now()) continue;
    try {
      const r = await fetch(`${BASE}/models/${model}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! }, signal: AbortSignal.timeout(wait),
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${lang === 'ar' ? 'اقرأ النص الآتي بالعربية الفصحى بصوت هادئ وودود وواضح، بسرعة عادية' : 'Lis ce texte en français, avec une voix calme, chaleureuse et claire, à vitesse normale'}:\n${text}` }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } },
        }),
      });
      if (!r.ok) { console.error(`gemini ${model}: HTTP ${r.status}`); if (r.status === 429) restUntil.set(model, Date.now() + 60000); continue; }
      const d = ((await r.json()) as any).candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData)?.inlineData;
      if (!d) continue;
      const raw = Buffer.from(d.data, 'base64');
      if (raw.toString('latin1', 0, 4) === 'RIFF') return new Uint8Array(raw).buffer;
      const rate = Number(/rate=(\d+)/.exec(d.mimeType)?.[1] ?? 24000), h = Buffer.alloc(44);
      h.write('RIFF', 0); h.writeUInt32LE(36 + raw.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(raw.length, 40);
      return new Uint8Array(Buffer.concat([h, raw])).buffer;
    } catch (e) { console.error(`gemini ${model}: ${(e as Error).name}`); }
  }
  throw new AiError('quota');
}
