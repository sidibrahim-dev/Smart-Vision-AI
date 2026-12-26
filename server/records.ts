/**
 * The saved checks: one SQLite file on this computer (data/records.db), made by scripts/ready.mjs at the first start.
 * One person is one account. Whatever says something about a person (name, number,
 * details, results, photos, report) is encrypted with DATA_KEY from .env, so the
 * database file alone is worthless. Only ids, dates and the kind of advice stay readable, for the statistics.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { Person } from '../src/lib/person.ts';
import { PUBLIC } from './host.ts';

export type FileKind = 'face' | 'right' | 'left' | 'pdf';
export interface Part { title: string; lines: { label: string; value: string }[] }
export interface NewExam { date: string; lang: 'ar' | 'fr'; level: 'urgent' | 'visit' | 'routine'; complete: boolean; results: Part[]; files: { kind: FileKind; type: string; data: Buffer }[] }
export interface MailSettings { on: boolean; to: string; host: string; port: number; user: string; pass: string }
export const NO_MAIL: MailSettings = { on: false, to: '', host: 'smtp.gmail.com', port: 465, user: '', pass: '' };
/** More than this is not collected, so that nobody can fill the disk. On a host the daily copies need room too. */
const MAX_BYTES = (PUBLIC ? 2 : 4) * 1024 ** 3;

export const folder = () => process.env.DATA_DIR || 'data';
export const databaseFile = () => join(folder(), 'records.db');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
/** Same name, however it was typed: without vowel marks, and with one form of alef, ya and ta marbuta. */
export const plain = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\s+/g, ' ').trim();
/** How long a visitor stays signed in: without doing anything, and at most. An agreement is good for one check, begun the same day. */
const IDLE = 3 * 36e5, WHOLE = 12 * 36e5, CONSENT = 12 * 36e5;
const digits = (s: string) => plain(s).replace(/\D/g, '');

