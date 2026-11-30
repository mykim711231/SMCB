import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Search, HelpCircle, ArrowRight, AlertTriangle, Type, GraduationCap, Share2, Copy, Check, QrCode, ExternalLink, CalendarDays } from 'lucide-react';
import { META } from '@/data/loaders';
import { useProgress, progressPercent } from '@/stores/progress';
import InstallPrompt from '@/components/InstallPrompt';
import OnboardingCard from '@/components/OnboardingCard';
import DeviceVoiceMissingBanner from '@/components/DeviceVoiceMissingBanner';
import VoiceSetupBanner from '@/components/VoiceSetupBanner';
import RecordedAudioMissingBanner from '@/components/RecordedAudioMissingBanner';
import InviteQrModal from '@/components/InviteQrModal';
import { isInAppBrowser } from '@/lib/inapp';
import type { InAppKind } from '@/lib/inapp';

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * 숨김 textarea + document.execCommand('copy') 폴백.
 *   - iOS Safari/카톡 인앱 등 navigator.clipboard가 막힌 환경에서 동작.
 *   - 반드시 사용자 제스처(click) 안에서 호출되어야 함.
 */
function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  // 화면에는 보이지 않지만 select() 가 동작하도록 화면 안에는 두되 opacity 0
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '0';
  ta.style.width = '1px';
  ta.style.height = '1px';
  ta.style.opacity = '0';
  ta.style.pointerEvents = 'none';
  document.body.appendChild(ta);

  // iOS Safari 는 textarea.select() 만으로 selection 이 안 잡혀, range 로 선택해야 함.
  const isIOS = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS) {
    const range = document.createRange();
    range.selectNodeContents(ta);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    ta.setSelectionRange(0, text.length);
  } else {
    ta.focus();
    ta.select();
  }

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

/**
 * 클립보드 복사 — 두 단계 폴백:
 *   1) navigator.clipboard.writeText (modern, HTTPS / secure context)
 *   2) execCommand('copy') (legacy, 인앱 브라우저 호환)
 *
 * 하나라도 성공하면 'copied'. 사용자 제스처(click) 안에서 호출되어야 함.
 */
async function copyToClipboard(text: string): Promise<'copied' | 'failed'> {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  if (nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text);
      return 'copied';
    } catch {
      // fall through to legacy
    }
  }
  if (legacyCopy(text)) return 'copied';
  return 'failed';
}

/**
 * 인앱 브라우저에서 외부 브라우저로 빠져나가는 URL.
 *
 * ▣ iOS — 앱별 전용 스킴이 유일한 방법
 *   - kakao: kakaotalk://web/openExternal?url=… (iOS 카카오톡의 ?openExternalBrowser=1 미지원 우회)
 *   - naver: naversearchapp://inappbrowser?url=…&target=external
 *   - line:  line://msg/openExternal/url?url=…
 *   - facebook / instagram: 신뢰 가능한 스킴 없음 → null (복사 폴백만 노출)
 *
 * ▣ Android — Chrome Intent URI 가 거의 모든 WebView 에서 동작
 *   - 형식: intent://[host+path]#Intent;scheme=https;package=com.android.chrome;…end
 *   - browser_fallback_url 로 Chrome 미설치 시 폴백
 *   - 단, Kakao 는 자체 스킴이 더 안정적 (Intent 가 일부 기기에서 차단되는 사례 보고)
 *   - 안드로이드 카카오톡은 ?openExternalBrowser=1 로 이미 자동 분기되지만,
 *     인앱 안에서 페이지 이동·재방문 시 쿼리가 사라진 경우를 대비해 버튼도 제공.
 */
