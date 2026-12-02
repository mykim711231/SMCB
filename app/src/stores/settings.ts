/**
 * App-wide settings: theme, font size, visibility toggles, TTS prefs, flashcards.
 * Persisted to IndexedDB via idb-keyval — survives reload + offline.
 *
 * 키 버전: settings:v2 (v1에서 자동 마이그레이션, 신규 플래시카드 필드 기본값 채움)
 */
import { create } from 'zustand';
import { dbGet, dbSet } from '@/lib/db';
import type { SRSAlgorithm } from '@/stores/srs';
import { normalizeChunkLevel as normalizeChunkLevelValue, type ChunkLevel } from '@/lib/chunkMarks';

export type Theme = 'light' | 'dark' | 'system' | 'sepia' | 'warmdark';
export type FontSize = 'md' | 'lg' | 'xl';
/** 청색광 차단 단계. 0=끄기, 1=약하게, 2=보통, 3=강하게. */
export type BlueLightLevel = 0 | 1 | 2 | 3;

export type FlashcardDirection = 'zh2ko' | 'ko2zh' | 'mixed';
export type FlashcardGrades = 2 | 4;
export type FlashcardCardTypes = {
  vocab: boolean;
  example: boolean;
  verse: boolean;
  dialog: boolean;
  scenario: boolean;
};

/**
 * 음성 재생 방식.
 *  - null     : 아직 선택하지 않음 (기기 음성으로 재생하고 Home에서 선택 안내 표시)
 *  - device   : 기기 음성 — 단말기 TTS만 사용 (매니페스트 mp3 우회)
 *               데이터 사용량이 적고 기기 음성팩이 잘 설치된 환경에 적합.
 *  - recorded : 녹음 음성 — 미리 녹음된 mp3 우선 (manifest miss는 단말기 TTS로 fallback)
 *               오프라인 안정성·음질 일관성을 우선할 때. 첫 진입 시 일괄 다운로드 권유.
 *
 * 라벨링 결정: "일반/어르신" 같은 사용자 분류 대신 기능 자체로 표기한다 —
 * 어떤 분이든 어색함 없이 선택할 수 있도록. 모드는 글자크기/속도/autoplay에
 * 영향 없음.
 */
export type UserMode = 'device' | 'recorded' | null;

/**
 * mp3 일괄 다운로드 상태.
 *  - idle : 시작 전
 *  - downloading : 진행 중 (ttsBulkProgress 참조)
 *  - done : 전부 캐시 성공
 *  - partial : 일부 실패 (네트워크 끊김 등) — 재시도 가능
 *  - skipped : "나중에" 선택 (Home 카드 닫힘, Settings에서 재시작 가능)
 */
export type TTSBulkStatus = 'idle' | 'downloading' | 'done' | 'partial' | 'skipped';

