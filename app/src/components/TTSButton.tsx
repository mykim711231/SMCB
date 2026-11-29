import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Volume2, Square } from 'lucide-react';
import {
  speak,
  stop,
  isSupported,
  unlock,
  isIOS,
  isStandalonePWA,
  awaitVoices,
  prefetchAudio,
  subscribeVoicesChanged,
} from '@/lib/tts';
import { useSettings } from '@/stores/settings';
import { cn } from '@/lib/cn';

// 같은 에러 다이얼로그를 연속으로 띄우지 않기 위한 가드.
// 무한 supress가 되지 않도록 reset 트리거:
//   1) 정상 onEnd (한 번이라도 정상 재생되면 환경이 회복된 것으로 간주)
//   2) userMode 변경 (device ↔ recorded 전환 = 다른 경로의 새 진단)
//   3) cooldown 경과 (마지막 표시 후 5분)
//   4) voiceschanged 이벤트 (F6 — 사용자가 OS에서 음성팩을 설치하고 돌아온 신호)
// reset 없이는 사용자가 음성팩을 설치한 뒤에도 안내 다이얼로그가 다시 안 떠서
// 첫 false-negative 다이얼로그를 봤다면 영원히 silenced 되는 회귀가 있었다.
let ttsErrorShown = false;
let ttsErrorShownAt = 0;
const TTS_ERROR_COOLDOWN_MS = 5 * 60 * 1000;
function shouldShowTtsError(): boolean {
  if (!ttsErrorShown) return true;
  return Date.now() - ttsErrorShownAt > TTS_ERROR_COOLDOWN_MS;
}
function markTtsErrorShown(): void {
  ttsErrorShown = true;
  ttsErrorShownAt = Date.now();
}
function resetTtsErrorGuard(): void {
  ttsErrorShown = false;
  ttsErrorShownAt = 0;
}

// F6: voiceschanged 시 cooldown 리셋 (module-level 1회 구독).
// 사용자가 OS 설정에서 음성팩을 설치하고 돌아오면 voiceschanged가 발화한다.
// 이때 cooldown(5분)이 살아있어 진단 다이얼로그가 안 뜨면, 사용자는 자신이
// 한 설치가 효과 있는지 확인할 수 없다 — silenced. 그 신호 즉시 가드 해제.
subscribeVoicesChanged(resetTtsErrorGuard);

function ttsErrorReason(code: string | undefined): string | null {
  switch (code) {
    case 'language-unavailable':
    case 'voice-unavailable':
      return '단말기에 중국어 음성팩이 설치되어 있지 않습니다.';
    case 'audio-busy':
      return '다른 앱이 오디오를 사용 중입니다. 다른 음성·통화를 잠시 멈추고 다시 시도해 주세요.';
    case 'audio-hardware':
      return '오디오 장치에 접근할 수 없습니다. Bluetooth 연결을 해제하거나 단말기를 다시 시작해 보세요.';
    case 'network':
      return '네트워크가 필요한 음성입니다. Wi-Fi/데이터 연결을 확인하세요.';
    case 'synthesis-failed':
    case 'synthesis-unavailable':
      return '음성 합성에 실패했습니다. 단말기를 다시 시작하면 대부분 해결됩니다.';
    case 'not-allowed':
      return '브라우저가 자동 재생을 차단했습니다. 화면의 ▶ 버튼을 한 번 직접 눌러 주세요.';
    default:
      return null;
  }
}

async function ttsErrorMessage(err: SpeechSynthesisErrorEvent | null): Promise<string> {
  const lines: string[] = ['중국어 음성을 재생할 수 없습니다.'];
  const reason = ttsErrorReason(err?.error);
  if (reason) {
    lines.push('', `원인: ${reason}`);
  }
  if (isIOS()) {
    lines.push(
      '',
      '【아이폰 음성팩 설치】',
      '설정 → 손쉬운 사용 → 음성 콘텐츠 → 음성 → 중국어 → "중국어(중국 본토)" 또는 "보통화" 다운로드',
      '',
      '【볼륨 확인】',
      'iPhone은 음성을 "벨소리·알림 볼륨"으로 재생합니다.',
      '설정 → 사운드 및 햅틱 → 벨소리와 알림 볼륨 슬라이더를 올리거나, 무음 스위치를 꺼 주세요.',
    );
    if (isStandalonePWA()) {
      lines.push(
        '',
        '※ 홈 화면에 설치한 앱(PWA)에서는 다음 두 구간에서 음성이 막힐 수 있습니다.',
        '  • iOS 17.4 미만 — Apple이 PWA SpeechSynthesis 버그를 17.4에서 수정',
        '  • iOS 26.0 · 26.1 — 회귀 보고됨 (포럼 다수 사례, 26.2 이상에서 수정 예정)',
        '안 들리면 페이지를 Safari 탭으로 열어 보세요.',
      );
    }
  } else {
    lines.push(
      '',
      '단말기에 중국어(zh-CN) 음성이 설치되어 있는지 확인해 주세요.',
    );
  }
  // voiceschanged 이벤트는 Chrome에서 비동기로 도착 — 동기 getVoices()는
  // 음성팩이 실제로 설치돼 있어도 첫 호출에서 빈 배열을 반환할 수 있다.
  // awaitVoices()로 확정한 뒤 표시해야 "감지된 중국어 음성: 0개" 오표시 회피.
  const allVoices = await awaitVoices();
  const zhVoices = allVoices.filter((v) => v.lang.toLowerCase().startsWith('zh'));
  lines.push('', `감지된 중국어 음성: ${zhVoices.length}개`);
  lines.push('', '※ [확인]을 누르면 도움말 페이지로 이동해 자세한 진단을 볼 수 있어요.');
  return lines.join('\n');
}