function externalOpenUrl(
  kind: InAppKind,
  url: string,
  device: { ios: boolean; android: boolean },
): string | null {
  const encoded = encodeURIComponent(url);

  if (device.ios) {
    switch (kind) {
      case 'kakao':
        return `kakaotalk://web/openExternal?url=${encoded}`;
      case 'naver':
        return `naversearchapp://inappbrowser?url=${encoded}&target=external&version=6`;
      default:
        return null;
    }
  }

  if (device.android) {
    if (kind === 'kakao') {
      return `kakaotalk://web/openExternal?url=${encoded}`;
    }
    // Chrome 강제 실행 Intent — naver/line/facebook/instagram 모두 동작.
    // [scheme]://[host+path] 부분만 남기고 #Intent;…;end 로 패키지 지정.
    const hostPath = url.replace(/^https?:\/\//, '');
    return `intent://${hostPath}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encoded};end`;
  }

  return null;
}

function InAppBrowserBanner({ kind, label }: { kind: InAppKind; label: string }): JSX.Element {
  const [copied, setCopied] = useState(false);
  const ios = isIOSDevice();
  const android = isAndroidDevice();
  // 'Safari'는 받침 없음 → 를/로, 'Chrome'은 마지막 음 [m] 받침 → 을/으로
  const browserName = ios ? 'Safari' : 'Chrome';
  const objectParticle = ios ? '를' : '을';   // …을/를 열기
  const directionParticle = ios ? '로' : '으로'; // …(으)로 열기

  const externalUrl = externalOpenUrl(kind, INVITE_URL, { ios, android });

  const copyUrl = async (): Promise<void> => {
    // 주소창에 그대로 붙여넣을 수 있도록 클립보드에는 깨끗한 URL 만 넣는다.
    // 안내문은 이 배너의 본문에 이미 시각적으로 표시되어 있어, 클립보드에 추가하면
    // 사용자가 주소창에 붙여넣을 때 URL 앞에 한글이 끼어 주소창이 검색 쿼리로
    // 처리하는 문제가 생긴다.
    const r = await copyToClipboard(INVITE_URL);
    if (r !== 'copied') return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 3000);
  };

  // 외부 브라우저 스킴 호출 — iOS 카카오톡에서 ?openExternalBrowser=1 가 무시되는
  // 문제를 우회하는 유일한 신뢰 가능한 방법. <a href=…> 로 두면 클릭이 사용자 제스처로
  // 인정되어 일부 환경(iOS 13+)에서 스킴 차단을 우회하기 쉽다.
  const openExternal = (): void => {
    if (!externalUrl) return;
    window.location.href = externalUrl;
  };

  return (
    <section className="rounded-2xl border-2 border-accent bg-accent/10 p-4 sm:p-5">
      <p className="font-bold text-fg inline-flex items-center gap-1.5">
        <AlertTriangle size={18} aria-hidden /> {label} 내장 브라우저로 열려 있어요
      </p>
      <p className="text-sm text-fg/90 mt-2">
        이 화면에서는 <b>음성 재생·앱 설치·오프라인 사용</b>이 동작하지 않습니다.
      </p>

      {/* 외부 브라우저로 한 번에 빠져나가는 빠른 경로 — 카톡/네이버에서만 노출.
          페이스북·인스타그램은 신뢰 가능한 스킴이 없어 아래 복사 흐름으로 폴백. */}
      {externalUrl && (
        <div className="mt-3">
          <button
            type="button"
            onClick={openExternal}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-accent text-white text-base font-bold px-5 py-3 shadow-sm active:scale-[0.98] transition-transform"
            aria-label={`${browserName}${objectParticle} 바로 열기`}
          >
            <ExternalLink size={18} aria-hidden />
            {browserName}{objectParticle} 바로 열기
          </button>
          <p className="text-xs text-muted mt-1.5 text-center">
            버튼이 동작하지 않으면 아래 <b>주소 복사하기</b>로 진행하세요.
          </p>
        </div>
      )}

      <p className="text-sm text-fg mt-4 font-semibold">▸ 또는 직접 열기</p>
      <ol className="list-decimal pl-5 text-sm text-fg/90 space-y-1 mt-1">
        <li>아래 <b>주소 복사하기</b> 버튼을 누르세요.</li>
        <li>홈 화면에서 <b>{browserName}</b>{ios ? ' (나침반 아이콘)' : ''}{objectParticle} 여세요.</li>
        <li>{browserName} <b>주소창을 길게 눌러 → 붙여넣기 → 이동</b>.</li>
      </ol>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void copyUrl()}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-accent text-accent bg-surface text-sm font-semibold px-4 py-2"
          aria-label="앱 주소를 클립보드에 복사"
        >
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
          {copied ? '복사됨!' : '주소 복사하기'}
        </button>
        {copied && (
          <span role="status" aria-live="polite" className="text-xs text-fg/80">
            이제 {browserName}{objectParticle} 열어 주소창에 붙여넣어 주세요
          </span>
        )}
      </div>

      <p className="text-xs text-muted mt-3">
        또는 화면 <b>오른쪽 위 ⋮ 메뉴</b> → <b>"{browserName}{directionParticle} 열기"</b>를 눌러도 됩니다.
      </p>
    </section>
  );
}

