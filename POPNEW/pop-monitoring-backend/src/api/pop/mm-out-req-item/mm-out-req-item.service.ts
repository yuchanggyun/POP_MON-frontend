import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { isSpTimeoutError } from 'src/common/utils/sp-timeout.util';
import { resolveSnapshotCap } from 'src/common/utils/snapshot-cap.util';
import { MmOutReqItemQueryDto } from './dto/request';
import { judgeRowBudget } from 'src/common/utils/row-budget.util';
import { MM_OUT_REQ_ITEM_COST } from './mm-out-req-item.cost-model';
import {
  FactUnitRow,
  MmOutReqItemCountResult,
  MmOutReqItemRepository,
} from './mm-out-req-item.repository';
import {
  checkDateRange,
  DeptRow,
  EmpRow,
  EMP_SEARCH_MIN_KEYWORD,
  maxRangeDaysFor,
  WarehouseRow,
  MM_OUT_REQ_ITEM_FACT_UNIT_MSG,
  MM_OUT_REQ_ITEM_FACT_UNIT_REQUIRED,
  MM_OUT_REQ_ITEM_SP_TOP_N,
  MM_OUT_REQ_ITEM_TIMEOUT_MS,
  MmOutReqItemRow,
  MmOutReqItemTotals,
  sumMmOutReqItemRows,
} from './mm-out-req-item.util';

/**
 * 조회 1회의 결과 스냅샷 (S-10 표준형).
 *
 * 이전 계약(`{rows, total, page, pageSize}`)과의 차이가 이 조치의 본체다:
 * 페이지 개념이 응답에서 사라졌다. 조회 1회 = SP 1회 = 스냅샷 1개이고,
 * 표시 분할은 이 스냅샷 안에서 화면이 한다. 서버에 페이지를 다시 물어보지 않는다.
 */
export interface MmOutReqItemSnapshot {
  /** SP가 준 순서 그대로. **앱에서 재정렬하지 않는다**(S-01) */
  rows: MmOutReqItemRow[];
  /** 받은 행 수 */
  rowCount: number;
  /**
   * 총건수. `atCap=true`면 SQL이 잘랐다는 뜻이므로 **알 수 없다 → null**.
   * 추정치를 만들어 넣지 않는다(S-10).
   */
  total: number | null;
  /** SQL `TOP N` 상한 도달 여부 */
  atCap: boolean;
  /** SQL 측 상한값. 상한이 없으면 null */
  capN: number | null;
  /**
   * 상한의 출처. `'sql'`= 사본 SP의 `TOP N` / `'none'`= 상한 없음.
   * **`'app'`은 존재하지 않는다** — 앱 절단은 S-10이 금지한다.
   */
  capSource: 'sql' | 'none';
  /** 합계. `totalsPartial=true`면 상한까지의 부분합계다 */
  totals: MmOutReqItemTotals;
  totalsPartial: boolean;
  /** SP 실행시간 */
  elapsedMs: number;
  /** 이 요청에 적용된 실행 상한(S-08) */
  timeoutMs: number;
}

