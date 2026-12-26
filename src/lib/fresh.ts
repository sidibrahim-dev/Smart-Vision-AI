/** The site is one page that a tab can keep open for days. When a newer build is being served, the tab opens it by itself. */
const mine = document.querySelector<HTMLScriptElement>('script[src*="/assets/"]')?.getAttribute('src');
const busy = () => !!document.querySelector('[data-testid=stages], [data-testid=details], [data-testid=answer]') || [...document.querySelectorAll<HTMLInputElement>('input, textarea')].some((x) => x.value);

export async function refreshIfOld() {
  if (!mine || busy()) return; // never in the middle of a check, a conversation or something being typed
  const page = await fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).catch(() => '');
  if (page.includes('/assets/') && !page.includes(mine) && !busy()) location.reload();
}
