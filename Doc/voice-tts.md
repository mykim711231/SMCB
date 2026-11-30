# TTS 음성 선택 기준

이 앱은 브라우저·기기에서 제공하는 음성 중 음질이 좋은 음성만 기본으로 보여 주고, 필요할 때 전체 목록을 펼쳐 선택하게 한다. 대상 언어는 학습 언어(중국어·일본어·영어)와 한국어다.

## 원칙

- 기본 목록은 `자동 (추천 음성)`과 고음질 음성 최대 3개만 보여 준다.
- `전체 음성 보기`를 켜면 기존 전체 목록을 펼친다.
- 저장한 음성이 추천 목록에 없으면 `선택한 음성(현재 감지 안 됨)` 옵션으로 값을 유지한다.
- 자동 선택 순서: 저장한 음성 → 음질 점수가 가장 높은 음성 → 브라우저 기본.
- 오프라인이면 기기 음성(`localService !== false`)만 추천하고 자동 선택한다.
- 고음질 음성이 없으면 설정 카드와 홈 배너로 설치 경로를 안내한다.

## 플랫폼별 대표 음성

이름은 기기 언어·버전에 따라 조금 다를 수 있다.

| 기기·브라우저 | 실제 엔진 | 대표 고음질 음성 (ko / zh / ja / en) | 비고 |
| --- | --- | --- | --- |
| iPhone·iPad Safari/PWA | Apple AVSpeech | Yuna / Tingting / Kyoko / Ava·Samantha (Enhanced·Premium) | Siri 음성은 Web Speech API로 선택 불가 |
| Android Chrome | Google TTS | Google 한국의 / Google 普通话（中国大陆） / Google 日本語 / Google US English | 온라인 음성은 네트워크 필요 |
| 삼성폰 (Samsung Internet) | Samsung TTS, Google TTS | Google TTS 우선 | Samsung TTS보다 Google TTS 권장 |
| PC Edge | Microsoft Neural | Microsoft SunHi / Xiaoxiao / Nanami / Aria Online (Natural) | 무료 음성 중 가장 자연스러움 |
| PC Chrome | Google 네트워크 음성 | Google 한국의 / Google 普通话 / Google 日本語 / Google US English | 온라인 전용 |
| macOS | Apple AVSpeech | Enhanced·Premium 음성 | 설정 > 손쉬운 사용 > 콘텐츠 말하기 |

## 음질 점수

| 점수 | 판별 조건 |
| --- | --- |
| 100 | 이름에 `Online (Natural)` 포함 (Edge 뉴럴) |
| 90 | 이름이 `Google `로 시작하고 `localService === false` |
| 85 | 이름에 `Premium` 포함 (Apple) |
| 80 | 이름에 `Enhanced` 포함 (Apple) |
| 70 | 이름이 `Google `로 시작하고 `localService === true` |
| 60 | 그 밖의 온라인 음성 |
| 50 | 이름에 `Samsung` 포함 |
| 30 | 그 밖의 기기 음성 |
| 제외 | Bubbles, Zarvox, Whisper 등 장난감 음성 |

동점이면 언어별 선호 이름(ko Yuna·SunHi·Google 한국의, zh Tingting·Xiaoxiao·Google 普通话, ja Kyoko·Nanami·Google 日本語, en Ava·Aria·Samantha·Google US English) 순으로 정렬한다.

## 구현 위치

- `app/src/lib/voiceList.ts`: `voiceScore`, `rankVoices`, `recommendVoices`, `pickVoice`, `findVoice`, `voiceLabel`
- `app/src/lib/voiceSetup.ts`: 플랫폼 감지, 딥링크, 수동 설정 경로
- `app/src/components/VoiceSetupCard.tsx`: 설정 화면의 음성 준비 안내
- `app/src/components/VoiceSetupBanner.tsx`: 홈 화면의 간단 안내
- `app/src/components/VoiceHelp.tsx`: 도움말의 플랫폼별 경로
- 설정 화면: 추천 음성 select, `전체 음성 보기`, 미리 듣기

## iOS 음성 URI 주의

- iPhone은 음성 목록이 늦게 채워지거나, iOS 업데이트·음성팩 재설치·Safari/PWA 전환으로 `voiceURI`가 바뀔 수 있다.
- 저장한 URI가 정확히 일치하지 않으면 음성 이름으로 다시 찾고, 찾은 현재 URI로 저장값을 자동 갱신한다(`findVoice`).
- iOS는 웹에서 설정 앱을 여는 공식 딥링크가 없어 `설정 열기` 버튼을 제공하지 않는다. `App-Prefs:`는 Safari에서 오류 페이지를 띄우므로 쓰지 않고, 경로 복사로 안내한다.
- 이름으로도 찾지 못할 때만 `선택한 음성(기기에서 감지 안 됨)`을 표시한다. 추천 목록 밖이면 실제 이름으로 `현재 선택` 옵션을 보여 준다.
- iOS에서 음성 목록에 없더라도 `u.lang`만 지정해 시스템 기본 음성으로 재생을 시도한다. 목록 노출과 실제 재생 가능 여부가 다를 수 있기 때문이다.
- 그래도 복구되지 않으면 설정에서 음성을 다시 선택하거나 `미리 듣기` 후 `다시 확인`을 누른다.
- 설정 화면은 `visibilitychange`와 `focus`에서 음성 목록을 다시 읽어, 설정 앱이나 다른 화면에서 돌아왔을 때 반영한다.

## 검증 체크리스트

- iPhone에서 Enhanced/Premium 음성이 추천되는지 확인한다.
- iOS 업데이트나 음성팩 재설치 후에도 저장한 음성이 이름으로 복구되는지 확인한다.
- Safari와 홈 화면에 설치한 PWA에서 같은 음성이 유지되는지 확인한다.
- Android Chrome에서 Google 음성이 추천되는지 확인한다.
- 삼성폰에서 Google TTS를 기본 엔진으로 두었을 때 Google 음성이 추천되는지 확인한다.
- PC Edge에서 `Online (Natural)` 음성이 1순위인지 확인한다.
- 오프라인으로 전환하면 온라인 전용 음성이 추천·자동 선택에서 빠지는지 확인한다.
- 설정에서 음성을 설치하고 앱으로 돌아오면 목록이 자동으로 갱신되는지 확인한다.
- 인앱 브라우저에서 외부 브라우저 열기 또는 안내가 표시되는지 확인한다.
- `전체 음성 보기`와 저장한 음성 유지가 동작하는지 확인한다.
