import type { RubyToken } from '@/lib/pinyinRuby';
import { FORCED_JOINS, segmentChineseWords } from '@/lib/zh-tokenize';
import { canonicalHan, hanVariants } from '@/lib/hanNormalize';
import type { Lesson, VocabEntry } from '@/types/lesson';
import wordSenses from '@/data/word-senses.json';
import mdDictionaryData from '@/data/md-dictionary.json';
import aiGlossData from '../../../Doc/Dictionary/ai-glosses.json';

const HAN = /^\p{Script=Han}+$/u;
const NO_DECOMPOSE = new Set(['主要', '主要是', '了解', '省得', '人流']);
const UNSAFE_COMPONENTS = new Set(['所', '为']);

export type LookupWord = { zh: string; pinyin: string };

type WordGroup = { word?: LookupWord; tokens: RubyToken[] };
export type VocabMatch = { vocab: VocabEntry; lesson: Lesson };
type WordSense = { pinyin: string; meaning: string; source?: VocabMatch };
export type LookupComponent = { word: string; pinyin: string; meaning: string; source?: VocabMatch };
export type AiGlossEntry = {
  term: string;
  glosses: string[];
  pinyin?: string;
  pos?: string;
  aiGenerated: true;
  source: 'ai-context';
  approvedBy: string;
  languageExpertVerified: false;
};
type AiGlossData = { entries: AiGlossEntry[] };
const dictionary: Partial<Record<string, Record<string, string[]>>> = (() => {
  const merged: Record<string, Record<string, string[]>> = {};
  for (const source of [wordSenses as Record<string, Record<string, string[]>>, mdDictionaryData as Record<string, Record<string, string[]>>]) {
    for (const [word, readings] of Object.entries(source)) {
      const target = (merged[word] ??= {});
      for (const [reading, meanings] of Object.entries(readings)) {
        const values = (target[reading] ??= []);
        for (const meaning of meanings) if (!values.includes(meaning)) values.push(meaning);
      }
    }
  }
  return merged;
})();
const dictionaryWords = Object.keys(dictionary);

const aiGlosses = aiGlossData as unknown as AiGlossData;
const aiGlossIndex = new Map<string, AiGlossEntry>();
for (const entry of aiGlosses.entries) {
  if (!entry.aiGenerated || entry.source !== 'ai-context' || entry.languageExpertVerified !== false) continue;
  if (entry.glosses.length === 0) continue;
  aiGlossIndex.set(canonicalHan(entry.term), entry);
}

