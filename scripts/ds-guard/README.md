# ds-guard — KSDS 검증 게이트

설계서 `docs/design-system/DESIGN-SYSTEM.md` §5.2·§7 이 요구하는 게이트의 구현.
**§6 P1 선행조건 ⓓ** — *"게이트가 없으면 P1을 시작할 수 없다."*

```bash
cd frontend
node scripts/ds-guard/run.mjs        # 정적 게이트 3종 일괄 (exit 0 = 통과)
```

## 무엇이 있나

| 파일 | 검사 | 근거 |
|---|---|---|
| `run.mjs` | 아래 3종 일괄 | §7 |
| `tokens-sync.mjs` | **G5** 토큰 정본 ↔ POPNEW 사본 동기 | §7 G5 |
| `contrast.mjs` | **G7** 대비 165조합 = `expect` 전건 일치 | §5.2① |
| `hover-collapse.mjs` | 상태(`:hover`/`:active`…)가 기본과 같은 값인지 | 2026-09-07 실사고 |
| `live-dom.mjs` + `lib/audit-dom.js` | **라이브 DOM 대비 전수 스캔** (브라우저) | 2026-09-07 실사고 |
| `contrast-pairs.json` | 165조합 명세(축 + 기대값) | §5.2① |
| `lib/color.mjs` | WCAG 상대휘도·대비비 + 자기검정 7건 | — |
| `lib/tokens.mjs` | 토큰 파싱·별칭 해석·소비 판정 | — |

## ⛔ 정적 게이트 통과 = "적용 완료" 가 아니다

2026-09-07 첫 적용에서 **빌드·타입·테스트·postcss 파싱·하드코딩 hex 0건 — 다섯이 전부 통과한 채로**
아래가 운영에 나갔다:

1. **hover 소실 3건** — 기본과 `:hover` 가 같은 토큰으로 흡수 (`hover-collapse.mjs` 가 이제 잡는다)
2. **대비 1.00 = 글자 완전 소실** — 어두운 헤더 위 텍스트를 밝은 표면 램프로 매핑. 드릴다운 칩 3개가
   글자 없는 회색 덩어리가 됐다(사용자 신고)
3. **컨트롤 경계 대비 미달** — 격자선 토큰과 `input`/`select` 경계 토큰을 뭉침

**②③을 찾아낸 것은 배포본 라이브 DOM 스캔뿐이었다.** 그래서 화면을 수정했다면
`run.mjs` 로 끝내지 말고 반드시 `live-dom.mjs` 를 돌린다.

## 라이브 DOM 스캔 사용법

```bash
node scripts/ds-guard/live-dom.mjs --urls   # 검증 대상 URL
node scripts/ds-guard/live-dom.mjs          # 주입할 스크립트 전문
```

`.193` 배포본을 브라우저로 열고 devtools 콘솔에 붙여넣는다(로컬 서버 기동 금지 — MEMORY `pages_view_on_deploy_only`).

**⚠ 탭을 전면에 두고 렌더가 끝난 뒤 실행하라.** 숨은 탭은 타이머가 지연돼 하이드레이션이 안 끝난다.
그 상태에서는 스크립트가 `FOUC_STILL_PRESENT` 로 **거부한다** — 거짓 통과를 내지 않기 위한 설계다.

실측 기준선 (2026-09-08):

| 화면 | 결과 |
|---|---|
| `/process-inventory` (KSDS 적용) | 3,849 검사 · **미달 0** ← 회귀 감시 기준선 |
| `/bom-hub-mgmt` (미적용) | 19 검사 · **미달 8** (`저장` 1.61 · 빈상태 2.64×4 · 부제 2.73) |

## 판정식에 박아 둔 함정 3가지

이 저장소에서 **실제로 사람이 틀렸던** 것들이라 코드로 못 박았다.

1. **주석을 먼저 지워야 한다.** `globals.css:1` 은 주석 안에 `var(--ks-*)` 설명 문구를 갖고 있어
   `grep "var(--ks-"` 에 잡힌다. 그 파일은 토큰을 정의도 소비도 하지 않는다. → `stripComments()` 필수.
2. **줄 시작(`^`)으로 앵커를 걸면 안 된다.** `ks-tokens.css` 는 한 줄에 2~4개를 선언한다.
   `^\s*--ks-` 로 세면 **144종이 84종으로 보인다**(2026-09-08 실제 오보).
3. **"검사 0" 을 "미달 0" 으로 보고하면 안 된다.** 하이드레이션 전에는 전 요소 rect 가 0×0 이라
   checked=0 · failed=0 이 나온다. 그것은 통과가 아니다. → `NOTHING_CHECKED` 로 거부한다.

## 음성(negative) 케이스 3건 — 통과하면 오히려 오류다

`contrast-pairs.json` 의 `expect: "fail"` 은 오타가 아니다.

| 조합 | 값 | 왜 미달이어야 하나 |
|---|---|---|
| `--erp-complete-fore` on `--erp-done` | 2.60 | done 위에서는 `--erp-on-done` 을 쓴다(§2.3.7). 재현 계약 동결값 |
| 기본 링 외곽 `--ks-ink` on `--erp-titlebar` | 1.80 | 어두운 표면에 `onDark` 미부여 상태(§4.3 원형 2) |
| 역전 링 외곽 `--ks-ink-inverse` on `--ks-bg` | 1.12 | 역전을 밝은 표면에 건 상태(§4.3 원형 3′) |

이 셋이 `pass` 로 바뀌면 누군가 값이나 링 구성을 바꾼 것이므로 **즉시 알아야 한다.**
그래서 완료 판정을 *"미달 0"* 이라 쓰지 않는다 — 음성 3건이 165에 포함되므로 양립할 수 없다(§6 P1 ①, R3-m9).

## POPNEW 토큰 사본에 대하여

`POPNEW/pop-monitoring-frontend/app/ks-tokens.css` 는 `frontend/styles/ks-tokens.css` 의 **바이트 동일 사본**이다.

**왜 import 가 아닌가**: `POPNEW/deploy/linux/popnew-deploy.sh:79` 가 `git archive <sha> POPNEW` 로
**POPNEW 서브트리만** 추출한다. `frontend/styles/` 는 배포 빌드 시점에 존재하지 않으므로
`../../../styles/ks-tokens.css` 를 import 하면 **운영 빌드가 깨진다.**

정본을 고친 뒤 동기한다 — **사본을 직접 고치지 마라**:

```bash
node scripts/ds-guard/tokens-sync.mjs --fix
```
