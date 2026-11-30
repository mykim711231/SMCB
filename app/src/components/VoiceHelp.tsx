import { useState } from 'react';
import { openVoiceSettings, voiceSetupInfo } from '../lib/voiceSetup';

const PLATFORM_LABEL: Record<string, string> = {
  ios: 'iPhone/iPad',
  android: 'Android',
  samsung: '삼성',
  windows: 'Windows',
  macos: 'macOS',
  chromeos: 'ChromeOS',
  unknown: '기기',
};

export default function VoiceHelp() {
  const info = voiceSetupInfo('원하는 언어');
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);

  const copy = async () => {
    const text = `${info.manualPath}\n${info.downloadStep}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <summary className="cursor-pointer font-semibold">기기 TTS 음성 설정 · {PLATFORM_LABEL[info.platform] ?? '기기'}</summary>
      <div className="mt-2 space-y-2 text-xs text-slate-600">
        <p className="font-semibold text-slate-800">설정 경로</p>
        <code className="block rounded-lg bg-slate-50 px-3 py-2 text-[13px] leading-relaxed break-keep">{info.manualPath}</code>
        <p>{info.downloadStep}</p>
        <div className="flex flex-wrap gap-2">
          {!info.inAppBrowser && info.deepLink && (
            <button
              type="button"
              onClick={() => setOpened(openVoiceSettings(info.deepLink))}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 font-semibold text-slate-700"
            >
              설정 열기
            </button>
          )}
          <button
            type="button"
            onClick={() => void copy()}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 font-semibold text-slate-700"
          >
            {copied ? '복사했어요' : '경로 복사'}
          </button>
        </div>
        {info.inAppBrowser && <p>인앱 브라우저에서는 설정이 열리지 않을 수 있어요. Safari 또는 Chrome에서 열어 주세요.</p>}
        {opened && <p>설정에서 음성을 설치한 뒤 이 화면으로 돌아오면 목록이 자동으로 새로 고쳐져요.</p>}
        <ul className="list-disc space-y-1.5 pl-4">
          <li><b>삼성:</b> 기본 엔진을 Google TTS로 바꾸면 더 자연스러워요.</li>
          <li><b>Android Chrome:</b> 첫 실행 직후 음성 목록이 비어 있을 수 있어요. 잠시 후 다시 확인해 주세요.</li>
          <li><b>iPhone:</b> Apple 음성만 제공돼요. Enhanced/Premium 음성을 내려받으면 좋아요.</li>
          <li><b>PC:</b> Edge의 Microsoft Natural 음성이 가장 자연스러워요.</li>
          <li><b>급할 때:</b> 앱 설정에서 <b>녹음 음성</b>을 선택하면 저장된 MP3로 재생돼요.</li>
        </ul>
      </div>
    </details>
  );
}