export type SettingsState = {
  // 화면
  theme: Theme;
  fontSize: FontSize;
  showHanzi: boolean;
  showPinyin: boolean;
  showKorean: boolean;
  /** Per-character pinyin ruby (Naver/Pagoda style). Requires both hanzi+pinyin on. */
  rubyPinyin: boolean;
  /** 끊어 읽기 표시 단계 — off / word(단어) / phrase(구) / clause(절). */
  chunkLevel: ChunkLevel;
  /** 청색광 차단(블루라이트 필터) 단계. 0=끄기 / 1~3 단계별로 호박색 multiply 오버레이 강도 ↑. */
  blueLight: BlueLightLevel;
  keepAwake: boolean;
  wifiOnlyDownloads: boolean;
  // TTS
  ttsRate: number;
  ttsVolume: number;
  ttsVoiceURI: string | null;
  /** 중국어 뒤에 한국어 뜻을 읽는다. */
  koVoice: boolean;
  /**
   * 중국어와 한국어 뜻을 읽는 순서.
   *   - after  : 원문 → 한국어 (기본)
   *   - before : 한국어 → 원문
   * koVoice가 꺼져 있으면 적용되지 않는다.
   */
  koOrder: 'after' | 'before';
  koRate: number;
  koVoiceUri: string | null;
  // 플래시카드
  fcAlgorithm: SRSAlgorithm;
  fcGrades: FlashcardGrades;
  fcDirection: FlashcardDirection;
  fcAutoplay: boolean;
  fcCardTypes: FlashcardCardTypes;
  /**
   * 최소 대조쌍 듣기 게임에서 발음표(lesson.pronunciation) 단음절도 풀에 포함할지.
   * default false — 기본은 vocab만. 발음 변별을 더 폭넓게 연습하고 싶을 때 켠다.
   * pron 항목은 SRS 카드가 없어 그레이딩되지 않고 게임 풀에만 들어간다.
   */
  fcPronInPairs: boolean;
  /**
   * 부록1(中文基督教词汇表)의 80+ 기독교 용어를 Flashcards/Quiz 학습 풀에 포함할지.
   * default false — 65과의 본 vocab만 우선. 켜면 부록 vocab도 SRS 카드(lessonId="appendix1")로
   * 동일하게 그레이딩되어 통상 학습 흐름에 합류한다.
   */
  fcAppendixVocab: boolean;
  // 마라톤 모드 (Learn/?mode=marathon)
  /** 마라톤 재생 대상 영역. 권/과 순서로 모아 zh를 순차 재생한다. */
  marathonAreas: { body: boolean; vocab: boolean; example: boolean; bible: boolean; dialog: boolean; scenario: boolean };
  /** 마라톤 화면에서 한자/병음/한국어 표시 여부. TTS는 항상 zh로 재생. */
  marathonShow: { zh: boolean; pinyin: boolean; ko: boolean };
  /** 단계 듣기 '나눠 듣기' — 전체 목록을 1~3단계로 한 바퀴, 4~7단계로 다시 한 바퀴. */
  stagedSplit: boolean;
  // 사용 방식 + 음성 일괄 다운로드
  userMode: UserMode;
  ttsBulkStatus: TTSBulkStatus;
  ttsBulkProgress: { done: number; total: number };
  hydrated: boolean;

  setTheme: (t: Theme) => void;
  setFontSize: (s: FontSize) => void;
  toggleHanzi: () => void;
  togglePinyin: () => void;
  toggleKorean: () => void;
  toggleRubyPinyin: () => void;
  setChunkLevel: (l: ChunkLevel) => void;
  setBlueLight: (level: BlueLightLevel) => void;
  setKeepAwake: (v: boolean) => void;
  setWifiOnlyDownloads: (v: boolean) => void;
  setTTSRate: (n: number) => void;
  setTTSVolume: (n: number) => void;
  setTTSVoiceURI: (uri: string | null) => void;
  setKoVoice: (v: boolean) => void;
  setKoOrder: (o: 'after' | 'before') => void;
  setKoRate: (n: number) => void;
  setKoVoiceUri: (uri: string | null) => void;
  setFcAlgorithm: (a: SRSAlgorithm) => void;
  setFcGrades: (g: FlashcardGrades) => void;
  setFcDirection: (d: FlashcardDirection) => void;
  setFcAutoplay: (b: boolean) => void;
  setFcCardTypes: (t: FlashcardCardTypes) => void;
  setFcPronInPairs: (b: boolean) => void;
  setFcAppendixVocab: (b: boolean) => void;
  setMarathonAreas: (a: SettingsState['marathonAreas']) => void;
  setMarathonShow: (s: SettingsState['marathonShow']) => void;
  setStagedSplit: (b: boolean) => void;
  setUserMode: (m: UserMode) => void;
  setTTSBulkStatus: (s: TTSBulkStatus) => void;
  setTTSBulkProgress: (p: { done: number; total: number }) => void;
  hydrate: () => Promise<void>;
};

const DB_KEY = 'settings:v2';
const DB_KEY_LEGACY = 'settings:v1';

const DEFAULTS = {
  theme: 'light' as Theme,
  fontSize: 'md' as FontSize,
  showHanzi: true,
  showPinyin: true,
  showKorean: true,
  rubyPinyin: true,
  chunkLevel: 'off' as ChunkLevel,
  blueLight: 0 as BlueLightLevel,
  keepAwake: false,
  wifiOnlyDownloads: false,
  ttsRate: 1,
  ttsVolume: 1,
  ttsVoiceURI: null as string | null,
  koVoice: true,
  koOrder: 'after' as 'after' | 'before',
  koRate: 1,
  koVoiceUri: null as string | null,
  fcAlgorithm: 'leitner' as SRSAlgorithm,
  fcGrades: 2 as FlashcardGrades,
  fcDirection: 'zh2ko' as FlashcardDirection,
  fcAutoplay: true,
  fcCardTypes: { vocab: true, example: true, verse: true, dialog: true, scenario: true } as FlashcardCardTypes,
  fcPronInPairs: true,
  fcAppendixVocab: true,
  marathonAreas: { body: true, vocab: true, example: true, bible: true, dialog: true, scenario: true },
  marathonShow: { zh: true, pinyin: true, ko: true },
  stagedSplit: false,
  userMode: null as UserMode,
  ttsBulkStatus: 'idle' as TTSBulkStatus,
  ttsBulkProgress: { done: 0, total: 0 } as { done: number; total: number },
};