/**
 * 카카오톡 등으로 공유할 초청 메시지.
 *   - 모바일: Web Share API → 시스템 공유 시트(카카오톡 포함)
 *   - 데스크탑/미지원: clipboard 복사 → 사용자가 카카오톡 PC 채팅창에 붙여넣기
 *
 * README의 "설치 초청 메시지" 본문과 동일하게 유지 — 두 곳을 같이 갱신해야
 * 사용자가 어디서 복사하든 같은 내용이 전달된다.
 */
const INVITE_URL = 'https://mykim711231.github.io/SMCB/';
/**
 * 카카오톡 채팅방에서 누를 때 안드로이드 카카오톡 인앱 브라우저를 우회해
 * Chrome(기본 브라우저)으로 자동 진입하도록 ?openExternalBrowser=1 쿼리를 붙인다.
 *   - Android 카카오톡: 자동으로 외부 브라우저로 열림.
 *   - iOS 카카오톡: 쿼리는 무시되며 인앱 브라우저로 열리지만, 그쪽은 배너의
 *     "주소 복사하기" 버튼으로 Safari 이동을 유도한다.
 *   - PWA 설치 후에는 쿼리 파라미터가 무관하므로 안전.
 */
const INVITE_URL_SHARE = `${INVITE_URL}?openExternalBrowser=1`;
const INVITE_MESSAGE = `─────────────────
◈ 중국어 학습 앱 안내
─────────────────

북경 표준어(普通话) 기반
본문 읽기 · 발음 듣기(TTS) 한 번에!

◇ 설치 후 인터넷 없이 사용 가능
◇ 데이터 걱정 없이 언제 어디서든

↗ ${INVITE_URL_SHARE}
※ iPhone에서 열리지 않으면 위 주소를 복사하여 Safari에 붙여넣어 여세요.

▍설치 방법
① Android  ›  메뉴(⋮) → 홈 화면에 추가
② iPhone   ›  공유(↑) → 홈 화면에 추가
③ PC       ›  주소창 오른쪽 ⊕ → 설치
─────────────────`;

/**
 * 시스템 공유 시트를 띄우지 않고 항상 클립보드에 복사한다.
 * 어르신께 환경별로 다른 UX(시트/취소/실패)가 나타나면 혼란스럽기 때문에,
 * 모바일·데스크탑 동일하게 "복사됨 토스트 + 본인이 카톡/문자에 붙여넣기" 흐름으로 통일.
 */