export class Records {
  private readonly db: DatabaseSync; private readonly key: Buffer;
  constructor(db: DatabaseSync, key: string) {
    this.key = Buffer.from(key, 'hex'); if (this.key.length !== 32) throw new Error('DATA_KEY in .env is damaged');
    this.db = db;
    // secure_delete overwrites what is deleted, so that nothing of it stays in the file.
    db.exec(`PRAGMA busy_timeout = 3000; PRAGMA secure_delete = ON; PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS person (id TEXT PRIMARY KEY, created TEXT NOT NULL, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS exam (id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, date TEXT NOT NULL, saved TEXT NOT NULL, level TEXT NOT NULL, complete INTEGER NOT NULL, undo TEXT NOT NULL, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS file (id TEXT PRIMARY KEY, exam TEXT NOT NULL REFERENCES exam(id) ON DELETE CASCADE, kind TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS session (id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, began INTEGER NOT NULL, last INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS consent (id TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE, at INTEGER NOT NULL, terms TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS exam_person ON exam(person); CREATE INDEX IF NOT EXISTS file_exam ON file(exam);
      CREATE TABLE IF NOT EXISTS setting (k TEXT PRIMARY KEY, v BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS event (t TEXT NOT NULL, what TEXT NOT NULL);`);
    if (this.setting('check') === null) this.set('check', 'ok'); // throws when the key is not the one this file was made with
  }
  /** `where` ties the text to its row: a piece moved to another row does not open. */
  private seal(where: string, data: string | Buffer) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', this.key, iv); c.setAAD(Buffer.from(where)); const body = Buffer.concat([c.update(data), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]); }
  private open(where: string, blob: Uint8Array) { const b = Buffer.from(blob), d = createDecipheriv('aes-256-gcm', this.key, b.subarray(0, 12)); d.setAAD(Buffer.from(where)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); }
  private json<T>(where: string, blob: unknown): T { return JSON.parse(this.open(where, blob as Uint8Array).toString('utf8')); }
  private all(sql: string, ...p: string[]) { return this.db.prepare(sql).all(...p) as any[]; }
  private one(sql: string, ...p: string[]) { return this.db.prepare(sql).get(...p) as any; }
  private together<T>(work: () => T): T { this.db.exec('BEGIN IMMEDIATE'); try { const r = work(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; } }
  close() { this.db.close(); }

  setting<T>(k: string): T | null { const r = this.one('SELECT v FROM setting WHERE k = ?', k); return r ? this.json<T>(`setting:${k}`, r.v) : null; }
  set(k: string, v: unknown) { this.db.prepare('INSERT INTO setting VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, this.seal(`setting:${k}`, JSON.stringify(v))); }
  /** What happened and when, without any name. */
  note(what: string) { this.db.prepare('INSERT INTO event VALUES (?, ?)').run(new Date().toISOString(), what); this.db.exec('DELETE FROM event WHERE rowid <= (SELECT max(rowid) FROM event) - 500'); }
  events() { return this.all('SELECT t, what FROM event ORDER BY rowid DESC LIMIT 30'); }

  setPassword(word: string) { const salt = randomBytes(16); this.set('admin', { salt: salt.toString('hex'), hash: scryptSync(word.normalize('NFKC'), salt, 64, SCRYPT).toString('hex') }); }
  hasPassword() { return this.setting('admin') !== null; }
  isPassword(word: string) { const a = this.setting<{ salt: string; hash: string }>('admin'); return !!a && timingSafeEqual(scryptSync(word.normalize('NFKC'), Buffer.from(a.salt, 'hex'), 64, SCRYPT), Buffer.from(a.hash, 'hex')); }


  /** Never looks for an account with the same number: nothing here is proved. */
  addAccount(who: Person) { const id = randomUUID(); this.db.prepare('INSERT INTO person VALUES (?, ?, ?)').run(id, new Date().toISOString(), this.seal(`person:${id}`, JSON.stringify(who))); return id; }

  setPerson(id: string, who: Person) { this.db.prepare('UPDATE person SET data = ? WHERE id = ?').run(this.seal(`person:${id}`, JSON.stringify(who)), id); }

  startSession(person: string) { const token = randomBytes(32).toString('base64url'), now = Date.now(); this.db.prepare('DELETE FROM session WHERE last < ? OR began < ?').run(now - IDLE, now - WHOLE); this.db.prepare('INSERT INTO session VALUES (?, ?, ?, ?)').run(sha(token), person, now, now); return token; }
  endSession(token: string) { this.db.prepare('DELETE FROM session WHERE id = ?').run(sha(token)); }
  whoIs(token: string) {
    if (!token) return null; const now = Date.now(), s = this.one('SELECT s.person, s.began, s.last, p.data FROM session s JOIN person p ON p.id = s.person WHERE s.id = ?', sha(token)); if (!s || now - s.last > IDLE || now - s.began > WHOLE) return null;
    if (now - s.last > 60000) this.db.prepare('UPDATE session SET last = ? WHERE id = ?').run(now, sha(token)); return { id: s.person as string, ...this.json<Person>(`person:${s.person}`, s.data) };
  }

  /** The agreement to one check: when, and to which text. */
  addConsent(person: string, terms: string) { const id = randomUUID(), now = Date.now(); this.db.prepare('DELETE FROM consent WHERE at < ?').run(now - CONSENT); this.db.prepare('INSERT INTO consent VALUES (?, ?, ?, ?)').run(id, person, now, terms); return id; }
  hasConsent(person: string) { return !!this.one('SELECT 1 FROM consent WHERE person = ? AND at > ' + (Date.now() - CONSENT), person); }

  /** Saves a check of this account. Each agreement is used up by one check. Returns the word that takes the copy back, or why nothing was saved. */
  add(person: string, consent: string, x: NewExam): { undo: string } | 'full' | 'consent' {
    if (this.bytes() > MAX_BYTES) return 'full';
    return this.together(() => {
      const c = this.one('SELECT at, terms FROM consent WHERE id = ? AND person = ?', consent, person), p = this.one('SELECT data FROM person WHERE id = ?', person);
      if (!c || !p || c.at < Date.now() - CONSENT) return 'consent';
      this.db.prepare('DELETE FROM consent WHERE id = ?').run(consent);
      const exam = randomUUID(), undo = randomBytes(24).toString('base64url'), now = new Date().toISOString(), { name, age, sex } = this.json<Person>(`person:${person}`, p.data);
      this.db.prepare('INSERT INTO exam VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(exam, person, x.date, now, x.level, x.complete ? 1 : 0, sha(undo), this.seal(`exam:${exam}`, JSON.stringify({ name, age, sex, lang: x.lang, results: x.results, consent: { at: new Date(c.at).toISOString(), terms: c.terms } })));
      for (const f of x.files) { const fid = randomUUID(); this.db.prepare('INSERT INTO file VALUES (?, ?, ?, ?, ?, ?)').run(fid, exam, f.kind, f.type, f.data.length, this.seal(`file:${fid}`, f.data)); }
      return { undo };
    });
  }
  /** How many checks this account saved since then. */
  since(person: string, t: number) { return this.one('SELECT count(*) n FROM exam WHERE person = ? AND saved > ?', person, new Date(t).toISOString()).n as number; }
  /** The person takes the consent back. */
  takeBack(person: string, undo: string) { const e = this.one('SELECT id FROM exam WHERE undo = ? AND person = ?', sha(undo), person); return !!e && this.removeExam(e.id); }
  /** The account stays, even without any check. */
  removeExam(id: string) { return this.db.prepare('DELETE FROM exam WHERE id = ?').run(id).changes > 0; }
  /** Deletes the pictures of one check or of a whole account, and the reports too, because the photos are inside them. The written results stay. */
  removePhotos(of: { person: string } | { exam: string }) {
    return this.together(() => { const list = 'exam' in of ? this.all('SELECT id, data FROM exam WHERE id = ?', of.exam) : this.all('SELECT id, data FROM exam WHERE person = ?', of.person), at = new Date().toISOString();
      for (const e of list) if (this.db.prepare('DELETE FROM file WHERE exam = ?').run(e.id).changes) this.db.prepare('UPDATE exam SET data = ? WHERE id = ?').run(this.seal(`exam:${e.id}`, JSON.stringify({ ...this.json<object>(`exam:${e.id}`, e.data), cleared: at })), e.id);
      return list.length > 0; });
  }
  removePerson(id: string) { return this.db.prepare('DELETE FROM person WHERE id = ?').run(id).changes > 0; }
  /** What the person sees of the own account: when, and whether photos are still kept. */
  examsOf(person: string) { return this.all('SELECT e.date, (SELECT count(*) FROM file f WHERE f.exam = e.id) files FROM exam e WHERE e.person = ? ORDER BY e.date DESC', person).map((e) => ({ date: e.date as string, photos: e.files > 0 })); }

  private contacts() { return this.all('SELECT id, data FROM person').map((r) => ({ id: r.id as string, ...this.json<Person>(`person:${r.id}`, r.data) })); }
  /** Search by a part of the name or of the number. */
  people(q = '') {
    const name = plain(q), num = /^[+\d\s().-]+$/.test(name) ? digits(q).replace(/^00/, '') : '', of = new Map(this.all('SELECT person, count(*) n, max(date) last FROM exam GROUP BY person').map((r) => [r.person, r]));
    return this.contacts().filter((p) => !name || (num ? digits(p.phone).includes(num) : plain(p.name).includes(name))).map((p) => ({ ...p, exams: of.get(p.id)?.n ?? 0, last: of.get(p.id)?.last ?? '' })).sort((a, b) => b.last.localeCompare(a.last));
  }
  person(id: string) {
    const r = this.one('SELECT id, created, data FROM person WHERE id = ?', id); if (!r) return null;
    const files = this.all('SELECT f.id, f.exam, f.kind, f.size FROM file f JOIN exam e ON e.id = f.exam WHERE e.person = ?', id);
    return { id, created: r.created, ...this.json<Person>(`person:${id}`, r.data), exams: this.all('SELECT id, date, saved, level, complete, data FROM exam WHERE person = ? ORDER BY date DESC', id).map(({ data, ...e }) => ({ ...e, complete: !!e.complete, ...this.json<object>(`exam:${e.id}`, data), files: files.filter((f) => f.exam === e.id).map(({ exam: _, ...f }) => f) })) };
  }
  file(id: string) { const f = this.one('SELECT f.kind, f.type, f.data, e.date FROM file f JOIN exam e ON e.id = f.exam WHERE f.id = ?', id); return f ? { kind: f.kind as FileKind, type: f.type as string, date: f.date as string, data: this.open(`file:${id}`, f.data) } : null; }

  /** Deletes checks older than this, and accounts without any check that no browser can reach any more. Returns how many. */
  tidy(days: number, now = Date.now()) {
    const exams = this.db.prepare('DELETE FROM exam WHERE saved < ?').run(new Date(now - days * 864e5).toISOString()).changes;
    const people = this.db.prepare('DELETE FROM person WHERE created < ? AND id NOT IN (SELECT person FROM exam)').run(new Date(now - 2 * WHOLE).toISOString()).changes;
    return Number(exams) + Number(people);
  }
  /** One copy a day beside the database, still encrypted; what was deleted leaves the last copy after `days`. */
  backup(days: number, now = Date.now()) {
    const dir = join(folder(), 'backups'), name = (t: number) => `records-${new Date(t).toISOString().slice(0, 10)}.db`, to = join(dir, name(now)); mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) if (/^records-\d{4}-\d\d-\d\d\.db$/.test(f) && f <= name(now - days * 864e5) || f.endsWith('.new')) rmSync(join(dir, f), { force: true });
    if (existsSync(to)) return false;
    this.db.prepare('VACUUM INTO ?').run(to + '.new'); renameSync(to + '.new', to); return true;
  }

  bytes() { try { return statSync(databaseFile()).size; } catch { return 0; } }
  stats(now = new Date()) {
    const day = (d: Date) => d.toLocaleDateString('sv-SE'), n = (sql: string, ...p: string[]) => this.one(sql, ...p).n as number;
    const days = new Map<string, number>(); for (let i = 29; i >= 0; i--) days.set(day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)), 0);
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).toISOString();
    for (const e of this.all('SELECT date FROM exam WHERE date >= ?', since)) { const k = day(new Date(e.date)); if (days.has(k)) days.set(k, days.get(k)! + 1); }
    const recent = this.all('SELECT e.id, e.person, e.date, e.level, p.data FROM exam e JOIN person p ON p.id = e.person ORDER BY e.date DESC LIMIT 6').map(({ data, ...e }) => { const p = this.json<Person>(`person:${e.person}`, data); return { ...e, name: p.name }; });
    return { people: n('SELECT count(*) n FROM person'), exams: n('SELECT count(*) n FROM exam'), today: days.get(day(now)) ?? 0, month: [...days.values()].reduce((a, b) => a + b, 0), complete: n('SELECT count(*) n FROM exam WHERE complete = 1'), returning: n('SELECT count(*) n FROM (SELECT 1 FROM exam GROUP BY person HAVING count(*) > 1)'),
      levels: Object.fromEntries(['routine', 'visit', 'urgent'].map((l) => [l, n('SELECT count(*) n FROM exam WHERE level = ?', l)])), days: [...days].map(([date, count]) => ({ date, count })), recent, bytes: this.bytes() };
  }
}
const SCRYPT = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };

/** Opens the file, or makes it with `create`. Without a key or a file nothing is ever saved. */
export async function openRecords(create = false): Promise<Records | null> {
  const key = process.env.DATA_KEY; if (!key || (!create && !existsSync(databaseFile()))) return null;
  const { DatabaseSync } = await import('node:sqlite'); if (create) mkdirSync(folder(), { recursive: true });
  try { return new Records(new DatabaseSync(databaseFile()), key); } catch (e) { throw new Error(/authenticate|decrypt/i.test((e as Error).message) ? 'DATA_KEY in .env is not the key of data/records.db' : (e as Error).message); }
}