type Persisted = Omit<
  SettingsState,
  | 'hydrated'
  | 'setTheme' | 'setFontSize'
  | 'toggleHanzi' | 'togglePinyin' | 'toggleKorean' | 'toggleRubyPinyin' | 'setChunkLevel' | 'setBlueLight'
  | 'setTTSRate' | 'setTTSVoiceURI' | 'setTTSVolume' | 'setKeepAwake' | 'setWifiOnlyDownloads' | 'setKoVoice' | 'setKoOrder' | 'setKoRate' | 'setKoVoiceUri'
  | 'setFcAlgorithm' | 'setFcGrades' | 'setFcDirection' | 'setFcAutoplay'
  | 'setFcCardTypes'
  | 'setFcPronInPairs' | 'setFcAppendixVocab'
  | 'setMarathonAreas' | 'setMarathonShow' | 'setStagedSplit'
  | 'setUserMode' | 'setTTSBulkStatus' | 'setTTSBulkProgress'
  | 'hydrate'
>;

function pickPersisted(s: SettingsState): Persisted {
  return {
    theme: s.theme,
    fontSize: s.fontSize,
    showHanzi: s.showHanzi,
    showPinyin: s.showPinyin,
    showKorean: s.showKorean,
    rubyPinyin: s.rubyPinyin,
    chunkLevel: s.chunkLevel,
    blueLight: s.blueLight,
    keepAwake: s.keepAwake,
    wifiOnlyDownloads: s.wifiOnlyDownloads,
    ttsRate: s.ttsRate,
    ttsVolume: s.ttsVolume,
    ttsVoiceURI: s.ttsVoiceURI,
    koVoice: s.koVoice,
    koOrder: s.koOrder,
    koRate: s.koRate,
    koVoiceUri: s.koVoiceUri,
    fcAlgorithm: s.fcAlgorithm,
    fcGrades: s.fcGrades,
    fcDirection: s.fcDirection,
    fcAutoplay: s.fcAutoplay,
    fcCardTypes: s.fcCardTypes,
    fcPronInPairs: s.fcPronInPairs,
    fcAppendixVocab: s.fcAppendixVocab,
    marathonAreas: s.marathonAreas,
    marathonShow: s.marathonShow,
    stagedSplit: s.stagedSplit,
    userMode: s.userMode,
    ttsBulkStatus: s.ttsBulkStatus,
    ttsBulkProgress: s.ttsBulkProgress,
  };
}

async function persist(s: SettingsState): Promise<void> {
  await dbSet(DB_KEY, pickPersisted(s));
}

// 구버전 userMode 값('general'/'senior') → 신버전('device'/'recorded') 매핑.
// 라벨 변경(어르신 → 녹음 음성)으로 enum이 바뀌었지만 IDB에 남은 옛 값이
// 타입 가드를 통과하지 못해 UI가 깨지지 않도록 hydrate에서 한 번 정규화한다.
function migrateUserMode<T extends { userMode: unknown }>(s: T): T {
  const v = s.userMode as string | null | undefined;
  if (v === 'general') return { ...s, userMode: 'device' };
  if (v === 'senior') return { ...s, userMode: 'recorded' };
  if (v === 'device' || v === 'recorded' || v === null) return s;
  return { ...s, userMode: null };
}

// 다운로드 중 앱이 종료/탭이 닫혔다면 다음 hydrate 시 'downloading'이 남아 있다.
// 이 상태는 UX상 영원히 "받는 중"으로 보이는 stale 상태이므로 'skipped'로 정규화.
// 진행률은 그대로 보존(부분 완료 표시).
function normalizeBulkStatus<T extends { ttsBulkStatus: unknown }>(s: T): T {
  const v = s.ttsBulkStatus as string | undefined;
  if (v === 'downloading') return { ...s, ttsBulkStatus: 'skipped' };
  return s;
}

