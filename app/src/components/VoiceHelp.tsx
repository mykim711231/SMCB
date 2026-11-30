import { useEffect, useRef, useState } from 'react';
import { openVoiceSettings, voiceSetupInfo } from '../lib/voiceSetup';

const PLATFORM_LABEL: Record<string, string> = {
  ios: 'iPhone/iPad',
  android: 'Android',
  samsung: '삼성',
  windows: 'Windows',
  macos: 'macOS',
  chromeos: 'ChromeOS',
  unknown: '기기',
};

type Variant = 'slate' | 'token';

const theme = {
  slate: {
    box: 'rounded-xl border border-slate-200 bg-white p-3 text-sm',
    summary: 'cursor-pointer font-semibold',
    body: 'mt-2 space-y-2 text-xs text-slate-600',
    label: 'font-semibold text-slate-800',
    code: 'block rounded-lg bg-slate-50 px-3 py-2 text-[13px] leading-relaxed break-keep',
    button: 'inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 font-semibold text-slate-700',
  },
  token: {
    box: 'rounded-xl border border-divider bg-surface p-3 text-sm',
    summary: 'cursor-pointer font-semibold text-fg',
    body: 'mt-2 space-y-2 text-xs text-muted',
    label: 'font-semibold text-fg',
    code: 'block rounded-lg bg-bg px-3 py-2 text-[13px] leading-relaxed break-keep text-fg',
    button: 'inline-flex items-center gap-1.5 rounded-full border border-divider px-3 py-1.5 font-semibold text-fg',
  },
} as const;

export default function VoiceHelp({ variant = 'slate', externalUrl }: { variant?: Variant; externalUrl?: string }) {
  const t = theme[variant];
  const info = voiceSetupInfo('원하는 언어');
  const [copied, setCopied] = useState(false);
  const [openState, setOpenState] = useState<'idle' | 'trying' | 'failed'>('idle');
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setOpenState('idle');
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const copy = async () => {
    const text = `${info.manualPath}\n${info.downloadStep}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const openSettings = () => {
    if (!info.deepLink) return;
    if (!openVoiceSettings(info.deepLink)) {
      setOpenState('failed');
      return;
    }
    setOpenState('trying');
    timer.current = window.setTimeout(() => {
      if (document.visibilityState === 'visible') setOpenState('failed');
    }, 3000);
  };

  return (
    <details className={t.box}>
      <summary className={t.summary}>기기 TTS 음성 설정 · {PLATFORM_LABEL[info.platform] ?? '기기'}</summary>
      <div className={t.body}>
        <p className={t.label}>설정 경로</p>
        <code className={t.code}>{info.manualPath}</code>
        <p>{info.downloadStep}</p>
        {info.platform === 'ios' && (
          <p>iPhone은 웹에서 설정 앱을 바로 열 수 없어요. 위 경로를 직접 따라가 주세요.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {!info.inAppBrowser && info.deepLink && (
            <button type="button" onClick={openSettings} className={t.button}>
              설정 열기
            </button>
          )}
          <button type="button" onClick={() => void copy()} className={t.button}>
            {copied ? '복사했어요' : '경로 복사'}
          </button>
          {info.inAppBrowser && info.platform !== 'ios' && externalUrl && (
            <a href={externalUrl} className={t.button}>브라우저에서 열기</a>
          )}
        </div>
        {info.inAppBrowser && (info.platform === 'ios' || !externalUrl) && (
          <p>인앱 브라우저예요. 주소 표시줄의 공유 또는 ⋮ 메뉴에서 Safari/Chrome으로 열어 주세요.</p>
        )}
        {openState === 'trying' && <p>설정에서 음성을 설치한 뒤 이 화면으로 돌아오면 목록이 자동으로 새로 고쳐져요.</p>}
        {openState === 'failed' && <p>설정이 자동으로 열리지 않았어요. 위 경로를 직접 따라가 주세요.</p>}
        <ul className="list-disc space-y-1.5 pl-4">
          <li><b>삼성:</b> 기본 엔진을 Google TTS로 바꾸면 사용할 수 있는 음성이 달라져요.</li>
          <li><b>Android Chrome:</b> 첫 실행 직후 음성 목록이 비어 있을 수 있어요. 잠시 후 다시 확인해 주세요.</li>
          <li><b>iPhone:</b> 웹에서는 언어당 기본 음성 1개만 제공돼요. 설정에서 내려받은 다른 고품질 음성은 앱에 나타나지 않을 수 있어요. 더 자연스러운 음성은 녹음 음성을 사용하세요.</li>
          <li><b>PC:</b> Edge/Chrome이 제공하는 음성을 모두 보여 줍니다.</li>
          <li><b>급할 때:</b> 앱 설정에서 <b>녹음 음성</b>을 선택하면 저장된 MP3로 재생돼요.</li>
        </ul>
      </div>
    </details>
  );
}
