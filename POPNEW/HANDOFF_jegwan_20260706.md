# 인수인계: FE 제관 부문 일일 실적 기능 (2026-07-06)

> 작성: 제관 기능 개발 세션 (3c6f0319). 서버 이관 세션과의 공유용.
> E: 원본에서 개발 → **G: 이관본에 이미 포함됨** (diff -r 완전 일치 검증 완료, 2026-07-06).

## 1. 이 세션이 만든 것

FE사업부 제관 부문 일일 작업 실적 화면 + API. 두 가지 구현이 존재한다:

| 위치 | 형태 | 상태 |
|------|------|------|
| `g:/KSYSTEM_AGENT/frontend` (pages 라우터) | `pages/mon/todayjegwan.js` + `pages/api/today-jegwan.ts` (DB직결) | 독립 동작 검증 완료 |
| POPNEW (App Router + NestJS) | 아래 파일 목록 | **monit/fe 형식 이식본** — 이관본에 포함 |

### POPNEW 백엔드 (NestJS) — 신규 모듈
```
src/api/fe/fabrication/daily-work/
├── daily-work.controller.ts      GET /api/fe/fabrication/daily-work?date=YYYY-MM-DD
├── daily-work.module.ts
├── daily-work.service.ts         날짜 기본값(금일)·자동 폴백·카드 집계
├── daily-work.mapping.ts         공정존/단/WorkStatus 매핑
├── daily-work.repository.ts      (abstract)
├── daily-work.proc.repository.ts 직접 SQL (READ-ONLY, 파라미터화)
└── dto/ (request/internal/response)
```
수정 파일: `src/api/fe/fe.module.ts` — `FabricationDailyWorkModule` import 2줄 추가 (유일한 기존 파일 수정).

### POPNEW 프론트 — 신규 라우트 `/monit/fe/jegwan`
```
app/(protected)/monit/fe/jegwan/
├── page.tsx / Client.tsx          (cp TopBar 재사용, CP 라이트 디자인)
├── _components/ZoneSection.tsx, JegwanCell.tsx
├── _hooks/useJegwanDailyQuery.ts  (TanStack Query, 60s 갱신, visibility pause)
└── _lib/constants.ts, types.ts, jegwanApi.ts(zod), utils.ts
```
디자인 (2026-07-06 오후, CP 스타일 전환): monit/cp 디자인 언어 — 라이트 radial-gradient 배경,
화이트 rounded-2xl 존 섹션(틴트 헤더 + accent 바 + N건 뱃지, CP monitoringLayout 팔레트),
상태별 셀 배경/뱃지(작업 중 emerald·완료 teal·중단 amber·퇴근 blue·대기 slate),
`cp/_components/GridCell.accentTextColor` 재사용. 존 배치(14컬럼×3행 도면)는 유지.

## 2. 데이터 계층 핵심 (실DB .206:14233/evdm 검증)

- **표준 SP `evdm_TPDPOPDailyWorkProcDailyWorkingQuery`는 제관을 명시 제외** (`AND NOT LIKE '%사다리제관%'/'%굴절붐%제관%'`) → 기초 테이블 직조회 필수.
- 조인: `EVDM_TPDPOPDailyWork`(FactUnit=**3**) × `EVDM_TPDPOPDailyWorker`(WorkingDate=조회일, 인원/공수 원천) × `EVDM_TPDPOPBaseProcess`(`FE_제관_{1~6}단-{공정}`, ProcSeq 356~405)
- 모델/호기: `EVDM_TPDPOPDailyProdPlan`을 **PoPProcSeq+ProcSeq OUTER APPLY TOP 1** (ProdPlanSeq+ProcTypeSeq 조인은 12배 팬아웃 — 금지)
- WorkStatus: 2000278001 작업중 / 002 중단 / 003 퇴근 / 004 완료 / 005 대기
- 쇼트/하도 존: BaseProcess에 공정 **미등록** → 항상 빈 존 (POP 기준공정 등록 필요, 운영 결정 사항)
- date 미지정 + 금일 0건 → 최근 실적일 자동 폴백 (`autoFallback:true`)

## 3. 검증 증거 (2026-07-06, 임시 4001 포트)

- `?date=2026-07-03` → success, 카드 5건, summary {activeZones:4, units:4, workers:4, totalHours:34}
- date 미지정(금일 7/6 월) → date=20260703, autoFallback:true (지난 금요일 폴백)
- `?date=07-03` → 400 (ValidationPipe)
- 작업자명 한글 정상 (최영선/신승철/박종범/김학열 — 유니코드 이스케이프로 확인)

## 4. 런타임/이관 주의

- 프론트 `jegwanApi.ts`는 `NEXT_PUBLIC_API_URL` 사용 → **NestJS 백엔드 포트와 일치 필요** (이관 후 3003이면 `http://172.18.100.155:3003`). 구 `.env.local`의 `http:///`(슬래시 3개) 오타 주의.
- 진단용: 페이지 URL에 `?apiBase=http://host:port` 로 백엔드 임시 지정 가능.
- 이 세션의 임시 서버(3457 next dev, 4001 nest)는 **종료·포트 해제 완료**.
- E: 원본과 G: 이관본의 위 파일들은 diff 완전 일치 — 어느 쪽을 기준 삼아도 동일.
- 커밋 없음 (양쪽 모두 워킹트리 상태). POPNEW 저장소는 git 소유자가 1109001 계정이라 현 계정에서 git 명령 시 safe.directory 등록 필요.
