/** Only the device's own share sheet can hand a file to another app; a web link can carry text but no attachment. */
export const canShare = (f: File) => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
export const onPhone = () => matchMedia('(pointer: coarse)').matches;
/** 'closed' means that the person changed their mind, which is not an error. */
export async function shareFile(file: File): Promise<'shared' | 'closed' | 'failed'> {
  try { await navigator.share({ files: [file], title: file.name }); return 'shared'; }
  catch (x) { return (x as Error).name === 'AbortError' ? 'closed' : 'failed'; }
}
export function save(file: File, url: string) { const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove(); }
/** The texts carry no name and no result, because they become part of an address. */
export const whatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const mailLink = (subject: string, body: string) => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
