// app/(protected)/pop/mm-out-req-item/_lib/constants.ts
// 조회조건 콤보 값 — 전부 실서비스 DB(evdm) + SP 원문 실측 기준. 임의 값 금지.

/**
 * 진행상태 — SP 파라미터 `@ProgStatus`.
 *
 * ★ 선언은 `NVARCHAR(40)`이지만 **실제 비교는 코드(int)** 다. 표시용 문자열('작성')을
 *   넘기면 SP가 int 변환을 시도해 `Conversion failed ... to data type int` 로 **500**이 난다.
 *   (2026-07-28 E2E에서 검출. 선언 타입만 믿으면 안 되는 사례)
 *
 * SP 554~556행 원문:
 *   WHERE ((@ProgStatus = 0
 *      OR (@ProgStatus = 6036006 AND ProgStatusSeq IN (6036001,6036002,6036003))
 *      OR  ProgStatusSeq = @ProgStatus))
 *   → 6036006 은 '미완료' 묶음 특수값(작성+확정+진행중)이다.
 *
 * 코드표: `_TDASMinor` 6036 계열 (※ `_TDAUMinor` 아님 — SP가 `_TDASMinor` 를 조인한다)
 * 실측(2026-07/FactUnit=4): 전체 1,665 = 작성 1,510 + 확정 29 + 완료 126,  미완료 묶음 1,539
 */
export const PROG_STATUS_OPTIONS = [
  { value: 0, label: "전체" },
  { value: 6036001, label: "작성" },
  { value: 6036002, label: "확정" },
  { value: 6036003, label: "진행중" },
  { value: 6036004, label: "완료" },
  { value: 6036005, label: "중단" },
  { value: 6036006, label: "미완료(작성+확정+진행중)" },
] as const;

/**
 * ★ 생산일자 NULL 체크 — SP는 `IF @DBProductDateCheck = '0'` 로 분기한다.
 *
 * 실측(2026-07/FactUnit=4):
 *   '0'  → 2,459행  (미체크 = 전체 조회)
 *   '1'  → 1,665행  (체크 = 생산일자 NULL 인 것만)
 *   ''/미전달 → 1,665행  ← **체크한 것과 같은 결과가 된다**
 *
 * 따라서 미체크 시 빈 문자열을 보내면 안 되고 반드시 `'0'` 을 보내야 한다.
 */
export const DB_PRODUCT_DATE_CHECK = { on: "1", off: "0" } as const;

/**
 * 출고구분 — `_TDASMinor` 6044 계열.
 * 2002757에서 **유효한 값은 2개뿐**이다(나머지는 SP 411·559행이 구조적으로 제외).
 * (QA Q14 정정 — R01에서 "코드명 미확정"이라 한 것은 `_TDAUMinor`만 조회한 오류)
 */
export const USE_TYPE_OPTIONS = [
  { value: 0, label: "전체" },
  { value: 6044001, label: "생산출고" },
  { value: 6044002, label: "생산추가출고" },
] as const;

/**
 * ★ 2026-07-29 — 사업장별 상한표 **폐지**.
 *
 * 그 표(FU=2 15일 · FU=3 4일)는 `_WEB` 사본 개정 **전**의 SP 성능에서 나왔다.
 * 개정(힙 스캔 제거 + 상관 서브쿼리 집합화)으로 같은 조회가 15배 빨라졌고,
 * 표를 그대로 두면 이득을 되돌린다 — FU=3 작업일 31일이 실측 10.2초인데
 * 표는 "최대 4일"로 거절했다.
 *
 * 기간은 비용의 **대리변수**였다. 지금 비용은 백엔드가 사전 COUNT 로 직접 잰다.
 * FE는 안내 표시용 단일 상한만 갖는다. **강제는 백엔드가 한다**(우회 방지).
 */
export const MAX_RANGE_DAYS = 366;

export function maxRangeDaysFor(factUnit?: number): number {
  void factUnit; // 사업장별 분기 없음 — 비용 판정은 서버의 사전 COUNT 가 한다
  return MAX_RANGE_DAYS;
}

/**
 * ★ 웹에서 제공하지 않는 원화면 조회조건 — 근거를 남긴다(임의 누락 아님).
 *
 * [SP가 무시하는 조건 — 노출하면 "걸렀는데 안 걸러짐" 오독을 부른다]
 *  - 기종(ItemClassName): SP WHERE 절이 주석 처리됨
 *  - 납품거래처(DelvCustName/DelvCustSeq): OPENXML WITH에 선언만 있고 SP 본문 사용 0회
 *
 * [코드명 미확정 — 추측 표기 금지(.claude/rules/verify-then-execute.md)]
 *  - 출고구분(UseType): SP는 `@UseType = 0 OR M.UseType = @UseType` 로 정상 필터하지만
 *    실데이터 6044001/6044002 의 코드명을 `_TDAUMinor`·`_TDASMinor` 어디서도 찾지 못했다.
 *
 * [원화면에 없는 조건 — 임의 추가 금지]
 *  - 출고유형(MatOutType): 원화면 컨트롤 목록에 없다. 게다가 `_TPDMMOutReqM.MatOutType` 이
 *    2026년 전량 NULL 이라 어떤 코드로 걸어도 0행이다. (초판에서 잘못 추가했다가 제거)
 */
export const OMITTED_CONDITIONS = {
  /** SP가 조건으로 쓰지 않음 (C1 기술사실 — SP 원문 정적 분석) */
  spIgnores: ["기종", "납품거래처"],
  /** 조건은 살아있으나 데이터가 없어 항상 0행 (C2 측정사실 — QA Q4) */
  noData: ["프로젝트", "프로젝트번호"],
  /** 원화면 조회조건에 없음 (C1 — 메타DB 대조) */
  notInOriginal: ["출고유형"],
} as const;

/**
 * ★ 생산일자 NULL 체크가 켜지면 SP가 **다른 분기**로 가고, 그 분기에는
 * 입고창고·출고창고 조건이 주석 처리돼 있다(SP 585~586행 — QA Q3).
 * 즉 창고를 지정해도 걸리지 않는데 사용자는 걸린 줄 안다.
 * → 체크 시 해당 입력을 **비활성화**하고 이유를 표시한다.
 */
export const DISABLED_BY_PRODUCT_DATE_CHECK = [
  "inWHSeq",
  "outWHSeq",
] as const;

export const PRODUCT_DATE_CHECK_NOTICE =
  "생산일자 NULL 조회 중에는 입고·출고창고 조건이 적용되지 않습니다(원화면 SP 동작).";
