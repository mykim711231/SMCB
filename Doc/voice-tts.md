# TTS 음성 선택 기준

이 앱은 브라우저·기기에서 제공하는 음성을 **가능한 모두** 보여 주고, 사용자가 직접 고르게 한다. 음질 점수로 추천 음성을 제한하지 않는다. PWA 앱은 iPhone에서 Premium·고음질 음성을 노출하지 않을 수 있기 때문이다.

## 대상 언어

- 중국어: 본토 보통화(북경어). `zh-CN`, `zh-SG`, `zh-Hans`만 사용하고 `zh-TW`·`zh-HK`는 제외한다.
- 영어: 미국 영어. `en-US`만 사용하고 `en-GB`·`en-AU` 등은 제외한다.
- 일본어: `ja-JP`.
- 한국어: `ko-KR`.

## 원칙

- 설정 목록에는 대상 언어의 음성을 **전부** 보여 준다. `자동`을 기본값으로 둔다.
- 저장한 음성이 기기에서 사라졌을 때만 `선택한 음성(기기에서 감지 안 됨)`을 표시한다.
- 자동 선택 순서: 저장한 음성 → 사용 가능한 첫 번째 음성 → 브라우저 기본.
- 오프라인이면 기기 음성(`localService !== false`)만 사용한다.
- 음성이 하나도 감지되지 않을 때만 설정 카드와 홈 배너로 설치 경로를 안내한다.

## 플랫폼 참고

| 기기·브라우저 | 실제 엔진 | 참고 |
| --- | --- | --- |
| iPhone·iPad Safari/PWA | Apple AVSpeech | Siri 음성은 Web Speech API로 선택 불가. Premium·Enhanced가 목록에 안 보일 수 있다. |
| Android Chrome | Google TTS | 음성 데이터를 설치하면 목록에 표시된다. |
| 삼성폰 | Samsung TTS, Google TTS | 기본 엔진을 바꾸면 목록이 달라진다. |
| PC Edge | Microsoft Neural | `Online (Natural)` 음성 포함. |
| PC Chrome | Google 네트워크 음성 | 온라인 음성은 네트워크가 필요하다. |
| macOS | Apple AVSpeech | Enhanced·Premium 음성 포함. |

## iOS 음성 URI 주의

- iPhone은 음성 목록이 늦게 채워지거나, iOS 업데이트·음성팩 재설치·Safari/PWA 전환으로 `voiceURI`가 바뀔 수 있다.
- 저장한 URI가 정확히 일치하지 않으면 음성 이름으로 다시 찾고, 찾은 현재 URI로 저장값을 자동 갱신한다(`findVoice`).
- iOS는 웹에서 설정 앱을 여는 공식 딥링크가 없어 `설정 열기` 버튼을 제공하지 않는다. `App-Prefs:`는 Safari에서 오류 페이지를 띄우므로 쓰지 않고, 경로 복사로 안내한다.
- iPhone 경로: 설정 > 손쉬운 사용 > 읽기 및 말하기 > 음성. iOS 18 이전은 '콘텐츠 말하기'다.
- iPhone Safari/PWA의 Web Speech API는 **언어당 기본 음성 1개만** 노출하는 경우가 많다. 설정에서 내려받은 고품질·프리미엄 음성은 `getVoices()`에 나타나지 않을 수 있으므로, 더 자연스러운 발음이 필요하면 녹음 음성을 사용한다.
- iOS에서 음성 목록에 없더라도 `u.lang`만 지정해 시스템 기본 음성으로 재생을 시도한다.
- 설정 화면은 `visibilitychange`와 `focus`에서 음성 목록을 다시 읽는다.

## 구현 위치

- `app/src/lib/voiceList.ts`: `cleanVoices`(언어 제한), `voiceLabel`, `findVoice`, `pickVoice`
- `app/src/lib/voiceSetup.ts`: 플랫폼 감지, 딥링크, 수동 설정 경로
- `app/src/components/VoiceSetupCard.tsx`: 설정 화면의 음성 준비 안내
- `app/src/components/VoiceSetupBanner.tsx`: 홈 화면의 간단 안내
- `app/src/components/VoiceHelp.tsx`: 도움말의 플랫폼별 경로
- 설정 화면: 전체 음성 select, 미리 듣기

## 검증 체크리스트

- 설정 목록에 대상 언어 음성이 모두 보이는지 확인한다.
- 중국어에서 zh-TW·zh-HK가, 영어에서 en-GB·en-AU가 목록에 나오지 않는지 확인한다.
- iPhone에서 Premium·Enhanced가 안 보여도 기본 음성으로 재생되는지 확인한다.
- iOS 업데이트나 음성팩 재설치 후 저장한 음성이 이름으로 복구되는지 확인한다.
- Safari와 홈 화면에 설치한 PWA에서 같은 음성이 유지되는지 확인한다.
- 오프라인으로 전환하면 온라인 전용 음성이 자동 선택에서 빠지는지 확인한다.
- 음성이 하나도 없을 때만 설정 카드와 홈 배너가 보이는지 확인한다.
- 인앱 브라우저에서 외부 브라우저 열기 또는 안내가 표시되는지 확인한다.
