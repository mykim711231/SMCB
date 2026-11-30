const NOVELTY = new Set([
  'Bubbles', 'Cellos', 'Wobble', 'Fred', 'Good News', 'Jester', 'Junior', 'Kathy',
  'Organ', 'Superstar', 'Ralph', 'Trinoids', 'Whisper', 'Zarvox', 'Albert', 'Bad News',
  'Bahh', 'Bells', 'Boing', 'Bruce', 'Deranged', 'Hysterical', 'Pipe Organ', 'Princess',
  'Sandy', 'Shelley', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Eddy',
]);

const PREFERRED = [
  'Samantha', 'Ava', 'Allison', 'Susan', 'Karen', 'Daniel', 'Alex', 'Nicky', 'Aaron', 'Joey',
  'Kyoko', 'O-ren', 'Yuna', '유나', 'Tingting', 'Ting-Ting', 'Meijia', 'Mei-Jia',
];

/** 언어별 권장 음성 이름. 점수가 같을 때 이 순서로 먼저 보여 준다. */
const PREFERRED_BY_LANG: Record<string, string[]> = {
  ko: ['Yuna', '유나', 'SunHi', 'Google 한국의', 'Narae'],
  zh: ['Tingting', 'Ting-Ting', 'Meijia', 'Mei-Jia', 'Xiaoxiao', 'Google 普通话', 'Google 國語'],
  ja: ['Kyoko', 'Nanami', 'Google 日本語', 'Otoya'],
  en: ['Ava', 'Aria', 'Samantha', 'Allison', 'Susan', 'Google US English', 'Karen', 'Daniel'],
};

/** 이 점수 이상이면 "고음질 추천"으로 본다. */
export const HIGH_QUALITY_SCORE = 80;

const normalize = (lang: string) => lang.toLowerCase().replace('_', '-');

const baseName = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, '').trim();