// 청색광 차단이 boolean(true/false)이던 구버전 값을 4단계 레벨로 정규화한다.
//   true → 2(보통), false → 0(끄기). 숫자는 0~3로 클램프, 그 외는 0.
function normalizeBlueLight<T extends { blueLight: unknown }>(s: T): T {
  const v = s.blueLight;
  if (v === true) return { ...s, blueLight: 2 };
  if (v === false || v == null) return { ...s, blueLight: 0 };
  const n = Math.round(Number(v));
  return { ...s, blueLight: (Number.isFinite(n) ? Math.min(3, Math.max(0, n)) : 0) as BlueLightLevel };
}

// 끊어 읽기: 초기 boolean(chunkMarks) 값이나 알 수 없는 값을 단계로 정규화.
function normalizeChunkLevel<T extends { chunkLevel: unknown }>(s: T): T {
  return { ...s, chunkLevel: normalizeChunkLevelValue(s.chunkLevel) };
}

/**
 * R8: 부팅 시 SW의 tts-audio 캐시가 실제로 채워져 있는지 비동기로 검증한다.
 *
 * 시나리오:
 *   - ttsBulkStatus === 'done'으로 IDB에 기록돼 있지만, 사용자가 브라우저
 *     데이터 청소 / Workbox 캐시 만료(R7에서 10년으로 늘렸으나 SW 교체
 *     시 generateSW의 cacheId 변경으로 cache invalidation 가능) / OS 캐시
 *     wipe 로 SW 캐시가 비었거나 크게 줄어든 상태가 될 수 있다.
 *   - 이 상태로 두면 RecordedAudioMissingBanner가 'done'을 신뢰해 노출되지
 *     않고, 사용자는 오프라인에서 묵음을 만나게 된다.
 *
 * 방식:
 *   - hydrate 종료 후 fire-and-forget으로 caches.keys()를 훑어
 *     'tts-audio'를 포함하는 캐시의 entry 수를 센다.
 *   - ttsBulkProgress.total의 80% 미만이면 'partial'로 다운그레이드한다.
 *     (소량 evict는 LRU 정상 동작이므로 80%면 충분히 보수적인 임계값.)
 *   - PWA 미지원 환경(caches 없음)/SW 미활성화 시에는 검증 자체를 skip — 기록은 그대로.
 */
async function validateBulkCache(state: SettingsState): Promise<void> {
  if (state.ttsBulkStatus !== 'done') return;
  if (typeof caches === 'undefined') return;
  const total = state.ttsBulkProgress?.total ?? 0;
  if (total === 0) return; // 기록은 done인데 total=0 → 검증할 게 없으므로 패스.
  try {
    const names = await caches.keys();
    const ttsCacheName = names.find((n) => n.includes('tts-audio'));
    if (!ttsCacheName) {
      // 'done'으로 기록됐는데 SW가 캐시를 만들지 못한 경우 — partial로.
      useSettings.setState({ ttsBulkStatus: 'partial' });
      void persist({ ...useSettings.getState() });
      return;
    }
    const cache = await caches.open(ttsCacheName);
    const keys = await cache.keys();
    if (keys.length < Math.floor(total * 0.8)) {
      useSettings.setState({
        ttsBulkStatus: 'partial',
        ttsBulkProgress: { done: keys.length, total },
      });
      void persist({ ...useSettings.getState() });
    }
  } catch {
    /* ignore — 검증은 best-effort */
  }
}

