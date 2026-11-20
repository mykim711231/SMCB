/**
 * 단계 듣기 (/learn?mode=staged) — 영역별 단계 계획.
 *
 * 같은 문장을 그냥 여러 번 듣는 대신, 단계마다 목적(떠올리기 → 이해 → 먼저 읽기 → 성조 →
 * 따라 말하기 → 글자 없이 → 확인)을 두고 화면 도움을 단계적으로 줄인다.
 * 자료 성격이 달라 영역별로 계획을 나눈다.
 *
 *   - 단어          : 소리-뜻 연결·성조. 5단계.
 *   - 예문·회화·시나리오 : 실제로 말할 문장. 따라 말하기 중심 8단계.
 *   - 성경 구절      : 외워 말하기. 먼저 뜻을 이해한 뒤 글자를 걷어 내는 6단계.
 *   - 본문          : 길고 문어체. 따라 말하기보다 듣고 이해하기 5단계.
 *   - 모든 영역에 '먼저 읽기'(초보자용): 한자·병음·뜻을 모두 보여 주고 음성 없이
 *     먼저 소리 내어 읽게 한 뒤, 음성으로 맞게 읽었는지 확인한다.
 *   - 4글자 이하 문장(회화 짧은 응답 등)은 단어 계획을 쓴다.
 */
import type { CardSource } from './flashcard-items';
import { speakTextOf } from './flashcard-items';

/** 화면 표시: 소리만 / 전체(한자·병음·뜻) / 한자+병음 / 한자만 */
export type StageShow = 'none' | 'all' | 'hzpy' | 'hz';
/** 재생 후 대기: 짧게 / 떠올릴 시간 / 따라 말할 시간(문장 길이 비례) */
export type StageWait = 'short' | 'recall' | 'shadow';

export type Stage = {
  label: string;
  show: StageShow;
  /** 느린 속도(설정 속도 x SLOW_FACTOR) */
  slow?: boolean;
  wait: StageWait;
  /** 대기 후 전체 문장을 잠깐 보여 주는 정답 확인 단계 */
  reveal?: boolean;
  /** 먼저 읽기: 음성 전에 학습자가 먼저 소리 내어 읽을 시간을 준 뒤 음성으로 확인 */
  read?: boolean;
};

export type StagePlan = {
  key: 'word' | 'sentence' | 'verse' | 'body';
  name: string;
  goal: string;
  stages: Stage[];
  /** 나눠 듣기: stages[0, splitAt) 을 전체 목록으로 한 바퀴, 나머지를 다시 한 바퀴 */
  splitAt: number;
  /** '다시 듣기' 표시 문장을 목록 끝에서 다시 들을 때 시작 단계 */
  retryFrom: number;
};

export const SLOW_FACTOR = 0.8;
export const WAIT_SHORT_MS = 800;
export const WAIT_RECALL_MS = 2000;
export const REVEAL_MS = 2500;
export const CARD_GAP_MS = 1000;

/** 학습자가 한 글자(음절)를 따라 말하는 데 드는 시간 — 원어민 TTS(약 230ms)보다 느리게 잡는다 */
export const SHADOW_MS_PER_SYLLABLE = 400;
/** 쉼표·마침표 등 문장 안 끊어 읽기 한 번당 숨 고를 시간 */
export const SHADOW_MS_PER_PAUSE = 250;
/** 듣고 나서 말하기 시작할 때까지의 반응 시간 */
export const SHADOW_BASE_MS = 600;
export const SHADOW_MIN_MS = 1200;
export const SHADOW_MAX_MS = 20000;

/** 따라 말할 문장의 음절 수(한자 수)와 문장 안 끊어 읽기 수 */
export function shadowUnits(text: string): { syllables: number; pauses: number } {
  const syllables = (text.match(HAN_RE) ?? []).length;
  // 문장 끝 부호는 빼고 중간 부호만 센다
  const pauses = (text.replace(/[。！？!?.…\s]+$/u, '').match(/[，、；,;。！？!?]/g) ?? []).length;
  return { syllables, pauses };
}

/**
 * 따라 말할 시간 — 문장 길이에 비례.
 *   추정 = 음절 수 x 400ms (느린 단계는 / 0.8) + 끊어 읽기 x 250ms
 *   실측 = 실제 재생 시간 x 1.3 (한자가 없거나 추정이 짧을 때 대비)
 *   대기 = max(추정, 실측) + 반응 시간 600ms, 1.2~20초
 * 재생 시간만 쓰면 기기 TTS 의 onEnd 지연·녹음 파일 앞뒤 무음 때문에 길이 차이가
 * 잘 드러나지 않고, 짧은 문장이 모두 하한에 걸려 같은 시간이 되던 문제를 줄인다.
 */
/** 먼저 읽기 시간 — 초보자 기준으로 따라 말하기 추정의 1.5배 */
export const READ_FACTOR = 1.5;
export function readWaitMs(text: string): number {
  const { syllables, pauses } = shadowUnits(text);
  const ms = Math.round((syllables * SHADOW_MS_PER_SYLLABLE + pauses * SHADOW_MS_PER_PAUSE) * READ_FACTOR + SHADOW_BASE_MS);
  return Math.min(SHADOW_MAX_MS, Math.max(2000, ms));
}