/** 같은 로캘의 대표 음성만 남긴다. 정확한 로캘이 없으면 같은 언어의 대체 음성을 쓴다. */
export function cleanVoices(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice[] {
  const target = normalize(locale);
  const prefix = target.slice(0, 2);
  const candidates = voices.filter((voice) => normalize(voice.lang).startsWith(prefix));
  const exact = candidates.filter((voice) => {
    const lang = normalize(voice.lang);
    if (lang === target || lang === prefix) return true;
    return prefix === 'zh' && (lang === 'zh-hans' || lang.startsWith('zh-hans-'));
  });
  const pool = exact.length
    ? exact
    : candidates.filter((voice) => !(prefix === 'ko' && /^ko-(in|kp)(-|$)/.test(normalize(voice.lang))))
        .filter((voice) => prefix !== 'zh' || !/^zh-(hk|mo)(-|$)/.test(normalize(voice.lang)));
  const seen = new Set<string>();
  return pool
    .filter((voice) => !NOVELTY.has(voice.name))
    .filter((voice) => {
      const key = `${voice.name}|${voice.lang}|${voice.localService}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => {
      const ai = PREFERRED.indexOf(a.name);
      const bi = PREFERRED.indexOf(b.name);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
      return a.name.localeCompare(b.name);
    });
}

/**
 * 음질 점수. Web Speech API는 음질 정보를 주지 않으므로 이름 패턴과
 * localService 로 추정한다. 플랫폼별 대표 고음질 음성:
 *  - Edge: "Microsoft ... Online (Natural)" (뉴럴)
 *  - Android/Chrome: 네트워크형 "Google ..." 음성
 *  - iOS: 사용자가 받은 Premium/Enhanced 음성
 */
export function voiceScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name || '';
  if (/Online\s*\(Natural\)/i.test(name)) return 100;
  if (/^Google[\s-]/i.test(name)) return voice.localService === false ? 90 : 70;
  if (/Premium/i.test(name)) return 85;
  if (/Enhanced/i.test(name)) return 80;
  if (/Samsung/i.test(name)) return 50;
  if (voice.localService === false) return 60;
  return 30;
}

export const isHighQualityVoice = (voice: SpeechSynthesisVoice) => voiceScore(voice) >= HIGH_QUALITY_SCORE;

function preferredRank(voice: SpeechSynthesisVoice, prefix: string): number {
  const list = PREFERRED_BY_LANG[prefix] ?? [];
  const name = baseName(voice.name);
  const index = list.findIndex((item) => name === item || name.startsWith(item));
  return index === -1 ? 999 : index;
}

/** 로캘 음성을 음질 점수 순으로 정렬한다. */
export function rankVoices(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice[] {
  const prefix = normalize(locale).slice(0, 2);
  return [...cleanVoices(voices, locale)].sort((a, b) => {
    const diff = voiceScore(b) - voiceScore(a);
    if (diff) return diff;
    const rank = preferredRank(a, prefix) - preferredRank(b, prefix);
    if (rank) return rank;
    return a.name.localeCompare(b.name);
  });
}

/** 설정 화면 기본 목록: 고음질 음성 최대 3개. 없으면 최선의 1개. 오프라인이면 기기 음성만. */
export function recommendVoices(
  voices: SpeechSynthesisVoice[],
  locale: string,
  online: boolean = typeof navigator === 'undefined' ? true : navigator.onLine,
): SpeechSynthesisVoice[] {
  const ranked = rankVoices(voices, locale).filter((voice) => online || voice.localService !== false);
  const high = ranked.filter(isHighQualityVoice);
  if (high.length) return high.slice(0, 3);
  return ranked.slice(0, 1);
}

/**
 * 저장된 voiceURI로 음성을 찾는다. OS 업데이트나 음성팩 재설치로 URI가
 * 바뀌어도 이름이 URI에 남아 있으면 다시 찾아 준다.
 */
export function findVoice(voices: SpeechSynthesisVoice[], uri: string | null | undefined): SpeechSynthesisVoice | null {
  if (!uri) return null;
  const exact = voices.find((voice) => voice.voiceURI === uri);
  if (exact) return exact;
  const target = uri.toLowerCase();
  return voices.find((voice) => {
    const name = baseName(voice.name).toLowerCase();
    return name.length >= 2 && target.includes(name);
  }) ?? null;
}

/**
 * 자동 재생용 음성 선택. 저장한 음성이 유효하면 그것을 쓰고,
 * 아니면 음질 점수가 가장 높은 음성을 고른다. 오프라인이면 기기 음성만 고른다.
 */
export function pickVoice(
  voices: SpeechSynthesisVoice[],
  locale: string,
  preferredUri?: string | null,
): SpeechSynthesisVoice | null {
  const pool = cleanVoices(voices, locale);
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  const usable = online ? pool : pool.filter((voice) => voice.localService !== false);
  if (preferredUri) {
    const preferred = findVoice(usable, preferredUri);
    if (preferred) return preferred;
  }
  return usable.length ? rankVoices(usable, locale)[0] : null;
}

/** select 옵션 라벨. */
export function voiceLabel(voice: SpeechSynthesisVoice): string {
  const quality = voiceScore(voice) >= HIGH_QUALITY_SCORE ? ' · 고음질' : '';
  const service = voice.localService === false ? ' · 온라인' : ' · 오프라인';
  return `${voice.name} · ${voice.lang}${quality}${service}`;
}

/** Android Chrome first getVoices() can be empty. Poll briefly and listen for changes. */
export function watchVoices(update: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return () => undefined;
  let stopped = false;
  const run = () => { if (!stopped) update(); };
  const timer = window.setInterval(run, 500);
  const stopTimer = window.setTimeout(() => window.clearInterval(timer), 8000);
  window.speechSynthesis.addEventListener('voiceschanged', run);
  update();
  return () => {
    stopped = true;
    window.clearInterval(timer);
    window.clearTimeout(stopTimer);
    window.speechSynthesis.removeEventListener('voiceschanged', run);
  };
}
