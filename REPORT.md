# 검증·배포 리포트 — 다크워터 멀티플레이 / APK 패키지

작성 시각: 2026-12-14 (KST) · 저장소: https://github.com/dexserver/darkwater-mobile (public, main)

## 1. 무엇을 만들었나

`work/darkwater-apk/` (저장소 사본) — 기존 `work/darkwater-build/` 엔진과
`mini-apps/warhammer-quest-darkwater/assets/` 아트를 그대로 가져와, 피클 없이 단독 실행되는
정적 웹앱(`www/`) + Capacitor Android 프로젝트 + 초대 링크 기반 실시간 협동 멀티플레이(`src/coop.js`).

| 파일 | 역할 |
|---|---|
| `www/index.html` | 정적 셸(외부 CSS 2개 + 스크립트 9개). 모든 `assets/...` 상대 경로 유지 |
| `www/data.js art.js engine.js fx.js dice3d.js ui.js style.css` | 기존 게임 본체(수정 없이 그대로) |
| `www/coop.js` (43KB) + `www/coop.css` | 멀티플레이 레이어 |
| `www/config.js` | `DW_PUBLIC_URL = https://dexserver.github.io/darkwater-mobile/`, SW 등록 |
| `www/manifest.json`, `www/sw.js`, `www/assets/icon-*.png` | PWA(설치·오프라인 셸) |
| `www/assets/vendor/mqtt.min.js` | mqtt.js 5.10.1 UMD 번들(CDN 무의존) |
| `capacitor.config.json` / `package.json` | appId `com.hyoshin.darkwater`, appName `Darkwater`, webDir `www`, androidScheme `https` |
| `.github/workflows/build-apk.yml` | Actions APK 빌드 + Release(latest) + Artifact |
| `.github/workflows/pages.yml` | Actions Pages 배포(www) |
| `docs/` | Pages 브랜치 배포용 미러(`main` + `/docs`) |
| `tools/mqtt_ws_broker.py` | 검증용 MQTT 3.1.1-over-WebSocket 브로커(파이썬 표준 라이브러리만) |
| `tools/verify_coop.py` | 호스트/게스트 2-컨텍스트 E2E(29 체크) |
| `tools/verify_reconnect.py` | 브로커 단절→복구 시나리오 |
| `tools/build_www.py`, `tools/fetch_vendor.py` | www 재생성 / 벤더 재다운로드 |

### 멀티플레이 설계(요약)

- 공개 브로커: `wss://broker.emqx.io:8084/mqtt` → `wss://broker.hivemq.com:8884/mqtt` → `broker-cn.emqx.io` → `mqtt.eclipseprojects.io` → `test.mosquitto.org` 순 폴백, `?broker=`·`localStorage.dw_broker`로 재정의 가능.
- 토픽: `darkwater/v1/<DW-XXXXXX>/room`(호스트→전원), `.../host`(친구→호스트). 로비만 retain.
- **호스트 권위**: 호스트가 `S`를 소유. 친구 입력은 `ACTION`(act/hex/token/expend/reward/cancel)으로 호스트에 전달되고,
  호스트가 엔진 함수를 그대로 실행한 뒤 `STATE` 스냅샷 + `FX`(Dice3D 결과, moveTok/hit/burst/projectile/lunge/slash/recoil) 를 브로드캐스트.
  게스트는 메시지를 도착 순서대로 큐에 넣어 상태 적용과 연출을 순차 재생(중간 상태는 최신 것으로 병합).
