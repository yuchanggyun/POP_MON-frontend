import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { escapeXml } from 'src/common/utils/xml.util';
import {
  buildWriteEnvelope,
  hasErrorRows,
  recordsToRows,
  PopWriteResultRow,
} from '../pop-work-entry/pop-work-entry.write.util';
import {
  POP_PLANLINK_WRITE_SP,
  POP_VIRT_PGM_SEQ,
  PopPlanLinkWhitelistedSp,
  assertPlanLinkSpWhitelisted,
} from './pop-virt-work-entry.sp.util';
import {
  buildMpsCheckRow,
  buildPopPlanRows,
  derivePlanDates,
} from './pop-virt-plan-link.rules.util';
import { PopVirtWorkEntryProcRepository } from './pop-virt-work-entry.proc.repository';
import { Row } from './pop-virt-work-entry.repository';
import { PlanLinkExecuteDto } from './dto/request/plan-link.dto';
import { mapBlockReason } from './pop-virt-work-entry.rules.util';

export interface PlanLinkPreviewDefaults {
  itemSeq: number | null;
  itemNo: string | null;
  itemName: string | null;
  prodQty: number | null;
  srtDate: string;
  endDate: string;
  /** T2 리뷰 핸드오프 — Check 채번용 DeptSeq/Save 계약 BOMRev·ProcRev·UnitSeq 유도값(담당자 확인용) */
  deptSeq: number | null;
  bomRev: string | null;
  procRev: string | null;
  unitSeq: number | null;
  /**
   * MEDIUM 리뷰 후속 — 유도값이 실제로 산출 가능했는지 여부. itemSeq가 없으면(아직 품목
   * 미확정) true, itemSeq는 있으나 해당 품목의 기존 MPS 계획이 없어 deriveMpsDefaults가
   * null을 반환하면 false. FE는 false일 때 "실행 시 반려됩니다" 경고를 표시한다
   * (link-execute의 fail-loud REJECT와 동일 조건 — recon §C.1(3)).
   */
  derivable: boolean;
}

export interface PlanLinkPreviewResult {
  order: Row;
  procCount: number;
  workCount: number;
  defaults: PlanLinkPreviewDefaults;
}

export interface PlanLinkResult {
  prodPlanNo: string;
  prodPlanSeq: number;
  popProcSeq: number;
  transferred: number;
}

interface MpsDerivedDefaults {
  deptSeq: number;
  bomRev: string;
  procRev: string;
  unitSeq: number;
}

function yyyymmdd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * K-System 표준 쓰기 봉투: <ROOT><DataBlock2>…</DataBlock2></ROOT>.
 * ../pop-work-entry/pop-work-entry.write.util의 buildWriteEnvelope과 동일한
 * CommonHeader 규약(WorkingTag/IDX_NO/DataSeq/Selected/Status/Result/ROW_IDX)을 따르되,
 * POP ProcPlanSave 계약(recon §D.3)은 DataBlock2이므로 태그명만 다르게 로컬 직렬화한다
 * (buildWriteEnvelope는 DataBlock1로 고정 — pop-work-entry 쪽 동작을 건드리지 않기 위해
 * 별도 함수로 둔다).
 */
function buildDataBlock2Envelope(rows: Record<string, unknown>[]): string {
  const blocks = rows.map((row, i) => {
    const merged: Record<string, unknown> = {
      WorkingTag: 'A',
      IDX_NO: i + 1,
      DataSeq: i + 1,
      Selected: 1,
      Status: 0,
      Result: '',
      ROW_IDX: i,
      ...row,
    };
    const inner = Object.entries(merged)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([k, v]) => `<${k}>${escapeXml(v as string | number)}</${k}>`)
      .join('');
    return `<DataBlock2>${inner}</DataBlock2>`;
  });
  return `<ROOT>${blocks.join('')}</ROOT>`;
}

/**
 * 가상지시→생산계획 원클릭 연결(pop-virt-plan-link) — Task 3.
 * 계약 권위: docs/pop-virt-plan-link/2026-07-22-mps-chain-recon.md
 *
 * 불변식(최종 리뷰 grep 대상):
 * - 실테이블(EVDM_TPDPOPDailyWork/Worker) DML은 executeMapWithin 내부에서만 발생.
 * - `_TPDMPSDailyProdPlan` 직접 DML은 표적 승인 UPDATE 1건뿐(생성은 Check/Save SP EXEC로만).
 * - `_TPDMPSDailyConfirm`은 이 파일 어디에도 등장하지 않는다(recon §E — 안전 근거).
 */
