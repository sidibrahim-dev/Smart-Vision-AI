import { useEffect, useRef, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { useI18n } from '../i18n';
import { useAi } from '../App';
import { countValues, loadImage, readLocal, readWithAi } from '../lib/ocr';
import { FIELDS, emptyRx, validate, type EyeKey, type Field, type Rx } from '../lib/rx';

/** Photo upload + editable table. The user's corrections are the only values used afterwards. */
export function RxInput({ value, onChange, title }: { value: Rx; onChange: (r: Rx) => void; title?: string }) {
  const { t } = useI18n(), x = t.rx, ai = useAi();
  const [busy, setBusy] = useState<'' | 'local' | 'ai'>(''), [useIt, setUse] = useState(false), [unsure, setUnsure] = useState<string[]>([]);
  const [msg, setMsg] = useState<string[]>([]), [raw, setRaw] = useState(''), [src, setSrc] = useState('');
  const url = useRef('');
  useEffect(() => () => URL.revokeObjectURL(url.current), []);

  async function read(file: File) {
    URL.revokeObjectURL(url.current); setSrc(''); setRaw(''); setUnsure([]); setMsg([]);
    let img: ImageBitmap;
    try { img = await loadImage(file); } catch { return setMsg([x.badImage]); }
    setSrc((url.current = URL.createObjectURL(file)));
    onChange(emptyRx());
    const notes: string[] = [];
    try {
      if (useIt && ai) {
        setBusy('ai');
        try {
          const p = await readWithAi(img);
          if (p === 'notRx') return setMsg([x.notRx]);
          onChange(p.rx); setUnsure(p.unsure);
          return setMsg(countValues(p) ? [x.found, ...(p.unsure.length ? [x.unsure] : [])] : [x.none]);
        } catch { notes.push(x.aiFail); }
      }
      setBusy('local');
      const p = await readLocal(img);
      setRaw(p.text); onChange(p.rx); setUnsure(p.unsure);
      setMsg([...notes, ...(countValues(p) ? [x.found, ...(p.unsure.length ? [x.unsure] : []), ...(p.hasNear ? [x.near] : [])] : [x.none])]);
    } catch (e) { if (import.meta.env.DEV) console.error(e); setMsg([x.none]); } finally { setBusy(''); img.close(); }
  }
  return (
    <section aria-label={title}>
      {title && <h2 className="mb-4">{title}</h2>}
      <label className={`relative flex items-center gap-4 rounded-xl border border-dashed border-navy/30 bg-mist p-4 transition-colors hover:border-navy focus-within:border-navy ${busy ? 'opacity-60' : 'cursor-pointer'}`}>
        {src ? <img src={src} alt="" className="size-20 object-cover rounded-md" /> : <ImageUp className="size-8 m-3 text-gold-ink shrink-0" strokeWidth={1.5} aria-hidden />}
        <span><span className="block font-medium text-navy">{src ? x.change : x.upload}</span><span className="text-sm text-muted">{x.tip}</span></span>
        <input type="file" accept="image/*" disabled={!!busy} className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f); }} />
      </label>
      {ai && <label className="mt-3 flex items-start gap-3 text-sm cursor-pointer"><input type="checkbox" className="mt-1.5 size-4 accent-navy" checked={useIt} onChange={(e) => setUse(e.target.checked)} /><span>{x.useAi}</span></label>}
      <p className={`mt-2 text-sm ${useIt && ai ? 'text-gold-ink' : 'text-muted'}`}>{useIt && ai ? x.aiConsent : x.local}</p>
      <div role="status" className="mt-3">{busy ? <p className="font-medium">{busy === 'ai' ? x.readingAi : x.reading}</p> : msg.map((m) => <p key={m} className="font-medium text-navy">{m}</p>)}</div>
      {raw && !busy && <details className="mt-2 text-sm text-muted"><summary className="cursor-pointer min-h-8">{x.raw}</summary><pre dir="ltr" className="mt-2 rounded-lg bg-mist p-3 whitespace-pre-wrap text-start">{raw}</pre></details>}
      <p className="mt-6 text-sm text-muted">{x.manual}</p>
      <table className="mt-2 w-full table-fixed border-separate border-spacing-x-1.5 border-spacing-y-1" dir="ltr">
        <thead><tr><th className="w-10 sm:w-14"><span className="sr-only">{x.eye}</span></th>{FIELDS.map((f) => <th key={f} className="font-normal text-xs text-muted pb-1"><span className="block text-sm font-semibold text-navy">{x.names[f]}</span>{x.sub[f]}</th>)}</tr></thead>
        <tbody>{(['od', 'os'] as const).map((k) => <EyeRow key={k} k={k} value={value} unsure={unsure} set={(f, v) => { onChange({ ...value, [k]: { ...value[k], [f]: v } }); setUnsure((u) => u.filter((y) => y !== `${k}.${f}`)); }} />)}</tbody>
      </table>
      <Issues value={value} />
    </section>
  );
}

function EyeRow({ k, value, unsure, set }: { k: EyeKey; value: Rx; unsure: string[]; set: (f: Field, v: number | null) => void }) {
  const { t } = useI18n(), bad = validate(value[k]);
  return <tr><th scope="row" className="text-sm font-semibold text-navy" title={k === 'od' ? t.common.right : t.common.left}>{k.toUpperCase()}</th>{FIELDS.map((f) => <td key={f}><Cell label={`${t.rx.names[f]} ${k === 'od' ? t.common.right : t.common.left}`} name={`${k}.${f}`} v={value[k][f]} f={f} set={(v) => set(f, v)} cls={bad[f] ? 'border-red-600! bg-red-50!' : unsure.includes(`${k}.${f}`) ? 'border-gold! bg-gold/15!' : ''} invalid={!!bad[f]} /></td>)}</tr>;
}

const show = (f: Field, v: number | null) => (v === null ? '' : f === 'axis' ? String(v) : (v > 0 ? '+' : '') + v.toFixed(2));
/** Free text while typing; accepts a decimal comma. */
function Cell({ v, f, set, label, name, cls, invalid }: { v: number | null; f: Field; set: (v: number | null) => void; label: string; name: string; cls: string; invalid: boolean }) {
  const [text, setText] = useState(show(f, v)), [edit, setEdit] = useState(false);
  useEffect(() => { if (!edit) setText(show(f, v)); }, [v, f, edit]);
  const parse = (s: string) => { const c = s.trim().replace(',', '.').replace(/[−–]/g, '-'); return /^[+-]?\d+(\.\d*)?$/.test(c) ? Number(c) : null; };
  return <input className={`field ${cls}`} name={name} aria-label={label} aria-invalid={invalid} autoComplete="off" value={text} placeholder="—" onFocus={() => setEdit(true)} onBlur={() => { setEdit(false); setText(show(f, v)); }} onChange={(e) => { setText(e.target.value); set(parse(e.target.value)); }} />;
}

function Issues({ value }: { value: Rx }) {
  const { t } = useI18n();
  const list = (['od', 'os'] as const).flatMap((k) => Object.entries(validate(value[k])).map(([f, i]) => ({ id: k + f, text: `${k.toUpperCase()} ${t.rx.names[f as Field]}`, msg: t.rx.issues[i] })));
  return list.length ? <ul className="mt-3 text-sm text-red-700" role="alert">{list.map((l) => <li key={l.id}><bdi dir="ltr" className="font-medium">{l.text}</bdi>: {l.msg}</li>)}</ul> : null;
}
export const hasIssues = (r: Rx) => (['od', 'os'] as const).some((k) => Object.keys(validate(r[k])).length > 0);
