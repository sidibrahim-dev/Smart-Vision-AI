/** Links opened inside Facebook, Messenger, Instagram and the like run in that app's own small browser, which may refuse the camera. */
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
export const insideApp = (s = ua) => /iPhone|iPad|iPod/.test(s) && !/Safari\//.test(s) && !(navigator as { standalone?: boolean }).standalone || /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|; wv\)/i.test(s);
/** An address that hands the page to the phone's real browser. Old iPhones do not know theirs, so copying the link is offered as well. */
export function outsideLink(s = ua, l: Pick<Location, 'host' | 'protocol'> = location): string | null {
  if (l.protocol !== 'https:') return null;
  if (/Android/i.test(s)) return `intent://${l.host}/#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  return /iPhone|iPad|iPod/i.test(s) ? `x-safari-https://${l.host}/` : null;
}