@Injectable()
export class MmOutReqItemService {
  constructor(
    private readonly repository: MmOutReqItemRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MmOutReqItemService.name);
  }

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }

  /** 요청부서 — 343건/4ms, 전량 로드 */
  fetchDepts(): Promise<DeptRow[]> {
    return this.repository.fetchDepts();
  }

  /** 창고(입고·출고 공용) — 396건/16ms, 전량 로드 */
  fetchWarehouses(): Promise<WarehouseRow[]> {
    return this.repository.fetchWarehouses();
  }

  /**
   * 요청자 — 2,936건/1.75초라 키워드 검색형.
   * 키워드 없이 전량을 내보내면 응답이 비대해지고 SP도 느리다.
   */
  // async — Promise 반환 계약을 지킨다. 동기 throw면 호출부가 .catch() 로 다루지 못한다.
  async fetchEmps(keyword?: string): Promise<EmpRow[]> {
    const kw = (keyword ?? '').trim();
    if (kw.length < EMP_SEARCH_MIN_KEYWORD) {
      throw new BadRequestException(
        `사원 검색어를 ${EMP_SEARCH_MIN_KEYWORD}자 이상 입력하세요.`,
      );
    }
    return this.repository.fetchEmps(kw);
  }

  async fetchRows(query: MmOutReqItemQueryDto): Promise<MmOutReqItemSnapshot> {
    // ── ⓪ 폐지된 페이징 파라미터 거절 (S-10) ──────────────────────────
    // 조용히 무시하면 호출부는 페이지가 넘어간 줄 알고 같은 1페이지를 계속 본다.
    // DTO에서 필드를 지운 것만으로는 막히지 않는다 — 전역 ValidationPipe에
    // `forbidNonWhitelisted`가 없어 모르는 쿼리 파라미터는 그냥 버려지기 때문이다.
    // 그래서 원본 요청을 직접 본다.
    const legacy = ['page', 'pageSize'].filter(
      (k) => (query as Record<string, unknown>)[k] !== undefined,
    );
    if (legacy.length > 0) {
      throw new BadRequestException(
        `서버 페이징(${legacy.join(', ')})은 폐지됐습니다. ` +
          '조회는 1회에 전체 결과를 돌려주며 표시 분할은 화면에서 합니다. (S-10)',
      );
    }

    // ── ① 생산사업장 게이트 — 가장 먼저 (설계자1 R02: N1① 무선택 강제) ──
    // 사업장이 정해져야 아래 행 예산 상한을 계산할 수 있고, 고르기 전에는
    // SP를 아예 실행하지 않으므로 52초 자동 진입이 원천 차단된다(P1·N1 동시 해소).
    if (
      MM_OUT_REQ_ITEM_FACT_UNIT_REQUIRED &&
      !(query.factUnit && query.factUnit > 0)
    ) {
      throw new BadRequestException(MM_OUT_REQ_ITEM_FACT_UNIT_MSG);
    }

    // ── ② 조회기간 게이트 — 요청일·작업일을 **각각** 검사 (QA Q9 우회 차단) ──
    // 기존 코드는 요청일이 없으면 작업일만 봤다. 그러면 ReqDate가 ''로 나가
    // 요청일이 무제한이 되어 게이트 전체가 우회됐다.
    const maxDays = maxRangeDaysFor(query.factUnit);
    const hasReq = Boolean(query.reqDate || query.reqDateTo);
    const hasWork = Boolean(query.workDate || query.workDateTo);

    if (!hasReq && !hasWork) {
      throw new BadRequestException(
        '조회기간(요청일 또는 작업일)을 입력하세요.',
      );
    }

    let rangeDays = 0;
    for (const [label, from, to] of [
      ['요청일', query.reqDate, query.reqDateTo],
      ['작업일', query.workDate, query.workDateTo],
    ] as const) {
      if (!from && !to) continue;
      const check = checkDateRange(from, to, maxDays);
      if (!check.ok) {
        // 사용자 노출 문구는 4xx로 — 전역 예외필터가 5xx message를 마스킹한다
        throw new BadRequestException(`${label} ${check.message}`);
      }
      rangeDays = Math.max(rangeDays, check.days ?? 0);
    }

    // ── ③ 사전 COUNT 게이트 — SP 를 돌리기 **전에** 비용을 잰다 ──────────
    //
    // ②의 기간 상한만으로는 부족하다. 상한을 정확히 지킨 조회가 실제로 88.6초까지
    // 걸렸다(FU=3 4일). 밀도가 월·사업장별로 흔들려 **어떤 고정 상수도** 빗나간다.
    //
    // 그래서 추정 대신 두 가지를 실제로 센다.
    //   L = 적재 예정 행수      (COUNT, 실측 최악 327ms — RECOMPILE 적용 후)
    //   W = 필터 전 스캔폭      (COUNT, 실측 6~144ms)
    // L 만으로는 작업일 축을 설명하지 못한다 — 적재 0행인데 SP 11.6초인 구간이 있다.
    const counted = await this.repository
      .countRows(query)
      .catch((e: unknown) => {
        // COUNT 자체가 실패하면 **게이트를 열지 않고 막는다**.
        if (isSpTimeoutError(e)) {
          throw new BadRequestException(
            '조회 범위 확인이 지연돼 중단했습니다. 기간을 줄이거나 조건을 좁혀 다시 조회하세요.',
          );
        }
        throw e;
      });

    // 행 예산을 이미 넘었으면 W 는 재지 않는다 — 싼 검사 먼저.
    let width: MmOutReqItemCountResult | null = null;
    if (counted.rows <= MM_OUT_REQ_ITEM_COST.budget) {
      width = await this.repository
        .countScanWidth(query)
        .catch((e: unknown) => {
          if (isSpTimeoutError(e)) {
            throw new BadRequestException(
              '조회 범위 확인이 지연돼 중단했습니다. 기간을 줄이거나 조건을 좁혀 다시 조회하세요.',
            );
          }
          throw e;
        });
    }

    const verdict = judgeRowBudget(
      counted.rows,
      MM_OUT_REQ_ITEM_COST,
      '요청부서·작업지시번호·자재명 등 조건',
      width?.rows,
    );
    if (verdict.overBudget) {
      this.logger.warn(
        {
          event: 'svc.mm_out_req_item.precount_reject',
          factUnit: query.factUnit,
          rangeDays,
          reason: verdict.reason,
          preCountRows: verdict.estimatedRows,
          scanWidth: verdict.scanWidth,
          estimatedMs: Math.round(verdict.estimatedMs),
          inMeasuredRange: verdict.inMeasuredRange,
          budget: verdict.budget,
          countMs: counted.elapsedMs,
          widthMs: width?.elapsedMs,
        },
        'pre-count rejected — SP 미실행',
      );
      throw new BadRequestException(verdict.message);
    }

    // ── ④ 단일 조회 (S-10) ─────────────────────────────────────────────
    // SP를 **딱 한 번** 실행한다. 이 화면에서 SP가 실행되는 지점은 여기 하나뿐이고,
    // 페이지를 넘긴다고 다시 오지 않는다. 재실행이 없으므로 중복·누락이 원리적으로 없다.
    // 반환 순서는 SP가 준 그대로다 — 재정렬·재절단 금지(S-01).
    const { rows, elapsedMs } = await this.repository
      .fetchRows(query)
      .catch((e: unknown) => {
        // ★ 타임아웃은 장애가 아니라 **의도된 방어**다(S-08).
        //   500으로 흘리면 전역 필터가 message를 마스킹해 사용자는 이유를 못 본다.
        //   무엇을 하면 되는지까지 알려준다.
        if (isSpTimeoutError(e)) {
          this.logger.warn(
            {
              event: 'svc.mm_out_req_item.timeout',
              factUnit: query.factUnit,
              rangeDays,
              timeoutMs: e.timeoutMs,
            },
            'SP timeout — 요청별 상한 초과',
          );
          throw new BadRequestException(
            `조회가 실행 상한(${Math.round(e.timeoutMs / 1000)}초)을 넘어 중단했습니다. ` +
              '조회기간을 줄이거나 요청부서·창고·자재명 등 조건을 더 좁혀 다시 조회하세요.',
          );
        }
        throw e;
      });
    const rowCount = rows.length;

    // ── ⑤ 상한 도달 판정 — **SQL 상한이 있을 때만** ─────────────────────
    // 앱에서 자른 뒤 atCap을 세우는 짓은 하지 않는다. 상한이 없으면 없다고 말한다.
    const capN = MM_OUT_REQ_ITEM_SP_TOP_N;
    const cap = resolveSnapshotCap(rowCount, capN);

    // ── ⑥ 관측 로깅 — 행 예산 게이트가 실제로 맞는지 추적 (설계자1 R02) ──
    // 상한 상수는 2026-06 7일 표본에서 나왔다. 예측과 실측이 벌어지면
    // 밀도가 변한 것이므로 상수를 재측정해야 한다.
    const payload = {
      event: 'svc.mm_out_req_item.rows',
      factUnit: query.factUnit,
      rangeDays,
      maxDays,
      rowCount,
      // ★ 모델 재보정은 **이 로그로만** 한다 — 다시는 표본을 손으로 만들지 않는다.
      //   preCountRows(L) · scanWidth(W) · estimatedMs · elapsedMs(실측) 4값.
      preCountRows: counted.rows,
      preCountMs: counted.elapsedMs,
      scanWidth: width?.rows,
      scanWidthMs: width?.elapsedMs,
      estimatedMs: Math.round(verdict.estimatedMs),
      rowBudget: MM_OUT_REQ_ITEM_COST.budget,
      atCap: cap.atCap,
      capN,
      elapsedMs,
      timeoutMs: MM_OUT_REQ_ITEM_TIMEOUT_MS,
    };
    // ★ 사전 COUNT 가 통과시킨 조회는 정의상 예산 안이다.
    //   따라서 여기서 다시 예산을 비교하지 않는다 — 옛 밀도 추정(estimateRows)은 제거했다.
    //   모델 재보정은 아래 4값(L·W·estimatedMs·elapsedMs) 로그로만 한다.
    this.logger.debug(payload, 'rows fetched');

    return {
      rows,
      rowCount,
      // ★ 상한에 닿았으면 총건수는 모른다(total=null). 추정하지 않는다(S-10).
      ...cap,
      capN,
      totals: sumMmOutReqItemRows(rows),
      elapsedMs,
      timeoutMs: MM_OUT_REQ_ITEM_TIMEOUT_MS,
    };
  }
}
