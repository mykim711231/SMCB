import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isHighQualityVoice, pickVoice, watchVoices } from '../lib/voiceList';

type Variant = 'slate' | 'token';

type Props = {
  locale: string;
  languageLabel: string;
  settingsTo: string;
  variant?: Variant;
  /** true면 음성은 감지됐지만 고음질이 아닐 때만 표시한다(누락은 다른 배너가 담당). */
  onlyWhenBasic?: boolean;
};

const theme = {
  slate: {
    box: 'flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300/70 bg-amber-50 p-3 text-sm text-slate-700',
    text: 'min-w-0 flex-1',
    button: 'inline-flex items-center rounded-full border border-brand px-3 py-1 text-xs font-semibold text-brand',
    close: 'rounded-full px-2 py-1 text-xs text-slate-500',
  },
  token: {
    box: 'flex flex-wrap items-center gap-2 rounded-2xl border border-divider bg-surface p-3 text-sm text-fg',
    text: 'min-w-0 flex-1',
    button: 'inline-flex items-center rounded-full border border-primary px-3 py-1 text-xs font-semibold text-primary',
    close: 'rounded-full px-2 py-1 text-xs text-muted',
  },
} as const;

/**
 * 홈 화면 상단의 가벼운 음성 안내. 고음질 음성이 없을 때만 보인다.
 * 상세한 설정 경로와 딥링크는 설정 화면의 VoiceSetupCard가 담당한다.
 */
export default function VoiceSetupBanner({
  locale,
  languageLabel,
  settingsTo,
  variant = 'slate',
  onlyWhenBasic = false,
}: Props) {
  const t = theme[variant];
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const update = () => setVoices(window.speechSynthesis.getVoices());
    return watchVoices(update);
  }, []);

  const best = pickVoice(voices, locale);
  const ready = !!best && isHighQualityVoice(best);
  if (hidden || ready) return null;
  if (onlyWhenBasic && voices.length === 0) return null;

  return (
    <div className={t.box} role="note">
      <p className={t.text}>
        <b>고음질 {languageLabel} 음성</b>을 찾지 못했어요. 지금은 기본 음성으로 재생돼요.
      </p>
      <Link to={settingsTo} className={t.button}>설정에서 음성 추가</Link>
      <button type="button" className={t.close} aria-label="음성 안내 닫기" onClick={() => setHidden(true)}>
        닫기
      </button>
    </div>
  );
}