// 진행률(setTTSBulkProgress)은 2,534건 동안 매번 fire 되므로
// IDB write를 1초 throttle한다. 마지막 값은 setTTSBulkStatus(done|partial) 시
// 함께 persist되므로 누락 없음.
let progressPersistTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePersistProgress(get: () => SettingsState): void {
  if (progressPersistTimer) return;
  progressPersistTimer = setTimeout(() => {
    progressPersistTimer = null;
    void persist(get());
  }, 1000);
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...DEFAULTS,
  hydrated: false,

  setTheme: (t) => { set({ theme: t }); void persist({ ...get(), theme: t }); applyTheme(t); applyFontSize(get().fontSize); },
  setFontSize: (s) => { set({ fontSize: s }); void persist({ ...get(), fontSize: s }); applyFontSize(s); },
  toggleHanzi: () => { const v = !get().showHanzi; set({ showHanzi: v }); void persist({ ...get(), showHanzi: v }); },
  togglePinyin: () => { const v = !get().showPinyin; set({ showPinyin: v }); void persist({ ...get(), showPinyin: v }); },
  toggleKorean: () => { const v = !get().showKorean; set({ showKorean: v }); void persist({ ...get(), showKorean: v }); },
  toggleRubyPinyin: () => { const v = !get().rubyPinyin; set({ rubyPinyin: v }); void persist({ ...get(), rubyPinyin: v }); },
  setChunkLevel: (l) => { set({ chunkLevel: l }); void persist({ ...get(), chunkLevel: l }); },
  setBlueLight: (level) => { set({ blueLight: level }); void persist({ ...get(), blueLight: level }); applyBlueLight(level); },
  setTTSRate: (n) => { set({ ttsRate: n }); void persist({ ...get(), ttsRate: n }); },
  setTTSVolume: (n) => { set({ ttsVolume: n }); void persist({ ...get(), ttsVolume: n }); },
  setKeepAwake: (v) => { set({ keepAwake: v }); void persist({ ...get(), keepAwake: v }); },
  setWifiOnlyDownloads: (v) => { set({ wifiOnlyDownloads: v }); void persist({ ...get(), wifiOnlyDownloads: v }); },
  setTTSVoiceURI: (uri) => { set({ ttsVoiceURI: uri }); void persist({ ...get(), ttsVoiceURI: uri }); },
  setKoVoice: (v) => { set({ koVoice: v }); void persist({ ...get(), koVoice: v }); },
  setKoOrder: (o) => { set({ koOrder: o }); void persist({ ...get(), koOrder: o }); },
  setKoRate: (n) => { set({ koRate: n }); void persist({ ...get(), koRate: n }); },
  setKoVoiceUri: (uri) => { set({ koVoiceUri: uri }); void persist({ ...get(), koVoiceUri: uri }); },

  setFcAlgorithm: (a) => { set({ fcAlgorithm: a }); void persist({ ...get(), fcAlgorithm: a }); },
  setFcGrades: (g) => { set({ fcGrades: g }); void persist({ ...get(), fcGrades: g }); },
  setFcDirection: (d) => { set({ fcDirection: d }); void persist({ ...get(), fcDirection: d }); },
  setFcAutoplay: (b) => { set({ fcAutoplay: b }); void persist({ ...get(), fcAutoplay: b }); },
  setFcCardTypes: (t) => {
    // 모든 종류가 꺼지면 학습 불가 → vocab을 강제로 켜는 안전 가드.
    const anyOn = t.vocab || t.example || t.verse || t.dialog || t.scenario;
    const safe: FlashcardCardTypes = anyOn
      ? t
      : { vocab: true, example: false, verse: false, dialog: false, scenario: false };
    set({ fcCardTypes: safe });
    void persist({ ...get(), fcCardTypes: safe });
  },
  setFcPronInPairs: (b) => { set({ fcPronInPairs: b }); void persist({ ...get(), fcPronInPairs: b }); },
  setFcAppendixVocab: (b) => { set({ fcAppendixVocab: b }); void persist({ ...get(), fcAppendixVocab: b }); },
  setMarathonAreas: (a) => {
    // 모든 영역이 꺼지면 풀이 비어 진행이 막힘 → 본문을 강제로 켜는 안전 가드.
    const anyOn = a.body || a.vocab || a.example || a.bible || a.dialog || a.scenario;
    const safe = anyOn ? a : { ...a, body: true };
    set({ marathonAreas: safe });
    void persist({ ...get(), marathonAreas: safe });
  },
  setMarathonShow: (s2) => { set({ marathonShow: s2 }); void persist({ ...get(), marathonShow: s2 }); },
  setStagedSplit: (b) => { set({ stagedSplit: b }); void persist({ ...get(), stagedSplit: b }); },
  setUserMode: (m) => {
    // 모드 전환 시 진행 중인 음성/오디오를 즉시 종료한다.
    //   - 직전 utterance가 살아남아 새 모드와 다른 경로에서 끝나면
    //     onEnd/onError가 잘못된 모드 컨텍스트에서 발화한다.
    //   - tts.stop()은 epoch를 증가시켜 in-flight 비동기도 무효화한다.
    if (get().userMode !== m) {
      // tts는 부팅 번들에 넣지 않고 첫 사용 시점에 동적 import한다.
      void import('@/lib/tts').then(({ stop: stopTTS }) => {
        try { stopTTS(); } catch { /* ignore */ }
      });
    }
    set({ userMode: m });
    void persist({ ...get(), userMode: m });
  },
  setTTSBulkStatus: (s) => { set({ ttsBulkStatus: s }); void persist({ ...get(), ttsBulkStatus: s }); },
  setTTSBulkProgress: (p) => {
    // 진행률은 매 청크마다 갱신되므로 persist는 1초당 1회로 throttle.
    set({ ttsBulkProgress: p });
    schedulePersistProgress(get);
  },

  hydrate: async () => {
    const v2 = await dbGet<Partial<Persisted>>(DB_KEY);
    if (v2) {
      const merged = normalizeChunkLevel(normalizeBlueLight(normalizeBulkStatus(migrateUserMode({ ...DEFAULTS, ...v2 }))));
      set({ ...merged, hydrated: true });
      applyTheme(merged.theme);
      applyFontSize(merged.fontSize);
      applyBlueLight(merged.blueLight);
      void persist({ ...get(), ...merged } as SettingsState);
      void validateBulkCache(get());
      return;
    }
    const v1 = await dbGet<Partial<Persisted>>(DB_KEY_LEGACY);
    if (v1) {
      const merged = normalizeChunkLevel(normalizeBlueLight(normalizeBulkStatus(migrateUserMode({ ...DEFAULTS, ...v1 }))));
      set({ ...merged, hydrated: true });
      applyTheme(merged.theme);
      applyFontSize(merged.fontSize);
      applyBlueLight(merged.blueLight);
      void persist({ ...get(), ...merged } as SettingsState);
      void validateBulkCache(get());
      return;
    }
    set({ hydrated: true });
    applyTheme(get().theme);
    applyFontSize(get().fontSize);
    applyBlueLight(get().blueLight);
  },
}));

