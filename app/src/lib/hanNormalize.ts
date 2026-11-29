const TRADITIONAL_TO_SIMPLIFIED: Record<string, string> = {
  給: '给', 為: '为', 這: '这', 從: '从', 來: '来', 說: '说', 見: '见', 著: '着',
  將: '将', 與: '与', 誰: '谁', 還: '还', 進: '进', 開: '开', 連: '连', 馬: '马',
  嗎: '吗', 窮: '穷', 別: '别', 財: '财', 釘: '钉', 餓: '饿', 國: '国', 過: '过',
  腳: '脚', 靈: '灵', 亂: '乱', 糧: '粮', 兩: '两', 豈: '岂', 聽: '听', 萬: '万',
  魚: '鱼', 願: '愿', 約: '约', 鑿: '凿', 諸: '诸', 歸: '归', 傳: '传', 餅: '饼',
  動: '动', 話: '话', 條: '条', 對: '对', 時: '时', 間: '间', 個: '个', 們: '们',
  麼: '么', 樣: '样', 謝: '谢', 點: '点', 頭: '头', 實: '实', 應: '应', 師: '师',
  親: '亲', 愛: '爱', 寫: '写', 買: '买', 賣: '卖', 讀: '读', 車: '车', 長: '长',
  會: '会', 學: '学', 認: '认', 識: '识', 義: '义', 樂: '乐', 禱: '祷', 聖: '圣',
  經: '经', 證: '证', 據: '据', 顯: '显', 現: '现', 驚: '惊', 媽: '妈', 東: '东',
  遠: '远', 邊: '边', 裡: '里', 裏: '里', 無: '无', 數: '数', 書: '书', 華: '华',
  歲: '岁', 處: '处', 幾: '几', 氣: '气', 體: '体', 電: '电', 網: '网', 機: '机',
  線: '线', 關: '关', 門: '门', 問: '问', 陽: '阳', 陰: '阴', 陸: '陆', 隊: '队',
  際: '际', 隨: '随', 雖: '虽', 雙: '双', 難: '难', 雲: '云', 霧: '雾', 靜: '静',
  韓: '韩', 風: '风', 飛: '飞', 飯: '饭', 飲: '饮', 館: '馆', 驗: '验', 髮: '发',
  鬥: '斗', 麗: '丽', 黃: '黄', 龍: '龙', 龜: '龟', 發: '发', 後: '后', 臺: '台',
  檯: '台', 隻: '只', 乾: '干', 幹: '干',
};

const HAN = /^\p{Script=Han}+$/u;

export function canonicalHan(text: string): string {
  return [...text].map((ch) => TRADITIONAL_TO_SIMPLIFIED[ch] ?? ch).join('');
}

export function hanVariants(word: string): string[] {
  const variants = new Set<string>();
  if (HAN.test(word)) variants.add(word);

  const ascii = word.replace(/（/g, '(').replace(/）/g, ')');
  const leading = ascii.match(/^\(([^)]*)\)(.+)$/);
  if (leading) {
    const [, inside, rest] = leading;
    if (HAN.test(rest)) {
      variants.add(rest);
      if (HAN.test(inside)) variants.add(inside + rest);
    }
  }

  const trailing = ascii.match(/^([^()]+)\(([^)]*)\)$/);
  if (trailing) {
    const [, base, inside] = trailing;
    if (HAN.test(base)) variants.add(base);
    if (HAN.test(inside)) {
      if ([...inside].length === 1) {
        if (HAN.test(base + inside)) variants.add(base + inside);
      } else {
        variants.add(inside);
      }
    }
  }

  const middle = ascii.match(/^(\p{Script=Han})[…~](\p{Script=Han})$/u);
  if (middle) variants.add(middle[1] + middle[2]);

  const canonical = canonicalHan(word);
  if (HAN.test(canonical)) variants.add(canonical);
  for (const variant of [...variants]) {
    const normalized = canonicalHan(variant);
    if (HAN.test(normalized)) variants.add(normalized);
  }
  return [...variants];
}