- 친구가 시작한 행동의 주사위는 호스트가 자동으로 굴린다(`remoteAction` → auto tray). 결과 값이 그대로 양쪽에 재생된다.
- 영웅 분담: 로비에서 영웅 칩 탭 → `claim`. 미지정 영웅은 호스트 담당. 45초 무응답이면 회수.
- 턴 잠금: 내 영웅 턴이 아니면 `#actbar` 비활성 + `OOO 님의 턴 진행 중…` 배너. 호스트도 동일하게 잠긴다.
- 이탈: 게스트 `bye` → 호스트가 영웅 회수·로비 갱신. 호스트 `bye` → 게스트는 현재 상태로 솔로 계속.
- 재접속: `close/offline` → 8회까지 백오프 재연결, 재구독 + hello 재전송 + 로비/상태 스냅샷 재전송.
- 방에 들어가지 않으면 모든 래퍼가 즉시 빠져나가 **기존 오프라인 동작과 100% 동일**.

## 2. 검증 결과

### E2E (`tools/verify_coop.py`) — 29/29 PASS (3회 연속 재현)

390×844 · mobile/touch · 호스트/게스트/솔로 3개 컨텍스트.

```
servers up                        — 로컬 브로커 :8765, 정적 서버 :8877
host creates room                 — DW-XXXXXX
invite url built                  — https://dexserver.github.io/darkwater-mobile/?room=DW-XXXXXX
invite link prefills code         — 초대 링크로 들어오면 코드 자동 채움
guest joins room
host sees both members
guest claims hero #2              — claims {0:host,1:guest,2:host,3:host}
guest follows host to campaign
battle state mirrored             — enc/turn/phase/map 동일
move highlights mirrored to guest
host dice replayed on guest       — Dice3D 재생 0→1
host move applied + mirrored
turn passes to guest hero
guest turn: controls unlocked, no lock banner
host locked during guest turn     — "지훈 님의 턴 진행 중…"
guest stays a member (heartbeat)  — members=2 (45초 타임아웃 회귀 방지)
guest ACTION -> host resolved it
guest move applied on host + guest
guest replays FX                  — moveTok 재생
guest can leave to solo
host drops guest heroes back to host
solo offline play unchanged       — pill/turnbar 없음, 4인 파티
host/guest/solo: images loaded — 0 실패
host/guest/solo: no horizontal scroll — 390px
console/page errors == 0
RESULT: OK (29/29)
```

### 재접속 (`tools/verify_reconnect.py`) — PASS

```
[PASS] room + battle before drop
[PASS] host sees disconnect           (브로커 kill 후 connected=false)
[PASS] reconnected host=True guest=True in 1.0s
[PASS] state sync after reconnect     ({c:3,r:7} 양쪽 일치)
errors: []
```

### Pages 레이아웃 검증 (`docs/`를 `/darkwater-mobile/` 서브패스로 서빙)

초대 링크 `?room=DW-TEST99` → 참가 모달 코드 자동 채움, `Coop.invite()` = `https://dexserver.github.io/darkwater-mobile/?room=DW-ABCDEF`,
이미지 실패 0, 가로 스크롤 0, manifest/SW 인식 — PASS.

### 884×884 (갤럭시 폴드 펼침) — 레이아웃 확인

2단 전투 레이아웃에서 코업 알약/잠금 배너가 보드·행동 패널을 가리지 않음, 가로 스크롤 0.

### 공개 MQTT 브로커 연결 — **샌드박스에서 불가(정확한 보고)**

| 엔드포인트 | 결과 |
|---|---|
| `wss://broker.emqx.io:8084/mqtt` | 즉시 연결 거부(포트 8084 차단) |
| `wss://broker.hivemq.com:8884/mqtt` | 즉시 연결 거부(포트 8884 차단) |
| `wss://mqtt.eclipseprojects.io/mqtt` (443) | 타임아웃 |

샌드박스 egress가 22/43/80/443 등만 허용한다(외부 HTTPS는 정상). 따라서 위 E2E는
**같은 MQTT 3.1.1-over-WebSocket 프로토콜을 말하는 로컬 브로커**와 실제 브라우저 2개로 수행했다.
앱이 실제 공개 브로커에 붙는 경로는 코드/프로토콜 수준에서 동일하며, 브로커별 차이는 TLS 엔드포인트뿐이다.
실기기(휴대폰/PC)에서는 8084·8884가 열려 있으므로 그대로 동작한다.