// DOM side-effects — kept here so any setter applies the class.
export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  // 어두운 계열(dark/warmdark, 그리고 system+다크선호)이면 .dark 베이스를 깔고,
  // 세피아/웜다크는 그 위에 웜톤 변수 오버라이드 클래스를 얹는다.
  const isDark = theme === 'dark' || theme === 'warmdark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', isDark);
  root.classList.toggle('theme-sepia', theme === 'sepia');
  root.classList.toggle('theme-warmdark', theme === 'warmdark');
}

// 청색광 차단 필터 단계 적용. html[data-bluelight="1|2|3"]에 따라 tokens.css의
// 전역 오버레이 강도가 달라진다. 0(끄기)이면 속성을 제거해 오버레이를 끈다.
export function applyBlueLight(level: BlueLightLevel): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (level > 0) root.setAttribute('data-bluelight', String(level));
  else root.removeAttribute('data-bluelight');
}

export function applyFontSize(size: FontSize): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('fontsize-lg', 'fontsize-xl');
  if (size === 'lg') root.classList.add('fontsize-lg');
  else if (size === 'xl') root.classList.add('fontsize-xl');
}

export function selectVoiceMode(settings: Pick<SettingsState, 'userMode'>): 'device' | 'recorded' {
  return settings.userMode ?? 'device';
}

// tts 모듈에 현재 설정 공급자를 등록. 정적 import는 부팅 차단 번들(tts + 282KB
// 매니페스트)을 끌어들이므로 동적 import로 분리하고, 첫 발화 전에 등록한다.
void import('@/lib/tts').then(({ setVoiceModeProvider, setVoiceURIProvider, setTTSVolumeProvider }) => {
  setVoiceModeProvider(() => selectVoiceMode(useSettings.getState()));
  setVoiceURIProvider(() => useSettings.getState().ttsVoiceURI);
  setTTSVolumeProvider(() => useSettings.getState().ttsVolume);
});

// React to system theme changes when `theme === 'system'`.
if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    const t = useSettings.getState().theme;
    if (t === 'system') applyTheme(t);
  });
}