async function shareInvite(): Promise<'copied' | 'failed'> {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  if (!nav?.clipboard?.writeText) return 'failed';
  try {
    await nav.clipboard.writeText(INVITE_MESSAGE);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export default function Home(): JSX.Element {
  const byId = useProgress((s) => s.byId);
  const lastId = useProgress((s) => s.lastLessonId);
  const total = META.length;
  const pct = progressPercent(byId, total);
  const done = Object.values(byId).filter((p) => p.read).length;

  const lastMeta = lastId ? META.find((m) => m.id === lastId) : undefined;
  const inApp = isInAppBrowser();
  const standalone = isStandaloneMode();

  const [inviteToast, setInviteToast] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const onShareClick = async (): Promise<void> => {
    const r = await shareInvite();
    if (r === 'copied') setInviteToast('초청 메시지가 복사되었어요. 원하는 곳에 붙여넣어 보내세요.');
    else setInviteToast('복사에 실패했어요. 주소를 직접 알려 주세요: ' + INVITE_URL);
    window.setTimeout(() => setInviteToast(null), 4000);
  };

  return (
    <div className="space-y-6">
      {inApp.kind && inApp.label && <InAppBrowserBanner kind={inApp.kind} label={inApp.label} />}
      {!inApp.label && <OnboardingCard />}
      {!inApp.label && <DeviceVoiceMissingBanner />}
      {!inApp.label && <VoiceSetupBanner locale="zh-CN" languageLabel="중국어" settingsTo="/settings" variant="token" onlyWhenBasic />}
      {!inApp.label && <RecordedAudioMissingBanner />}
      {!standalone && !inApp.label && <InstallPrompt defaultExpanded />}

      <section className="rounded-2xl border border-accent/50 bg-accent/10 p-4 text-sm text-fg">
        <p className="flex items-start gap-2 font-semibold">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          단어 뜻은 학습용으로 제공됩니다.
        </p>
      </section>

      <section className="rounded-2xl bg-primary text-white p-5 sm:p-6 shadow-sm">
        <p className="text-xs uppercase tracking-wider opacity-80">
          새문안교회
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold mt-1 leading-tight">
          중국어 성경반 (중급)
        </h1>
        <p className="text-sm opacity-90 mt-2">
          한자 · 병음 · 한국어 토글, 단말기 내장 TTS로 듣고 따라하기.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link
            to={lastMeta ? `/lesson/${lastMeta.id}` : '/toc'}
            className="inline-flex items-center gap-1.5 rounded-full bg-white text-primary text-sm font-semibold px-4 py-2"
          >
            {lastMeta ? '이어서 학습' : '학습 시작'} <ArrowRight size={16} aria-hidden />
          </Link>
          <Link
            to="/toc"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 text-white text-sm font-semibold px-4 py-2 border border-white/30"
          >
            전체 목차
          </Link>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onShareClick()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/20 text-white text-sm font-semibold px-4 py-2 border border-white/50"
              aria-label="초청 메시지 공유"
            >
              <Share2 size={16} aria-hidden /> 초청 하기
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white text-primary text-sm font-semibold px-4 py-2"
              aria-label="QR 코드로 초청하기"
            >
              <QrCode size={16} aria-hidden /> QR 코드
            </button>
          </div>
        </div>
        {inviteToast && (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 text-xs bg-white/15 border border-white/30 rounded-lg px-3 py-2"
          >
            {inviteToast}
          </p>
        )}
      </section>

      <section className="rounded-2xl bg-surface border border-divider p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h2 className="text-base font-bold text-fg">학습 진도</h2>
          <span className="text-sm text-muted">{done}/{total} 과 ({pct}%)</span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="w-full h-2 rounded-full bg-divider overflow-hidden"
        >
          <div className="h-full bg-success transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        {lastMeta && (
          <p className="text-sm text-muted mt-3">
            최근:{' '}
            <Link to={`/lesson/${lastMeta.id}`} className="text-primary font-medium underline">
              {lastMeta.titleKo} · {lastMeta.titleZh}
            </Link>
          </p>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3">
        <QuickCard to="/toc" icon={<BookOpen size={20} aria-hidden />} title="목차" subtitle="65과 전체" />
        <QuickCard to="/search" icon={<Search size={20} aria-hidden />} title="검색" subtitle="한자·병음·한글" />
        <QuickCard to="/learn" icon={<GraduationCap size={20} aria-hidden />} title="학습" subtitle="단계 듣기·이어듣기·문장·플래시 등" />
        <QuickCard to="/hanzi" icon={<Type size={20} aria-hidden />} title="한자 인덱스" subtitle="글자별 단어" />
        <QuickCard to="/help" icon={<HelpCircle size={20} aria-hidden />} title="도움말" subtitle="음성·설치·FAQ" />
      </section>

      <section className="rounded-2xl border border-divider bg-surface p-3 sm:p-5">
        <h2 id="weekly-chinese-meetings" className="mb-3 flex items-center gap-2.5 text-base font-bold text-fg">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <CalendarDays size={18} aria-hidden />
          </span>
          매주 중국어 성경공부 모임
        </h2>
        <div className="overflow-hidden rounded-xl border border-divider">
          <table aria-labelledby="weekly-chinese-meetings" className="w-full text-left text-sm text-fg">
            <thead className="bg-primary-soft/60">
              <tr>
                <th scope="col" className="px-2 py-2.5 font-semibold sm:px-4">반</th>
                <th scope="col" className="px-2 py-2.5 font-semibold sm:px-4">시간</th>
                <th scope="col" className="px-2 py-2.5 font-semibold sm:px-4">장소</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider border-t border-divider">
              {[
                { level: '(초급)', start: '12:00', end: '13:00', room: '911호' },
                { level: '(중급)', start: '13:00', end: '14:00', room: '911호' },
                { level: '(고급)', start: '11:00', end: '12:00', room: 'B412호' },
                { level: ' 어린이(초급,중급)', start: '11:00', end: '12:30', room: 'B311호' },
              ].map(({ level, start, end, room }) => (
                <tr key={level} className="even:bg-bg">
                  <th scope="row" className="break-keep px-2 py-2.5 font-semibold sm:px-4">
                    중국어 성경공부<span className="block text-xs font-medium text-muted sm:inline sm:text-sm">{level}</span>
                  </th>
                  <td className="px-2 py-2.5 tabular-nums sm:px-4">
                    <time dateTime={start}>{start}</time><span aria-hidden>–</span><span className="sr-only">부터 </span><wbr />
                    <time dateTime={end}>{end}</time><span className="sr-only">까지</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 font-medium sm:px-4">{room}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl bg-surface border border-divider p-4 sm:p-5">
        <h2 className="text-base font-bold text-fg mb-2">신앙고백 · 기도</h2>
        <ul className="divide-y divide-divider">
          {[
            { id: 'appendix3', title: '사도신경', zh: '使徒信经' },
            { id: 'appendix4', title: '주기도문', zh: '主祷文' },
          ].map((a) => (
            <li key={a.id}>
              <Link
                to={`/appendix/${a.id}`}
                className="flex items-center justify-between py-3 text-fg hover:text-primary"
              >
                <span className="flex flex-col">
                  <span>{a.title}</span>
                  <span className="text-xs text-muted">{a.zh}</span>
                </span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-surface border border-divider p-4 sm:p-5">
        <h2 className="text-base font-bold text-fg mb-2">발음</h2>
        <ul className="divide-y divide-divider">
          {[
            { id: 'pronunciation1', title: '발음표', zh: '发音表' },
            { id: 'pronunciation2', title: '성조 변화', zh: '声调变化' },
            { id: 'pronunciation3', title: '병음 표기 규칙', zh: '拼写规则' },
          ].map((a) => (
            <li key={a.id}>
              <Link
                to={`/appendix/${a.id}`}
                className="flex items-center justify-between py-3 text-fg hover:text-primary"
              >
                <span className="flex flex-col">
                  <span>{a.title}</span>
                  <span className="text-xs text-muted">{a.zh}</span>
                </span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-surface border border-divider p-4 sm:p-5">
        <h2 className="text-base font-bold text-fg mb-2">교재 부록</h2>
        <ul className="divide-y divide-divider">
          {[
            { id: 'appendix1', title: '중국어 기독교 어휘표', zh: '中文基督教词汇表' },
            { id: 'appendix2', title: '중국 문화 배경과 선교', zh: '中国文化背景与宣教' },
          ].map((a) => (
            <li key={a.id}>
              <Link
                to={`/appendix/${a.id}`}
                className="flex items-center justify-between py-3 text-fg hover:text-primary"
              >
                <span className="flex flex-col">
                  <span>{a.title}</span>
                  <span className="text-xs text-muted">{a.zh}</span>
                </span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {qrOpen && <InviteQrModal url={INVITE_URL} onClose={() => setQrOpen(false)} />}
    </div>
  );
}

function QuickCard(props: {
  to: string;
  icon: JSX.Element;
  title: string;
  subtitle: string;
}): JSX.Element {
  return (
    <Link
      to={props.to}
      className="rounded-2xl bg-surface border border-divider p-4 flex flex-col gap-1 active:scale-[0.98] transition-transform"
    >
      <span className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-primary-soft text-primary">
        {props.icon}
      </span>
      <p className="text-sm font-bold text-fg mt-1">{props.title}</p>
      <p className="text-xs text-muted">{props.subtitle}</p>
    </Link>
  );
}