## 3. 배포 상태

- 저장소: `main`에 코드 푸시 완료(최신 커밋 `c03c33e`).
- **Pages 사이트·APK 빌드는 아직 열리지 않음** — 이 GitHub 연결(Pickle GitHub App)에 권한이 없다.
  - 워크플로우 파일 푸시: `refusing to allow a GitHub App to create or update workflow ... without 'workflows' permission`
  - `POST /repos/.../pages`: `403 Resource not accessible by integration` (build_type=workflow/legacy 모두)
  - 워크플로우 파일 생성 API도 같은 403 → 우회 불가.
- 2026-12-15 00:22 KST 기준 마지막 재확인도 동일(워크플로우 403 / `pages` 404 / 사이트 404).
- 권한이 열리면 남은 절차(2분):
  1. `.github/workflows/{build-apk.yml,pages.yml}` 푸시(`.git/info/exclude`에서 제거 후)
  2. `gh api -X POST repos/dexserver/darkwater-mobile/pages -f build_type=workflow`
  3. `gh run list`로 두 워크플로우 완료 확인 → Release 자산 `Darkwater-Coop.apk`
- 권한 없이도 가능한 수동 절차:
  - Settings → Pages → Deploy from a branch → `main` / `/docs` (이미 미러 커밋됨)
  - Actions 탭에서 두 YAML 파일을 웹 편집기로 추가(내용은 `work/darkwater-apk/.github/workflows/`)

## 4. 남은 확인(권한 이후)

- Actions에서 `npx cap add android` → `assembleDebug` 성공 여부(첫 실행에서 Gradle/SDK 다운로드 포함 ~10분)
- Release `latest` 자산 URL: https://github.com/dexserver/darkwater-mobile/releases/latest/download/Darkwater-Coop.apk
- Pages URL: https://dexserver.github.io/darkwater-mobile/

## 5. 보상 규칙 원작 반영 (2026-12-15 KST)

원작 보드게임(Warhammer Quest: Darkwater) 방식으로 조우 클리어 보상을 교체했다.
이전 빌드의 "조우당 1장 · 영웅당 4장 상한"을 대체한다.

- **공개 장수** — 조우를 마친 시점(휴식 회복 전) 파티에 취약한 영웅이 1명이라도 있으면 **5장**,
  없으면 보너스로 **6장**을 `REWARDS`에서 중복 없이 펼친다. 상단에 이유를 한 줄로 표시.
- **수령 방식** — 영웅이 돌아가며 **각자 1장**. 보상 위의 영웅 순서 바에서 현재 차례를 강조하고,
  이미 받은 영웅은 ✔ + 카드 이름, 다른 영웅을 탭해 순서를 바꿀 수 있다.
  카드를 누르면 현재 영웅에게 바로 지급(별도 대상 선택 모달 없음).
- **중복/한도** — 다른 영웅이 가져간 카드는 비활성 + 소유자 표시. 영웅이 4장을 보유 중이면
  기존 교체 모달(버릴 카드 선택/취소). 영웅당 상한 `REWARD_CAP=4` 유지.
- **진행 잠금** — 전원이 1장씩 받기 전에는 `다음 조우`/`캠페인 마무리` 비활성.
  전원 수령 후 남은 카드를 누르면 "모든 영웅이 이번 조우 보상을 받았어요" 토스트만.
- 규칙 모달 문구도 같은 내용으로 수정. SW 캐시를 `darkwater-v2`로 올려 갱신이 즉시 반영되게 했다.

검증(Playwright, 884×884 / 390×844 / APK www): 6장·5장 분기, 4명 순차 수령, 차례 변경,
중복 클릭 차단, 4인 완료 전 버튼 잠금→해제, 4/4 영웅 교체 모달, 2인 파티, 마지막 조우 라벨.
콘솔 에러 0 · 이미지 실패 0 · 가로 스크롤 0.
