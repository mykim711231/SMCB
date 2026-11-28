export type InAppKind = 'kakao' | 'naver' | 'facebook' | 'instagram';

export type InAppInfo = { kind: InAppKind; label: string } | { kind: null; label: null };

export function isInAppBrowser(): InAppInfo {
  if (typeof navigator === 'undefined') return { kind: null, label: null };
  const ua = navigator.userAgent;
  // KakaoTalk — 최신 갤럭시 기기에서 KAKAOTALK 외 KAKAO 변형도 감지
  if (/KAKAOTALK|KAKAO/i.test(ua)) return { kind: 'kakao', label: '카카오톡' };
  if (/NAVER\(inapp/i.test(ua)) return { kind: 'naver', label: '네이버 앱' };
  if (/FBAN|FBAV/i.test(ua)) return { kind: 'facebook', label: 'Facebook' };
  if (/Instagram/i.test(ua)) return { kind: 'instagram', label: 'Instagram' };
  return { kind: null, label: null };
}

export const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
export const isSamsungBrowser = () => typeof navigator !== 'undefined' && /SamsungBrowser/i.test(navigator.userAgent);

/** Android Chrome으로 여는 intent URL. iOS/데스크톱은 일반 URL을 돌려준다. */
export function openInChromeUrl(url: string): string {
  if (!isAndroid()) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return url;
    const target = `${parsed.host}${parsed.pathname}${parsed.search}`;
    return `intent://${target}#Intent;scheme=https;package=com.android.chrome;component=com.android.chrome/com.google.android.apps.chrome.Main;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(url)};end`;
  } catch {
    return url;
  }
}

export const isChrome = () =>
  typeof navigator !== 'undefined' && /Chrome\//i.test(navigator.userAgent) &&
  !/SamsungBrowser|Edg\/|OPR\/|CriOS/i.test(navigator.userAgent);

/** QR로 들어온 Android 비Chrome 브라우저를 Chrome으로 한 번 전환한다. */
export function maybeOpenInChrome(): void {
  if (typeof window === 'undefined' || !isAndroid() || isChrome()) return;
  if (new URLSearchParams(window.location.search).get('openInChrome') !== '1') return;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return;
  const clean = new URL(window.location.href);
  clean.searchParams.delete('openInChrome');
  window.location.replace(openInChromeUrl(clean.href));
}

/** QR에 넣을 Chrome 전환용 주소. */
export function chromeQrUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('openInChrome', '1');
    return parsed.href;
  } catch {
    return url;
  }
}
