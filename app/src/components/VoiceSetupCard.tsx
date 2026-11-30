import { useEffect, useMemo, useRef, useState } from 'react';
import { isHighQualityVoice, pickVoice } from '../lib/voiceList';
import { isInAppBrowser, openVoiceSettings, voiceSetupInfo } from '../lib/voiceSetup';

type Variant = 'slate' | 'token';

type Props = {
  /** 해당 언어의 전체(정리된) 음성 목록. */
  voices: SpeechSynthesisVoice[];
  locale: string;
  /** 예: '중국어', '일본어', '영어', '한국어' */
  languageLabel: string;
  variant?: Variant;
  /** 인앱 브라우저에서 외부 브라우저로 열 때 사용할 URL. */
  externalUrl?: string;
  /** 설정에서 돌아왔을 때 음성 목록을 다시 읽는 콜백. */
  onRefresh?: () => void;
};

const theme = {
  slate: {
    box: 'rounded-2xl border border-amber-300/70 bg-amber-50 p-4 text-sm text-slate-700 space-y-2',
    title: 'font-semibold text-slate-900',
    muted: 'text-slate-600',
    code: 'block rounded-lg bg-white/80 px-3 py-2 text-[13px] leading-relaxed break-keep',
    button: 'inline-flex items-center gap-1.5 rounded-full border border-brand px-3 py-1.5 text-sm font-semibold text-brand',
  },
  token: {
    box: 'rounded-2xl border border-divider bg-surface p-4 text-sm text-fg space-y-2',
    title: 'font-semibold text-fg',
    muted: 'text-muted',
    code: 'block rounded-lg bg-bg px-3 py-2 text-[13px] leading-relaxed break-keep',
    button: 'inline-flex items-center gap-1.5 rounded-full border border-primary px-3 py-1.5 text-sm font-semibold text-primary',
  },
} as const;

/**
 * 고음질 음성이 없을 때만 기기 설정 경로를 안내한다.
 * 딥링크는 best-effort 이며, 실패해도 수동 경로가 항상 보인다.
 */
export default function VoiceSetupCard({ voices, locale, languageLabel, variant = 'slate', externalUrl, onRefresh }: Props) {
  const t = theme[variant];
  const info = useMemo(() => voiceSetupInfo(languageLabel), [languageLabel]);
  const inApp = useMemo(isInAppBrowser, []);
  const [onlineTick, setOnlineTick] = useState(0);
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  const best = useMemo(() => pickVoice(voices, locale), [voices, locale, onlineTick]);
  const ready = !!best && isHighQualityVoice(best);
  const [copied, setCopied] = useState(false);
  const [openState, setOpenState] = useState<'idle' | 'trying' | 'failed'>('idle');
  const [refreshed, setRefreshed] = useState(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
    };
  }, []);

  useEffect(() => {
    const update = () => setOnlineTick((tick) => tick + 1);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (ready) return;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      setOpenState('idle');
      onRefresh?.();
      setRefreshed(true);
      const id = window.setTimeout(() => setRefreshed(false), 2500);
      timers.current.push(id);
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('focus', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('focus', check);
    };
  }, [ready, onRefresh]);

  if (ready) return null;

  const hasAny = voices.length > 0;

  const copyPath = async () => {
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
      const id = window.setTimeout(() => setCopied(false), 2000);
      timers.current.push(id);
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
    const id = window.setTimeout(() => {
      if (document.visibilityState === 'visible') setOpenState('failed');
    }, 3000);
    timers.current.push(id);
  };

  return (
    <div className={t.box} role="note">
      <p className={t.title}>기기에서 {languageLabel} 음성 준비</p>
      <p className={t.muted}>
        {hasAny
          ? `고음질 ${languageLabel} 음성이 없어 기본 음성만 사용할 수 있어요.`
          : `${languageLabel} 음성이 아직 감지되지 않았어요.`}
        {' '}아래 경로에서 음성을 설치하면 발음이 더 자연스러워져요.
      </p>
      {!online && (
        <p className={t.muted}>지금 오프라인이라 온라인 음성은 사용할 수 없어요. 기기 음성만 표시됩니다.</p>
      )}
      <p className={t.muted}><b>설정 경로</b></p>
      <code className={t.code}>{info.manualPath}</code>
      <p className={t.muted}>{info.downloadStep}</p>
      {info.platform === 'ios' && (
        <p className={t.muted}>iPhone은 웹에서 설정 앱을 바로 열 수 없어요. 위 경로를 직접 따라가 주세요.</p>
      )}
      {inApp && (
        info.platform === 'ios' || !externalUrl ? (
          <p className={t.muted}>인앱 브라우저예요. 주소 표시줄의 공유 또는 ⋮ 메뉴에서 Safari/Chrome으로 열어 주세요.</p>
        ) : (
          <a href={externalUrl} className={t.button}>브라우저에서 열기</a>
        )
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {!inApp && info.deepLink && (
          <button
            type="button"
            className={t.button}
            onClick={openSettings}
          >
            설정 열기
          </button>
        )}
        <button type="button" className={t.button} onClick={() => void copyPath()}>
          {copied ? '복사했어요' : '경로 복사'}
        </button>
        <button type="button" className={t.button} onClick={() => onRefresh?.()}>
          다시 확인
        </button>
      </div>
      {openState === 'trying' && (
        <p className={t.muted}>설정에서 음성을 설치한 뒤 이 화면으로 돌아오면 자동으로 새로 고쳐요.</p>
      )}
      {openState === 'failed' && (
        <p className={t.muted}>설정이 자동으로 열리지 않았어요. 위 경로를 직접 따라가 주세요.</p>
      )}
      {refreshed && <p className={t.muted}>음성 목록을 새로 고쳤어요.</p>}
    </div>
  );
}
