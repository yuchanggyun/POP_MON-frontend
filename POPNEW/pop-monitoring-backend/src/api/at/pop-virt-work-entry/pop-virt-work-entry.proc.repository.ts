import { BadRequestException, Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { buildPopEnvelope } from '../pop-work-entry/pop-work-entry.sp.util';
import {
  POP_VIRT_SP_WHITELIST,
  POP_VIRT_PGM_SEQ,
  PopVirtWhitelistedSp,
  assertVirtSpWhitelisted,
} from './pop-virt-work-entry.sp.util';
import {
  buildVirtOrderNo,
  judgeProcMatch,
  ProcKey,
} from './pop-virt-work-entry.rules.util';
import {
  PopVirtWorkEntryRepository,
  Row,
} from './pop-virt-work-entry.repository';
import {
  VirtOrdersQueryDto,
  VirtProcsQueryDto,
  VirtWorkersQueryDto,
  TemplatesQueryDto,
  TemplateProcsQueryDto,
  ModelsQueryDto,
  MapCandidatesQueryDto,
} from './dto/request/query.dto';
import { VirtIssueDto, VirtCancelDto } from './dto/request/write.dto';

@Injectable()
export class PopVirtWorkEntryProcRepository extends PopVirtWorkEntryRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(PopVirtWorkEntryProcRepository.name);
  }

  private async execSp(
    spName: PopVirtWhitelistedSp,
    fields: Record<string, unknown>,
    userSeq = 0,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertVirtSpWhitelisted(spName);
    const request = this.mssql.request();
    request.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      buildPopEnvelope(fields),
    );
    request.input('xmlFlags', sql.Int, 2);
    request.input(
      'ServiceSeq',
      sql.Int,
      POP_VIRT_SP_WHITELIST[spName].serviceSeq,
    );
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, userSeq);
    request.input('PgmSeq', sql.Int, POP_VIRT_PGM_SEQ);
    return request.execute(spName);
  }

  async fetchVirtOrders(q: VirtOrdersQueryDto): Promise<Row[]> {
    const req = this.mssql.request();
    req.input('FactUnit', sql.Int, q.factUnit);
    req.input('Status', sql.Int, q.status ?? 1);
    req.input('FromDate', sql.NChar(8), q.fromDate ?? '19000101');
    req.input('ToDate', sql.NChar(8), q.toDate ?? '99991231');
    const r = await req.query(`
      SELECT O.VirtOrderSeq, O.VirtOrderNo, O.FactUnit, O.ModelSeq,
             ISNULL(M.MinorName, '') AS ModelName,
             O.SerialNo, O.TemplateSeq, O.PlannedQty, O.SrtDate, O.EndDate,
             O.Status, O.Remark, O.MappedProdPlanSeq, O.MappedDateTime,
             (SELECT COUNT(*) FROM EVDM_TPDPOPVirtDailyWork W
               WHERE W.CompanySeq=O.CompanySeq AND W.VirtOrderSeq=O.VirtOrderSeq) AS WorkCnt,
             (SELECT MAX(W.WorkingSTDate) FROM EVDM_TPDPOPVirtDailyWork W
               WHERE W.CompanySeq=O.CompanySeq AND W.VirtOrderSeq=O.VirtOrderSeq) AS LastWorkDate
      FROM EVDM_TPDPOPVirtWorkOrder O
      LEFT JOIN _TDAUMinor M
        ON M.CompanySeq = O.CompanySeq AND M.MinorSeq = O.ModelSeq
      WHERE O.CompanySeq = 1 AND O.FactUnit = @FactUnit AND O.Status = @Status
        AND ISNULL(O.SrtDate, '19000101') <= @ToDate
        AND ISNULL(O.EndDate, '99991231') >= @FromDate
      ORDER BY O.VirtOrderNo DESC
    `);
    return (r.recordset ?? []) as Row[];
  }

  async fetchVirtProcs(q: VirtProcsQueryDto): Promise<Row[]> {
    const req = this.mssql.request();
    req.input('VirtOrderSeq', sql.Int, q.virtOrderSeq);
    const r = await req.query(`
      SELECT P.VirtProcSerl, P.TemplatProcNo, P.ProcTypeSeq, P.ProcTypeProcNo,
             P.ProcSeq, ISNULL(BP.ProcName, '') AS ProcName, P.ProcLocSeq,
             W.VirtWorkSeq, W.WorkStatus, W.WorkingSTDate, W.WorkingSTTime,
             W.WorkingENDDate, W.WorkingENDTime, W.EndYN, W.ToTWorkerCNT,
             (SELECT ISNULL(MIN(K.ActualQty), 0) FROM EVDM_TPDPOPVirtDailyWorker K
               WHERE K.CompanySeq = 1 AND K.VirtWorkSeq = W.VirtWorkSeq) AS ActualQty
      FROM EVDM_TPDPOPVirtPlanProc P
      LEFT JOIN EVDM_TPDPOPBaseProcess BP
        ON BP.CompanySeq = P.CompanySeq AND BP.ProcSeq = P.ProcSeq
      -- 최신 작업행 1건만 (재시작 시 다중행 팬아웃 방지)
      OUTER APPLY (
        SELECT TOP 1 W0.VirtWorkSeq, W0.WorkStatus, W0.WorkingSTDate, W0.WorkingSTTime,
               W0.WorkingENDDate, W0.WorkingENDTime, W0.EndYN, W0.ToTWorkerCNT
        FROM EVDM_TPDPOPVirtDailyWork W0
        WHERE W0.CompanySeq = P.CompanySeq AND W0.VirtOrderSeq = P.VirtOrderSeq
          AND W0.ProcTypeSeq = P.ProcTypeSeq AND W0.ProcSeq = P.ProcSeq
        ORDER BY W0.VirtWorkSeq DESC
      ) W
      WHERE P.CompanySeq = 1 AND P.VirtOrderSeq = @VirtOrderSeq
      ORDER BY P.VirtProcSerl
    `);
    return (r.recordset ?? []) as Row[];
  }

  async fetchVirtWorkers(q: VirtWorkersQueryDto): Promise<Row[]> {
    const req = this.mssql.request();
    req.input('VirtWorkSeq', sql.Int, q.virtWorkSeq);
    const r = await req.query(`
      SELECT K.WorkSerl, K.EmpSeq, K.EmpSerl, ISNULL(E.EmpName, '') AS EmpName,
             K.DeptSeq, K.WorkingDate, K.WorkingHourFr, K.WorkingHourTo,
             K.TotalWorkingHour, K.WorkStatus, K.ActualQty, K.ProcErrorYN
      FROM EVDM_TPDPOPVirtDailyWorker K
      LEFT JOIN _TDAEmp E ON E.CompanySeq = K.CompanySeq AND E.EmpSeq = K.EmpSeq
      WHERE K.CompanySeq = 1 AND K.VirtWorkSeq = @VirtWorkSeq
      ORDER BY K.WorkSerl
    `);
    return (r.recordset ?? []) as Row[];
  }

  async fetchTemplates(q: TemplatesQueryDto): Promise<Row[]> {
    const req = this.mssql.request();
    req.input('Keyword', sql.NVarChar(100), `%${q.keyword ?? ''}%`);
    const r = await req.query(`
      SELECT T.TemplateSeq, T.TemplateName, T.ItemClassSeq, T.ModelSeq,
             ISNULL(M.MinorName, '') AS ModelName
      FROM EVDM_TPDPOPTemplate T
      LEFT JOIN _TDAUMinor M ON M.CompanySeq = T.CompanySeq AND M.MinorSeq = T.ModelSeq
      WHERE T.CompanySeq = 1 AND T.TemplateName LIKE @Keyword
      ORDER BY T.TemplateName
    `);
    return (r.recordset ?? []) as Row[];
  }

  async fetchTemplateProcs(q: TemplateProcsQueryDto): Promise<Row[]> {
    const result = await this.execSp('evdm_SPDPOPProcTemplatView', {
      TemplateSeq: q.templateSeq,
    });
    // 그룹헤더(ProcTypeSeq=0) 제외 — 화면6 스펙 §4.1 사일런트 드롭 선제 반영
    return ((result.recordset ?? []) as Row[]).filter(
      (row) => Number(row['ProcTypeSeq'] ?? 0) > 0,
    );
  }

  async fetchModels(q: ModelsQueryDto): Promise<Row[]> {
    // 기종 목록: POP 템플릿이 존재하는 기종만 (발행 가능 대상으로 한정)
    const req = this.mssql.request();
    req.input('Keyword', sql.NVarChar(100), `%${q.keyword ?? ''}%`);
    const r = await req.query(`
      SELECT DISTINCT T.ModelSeq, ISNULL(M.MinorName, '') AS ModelName
      FROM EVDM_TPDPOPTemplate T
      JOIN _TDAUMinor M ON M.CompanySeq = T.CompanySeq AND M.MinorSeq = T.ModelSeq
      WHERE T.CompanySeq = 1 AND M.MinorName LIKE @Keyword
      ORDER BY ModelName
    `);
    return (r.recordset ?? []) as Row[];
  }

  async fetchMapCandidates(q: MapCandidatesQueryDto): Promise<{
    candidates: Row[];
    virtProcs: Row[];
  }> {
    // 1) 가상 실적이 달린 공정 키
    const vreq = this.mssql.request();
    vreq.input('VirtOrderSeq', sql.Int, q.virtOrderSeq);
    const vres = await vreq.query(`
      SELECT DISTINCT W.ProcTypeSeq, W.ProcSeq
      FROM EVDM_TPDPOPVirtDailyWork W
      WHERE W.CompanySeq = 1 AND W.VirtOrderSeq = @VirtOrderSeq
        AND W.TransferredWorkSeq IS NULL
    `);
    const virtProcs = (vres.recordset ?? []) as (Row & ProcKey)[];

    // 2) 실계획 후보 (기존 SP 재사용 — DML 0건)
    const spRes = await this.execSp('evdm_SPDPOPProcPlanQuery', {
      FactUnit: q.factUnit ?? '',
      SrtDate: q.fromDate ?? '',
      EndDate: q.toDate ?? '',
      ProdPlanNo: q.prodPlanNo ?? '',
      ModelSeq: '',
      ItemClassSeq: '',
      TemplateSeq: '',
    });
    const candidates = (spRes.recordset ?? []) as Row[];

    // 3) 후보별 공정 전량매칭 판정 (실계획 전개행 일괄 조회 후 판정)
    const seqs = candidates
      .map((c) => Number(c['PoPProcSeq'] ?? 0))
      .filter((n) => n > 0);
    if (seqs.length > 0 && virtProcs.length > 0) {
      const preq = this.mssql.request();
      // PoPProcSeq 목록은 서버 산출 숫자만 — 안전 인라인
      const pres = await preq.query(`
        SELECT PoPProcSeq, ProcTypeSeq, ProcSeq
        FROM EVDM_TPDPOPDailyProdPlan
        WHERE CompanySeq = 1 AND PoPProcSeq IN (${seqs.join(',')})
      `);
      const byPlan = new Map<number, ProcKey[]>();
      for (const row of (pres.recordset ?? []) as (Row &
        ProcKey & { PoPProcSeq: number })[]) {
        const list = byPlan.get(row.PoPProcSeq) ?? [];
        list.push({ ProcTypeSeq: row.ProcTypeSeq, ProcSeq: row.ProcSeq });
        byPlan.set(row.PoPProcSeq, list);
      }
      for (const c of candidates) {
        const match = judgeProcMatch(
          virtProcs,
          byPlan.get(Number(c['PoPProcSeq'] ?? 0)) ?? [],
        );
        c['FullMatch'] = match.fullMatch ? 1 : 0;
        c['MissingProcs'] = match.missing;
      }
    } else {
      for (const c of candidates) {
        c['FullMatch'] = virtProcs.length === 0 ? 1 : 0;
        c['MissingProcs'] = virtProcs;
      }
    }
    return { candidates, virtProcs };
  }

  /** 발행 — VAT 채번 + 헤더 INSERT + 템플릿 전개행 INSERT (단일 트랜잭션) */
  async issueOrder(
    dto: VirtIssueDto,
    procs: Row[], // fetchTemplateProcs 결과 (트랜잭션 밖 선조회 — SP exec는 tx 미포함)
  ): Promise<{ virtOrderSeq: number; virtOrderNo: string }> {
    const today = new Date();
    const yyyymmdd = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('');
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      // 당일 순번 채번 (UPDLOCK+HOLDLOCK로 동시 발행 직렬화)
      const seqReq = new sql.Request(tx);
      seqReq.input('Prefix', sql.NVarChar(20), buildVirtOrderNo(dto.factUnit, yyyymmdd, 0).slice(0, -4) + '%');
      const seqRes = await seqReq.query(`
        SELECT ISNULL(MAX(CAST(RIGHT(VirtOrderNo, 4) AS INT)), 0) + 1 AS NextSeq
        FROM EVDM_TPDPOPVirtWorkOrder WITH (UPDLOCK, HOLDLOCK)
        WHERE VirtOrderNo LIKE @Prefix
      `);
      const virtOrderNo = buildVirtOrderNo(
        dto.factUnit, yyyymmdd,
        Number(seqRes.recordset[0]['NextSeq']),
      );

      const insReq = new sql.Request(tx);
      insReq.input('VirtOrderNo', sql.NVarChar(20), virtOrderNo);
      insReq.input('FactUnit', sql.Int, dto.factUnit);
      insReq.input('ModelSeq', sql.Int, dto.modelSeq);
      insReq.input('SerialNo', sql.NVarChar(50), dto.serialNo ?? null);
      insReq.input('ItemSeq', sql.Int, dto.itemSeq ?? null);
      insReq.input('TemplateSeq', sql.Int, dto.templateSeq);
      insReq.input('PlannedQty', sql.Decimal(19, 5), dto.plannedQty ?? null);
      insReq.input('SrtDate', sql.NChar(8), dto.srtDate ?? null);
      insReq.input('EndDate', sql.NChar(8), dto.endDate ?? null);
      insReq.input('Remark', sql.NVarChar(200), dto.remark ?? null);
      insReq.input('UserSeq', sql.Int, dto.userSeq);
      const insRes = await insReq.query(`
        INSERT EVDM_TPDPOPVirtWorkOrder
          (CompanySeq, VirtOrderNo, FactUnit, ModelSeq, SerialNo, ItemSeq,
           TemplateSeq, PlannedQty, SrtDate, EndDate, Status, Remark, LastUserSeq)
        OUTPUT INSERTED.VirtOrderSeq
        VALUES (1, @VirtOrderNo, @FactUnit, @ModelSeq, @SerialNo, @ItemSeq,
                @TemplateSeq, @PlannedQty, @SrtDate, @EndDate, 1, @Remark, @UserSeq)
      `);
      const virtOrderSeq = Number(insRes.recordset[0]['VirtOrderSeq']);

      let serl = 0;
      for (const p of procs) {
        serl += 1;
        const pReq = new sql.Request(tx);
        pReq.input('VirtOrderSeq', sql.Int, virtOrderSeq);
        pReq.input('VirtProcSerl', sql.Int, serl);
        pReq.input('TemplateSeq', sql.Int, dto.templateSeq);
        pReq.input('TemplatProcNo', sql.NVarChar(50), String(p['TemplatProcNo'] ?? ''));
        pReq.input('ProcTypeSeq', sql.Int, Number(p['ProcTypeSeq'] ?? 0));
        pReq.input('ProcTypeProcNo', sql.NVarChar(50), String(p['ProcTypeProcNo'] ?? ''));
        pReq.input('ProcSeq', sql.Int, Number(p['ProcSeq'] ?? 0));
        pReq.input('ProcLocSeq', sql.Int, Number(p['ProcLocSeq'] ?? 0));
        pReq.input('UserSeq', sql.Int, dto.userSeq);
        await pReq.query(`
          INSERT EVDM_TPDPOPVirtPlanProc
            (CompanySeq, VirtOrderSeq, VirtProcSerl, TemplateSeq, TemplatProcNo,
             ProcTypeSeq, ProcTypeProcNo, ProcSeq, ProcLocSeq, LastUserSeq)
          VALUES (1, @VirtOrderSeq, @VirtProcSerl, @TemplateSeq, @TemplatProcNo,
                  @ProcTypeSeq, @ProcTypeProcNo, @ProcSeq, @ProcLocSeq, @UserSeq)
        `);
      }
      await tx.commit();
      return { virtOrderSeq, virtOrderNo };
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }

  /** 취소 — 실적 0건일 때만 Status=3 */
  async cancelOrder(dto: VirtCancelDto): Promise<void> {
    const req = this.mssql.request();
    req.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
    req.input('UserSeq', sql.Int, dto.userSeq);
    const r = await req.query(`
      UPDATE O SET Status = 3, LastUserSeq = @UserSeq, LastDateTime = GETDATE()
      FROM EVDM_TPDPOPVirtWorkOrder O
      WHERE O.CompanySeq = 1 AND O.VirtOrderSeq = @VirtOrderSeq AND O.Status = 1
        AND NOT EXISTS (SELECT 1 FROM EVDM_TPDPOPVirtDailyWork W
                        WHERE W.CompanySeq = 1 AND W.VirtOrderSeq = O.VirtOrderSeq)
    `);
    if ((r.rowsAffected[0] ?? 0) === 0) {
      throw new BadRequestException(
        '취소할 수 없습니다 — 실적이 존재하거나 이미 매핑/취소된 지시입니다.',
      );
    }
  }
}
