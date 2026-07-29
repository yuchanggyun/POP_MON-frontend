// mm-out-req-item.query.dto.ts
// 원화면 2002757 조회조건 21개 → SP XML 계약 28필드에 대응.
// (근거: docs/erp-mm-out-web/recon/2026-07-28-mm-out-menu-recon.md §3.5)
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { PROG_STATUS_CODES, USE_TYPE_CODES } from '../../mm-out-req-item.util';

const YMD = /^\d{8}$/;
const YMD_MSG = { message: '일자는 YYYYMMDD(8자리) 형식이어야 합니다.' };

export class MmOutReqItemQueryDto {
  /* --- 기간 (필수) --------------------------------------------------- */

  @ApiPropertyOptional({
    description: '요청일 시작 YYYYMMDD',
    example: '20260701',
  })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  reqDate?: string;

  @ApiPropertyOptional({
    description: '요청일 종료 YYYYMMDD',
    example: '20260731',
  })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  reqDateTo?: string;

  /* --- 코드/번호 ----------------------------------------------------- */

  @ApiPropertyOptional({ description: '생산사업장 FactUnit (0/생략=전체)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  factUnit?: number;

  @ApiPropertyOptional({ description: '출고요청번호' })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  outReqNo?: string;

  @ApiPropertyOptional({
    description:
      '요청부서 내부코드 — 원화면은 부서명 입력이나 SP는 Seq를 받는다',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  deptSeq?: number;

  @ApiPropertyOptional({
    description:
      '요청자 사원 내부코드 — 원화면은 사원명 입력이나 SP는 Seq를 받는다',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  empSeq?: number;

  @ApiPropertyOptional({ description: '작업지시번호' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  workOrderNo?: string;

  @ApiPropertyOptional({ description: '공정명' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  procName?: string;

  @ApiPropertyOptional({ description: '작업일 시작 YYYYMMDD' })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  workDate?: string;

  @ApiPropertyOptional({ description: '작업일 종료 YYYYMMDD' })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  workDateTo?: string;

  /* --- 품목 ---------------------------------------------------------- */

  @ApiPropertyOptional({ description: '자재명' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  itemName?: string;

  @ApiPropertyOptional({ description: '자재번호' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  itemNo?: string;

  /*
   * ⚠ 제외된 조건 — API에 노출하지 않는다(받아도 필터링되지 않아 오독을 부른다).
   *
   *  - itemClassName(기종): SP WHERE 절이 주석 처리됨 → 무시됨
   *  - delvCustSeq(납품거래처): OPENXML WITH에 선언만 있고 SP 본문 사용 0회
   *
   * 근거: SP 정의 전수 분석 (docs/erp-mm-out-web/recon §3.5b),
   *       실증: mm-out-req-item.parity.int.spec.ts "SP가 무시하는 조건" 케이스
   */

  /**
   * ★ 호기 — SP 선언은 `NVARCHAR(100)`이나 WHERE는 `@ModelFrom = 0` **int 비교**다.
   * 비숫자를 넘기면 `Conversion failed` 로 500이 난다(QA Q2 — D1과 동일 유형).
   * 실데이터도 정수다(FU=2 `1061`·FU=3 `2026003` 등) → 숫자만 받는다.
   */
  @ApiPropertyOptional({ description: '호기 From (숫자)', example: 1061 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '호기는 숫자만 입력할 수 있습니다.' })
  @Min(0)
  modelFrom?: number;

  @ApiPropertyOptional({ description: '호기 To (숫자)', example: 1062 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '호기는 숫자만 입력할 수 있습니다.' })
  @Min(0)
  modelTo?: number;

  /* --- 상태/구분 ----------------------------------------------------- */

  /**
   * ★ 진행상태 — SP 선언은 NVARCHAR(40)이나 **실제 비교는 코드(int)** 다.
   * 문자열('작성')을 넘기면 SP가 int 변환에 실패해 500이 난다.
   * `_TDASMinor` 6036: 1작성 2확정 3진행중 4완료 5중단 / **6=미완료 묶음(1+2+3)**
   */
  @ApiPropertyOptional({
    description: '진행상태 코드 (0=전체, 6036001~6036005, 6036006=미완료 묶음)',
    example: 6036001,
    enum: PROG_STATUS_CODES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  // ★ QA Q11: 화이트리스트가 없으면 무효 코드가 조용히 0행이 된다(9999999 → 200/0행)
  @IsIn(PROG_STATUS_CODES as unknown as number[], {
    message: '진행상태 코드가 올바르지 않습니다.',
  })
  progStatus?: number;

  /**
   * 출고구분 — `_TDASMinor` 6044 계열. 2002757에서 **유효한 값은 2개뿐**이다
   * (나머지는 SP 411·559행이 구조적으로 제외 — QA Q14 정정으로 코드명 확보).
   */
  @ApiPropertyOptional({
    description: '출고구분 (0=전체, 6044001 생산출고, 6044002 생산추가출고)',
    enum: USE_TYPE_CODES,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn(USE_TYPE_CODES as unknown as number[], {
    message: '출고구분 코드가 올바르지 않습니다.',
  })
  useType?: number;

  @ApiPropertyOptional({ description: "반품여부 ('0'/'1')", enum: ['0', '1'] })
  @IsOptional()
  @IsIn(['0', '1'], { message: "반품여부는 '0' 또는 '1' 이어야 합니다." })
  isReturn?: string;

  /* --- 창고/프로젝트/계획 --------------------------------------------- */

  @ApiPropertyOptional({ description: '입고창고 내부코드' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  inWHSeq?: number;

  @ApiPropertyOptional({ description: '출고창고 내부코드' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  outWHSeq?: number;

  /*
   * ⚠ 프로젝트(pjtName) / 프로젝트번호(pjtNo) 제거 — QA Q4
   *   조건은 SP에 살아 있으나 2026년 30만 행 중 `PJTSeq` 실값이 **0건**이다.
   *   어떤 값을 넣어도 항상 0행 → 노출하면 "걸렀는데 0건" 오독을 부른다.
   *   판정 분류는 `dead`(SP 미사용)가 아니라 **`no-data`(측정사실)** 이다(설계자1 정정2).
   *   데이터가 들어오기 시작하면 되살릴 것.
   */

  @ApiPropertyOptional({ description: '생산계획번호' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  prodPlanNo?: string;

  @ApiPropertyOptional({ description: '워크센터 내부코드' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  workCenterSeq?: number;

  @ApiPropertyOptional({ description: '워크센터명' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  workCenterName?: string;

  /* --- 생산일자 ------------------------------------------------------ */

  @ApiPropertyOptional({ description: '생산일자 시작 YYYYMMDD' })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  productDate?: string;

  @ApiPropertyOptional({ description: '생산일자 종료 YYYYMMDD' })
  @IsOptional()
  @IsString()
  @Matches(YMD, YMD_MSG)
  productDateTo?: string;

  /**
   * ★ 원화면 체크박스 '생산일자가 NULL값인 DATA만 조회하기'.
   * SP는 `IF @DBProductDateCheck = '0'` 로 분기한다 — **미체크는 반드시 '0'** 이어야 한다.
   * 빈 문자열/미전달은 '1'(체크)과 같은 결과가 되어 조용히 결과가 줄어든다.
   * 실측: '0'→2,459행 / '1'→1,665행 / ''→1,665행
   */
  @ApiPropertyOptional({
    description: "생산일자 NULL만 조회 ('1'=체크, '0'=미체크). 생략 시 '0'",
    enum: ['0', '1'],
  })
  @IsOptional()
  @IsIn(['0', '1'], {
    message: "생산일자 체크값은 '0' 또는 '1' 이어야 합니다.",
  })
  dbProductDateCheck?: string;

  /* --- 페이징 파라미터는 폐지됐다 (S-10) ------------------------------- */
  //
  // 이전 계약: `page`·`pageSize` → 페이지를 넘길 때마다 **SP를 통째로 재실행**하고
  //            메모리에서 잘라 돌려줬다. 이 SP는 `ORDER BY`가 없어(실측: 살아있는
  //            ORDER BY 0건, .206/evdm 2026-07-28) 실행마다 행 순서가 보장되지 않는다.
  //            → 페이지 순회 시 중복·누락이 생기고, 합계는 정확해 parity로는 안 잡힌다(R-06).
  //
  // 새 계약: 조회 1회 = SP 1회. 전체 스냅샷을 한 번에 돌려주고 표시 분할은 화면이 한다.
  //          그래서 `page`가 들어오면 **조용히 무시하지 않고 400으로 거절**한다.
  //          무시하면 호출부는 페이지가 넘어간 줄 알고 1페이지를 계속 보게 된다.
  //
  // ※ 이 필드를 되살리는 것이 G1-10 변이 ③(기본값 되돌리기)의 대상이다.
}