type Props = {
  text: string;
  label?: string;
  stopLabel?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'default' | 'brand';
  shape?: 'circle' | 'pill';
  className?: string;
};

const SIZES = {
  xs: { dim: 'w-8 h-8', icon: 16 },
  sm: { dim: 'w-9 h-9', icon: 16 },
  md: { dim: 'w-11 h-11', icon: 18 },
  lg: { dim: 'w-10 h-10', icon: 20 },
} as const;

export default function TTSButton({
  text,
  label = '소리 듣기',
  stopLabel,
  size = 'md',
  variant = 'default',
  shape = 'circle',
  className,
}: Props): JSX.Element | null {
  const [speaking, setSpeaking] = useState(false);
  const navigate = useNavigate();
  const ttsRate = useSettings((s) => s.ttsRate);
  const ttsVoiceURI = useSettings((s) => s.ttsVoiceURI);
  const userMode = useSettings((s) => s.userMode);
  const speakingRef = useRef(false);
  // userMode null(미선택)은 'recorded'와 동일하게 처리 — 가장 안정적.
  const voiceMode: 'device' | 'recorded' = userMode === 'device' ? 'device' : 'recorded';

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  useEffect(() => {
    return () => {
      if (speakingRef.current) stop();
    };
  }, []);

  // userMode가 바뀌면 환경이 달라진 것 — error guard 초기화해서
  // 새 모드에서 한 번 더 진단 다이얼로그를 띄울 수 있게 한다.
  //
  // 또한 재생 중에 모드가 바뀌면 settings.setUserMode → tts.stop() 호출로
  // speakEpoch가 증가해 현재 utterance의 onEnd/onError가 stale로 무시된다.
  // 그 결과 setSpeaking(false)가 영원히 호출되지 않아 정지 아이콘이 stuck.
  //   → 모드 변경 시 즉시 로컬 speaking을 false로 리셋 (A1).
  useEffect(() => {
    resetTtsErrorGuard();
    if (speakingRef.current) {
      setSpeaking(false);
    }
  }, [userMode]);

  if (!isSupported()) return null;

  // 클릭 직전(mousedown/touchstart)에 mp3 prefetch — 첫 클릭에서
  // play()가 cold network로 실패하던 문제를 줄인다.
  // click 이벤트보다 50~150ms 빨리 발생하므로 그 사이 audio buffer 시작.
  // device 모드는 mp3를 안 쓰므로 prefetchAudio가 내부 no-op.
  const onPointerDown = (): void => {
    if (speakingRef.current) return;
    prefetchAudio(text, voiceMode);
  };

  const onClick = (): void => {
    unlock();
    if (speaking) {
      stop();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speak(text, {
      rate: ttsRate,
      voiceURI: ttsVoiceURI ?? undefined,
      voiceMode,
      onEnd: () => {
        setSpeaking(false);
        // 한 번이라도 정상 재생됐다면 환경은 정상 — 에러 guard 해제.
        resetTtsErrorGuard();
      },
      onError: (e) => {
        setSpeaking(false);
        // 'canceled' / 'interrupted'는 사용자가 중지한 정상 흐름
        if (e?.error === 'canceled' || e?.error === 'interrupted') return;
        if (!shouldShowTtsError()) return;
        markTtsErrorShown();
        // 비동기 — awaitVoices()로 voiceschanged 도착까지 대기 후 표시.
        // 동기 alert가 즉시 뜨던 기존 흐름에서는 음성팩이 설치돼 있어도
        // "0개"로 나오는 false-negative가 있었음.
        void ttsErrorMessage(e).then((msg) => {
          const goHelp = confirm(msg + '\n\n도움말 페이지로 이동할까요?');
          if (goHelp) navigate('/help');
        });
      },
    });
  };

  const { dim, icon: sizeIcon } = SIZES[size];
  const isPill = shape === 'pill';
  const icon = isPill ? 16 : sizeIcon;
  const accessibleLabel = speaking && stopLabel ? stopLabel : label;
  const stateClass =
    variant === 'brand'
      ? 'border-primary bg-primary text-white hover:bg-primary/90'
      : speaking
        ? 'bg-primary text-white border-primary'
        : 'bg-surface text-primary border-divider hover:bg-primary-soft';
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={onPointerDown}
      aria-label={accessibleLabel}
      title={accessibleLabel}
      aria-pressed={speaking}
      className={cn(
        'inline-flex shrink-0 items-center justify-center border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
        isPill ? 'h-9 gap-1.5 rounded-full px-3 text-sm font-semibold' : cn('rounded-full', dim),
        stateClass,
        className,
      )}
    >
      {speaking ? <Square size={icon} aria-hidden /> : <Volume2 size={icon} aria-hidden />}
      {isPill && <span>{accessibleLabel}</span>}
    </button>
  );
}
