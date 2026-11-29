import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { loadAllLessons } from '@/data/loaders';
import { findAiGloss, findLookupComponents, findVocabulary, findWordSenses, lookupTerms, pinyinKey, type LookupWord } from '@/lib/wordLookup';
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
  const senses = findWordSenses(word, exact).filter((sense) => sense.meaning.trim().length > 0);
  const hasKoreanSense = senses.length > 0;
  const lookupReady = lessons !== null || loadFailed;
  const aiGloss = !hasKoreanSense && lookupReady ? findAiGloss(word) : null;
  const components = hasKoreanSense ? [] : findLookupComponents(word.zh, lessons ?? [], lesson);
  const primary = senses[0];
  const otherSenses = senses.slice(1);
  const aiPrimary = aiGloss?.glosses[0] ?? '';
  const aiOtherGlosses = aiGloss?.glosses.slice(1) ?? [];
  const pinyin = word.pinyin || primary?.pinyin || aiGloss?.pinyin || '';
  const activeReading = pinyinKey(pinyin);
  const primarySource = primary?.source;
  const hanjaNote = primarySource?.vocab.hanjaNote;
  const example = primarySource?.vocab.example;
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
          {primary && <p className="text-base font-medium">{primary.meaning}</p>}
          {aiGloss && (
            <section aria-label="AI 생성 뜻" className="rounded-xl border border-accent/50 bg-accent/10 p-3">
              <p className="text-xs font-semibold text-accent">AI 생성 뜻 · 틀릴 수 있음</p>
              <p className="mt-1 text-base font-medium">{aiPrimary}</p>
              {aiOtherGlosses.length > 0 && (
                <details className="group mt-1">
                  <summary className={disclosureClassName}>
                    <span className="group-open:hidden">다른 뜻 {aiOtherGlosses.length}개</span>
                    <span className="hidden group-open:inline">다른 뜻 접기</span>
                  </summary>
                  <ol aria-label="AI 생성 다른 뜻" className="mt-1 list-decimal space-y-2 pl-5 marker:text-muted">
                    {aiOtherGlosses.map((gloss, index) => (
                      <li key={`${gloss}:${index}`} className="text-sm">{gloss}</li>
                    ))}
                  </ol>
                </details>
              )}
              <p className="mt-2 text-xs text-muted">AI가 문맥을 바탕으로 만든 초안이며 언어 전문가 검증 전입니다.</p>
            </section>
          )}
          {hanjaNote && <p className="text-sm text-muted">{hanjaNote}</p>}
          {otherSenses.length > 0 && (
            <details className="group">
              <summary className={disclosureClassName}>
                <span className="group-open:hidden">다른 뜻 {otherSenses.length}개</span>
                <span className="hidden group-open:inline">다른 뜻 접기</span>
              </summary>
              <ol aria-label="다른 뜻" className="mt-1 list-decimal space-y-2 pl-5 marker:text-muted">
                {otherSenses.map((sense) => (
                  <li key={sense.source?.vocab.id ?? `${sense.pinyin}:${sense.meaning}`} className="text-sm">
                    {sense.pinyin && pinyinKey(sense.pinyin) !== activeReading && (
                      <span lang="zh-Latn-pinyin" className="mr-2 font-pinyin text-pinyin">{sense.pinyin}</span>
                    )}
                    {sense.meaning}
                  </li>
                ))}
              </ol>
            </details>
          )}
          {components.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-muted">구성 어휘</h3>
              <p className="text-xs text-muted">표제어 뜻을 찾지 못해 구성 단어의 뜻을 함께 보여 줍니다.</p>
              <ul className="space-y-2">
                {components.map((component, index) => (
                  <li key={`${component.word}:${index}`} className="rounded-xl border border-divider bg-surface p-3">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span lang="zh-Hans" className="text-lg font-semibold">{component.word}</span>
                      {component.pinyin && (
                        <span lang="zh-Latn-pinyin" className="text-sm font-pinyin text-pinyin">{component.pinyin}</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm">{component.meaning}</p>
                    {component.source && <div>{sourceLink(component.source.vocab.id, component.source.lesson)}</div>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {example && (
            <div className="rounded-xl border border-divider bg-surface px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <TTSButton text={example.zh} label="예문 듣기" size="sm" />
                <span lang="zh-Hans" className="text-base">{example.zh}</span>
              </div>
              {example.pinyin && <p lang="zh-Latn-pinyin" className="mt-1 text-sm font-pinyin text-pinyin">{example.pinyin}</p>}
              {example.ko && <p className="mt-1 text-sm">{example.ko}</p>}
            </div>
          )}
          {primarySource && <div>{sourceLink(primarySource.vocab.id, primarySource.lesson)}</div>}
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
          {(lessons !== null || loadFailed) && !hasKoreanSense && !aiGloss && components.length === 0 && related.length === 0 && (
            <p className="text-sm text-muted">{loadFailed ? '이 과에' : '교재에'} 등록된 어휘가 없어요.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
