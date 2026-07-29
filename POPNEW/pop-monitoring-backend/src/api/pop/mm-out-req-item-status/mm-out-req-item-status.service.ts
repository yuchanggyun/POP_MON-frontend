import { BadRequestException, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { checkDateRange } from 'src/common/utils/date-range.util';
import { isSpTimeoutError } from 'src/common/utils/sp-timeout.util';
import { resolveSnapshotCap } from 'src/common/utils/snapshot-cap.util';
import { judgeRowBudget } from 'src/common/utils/row-budget.util';
import { MM_OUT_REQ_ITEM_STATUS_COST } from './mm-out-req-item-status.cost-model';
import { MmOutReqItemStatusQueryDto } from './dto/request';
import {
  FactUnitRow,
  MmOutReqItemStatusRepository,
} from './mm-out-req-item-status.repository';
import {
  MM_OUT_REQ_ITEM_STATUS_MAX_RANGE_DAYS,
  MM_OUT_REQ_ITEM_STATUS_SP_TOP_N,
  MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
  MmOutReqItemStatusRow,
  MmOutReqItemStatusTotals,
  sumMmOutReqItemStatusRows,
} from './mm-out-req-item-status.util';

/**
 * 조회 1회의 결과 스냅샷 (S-10 표준형).
 * 응답에서 페이지 개념이 사라졌다 — 조회 1회 = SP 1회 = 스냅샷 1개.
 */
export interface MmOutReqItemStatusSnapshot {
  /** SP가 준 순서 그대로. 앱 재정렬 금지(S-01) */
  rows: MmOutReqItemStatusRow[];
  rowCount: number;
  /** `atCap=true`면 알 수 없음 → null. 추정 금지(S-10) */
  total: number | null;
  atCap: boolean;
  capN: number | null;
  capSource: 'sql' | 'none';
  totals: MmOutReqItemStatusTotals;
  totalsPartial: boolean;
  elapsedMs: number;
  timeoutMs: number;
}

@Injectable()
export class MmOutReqItemStatusService {
  constructor(
    private readonly repository: MmOutReqItemStatusRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(MmOutReqItemStatusService.name);
  }

  fetchFactUnits(): Promise<FactUnitRow[]> {
    return this.repository.fetchFactUnits();
  }

  async fetchRows(
    query: MmOutReqItemStatusQueryDto,
  ): Promise<MmOutReqItemStatusSnapshot> {
    // ── ⓪ 폐지된 페이징 파라미터 거절 (S-10) ──────────────────────────
    // 조용히 무시하면 호출부는 페이지가 넘어간 줄 알고 같은 1페이지를 계속 본다.
    const legacy = ['page', 'pageSize'].filter(
      (k) => (query as Record<string, unknown>)[k] !== undefined,
    );
    if (legacy.length > 0) {
      throw new BadRequestException(
        `서버 페이징(${legacy.join(', ')})은 폐지됐습니다. ` +
          '조회는 1회에 전체 결과를 돌려주며 표시 분할은 화면에서 합니다. (S-10)',
      );
    }

    const check = checkDateRange(
      query.reqDate,
      query.reqDateTo,
      MM_OUT_REQ_ITEM_STATUS_MAX_RANGE_DAYS,
    );
    if (!check.ok) {
      throw new BadRequestException(check.message);
    }

    // ── ① 사전 COUNT 게이트 — SP 를 돌리기 **전에** 행수를 센다 ──────────
    //
    // 이 화면은 기간 상한이 31일 단일값이고 생산사업장 필수도 아니다.
    // 즉 기간 검사만으로는 사실상 아무것도 막지 못한다 —
    // 실측 2026-07 전사업장 31일 = 36,679행(회귀식 ≒106초, 실행상한 25초).
    // 그 구멍을 여기서 막는다. COUNT 비용은 실측 112~129ms.
    const counted = await this.repository
      .countRows(query)
      .catch((e: unknown) => {
        // COUNT 가 실패하면 **열지 않고 막는다**. 통과시키면 방어선이 무의미해진다.
        if (isSpTimeoutError(e)) {
          throw new BadRequestException(
            '조회 범위 확인이 지연돼 중단했습니다. 기간을 줄이거나 생산사업장·작업지시번호로 범위를 좁혀 다시 조회하세요.',
          );
        }
        throw e;
      });

    // ★ 이 화면의 모델은 **이 화면에서 직접 측정한 것**이다.
    //   2757 회귀식을 가져다 썼다가 11.4초짜리 조회에 "약 202초" 라고 표시한 적이 있다(QA R04 Q2).
    const verdict = judgeRowBudget(
      counted.rows,
      MM_OUT_REQ_ITEM_STATUS_COST,
      '생산사업장·작업지시번호',
    );
    if (verdict.overBudget) {
      this.logger.warn(
        {
          event: 'svc.mm_out_req_item_status.precount_reject',
          factUnit: query.factUnit,
          rangeDays: check.days,
          reason: verdict.reason,
          preCountRows: verdict.estimatedRows,
          estimatedMs: Math.round(verdict.estimatedMs),
          inMeasuredRange: verdict.inMeasuredRange,
          budget: verdict.budget,
          countMs: counted.elapsedMs,
        },
        'pre-count rejected — SP 미실행',
      );
      throw new BadRequestException(verdict.message);
    }

    // ── ② 단일 조회 (S-10) — SP는 여기서 딱 한 번만 실행된다 ────────────
    const { rows, elapsedMs } = await this.repository
      .fetchRows(query)
      .catch((e: unknown) => {
        // 타임아웃은 장애가 아니라 의도된 방어다(S-08). 사유를 숨기지 않는다.
        if (isSpTimeoutError(e)) {
          this.logger.warn(
            {
              event: 'svc.mm_out_req_item_status.timeout',
              factUnit: query.factUnit,
              rangeDays: check.days,
              timeoutMs: e.timeoutMs,
            },
            'SP timeout — 요청별 상한 초과',
          );
          throw new BadRequestException(
            `조회가 실행 상한(${Math.round(e.timeoutMs / 1000)}초)을 넘어 중단했습니다. ` +
              '조회기간을 줄이거나 생산사업장·작업지시번호로 범위를 좁혀 다시 조회하세요.',
          );
        }
        throw e;
      });
    const rowCount = rows.length;

    const capN = MM_OUT_REQ_ITEM_STATUS_SP_TOP_N;
    const cap = resolveSnapshotCap(rowCount, capN);

    this.logger.debug(
      {
        event: 'svc.mm_out_req_item_status.rows',
        rowCount,
        // 사전 COUNT vs 실제 반환행수 — 벌어지면 복제 COUNT 가 SP 와 어긋난 것이다
        preCountRows: counted.rows,
        preCountMs: counted.elapsedMs,
        estimatedMs: Math.round(verdict.estimatedMs),
        atCap: cap.atCap,
        capN,
        rangeDays: check.days,
        elapsedMs,
        timeoutMs: MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
      },
      'rows fetched',
    );

    return {
      rows,
      rowCount,
      ...cap,
      capN,
      totals: sumMmOutReqItemStatusRows(rows),
      elapsedMs,
      timeoutMs: MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS,
    };
  }
}
