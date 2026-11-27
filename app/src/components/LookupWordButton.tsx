import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { LookupWord } from '@/lib/wordLookup';

export default function LookupWordButton({ word, onSelect, className, children }: {
  word: LookupWord;
  onSelect: (word: LookupWord) => void;
  className?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <button
      type="button"
      lang="zh-Hans"
      aria-label={word.zh}
      aria-haspopup="dialog"
      className={cn('min-h-0 rounded hover:bg-primary-soft focus-visible:bg-primary-soft', className)}
      onClick={() => onSelect(word)}
    >
      {children}
    </button>
  );
}