export function shadowWaitMs(text: string, speakMs: number, slow = false): number {
  const { syllables, pauses } = shadowUnits(text);
  const perSyl = SHADOW_MS_PER_SYLLABLE / (slow ? SLOW_FACTOR : 1);
  const estimated = syllables * perSyl + pauses * SHADOW_MS_PER_PAUSE;
  const measured = speakMs * 1.3;
  const ms = Math.round(Math.max(estimated, measured) + SHADOW_BASE_MS);
  return Math.min(SHADOW_MAX_MS, Math.max(SHADOW_MIN_MS, ms));
}

export const PLAN_WORD: StagePlan = {
  key: 'word',
  name: '단어',
  goal: '소리와 뜻을 잇고 성조를 익혀요',
  stages: [
    { label: '떠올리기', show: 'none', wait: 'recall' },
    { label: '확인', show: 'all', slow: true, wait: 'short' },
    { label: '먼저 읽기', show: 'all', read: true, wait: 'short' },
    { label: '따라 말하기', show: 'hzpy', wait: 'shadow' },
    { label: '글자 없이', show: 'none', wait: 'shadow', reveal: true },
  ],
  splitAt: 3,
  retryFrom: 2,
};

export const PLAN_SENTENCE: StagePlan = {
  key: 'sentence',
  name: '예문 · 회화 · 시나리오',
  goal: '실제로 말할 수 있게 따라 말하기를 반복해요',
  stages: [
    { label: '들어보기', show: 'none', wait: 'short' },
    { label: '이해', show: 'all', slow: true, wait: 'short' },
    { label: '먼저 읽기', show: 'all', read: true, wait: 'short' },
    { label: '성조', show: 'hzpy', slow: true, wait: 'shadow' },
    { label: '따라 말하기', show: 'hzpy', wait: 'shadow' },
    { label: '한자만', show: 'hz', wait: 'shadow' },
    { label: '글자 없이', show: 'none', wait: 'shadow' },
    { label: '확인', show: 'none', wait: 'shadow', reveal: true },
  ],
  splitAt: 3,
  retryFrom: 2,
};

export const PLAN_VERSE: StagePlan = {
  key: 'verse',
  name: '성경 구절',
  goal: '뜻을 이해한 뒤 글자를 걷어 내며 외워 말해요',
  stages: [
    { label: '이해', show: 'all', slow: true, wait: 'short' },
    { label: '먼저 읽기', show: 'all', read: true, wait: 'short' },
    { label: '성조', show: 'hzpy', slow: true, wait: 'shadow' },
    { label: '따라 말하기', show: 'hzpy', wait: 'shadow' },
    { label: '한자만', show: 'hz', wait: 'shadow' },
    { label: '외워 말하기', show: 'none', wait: 'shadow', reveal: true },
  ],
  splitAt: 2,
  retryFrom: 1,
};

export const PLAN_BODY: StagePlan = {
  key: 'body',
  name: '본문',
  goal: '길고 문어체라 따라 말하기보다 듣고 이해하기에 집중해요',
  stages: [
    { label: '들어보기', show: 'none', wait: 'short' },
    { label: '이해', show: 'all', wait: 'short' },
    { label: '먼저 읽기', show: 'all', read: true, wait: 'short' },
    { label: '글자 보며 듣기', show: 'hz', wait: 'short' },
    { label: '글자 없이', show: 'none', wait: 'short', reveal: true },
  ],
  splitAt: 3,
  retryFrom: 2,
};

/** 화면 안내용 — 영역 키 → 계획 */
export const AREA_PLAN: Record<'body' | 'vocab' | 'example' | 'bible' | 'dialog' | 'scenario', StagePlan> = {
  body: PLAN_BODY,
  vocab: PLAN_WORD,
  example: PLAN_SENTENCE,
  bible: PLAN_VERSE,
  dialog: PLAN_SENTENCE,
  scenario: PLAN_SENTENCE,
};

const HAN_RE = /[㐀-鿿]/g;

export function planOf(card: CardSource): StagePlan {
  if (card.kind === 'vocab') return PLAN_WORD;
  if (card.kind === 'verse') return PLAN_VERSE;
  if (card.kind === 'body') return PLAN_BODY;
  const han = (speakTextOf(card).match(HAN_RE) ?? []).length;
  if (han > 0 && han <= 4) return PLAN_WORD;
  return PLAN_SENTENCE;
}

/** 재생 순서 한 칸: 카드 index + 계획 안의 단계 index */
export type Step = { ci: number; si: number; retry?: boolean };

export function buildQueue(cards: CardSource[], split: boolean): Step[] {
  if (!split) {
    return cards.flatMap((c, ci) => planOf(c).stages.map((_, si) => ({ ci, si })));
  }
  const first: Step[] = [];
  const second: Step[] = [];
  cards.forEach((c, ci) => {
    const p = planOf(c);
    p.stages.forEach((_, si) => (si < p.splitAt ? first : second).push({ ci, si }));
  });
  return [...first, ...second];
}

export function buildRetry(cards: CardSource[], marked: Iterable<number>): Step[] {
  const out: Step[] = [];
  for (const ci of [...marked].sort((a, b) => a - b)) {
    const c = cards[ci];
    if (!c) continue;
    const p = planOf(c);
    for (let si = p.retryFrom; si < p.stages.length; si++) out.push({ ci, si, retry: true });
  }
  return out;
}