export function pinyinKey(pinyin: string): string {
  return pinyin.normalize('NFC').toLowerCase().replace(/[\s'’-]/g, '');
}

export function lookupTerms(vocab: VocabEntry[]): string[] {
  const vocabTerms = vocab.flatMap((entry) => hanVariants(entry.word));
  return [...new Set([...vocabTerms, ...FORCED_JOINS, ...dictionaryWords])]
    .map(canonicalHan)
    .filter((word) => word.length > 1 && HAN.test(word))
    .sort((a, b) => b.length - a.length);
}

export function splitLookupWords(zh: string, terms: string[], aligned: RubyToken[] | null): LookupWord[] {
  const syllables = aligned?.filter((token) => HAN.test(token.ch));
  const words: LookupWord[] = [];
  let syllableIndex = 0;

  for (const run of zh.match(/\p{Script=Han}+/gu) ?? []) {
    let offset = 0;
    while (offset < run.length) {
      const remaining = run.slice(offset);
      const segment = segmentChineseWords(remaining)[0] ?? remaining[0];
      const term = terms.find((candidate) => candidate.length > segment.length && canonicalHan(remaining.slice(0, candidate.length)) === candidate);
      const word = term ? remaining.slice(0, term.length) : segment;
      const nextIndex = syllableIndex + Array.from(word).length;
      const pinyin = syllables?.slice(syllableIndex, nextIndex).map((token) => token.py).filter(Boolean).join(' ') ?? '';
      words.push({ zh: word, pinyin });
      syllableIndex = nextIndex;
      offset += word.length;
    }
  }
  return words;
}

export function groupLookupTokens(tokens: RubyToken[], words: LookupWord[]): WordGroup[] {
  const groups: WordGroup[] = [];
  let offset = 0;
  for (const word of words) {
    while (offset < tokens.length && !HAN.test(tokens[offset].ch)) {
      groups.push({ tokens: [tokens[offset++]] });
    }
    const start = offset;
    let length = 0;
    while (offset < tokens.length && length < word.zh.length) {
      const { ch } = tokens[offset++];
      if (HAN.test(ch)) length += ch.length;
    }
    groups.push({ word, tokens: tokens.slice(start, offset) });
  }
  for (const token of tokens.slice(offset)) groups.push({ tokens: [token] });
  return groups;
}

export function findVocabulary(word: string, lessons: Lesson[], current: Lesson): {
  exact: VocabMatch[];
  related: VocabMatch[];
} {
  const target = canonicalHan(word);
  const exact: VocabMatch[] = [];
  const related: VocabMatch[] = [];
  const seen = new Set<string>();
  for (const lesson of [current, ...lessons.filter((item) => item.id !== current.id)]) {
    for (const vocab of lesson.vocab) {
      const keys = hanVariants(vocab.word).map(canonicalHan);
      const isExact = keys.includes(target);
      if (!isExact && !keys.some((key) => key.includes(target))) continue;
      const key = JSON.stringify([canonicalHan(vocab.word), vocab.pinyin.toLowerCase(), vocab.meaning]);
      if (seen.has(key)) continue;
      seen.add(key);
      (isExact ? exact : related).push({ vocab, lesson });
    }
  }
  exact.sort((a, b) => Number(canonicalHan(b.vocab.word) === target) - Number(canonicalHan(a.vocab.word) === target));
  return { exact, related };
}

export function findWordSenses(word: LookupWord, exact: VocabMatch[]): WordSense[] {
  const senses: WordSense[] = [];
  const seenSenses = new Set<string>();
  for (const { vocab, lesson } of exact) {
    const key = `${pinyinKey(vocab.pinyin)}:${vocab.meaning}`;
    if (seenSenses.has(key)) continue;
    seenSenses.add(key);
    senses.push({ pinyin: vocab.pinyin, meaning: vocab.meaning, source: { vocab, lesson } });
  }
  const entries = Object.entries(dictionary[canonicalHan(word.zh)] ?? dictionary[word.zh] ?? {});
  const contextualReading = pinyinKey(word.pinyin || senses[0]?.pinyin || '');
  entries.sort(([a], [b]) => Number(pinyinKey(b) === contextualReading) - Number(pinyinKey(a) === contextualReading));

  const additional: WordSense[] = [];
  for (const [pinyin, meanings] of entries) {
    const textbookGlosses = new Set(senses
      .filter((sense) => pinyinKey(sense.pinyin) === pinyinKey(pinyin))
      .flatMap(({ meaning }) => [meaning, ...meaning.split(/\s*[,/]\s*/)]));
    for (const meaning of meanings) {
      if (!textbookGlosses.has(meaning)) additional.push({ pinyin, meaning });
    }
  }
  return [...senses, ...additional];
}

/** AI 문맥 초안 — 교재·사전에 한국어 뜻이 없을 때만 호출한다. */
export function findAiGloss(word: LookupWord): AiGlossEntry | null {
  const entry = aiGlossIndex.get(canonicalHan(word.zh)) ?? aiGlossIndex.get(word.zh);
  return entry && entry.glosses.length > 0 ? entry : null;
}

export function findLookupComponents(word: string, lessons: Lesson[], current: Lesson): LookupComponent[] {
  const target = canonicalHan(word);
  const targetChars = [...target];
  if (targetChars.length < 2 || NO_DECOMPOSE.has(target)) return [];

  const index = new Map<string, LookupComponent>();
  const addVocab = (lesson: Lesson, vocab: VocabEntry): void => {
    if (!vocab.meaning) return;
    const key = canonicalHan(vocab.word);
    if (!HAN.test(key) || key === target || UNSAFE_COMPONENTS.has(key)) return;
    const previous = index.get(key);
    if (previous && (previous.source?.lesson.id === current.id || lesson.id !== current.id)) return;
    index.set(key, { word: vocab.word, pinyin: vocab.pinyin, meaning: vocab.meaning, source: { vocab, lesson } });
  };
  for (const lesson of lessons) {
    for (const vocab of lesson.vocab) addVocab(lesson, vocab);
  }
  if (!lessons.some((lesson) => lesson.id === current.id)) {
    for (const vocab of current.vocab) addVocab(current, vocab);
  }

  for (const [headword, senses] of Object.entries(dictionary)) {
    if (!senses) continue;
    const key = canonicalHan(headword);
    if (key === target || UNSAFE_COMPONENTS.has(key) || index.has(key)) continue;
    const [pinyin, meanings] = Object.entries(senses)[0] ?? [];
    const meaning = meanings?.find((item) => item.length > 0);
    if (!pinyin || !meaning) continue;
    index.set(key, { word: headword, pinyin, meaning });
  }

  const keys = [...index.keys()];
  const maxLength = Math.max(...keys.map((key) => [...key].length));
  const best: (string[] | null)[] = Array(targetChars.length + 1).fill(null);
  best[0] = [];
  for (let start = 0; start < targetChars.length; start++) {
    if (!best[start]) continue;
    for (let length = Math.min(maxLength, targetChars.length - start); length >= 1; length--) {
      const piece = targetChars.slice(start, start + length).join('');
      if (!index.has(piece)) continue;
      const candidate = best[start]!.concat(piece);
      const currentBest = best[start + length];
      if (!currentBest || candidate.length < currentBest.length) best[start + length] = candidate;
    }
  }

  const pieces = best[targetChars.length];
  if (!pieces || pieces.length < 2 || pieces.length > 4) return [];

  const wordChars = [...word];
  let offset = 0;
  return pieces.map((piece) => {
    const length = [...piece].length;
    const raw = wordChars.slice(offset, offset + length).join('');
    offset += length;
    return { ...index.get(piece)!, word: raw };
  });
}
