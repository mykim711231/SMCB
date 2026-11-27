import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { loadAllLessons } from '@/data/loaders';
import { findVocabulary, findWordSenses, lookupTerms, pinyinKey, type LookupWord } from '@/lib/wordLookup';
import type { Lesson } from '@/types/lesson';
import TTSButton from './TTSButton';

const LookupContext = createContext<{
  terms: string[];
  selectWord: (word: LookupWord) => void;
} | null>(null);

const disclosureClassName = 'min-h-10 cursor-pointer select-none rounded py-2.5 text-sm font-semibold text-primary';

export function useLessonWordLookup(): React.ContextType<typeof LookupContext> {
  return useContext(LookupContext);
}

export default function LessonWordLookup({ lesson, children }: { lesson: Lesson; children: ReactNode }): JSX.Element {
  const [word, selectWord] = useState<LookupWord | null>(null);
  const context = useMemo(() => ({ terms: lookupTerms(lesson.vocab), selectWord }), [lesson.vocab]);

  return (
    <LookupContext.Provider value={context}>
      {children}
      {word && <WordDialog word={word} lesson={lesson} onClose={() => selectWord(null)} />}
    </LookupContext.Provider>
  );
}

function WordDialog({ word, lesson, onClose }: { word: LookupWord; lesson: Lesson; onClose: () => void }): JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      dialog.close();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    loadAllLessons().then((all) => {
      if (alive) setLessons(all);
    }).catch(() => {
      if (alive) setLoadFailed(true);
    });
    return () => { alive = false; };
  }, []);

  const { exact, related } = findVocabulary(word.zh, lessons ?? [], lesson);
  const senses = findWordSenses(word, exact);
  const pinyin = word.pinyin || senses[0]?.pinyin || '';
  const activeReading = pinyinKey(pinyin);
  const visibleSenseCount = senses.length >= 4 ? 2 : senses.length;
  const extraSenses = senses.slice(visibleSenseCount);
  const extraRelated = related.slice(3);

  function close(): void {
    dialogRef.current?.close();
    onClose();
  }

  function sourceLink(vocabId: string, source: Lesson): JSX.Element {
    return (
      <Link
        to={`/lesson/${source.id}?vocab=${encodeURIComponent(vocabId)}`}
        onClick={close}
        className="mt-1 inline-block text-xs text-primary underline"
      >
        {source.vol}권 {source.no}과에서 보기
      </Link>
    );
  }

  function renderSenses(items: typeof senses, start = 1): JSX.Element {
    return (
      <ol
        start={start}
        aria-label={start === 1 ? '뜻' : '다른 뜻'}
        className={senses.length > 1 ? 'list-decimal space-y-2 pl-5 marker:text-muted' : 'list-none'}
      >
        {items.map((sense) => (
          <li key={sense.source?.vocab.id ?? `${sense.pinyin}:${sense.meaning}`} className="text-sm">
            {sense.pinyin && pinyinKey(sense.pinyin) !== activeReading && (
              <span lang="zh-Latn-pinyin" className="mr-2 font-pinyin text-pinyin">{sense.pinyin}</span>
            )}
            {sense.meaning}
            {sense.source && <div>{sourceLink(sense.source.vocab.id, sense.source.lesson)}</div>}
          </li>
        ))}
      </ol>
    );
  }

  function renderRelated(items: typeof related): JSX.Element {
    return (
      <ul className="space-y-2">
        {items.map(({ vocab, lesson: source }) => (
          <li key={vocab.id} className="rounded-xl border border-divider bg-surface p-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <TTSButton text={vocab.word} label={`${vocab.word} 발음 듣기`} size="sm" />
              <span lang="zh-Hans" className="text-xl font-semibold">{vocab.word}</span>
              <span lang="zh-Latn-pinyin" className="text-sm font-pinyin text-pinyin">{vocab.pinyin}</span>
            </div>
            <p className="mt-1 text-sm">{vocab.meaning}</p>
            {sourceLink(vocab.id, source)}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label={`${word.zh} 어휘`}
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto w-full max-w-xl max-h-[55vh] supports-[height:100dvh]:max-h-[55dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-bg text-fg shadow-xl backdrop:bg-black/30"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div>
        <div className="sticky top-0 z-10 flex items-center gap-3 bg-bg p-4 pb-2">
          <TTSButton text={word.zh} label={`${word.zh} 듣기`} className="shrink-0" />
          <h2 className="flex flex-1 flex-wrap items-baseline gap-x-2">
            <span lang="zh-Hans" className="text-2xl font-semibold">{word.zh}</span>
            {pinyin && <span lang="zh-Latn-pinyin" className="text-sm font-pinyin text-pinyin">{pinyin}</span>}
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="닫기"
            className="inline-flex items-center justify-center w-10 h-10 shrink-0 rounded-full text-muted hover:bg-primary-soft"
            onClick={close}
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="space-y-3 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {senses.length > 0 && (
            <div className="rounded-xl border border-divider bg-surface px-3 py-2.5">
              {renderSenses(senses.slice(0, visibleSenseCount))}
              {extraSenses.length > 0 && (
                <details className="group mt-1">
                  <summary className={disclosureClassName}>
                    <span className="group-open:hidden">다른 뜻 {extraSenses.length}개</span>
                    <span className="hidden group-open:inline">다른 뜻 접기</span>
                  </summary>
                  {renderSenses(extraSenses, visibleSenseCount + 1)}
                </details>
              )}
            </div>
          )}
          {related.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-muted">관련 어휘</h3>
              {renderRelated(related.slice(0, 3))}
              {extraRelated.length > 0 && (
                <details className="group">
                  <summary className={disclosureClassName}>
                    <span className="group-open:hidden">관련 어휘 {extraRelated.length}개 더 보기</span>
                    <span className="hidden group-open:inline">추가 관련 어휘 접기</span>
                  </summary>
                  {renderRelated(extraRelated)}
                </details>
              )}
            </section>
          )}
          {lessons === null && !loadFailed && <p role="status" className="text-sm text-muted">어휘 찾는 중…</p>}
          {loadFailed && <p role="status" className="text-sm text-muted">다른 과의 어휘를 불러오지 못했어요.</p>}
          {(lessons !== null || loadFailed) && senses.length === 0 && related.length === 0 && (
            <p className="text-sm text-muted">{loadFailed ? '이 과에' : '교재에'} 등록된 어휘가 없어요.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
