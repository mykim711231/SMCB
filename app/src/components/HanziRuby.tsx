import type { RubyToken } from '@/lib/pinyinRuby';
import { cn } from '@/lib/cn';
import { groupLookupTokens, type LookupWord } from '@/lib/wordLookup';
import LookupWordButton from './LookupWordButton';

type Props = {
  tokens: RubyToken[];
  /** Optional speaker-role prefix (e.g. "A:" / "Q:"). Rendered in muted color. */
  prefix?: string;
  className?: string;
  lookup?: { words: LookupWord[]; onSelect: (word: LookupWord) => void };
  /** 표제어는 본문보다 크게 표시한다. */
  size?: 'verse' | 'vocab';
};

/**
 * Per-character pinyin ruby layout — each hanzi shows its own pinyin
 * syllable directly above it (Naver / Pagoda style). Non-CJK chars
 * (punctuation, ASCII) pass through with no pinyin slot, keeping the
 * line readable and wrap-friendly.
 */
export default function HanziRuby({ tokens, prefix, className, lookup, size = 'verse' }: Props): JSX.Element {
  return (
    <div className={cn('flex flex-wrap items-end gap-x-0.5 gap-y-1 select-text', className)}>
      {prefix && (
        <span className="inline-flex flex-col items-center leading-none mr-1">
          <span className="h-5 sm:h-6" aria-hidden />
          <span className="text-fg/70 text-xl sm:text-2xl font-medium">{prefix}</span>
        </span>
      )}
      {lookup ? groupLookupTokens(tokens, lookup.words).map(({ word, tokens: group }, i) => (
        word ? (
          <LookupWordButton key={i} word={word} onSelect={lookup.onSelect} className="inline-flex items-end gap-x-0.5">
            {group.map((t, j) => renderRubyToken(t, j, size))}
          </LookupWordButton>
        ) : renderRubyToken(group[0], i, size)
      )) : tokens.map((t, i) => renderRubyToken(t, i, size))}
    </div>
  );
}

function renderRubyToken(token: RubyToken, i: number, size: 'verse' | 'vocab'): JSX.Element {
  const pinyinSize = size === 'vocab' ? 'text-sm sm:text-base h-5 sm:h-6' : 'text-base sm:text-lg h-5 sm:h-6';
  const hanziSize = size === 'vocab' ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl';
  return (
    <span key={i} className="inline-flex flex-col items-center leading-none">
      <span aria-hidden className={`text-pinyin font-pinyin ${pinyinSize} leading-none whitespace-nowrap`}>
        {token.py || ' '}
      </span>
      <span
        className={token.mark
          ? `text-primary font-bold ${hanziSize} leading-tight px-0.5`
          : `text-fg ${hanziSize} font-medium leading-tight`}
        aria-hidden={token.mark ? true : undefined}
      >
        {token.ch}
      </span>
    </span>
  );
}