@Injectable()
export class PopVirtPlanLinkRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly procRepo: PopVirtWorkEntryProcRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(PopVirtPlanLinkRepository.name);
  }

  /**
   * SP-레벨 @WorkingTag 파라미터 — recon §A/§B/§D는 이 파라미터를 지정하지 않는다
   * (Check/Save SP 본문은 행 레벨 temp 컬럼 WorkingTag='A'/'U'/'D'만 참조하고,
   * 자신에게 넘어온 @WorkingTag 인자 자체는 사용하지 않음). 같은 모듈군의 실제
   * 쓰기 체인 실행부(../pop-work-entry/pop-work-entry.proc.repository.ts:219
   * execWriteChain)가 이미 모든 쓰기 SP 호출에 WorkingTag=''(빈 문자열)을 쓰고 있어
   * 그 선례를 그대로 따른다 — 'A'를 새로 발명하지 않는다(보고서에 결정 근거 기재).
   */
  private async execWriteSp(
    tx: sql.Transaction,
    spName: PopPlanLinkWhitelistedSp,
    xml: string,
    userSeq: number,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertPlanLinkSpWhitelisted(spName);
    const request = new sql.Request(tx);
    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input(
      'ServiceSeq',
      sql.Int,
      POP_PLANLINK_WRITE_SP[spName].serviceSeq,
    );
    request.input('WorkingTag', sql.NVarChar(10), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, userSeq);
    request.input('PgmSeq', sql.Int, POP_VIRT_PGM_SEQ);
    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.info(
      {
        event: 'pop-virt-plan-link.write',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordset ?? []).length,
      },
      'plan-link write SP executed',
    );
    return result;
  }

  private firstErrorResult(rows: PopWriteResultRow[]): string | undefined {
    return rows.find((r) => Number(r.Status ?? 0) !== 0)?.Result ?? undefined;
  }

  /**
   * BOMRev/ProcRev/UnitSeq/DeptSeq 유도 — recon §C.1(2)(3): Save는 이 값들을
   * 품목마스터에서 유도하지 않고 페이로드(Check가 되돌린 temp 컬럼) 그대로 저장한다.
   * 따라서 유일한 신뢰 가능 출처는 해당 품목의 "가장 최근 기존 MPS 계획 행"이다.
   * 이 행이 없으면 BOMRev/ProcRev는 품목마스터로도 유도 불가(recon §C.1(3) — 품목마스터
   * 유도 자체가 없다고 명시) → 부분 폴백(UnitSeq만 _TDAItem에서 취득) 시도는 의미가 없다
   * (BOMRev/ProcRev 없이는 어차피 전체 실패) — 즉시 null 반환하여 호출자가 REJECT하게 한다.
   */
  private async deriveMpsDefaults(
    itemSeq: number,
  ): Promise<MpsDerivedDefaults | null> {
    const req = this.mssql.request();
    req.input('ItemSeq', sql.Int, itemSeq);
    const r = await req.query(`
      SELECT TOP 1 DeptSeq, BOMRev, ProcRev, UnitSeq
      FROM _TPDMPSDailyProdPlan
      WHERE CompanySeq = 1 AND ItemSeq = @ItemSeq
      ORDER BY ProdPlanSeq DESC
    `);
    const row = (r.recordset ?? [])[0];
    if (!row) return null;
    return {
      deptSeq: Number(row['DeptSeq']),
      bomRev: String(row['BOMRev']),
      procRev: String(row['ProcRev']),
      unitSeq: Number(row['UnitSeq']),
    };
  }

  /**
   * GET /link-preview — 조회 전용, 게이트 무관.
   * `overrideItemSeq`: 담당자가 품목 검색에서 주문 기본 품목과 다른 품목을 선택했을 때
   * 그 품목 기준으로 유도값(deptSeq/bomRev/procRev/unitSeq)을 재산출한다(MEDIUM 리뷰 후속 —
   * 원래는 order-select 시 기본 품목으로만 1회 계산되어 품목 변경 후에도 화면에 이전 값이
   * 그대로 남아있었다).
   */
  async linkPreview(
    virtOrderSeq: number,
    overrideItemSeq?: number,
  ): Promise<PlanLinkPreviewResult> {
    const oReq = this.mssql.request();
    oReq.input('VirtOrderSeq', sql.Int, virtOrderSeq);
    const oRes = await oReq.query(`
      SELECT VirtOrderSeq, VirtOrderNo, FactUnit, ModelSeq, SerialNo, ItemSeq,
             TemplateSeq, PlannedQty, SrtDate, EndDate, Status, Remark
      FROM EVDM_TPDPOPVirtWorkOrder
      WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
    `);
    const order = (oRes.recordset ?? [])[0] as Row | undefined;
    if (!order) throw new BadRequestException('가상지시가 없습니다.');

    const pReq = this.mssql.request();
    pReq.input('VirtOrderSeq', sql.Int, virtOrderSeq);
    const pRes = await pReq.query(`
      SELECT COUNT(*) AS Cnt FROM EVDM_TPDPOPVirtPlanProc
      WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
    `);
    const procCount = Number(pRes.recordset[0]['Cnt']);

    const wReq = this.mssql.request();
    wReq.input('VirtOrderSeq', sql.Int, virtOrderSeq);
    const wRes = await wReq.query(`
      SELECT VirtWorkSeq, WorkingSTDate, WorkingENDDate
      FROM EVDM_TPDPOPVirtDailyWork
      WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
    `);
    const works = (wRes.recordset ?? []) as Row[];
    const workCount = works.length;

    const { srtDate, endDate } = derivePlanDates(
      {
        works: works.map((w) => ({
          WorkingSTDate: (w['WorkingSTDate'] as string) ?? null,
          WorkingENDDate: (w['WorkingENDDate'] as string) ?? null,
        })),
        srtDate: (order['SrtDate'] as string) ?? null,
        endDate: (order['EndDate'] as string) ?? null,
      },
      yyyymmdd(new Date()),
    );

    // overrideItemSeq(품목 재선택)가 있으면 그 품목 기준으로, 없으면 주문의 기본 품목 기준으로 유도.
    const itemSeq =
      overrideItemSeq ??
      (order['ItemSeq'] != null ? Number(order['ItemSeq']) : null);
    let itemNo: string | null = null;
    let itemName: string | null = null;
    let unitSeqFromItem: number | null = null;
    if (itemSeq) {
      const iReq = this.mssql.request();
      iReq.input('ItemSeq', sql.Int, itemSeq);
      const iRes = await iReq.query(`
        SELECT ItemNo, ItemName, UnitSeq FROM _TDAItem
        WHERE CompanySeq = 1 AND ItemSeq = @ItemSeq
      `);
      const irow = (iRes.recordset ?? [])[0];
      if (irow) {
        itemNo = (irow['ItemNo'] as string) ?? null;
        itemName = (irow['ItemName'] as string) ?? null;
        unitSeqFromItem =
          irow['UnitSeq'] != null ? Number(irow['UnitSeq']) : null;
      }
    }

    const derived = itemSeq ? await this.deriveMpsDefaults(itemSeq) : null;

    return {
      order,
      procCount,
      workCount,
      defaults: {
        itemSeq,
        itemNo,
        itemName,
        prodQty:
          order['PlannedQty'] != null ? Number(order['PlannedQty']) : null,
        srtDate,
        endDate,
        deptSeq: derived?.deptSeq ?? null,
        bomRev: derived?.bomRev ?? null,
        procRev: derived?.procRev ?? null,
        unitSeq: derived?.unitSeq ?? unitSeqFromItem ?? null,
        derivable: itemSeq == null ? true : derived !== null,
      },
    };
  }

  /** GET /item-search — 조회 전용, 게이트 무관. `_TDAItem` LIKE 검색 TOP 50 */
  async itemSearch(keyword: string): Promise<Row[]> {
    const req = this.mssql.request();
    req.input('Keyword', sql.NVarChar(100), `%${keyword}%`);
    const r = await req.query(`
      SELECT TOP 50 ItemSeq, ItemNo, ItemName, UnitSeq
      FROM _TDAItem
      WHERE CompanySeq = 1 AND (ItemNo LIKE @Keyword OR ItemName LIKE @Keyword)
      ORDER BY ItemNo
    `);
    return (r.recordset ?? []) as Row[];
  }

  /**
   * POST /link-execute — 원클릭 체인: Check → Save → 표적 승인 → POP 계획 → 매핑.
   * 단일 트랜잭션. 게이트(assertPlanLinkEnabled)는 service 레이어에서 먼저 검증됨.
   */
  async linkExecute(
    dto: PlanLinkExecuteDto,
    userSeq: number,
  ): Promise<PlanLinkResult> {
    // 트랜잭션 밖 선조회: 가상지시 헤더(OPEN 검증) + VirtPlanProc 전개본 + 템플릿 ClassSeq
    const oReq = this.mssql.request();
    oReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
    const oRes = await oReq.query(`
      SELECT FactUnit, ModelSeq, SerialNo, TemplateSeq, Status
      FROM EVDM_TPDPOPVirtWorkOrder
      WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
    `);
    const order = (oRes.recordset ?? [])[0];
    if (!order) throw new BadRequestException('가상지시가 없습니다.');
    if (Number(order['Status']) !== 1) {
      throw new BadRequestException('이미 매핑되었거나 취소된 지시입니다.');
    }
    // 사업부 잠금 — 사용자 결정 ⑦ (CP 는 섀도 원장이 정본, 실테이블 이관 금지).
    // 트랜잭션·Check SP 어느 것보다 앞에서 끊는다. executeMapWithin 에도 같은 검사가 있지만
    // 이 체인은 그 전에 생산계획을 이미 만들어 버리므로 여기서 먼저 막아야 한다.
    const blockReason = mapBlockReason(Number(order['FactUnit']));
    if (blockReason) throw new ForbiddenException(blockReason);

    const procsReq = this.mssql.request();
    procsReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
    const procsRes = await procsReq.query(`
      SELECT VirtProcSerl, TemplatProcNo, ProcTypeSeq, ProcTypeProcNo, ProcSeq, ProcLocSeq
      FROM EVDM_TPDPOPVirtPlanProc
      WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
      ORDER BY VirtProcSerl
    `);
    const procs = (procsRes.recordset ?? []) as Row[];
    if (procs.length === 0) {
      throw new BadRequestException('가상지시에 전개된 공정이 없습니다.');
    }

    const templateSeq = Number(order['TemplateSeq']);
    const tReq = this.mssql.request();
    tReq.input('TemplateSeq', sql.Int, templateSeq);
    const tRes = await tReq.query(`
      SELECT ClassSeq FROM EVDM_TPDPOPTemplate
      WHERE CompanySeq = 1 AND TemplateSeq = @TemplateSeq
    `);
    const itemClassSeq =
      (tRes.recordset ?? [])[0]?.['ClassSeq'] != null
        ? Number(tRes.recordset[0]['ClassSeq'])
        : null;

    // BOMRev/ProcRev/UnitSeq/DeptSeq 유도 — 없으면 fail-loud REJECT(발명값 금지)
    const derived = await this.deriveMpsDefaults(dto.itemSeq);
    if (!derived) {
      throw new BadRequestException(
        '해당 품목의 기존 생산계획이 없어 BOM/공정 차수를 유도할 수 없습니다 — 첫 계획은 표준 화면에서 생성하세요.',
      );
    }

    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      // ① Check: buildMpsCheckRow + T2 핸드오프 필드 병합 → EXEC _SPDMPSProdPlanCheck
      const checkRow = {
        ...buildMpsCheckRow({
          factUnit: Number(order['FactUnit']),
          itemSeq: dto.itemSeq,
          prodQty: dto.prodQty,
          srtDate: dto.srtDate,
          endDate: dto.endDate,
          remark: dto.remark,
        }),
        DeptSeq: derived.deptSeq,
        ProdDeptSeq: derived.deptSeq,
        BOMRev: derived.bomRev,
        ProcRev: derived.procRev,
        UnitSeq: derived.unitSeq,
      };
      const checkXml = buildWriteEnvelope([checkRow]);
      const checkResult = await this.execWriteSp(
        tx,
        '_SPDMPSProdPlanCheck',
        checkXml,
        userSeq,
      );
      const checkRows = (checkResult.recordset ?? []) as PopWriteResultRow[];
      if (hasErrorRows(checkRows)) {
        throw new BadRequestException(
          this.firstErrorResult(checkRows) ?? 'Check 단계에서 반려되었습니다.',
        );
      }
      if (checkRows.length === 0) {
        throw new BadRequestException(
          'Check 단계가 결과 행을 반환하지 않았습니다.',
        );
      }

      // ② Save: Check 반환행(previous)을 페이로드로 EXEC _SPDMPSProdPlanSave
      //    (recon §C.1 SELECT 원문: Save는 자신의 temp 테이블 A.ProdPlanSeq를 그대로 INSERT하며
      //     독자적으로 채번하지 않는다 — Check가 채번한 값을 물고 있는 Check의 출력 행을
      //     그대로 다음 입력으로 사용해야 정합. buildWriteEnvelope는 CommonHeader를 재적용한다.)
      const saveInputRows = recordsToRows(
        checkRows as unknown as Record<string, unknown>[],
      );
      const saveXml = buildWriteEnvelope(saveInputRows);
      const saveResult = await this.execWriteSp(
        tx,
        '_SPDMPSProdPlanSave',
        saveXml,
        userSeq,
      );
      const saveRows = (saveResult.recordset ?? []) as PopWriteResultRow[];
      if (hasErrorRows(saveRows)) {
        throw new BadRequestException(
          this.firstErrorResult(saveRows) ?? 'Save 단계에서 반려되었습니다.',
        );
      }

      // Check가 되돌린 행에서 ProdPlanNo/ProdPlanSeq 취득 (recon §B — Check 선채번)
      const prodPlanSeq = Number(checkRows[0]['ProdPlanSeq']);
      const prodPlanNo = String(checkRows[0]['ProdPlanNo'] ?? '');
      if (!prodPlanSeq) {
        throw new BadRequestException(
          'Check 단계에서 ProdPlanSeq를 받지 못했습니다.',
        );
      }

      // ③ 표적 승인 — 표준 Confirm SP는 FactUnit+일자범위 일괄승인이라 미사용(타 계획
      //    오승인 위험). _TPDMPSDailyConfirm 일자행 무접촉(recon §E).
      const cReq = new sql.Request(tx);
      cReq.input('ProdPlanSeq', sql.Int, prodPlanSeq);
      cReq.input('UserSeq', sql.Int, userSeq);
      const cRes = await cReq.query(`
        UPDATE _TPDMPSDailyProdPlan
        SET IsCfm = '1', CfmEmpSeq = @UserSeq, CfmDate = CONVERT(NCHAR(8), GETDATE(), 112),
            LastUserSeq = @UserSeq, LastDateTime = GETDATE()
        WHERE CompanySeq = 1 AND ProdPlanSeq = @ProdPlanSeq
      `);
      if ((cRes.rowsAffected[0] ?? 0) !== 1) {
        throw new BadRequestException(
          `표적 승인 대상 행이 1건이 아닙니다 (rowsAffected=${cRes.rowsAffected[0] ?? 0}).`,
        );
      }

      // ④ PoPProcSeq 채번(executeMap의 WorkSeq 채번과 동일 패턴 — 드리프트 방어 포함)
      //    + evdm_SPDPOPProcPlanSave(DataBlock2 'A') 실행.
      const seqReq = new sql.Request(tx);
      const seqRes = await seqReq.query(`
        DECLARE @Seq INT;
        EXEC @Seq = _SCOMCreateSeq 1, N'EVDM_TPDPOPDailyProdPlan', 'PoPProcSeq', 1;
        SELECT @Seq + 1 AS NextPoPProcSeq,
               (SELECT ISNULL(MAX(PoPProcSeq), 0) FROM EVDM_TPDPOPDailyProdPlan WHERE CompanySeq = 1) AS CurMax;
      `);
      const popProcSeq = Number(seqRes.recordset[0]['NextPoPProcSeq']);
      const curMax = Number(seqRes.recordset[0]['CurMax']);
      if (popProcSeq <= curMax) {
        throw new BadRequestException(
          `채번 카운터가 실데이터보다 뒤처져 있습니다 (채번 ${popProcSeq} <= MAX ${curMax}) — 관리자 확인 필요.`,
        );
      }

      const popRows = buildPopPlanRows(
        popProcSeq,
        prodPlanSeq,
        {
          itemClassSeq,
          modelSeq: Number(order['ModelSeq']),
          serialNo: (order['SerialNo'] as string) ?? null,
          templateSeq,
          srtDate: dto.srtDate,
          endDate: dto.endDate,
        },
        procs,
      );
      const popXml = buildDataBlock2Envelope(popRows);
      const popResult = await this.execWriteSp(
        tx,
        'evdm_SPDPOPProcPlanSave',
        popXml,
        userSeq,
      );
      const popResultRows = (popResult.recordset ?? []) as PopWriteResultRow[];
      if (hasErrorRows(popResultRows)) {
        throw new BadRequestException(
          this.firstErrorResult(popResultRows) ??
            'POP 계획 저장 단계에서 반려되었습니다.',
        );
      }

      // ⑤ 가상 실적 → 실테이블 이관 (실테이블 DML 유일 지점, 리뷰 불변식)
      const mapResult = await this.procRepo.executeMapWithin(tx, {
        virtOrderSeq: dto.virtOrderSeq,
        prodPlanSeq,
        popProcSeq,
        userSeq: userSeq,
      });

      await tx.commit();
      return {
        prodPlanNo,
        prodPlanSeq,
        popProcSeq,
        transferred: mapResult.transferred,
      };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }
}
