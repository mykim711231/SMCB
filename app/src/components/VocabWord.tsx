import { useSettings } from '@/stores/settings';
import { alignRuby } from '@/lib/pinyinRuby';
import HanziRuby from './HanziRuby';

/**
 * 어휘 표제어 표시.
 * - 한자·병음·글자별 병음이 모두 켜져 있고 음절 정렬이 맞으면 글자 위 ruby.
 * - 그 외에는 병음을 한자 위 줄에, 한자를 그 아래에 표시한다.
 * - 한자/병음 표시 설정을 각각 따른다.
 */
export default function VocabWord({ word, pinyin }: { word: string; pinyin: string }): JSX.Element {
  const { showHanzi, showPinyin, rubyPinyin } = useSettings();
  const aligned = showHanzi && showPinyin && rubyPinyin ? alignRuby(word, pinyin) : null;

  if (aligned) return <HanziRuby tokens={aligned} className="text-left" size="vocab" />;

  return (
    <>
      {showPinyin && <p className="text-pinyin font-pinyin text-sm leading-snug">{pinyin}</p>}
      {showHanzi && <p className="text-2xl font-semibold text-fg leading-tight">{word}</p>}
    </>
  );
}
