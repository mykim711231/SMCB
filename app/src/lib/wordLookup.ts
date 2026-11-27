import type { RubyToken } from '@/lib/pinyinRuby';
import { FORCED_JOINS, segmentChineseWords } from '@/lib/zh-tokenize';
import type { Lesson, VocabEntry } from '@/types/lesson';
import wordSenses from '@/data/word-senses.json';

const HAN = /^\p{Script=Han}+$/u;

export type LookupWord = { zh: string; pinyin: string };

type WordGroup = { word?: LookupWord; tokens: RubyToken[] };
type VocabMatch = { vocab: VocabEntry; lesson: Lesson };
type WordSense = { pinyin: string; meaning: string; source?: VocabMatch };
const dictionary: Partial<Record<string, Record<string, string[]>>> = wordSenses;
const dictionaryWords = Object.keys(dictionary);

export function pinyinKey(pinyin: string): string {
  return pinyin.normalize('NFC').toLowerCase().replace(/[\s'’-]/g, '');
}

export function lookupTerms(vocab: VocabEntry[]): string[] {
  return [...new Set([...vocab.map((entry) => entry.word), ...FORCED_JOINS, ...dictionaryWords])]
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
      const segments = segmentChineseWords(run.slice(offset));
      for (const segment of segments) {
        const term = terms.find((candidate) => candidate.length > segment.length && run.startsWith(candidate, offset));
        const word = term ?? segment;
        const nextIndex = syllableIndex + Array.from(word).length;
        const pinyin = syllables?.slice(syllableIndex, nextIndex).map((token) => token.py).filter(Boolean).join(' ') ?? '';
        words.push({ zh: word, pinyin });
        syllableIndex = nextIndex;
        offset += word.length;
        if (term) break;
      }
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
  const exact: VocabMatch[] = [];
  const related: VocabMatch[] = [];
  const seen = new Set<string>();
  for (const lesson of [current, ...lessons.filter((item) => item.id !== current.id)]) {
    for (const vocab of lesson.vocab) {
      if (!vocab.word.includes(word)) continue;
      const key = JSON.stringify([vocab.word, vocab.pinyin.toLowerCase(), vocab.meaning]);
      if (seen.has(key)) continue;
      seen.add(key);
      (vocab.word === word ? exact : related).push({ vocab, lesson });
    }
  }
  return { exact, related };
}

export function findWordSenses(word: LookupWord, exact: VocabMatch[]): WordSense[] {
  const senses = exact.map(({ vocab, lesson }) => ({
    pinyin: vocab.pinyin,
    meaning: vocab.meaning,
    source: { vocab, lesson },
  }));
  const entries = Object.entries(dictionary[word.zh] ?? {});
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
