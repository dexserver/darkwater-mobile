# 워해머 퀘스트: 다크워터 — 협동 (웹 + Android APK)

비취 수도원의 다섯 조우를 뚫는 협력 헥스 보드게임. **초대 링크 하나로 웹과 APK가 같은 전장을 봅니다.**

| | |
|---|---|
| 웹(브라우저) | https://dexserver.github.io/darkwater-mobile/ |
| APK 내려받기 | https://github.com/dexserver/darkwater-mobile/releases/latest/download/Darkwater-Coop.apk |
| 액션 실행 기록 | https://github.com/dexserver/darkwater-mobile/actions |

## 친구와 함께하기 (멀티플레이)

1. 타이틀 화면 → **🤝 친구와 함께하기 (멀티플레이)** → *방 만들기*
   - 닉네임, 함께 할 영웅(최대 4명)을 고르고 **방 만들기**.
2. 만들어진 **방 코드 `DW-XXXXXX`** 와 **초대 링크**를 복사/공유합니다.
3. 친구는
   - 브라우저: 링크를 열면 방 코드가 채워진 참가 화면이 뜹니다(닉네임 기억 시 자동 참가).
   - APK: 같은 화면에서 **코드로 참가** → 6자리 코드(또는 링크 붙여넣기).
4. 로비에서 각자 **맡을 영웅을 탭**해서 나눕니다. (한 사람이 여러 영웅 담당 가능, 미지정 영웅은 호스트 담당)
5. 호스트가 **여정 시작** → 캠페인 → 조우를 시작하면 친구 화면도 자동으로 따라갑니다.
6. 전투 중 **☰ 메뉴 → 🤝 친구 초대 · 영웅 분담** 으로 언제든 초대 링크를 다시 꺼내거나 영웅을 다시 나눌 수 있습니다.
7. 상단 좌측 알약(`DW-XXXXXX · n명`)을 탭해도 같은 창이 열립니다.

**턴 규칙** — 호스트 권위(host-authoritative). 호스트가 게임 상태를 들고 있고, 친구가 자기 영웅 턴에 이동·공격·카드·주사위를 누르면 `ACTION`이 호스트로 가서 처리된 뒤, 상태 스냅샷과 주사위·이동·타격 연출(`FX`)이 방으로 브로드캐스트되어 모든 화면이 같은 순서로 재생됩니다. 내 영웅의 턴이 아니면 조작이 잠기고 `OOO 님의 턴 진행 중…` 배너가 뜹니다.

**혼자 플레이**는 방에 들어가지 않으면 기존과 완전히 동일하게 오프라인으로 동작합니다(세이브도 그대로).

## 네트워크

- 공개 MQTT-over-WebSocket 브로커 사용: `wss://broker.emqx.io:8084/mqtt` → 실패 시 `wss://broker.hivemq.com:8884/mqtt`, 그 외 `broker-cn.emqx.io`, `mqtt.eclipseprojects.io`, `test.mosquitto.org`.
- `mqtt.min.js`(mqtt.js 5.10.1 UMD)는 `www/assets/vendor/mqtt.min.js`에 **번들**되어 있어 CDN 장애와 무관합니다.
- 토픽: `darkwater/v1/<방코드>/room` (호스트→전원: 로비·상태·연출), `darkwater/v1/<방코드>/host` (친구→호스트: 입장·영웅 선택·액션).
- 방 코드가 곧 비밀입니다. 공개 브로커를 쓰므로 민감한 정보는 올리지 마세요(게임 상태만 오갑니다).
- 브로커 주소를 바꾸려면: 주소에 `?broker=wss://...` 를 붙이거나 `localStorage.dw_broker`를 설정하세요.

## 구조

```
www/                     ← 웹앱 그 자체 (Pages가 이 폴더를 배포, Capacitor webDir)
  index.html             정적 셸 (style.css + coop.css + 9개 스크립트)
  data.js art.js engine.js fx.js dice3d.js ui.js   ← 기존 다크워터 엔진/UI
  coop.js coop.css       ← 멀티플레이 레이어(로비·상태 동기화·연출 중계·턴 잠금)
  config.js              DW_PUBLIC_URL(초대 링크 기준 주소)·서비스 워커 등록
  manifest.json sw.js    PWA(홈 화면 설치·오프라인 셸)
  assets/                아트 + vendor/mqtt.min.js + 아이콘
src/                     coop.js/coop.css/config.js/index 템플릿 원본
tools/build_www.py       www/ 재생성 (엔진 원본 → www)
tools/fetch_vendor.py    mqtt.min.js 다시 받기
tools/mqtt_ws_broker.py  로컬 검증용 MQTT-over-WS 브로커
tools/verify_coop.py     Playwright 2-컨텍스트 E2E 검증
.github/workflows/       build-apk.yml (APK + Release), pages.yml (웹 배포)
capacitor.config.json    appId com.hyoshin.darkwater · webDir www · androidScheme https
```

### www 다시 만들기

```bash
python3 tools/build_www.py       # work/darkwater-build + mini-apps/.../assets → www/
```

### 로컬 검증

```bash
export LD_LIBRARY_PATH=/workspace/work/sysroot/usr/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
python3 tools/verify_coop.py     # 로컬 브로커 + 정적 서버 + 호스트/게스트 2컨텍스트
```

검증 항목: 방 생성·초대 링크·코드 자동 채움·참가·영웅 분담·캠페인/전투 화면 동기화·주사위 재생·이동 동기화·게스트 ACTION→호스트 처리·턴 잠금·호스트 이탈/게스트 이탈 처리·솔로 모드 무변화·콘솔 에러 0·이미지 실패 0·390×844 가로 스크롤 0.

### APK

`main`에 푸시하면 GitHub Actions가 `npx cap add android` → `./gradlew assembleDebug` → `Darkwater-Coop.apk`를
**Release(latest)** 와 **Artifact** 양쪽에 올립니다. APK 안에서는 초대 링크가 `https://dexserver.github.io/darkwater-mobile/` 기준으로 생성되므로(`config.js`의 `DW_PUBLIC_URL`), 링크를 받은 친구는 브라우저로 접속하고 APK 사용자는 코드로 입장합니다.
