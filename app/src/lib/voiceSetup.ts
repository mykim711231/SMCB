export type Platform = 'ios' | 'android' | 'samsung' | 'windows' | 'macos' | 'chromeos' | 'unknown';

export type VoiceSetupInfo = {
  platform: Platform;
  inAppBrowser: boolean;
  /** 브라우저에서 열어 볼 수 있는 딥링크. 없으면 null. */
  deepLink: string | null;
  /** 사용자가 직접 따라갈 설정 경로. */
  manualPath: string;
  /** 음성 다운로드 안내. */
  downloadStep: string;
};

export function detectPlatform(): Platform {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent;
  const iPadOS = /Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1;
  if (/iPad|iPhone|iPod/.test(ua) || iPadOS) return 'ios';
  if (/SamsungBrowser/i.test(ua) || /Samsung/i.test(ua)) return 'samsung';
  if (/Android/i.test(ua)) return 'android';
  if (/CrOS/i.test(ua)) return 'chromeos';
  if (/Windows|Win32|Win64/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macos';
  return 'unknown';
}

export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER|DaumApps|; wv\)|WebView/i.test(navigator.userAgent);
}

const DEEP_LINKS: Record<Platform, string | null> = {
  // iOS는 웹에서 설정 앱을 여는 공식 딥링크가 없다. App-Prefs:는 Safari에서
  // "주소가 유효하지 않습니다" 오류 페이지를 띄우므로 사용하지 않는다.
  ios: null,
  android: 'intent:#Intent;action=com.android.settings.TTS_SETTINGS;end',
  samsung: 'intent:#Intent;action=com.android.settings.TTS_SETTINGS;end',
  windows: 'ms-settings:speech',
  macos: 'x-apple.systempreferences:com.apple.Text-to-Speech-Settings.extension',
  chromeos: null,
  unknown: null,
};

function manualPath(platform: Platform, languageLabel: string): string {
  switch (platform) {
    case 'ios':
      return `설정 > 손쉬운 사용 > 읽기 및 말하기 > 음성 > ${languageLabel}`;
    case 'android':
      return '설정 > 시스템 > 언어 및 입력 > 텍스트 음성 변환 출력 > Google 음성 서비스';
    case 'samsung':
      return '설정 > 일반 > 언어 및 입력 > 텍스트 음성 변환 출력 > Google 음성 서비스';
    case 'windows':
      return '설정 > 시간 및 언어 > 음성 > 음성 관리';
    case 'macos':
      return '시스템 설정 > 손쉬운 사용 > 말하기 콘텐츠 > 시스템 음성 > 음성 관리';
    case 'chromeos':
      return '설정 > 접근성 > 텍스트 음성 변환';
    default:
      return '기기 설정 > 접근성 > 텍스트 음성 변환';
  }
}

function downloadStep(platform: Platform, languageLabel: string): string {
  switch (platform) {
    case 'ios':
      return `${languageLabel} 음성을 눌러 다운로드하세요. iOS 18 이전 버전은 '콘텐츠 말하기'에 있어요.`;
    case 'android':
    case 'samsung':
      return `Google 음성 서비스에서 ${languageLabel} 음성 데이터를 설치하세요. 삼성폰은 Samsung TTS보다 Google TTS가 더 자연스러워요.`;
    case 'windows':
      return `'음성 관리'에서 ${languageLabel} 음성을 추가하세요. Edge에서는 온라인 Natural 음성을 권장해요.`;
    case 'macos':
      return `'음성 관리'에서 ${languageLabel} 음성을 다운로드하세요.`;
    default:
      return `${languageLabel} 음성팩을 설치하세요.`;
  }
}

export function voiceSetupInfo(languageLabel = '음성'): VoiceSetupInfo {
  const platform = detectPlatform();
  return {
    platform,
    inAppBrowser: isInAppBrowser(),
    deepLink: DEEP_LINKS[platform],
    manualPath: manualPath(platform, languageLabel),
    downloadStep: downloadStep(platform, languageLabel),
  };
}

/** 딥링크 열기를 시도한다. 브라우저/OS에 따라 열리지 않을 수 있다. */
export function openVoiceSettings(link: string | null): boolean {
  if (!link || typeof document === 'undefined') return false;
  // Safari/Chrome에서 오류 페이지를 띄우는 비공식 스킴은 시도하지 않는다.
  if (/^app-prefs:/i.test(link)) return false;
  try {
    const anchor = document.createElement('a');
    anchor.href = link;
    anchor.rel = 'noreferrer noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return true;
  } catch {
    return false;
  }
}
