/** Who the account and the report belong to. It is never part of what the AI receives. */
export interface Person { name: string; phone: string; age: number; sex: 'm' | 'f' }
export interface Draft { name: string; phone: string; age: string; sex: '' | 'm' | 'f' }
export type Field = keyof Draft;
export const EMPTY: Draft = { name: '', phone: '', age: '', sex: '' };

/** Arabic and Persian digits are typed on many keyboards here; the report uses 0-9. */
const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** Checks the form; every field is needed. The page and the server use the same rules. */
export function readPerson(d: Draft): { person: Person | null; bad: Field[] } {
  const name = d.name.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(/\s+/g, ' ').slice(0, 80), phone = latin(d.phone).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\s().-]/g, '').replace(/^00/, '+'), age = latin(d.age).trim(), bad: Field[] = [];
  if (!/^[\p{L}\p{M}'’ـ.-]+( [\p{L}\p{M}'’ـ.-]+)+$/u.test(name)) bad.push('name'); // at least two names, no digits
  if (!/^\+?\d{8,15}$/.test(phone)) bad.push('phone');
  if (!/^\d{1,3}$/.test(age) || +age < 1 || +age > 120) bad.push('age');
  if (d.sex !== 'm' && d.sex !== 'f') bad.push('sex');
  return { bad, person: bad.length ? null : { name, phone, age: +age, sex: d.sex as 'm' | 'f' } };
}
