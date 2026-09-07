import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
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
  calcTotalWorkingMinutes,
  judgeProcMatch,
  ProcKey,
  mapBlockReason,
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
import {
  VirtIssueDto,
  VirtCancelDto,
  VirtWorkSaveDto,
  VirtWorkerSaveDto,
  VirtMapDto,
} from './dto/request/write.dto';

/**
 * 외주 업체 귀속 컨텍스트 — `saveWork` 의 선택 파라미터.
 *
 * 전 필드가 **서버 세션 또는 서버 관측값**이다. 요청 body 에서 오는 값은 하나도 없다.
 * 폭은 문자수 기준이며 DB 컬럼과 동일하다(20/·/100/60/45).
 */
export interface VendorContext {
  vendorKey: string;
  custSeq: number | null;
  vendorName: string;
  entryPath: string;
  entryIp: string | null;
}

/** 매핑 후보 무필터 기본 기간창(일). SP 전범위=6만행+(렌더 크래시 실측) */
const MAP_CANDIDATE_DEFAULT_WINDOW_DAYS = 90;
const MAP_CANDIDATE_CAP = 500;

/** 기종 코드의 `_TDAUMinor.MajorSeq`. POP 계획이 쓰는 ModelSeq 는 실측상 전건 이 값이다(150/150). */
const MODEL_MAJOR_SEQ = 2001;
/** 기종 검색 상한. 마스터가 4,879건이라 넓은 검색어에서 필요하다. */
const MODEL_SEARCH_CAP = 200;

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - MAP_CANDIDATE_DEFAULT_WINDOW_DAYS);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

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
    // 실컬럼: EVDM_TPDPOPTemplate(CompanySeq, ClassSeq, TemplateSeq, TemplateName…)
    // — 템플릿은 기종이 아닌 품목중분류(ClassSeq) 소속 (2026-07-22 .206 실측)
    const r = await req.query(`
      SELECT T.TemplateSeq, T.TemplateName, T.ClassSeq AS ItemClassSeq,
             ISNULL(M.MinorName, '') AS ItemClassName
      FROM EVDM_TPDPOPTemplate T
      LEFT JOIN _TDAUMinor M ON M.CompanySeq = T.CompanySeq AND M.MinorSeq = T.ClassSeq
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
    // 기종 목록: 템플릿 테이블에는 기종 컬럼이 없음(.206 실측 — ClassSeq만).
    //
    // ① POP 생산계획에 실사용된 기종 — 기존 원천. 검색어가 없으면 이것만 나온다.
    // ② 🆕 기종 마스터(`_TDAUMinor` MajorSeq=2001) — **검색어가 있을 때만** 합집합.
    //
    // 왜 ②를 더했나: 가상지시는 **계획이 없는 것을 위한 체계**인데 발행 화면의 기종 목록을
    //   「계획에 쓰인 기종」에서만 뽑으면 자기모순이다. 실제로 CP 붐제관 기종 22개는
    //   마스터에 있으나 계획 사용이 0건이라 드롭다운에 한 건도 뜨지 않았고, 그래서
    //   붐제관 가상지시를 **발행할 수 없었다**.
    //
    // 무회귀 실증 [측정: ERP-DB-MAIN / EVDM · 2026-09-07 08:45 · READ-ONLY]:
    //   검색어 없음 → 기존 150건 / 신규 150건, **집합·정렬 완전 동일**(양쪽 차집합 0).
    //   '붐제관' → 기존 0건 → 신규 22건.
    //   넓은 검색어('C'·'Z')는 TOP 200 에서 잘린다 — 마스터가 4,879건이라 상한이 필요하다.
    const keyword = q.keyword ?? '';
    const req = this.mssql.request();
    req.input('Keyword', sql.NVarChar(100), `%${keyword}%`);
    req.input('HasKeyword', sql.Int, keyword.length > 0 ? 1 : 0);
    const r = await req.query(`
      SELECT TOP ${MODEL_SEARCH_CAP} X.ModelSeq, X.ModelName FROM (
        SELECT P.ModelSeq AS ModelSeq, ISNULL(M.MinorName, '') AS ModelName
        FROM EVDM_TPDPOPDailyProdPlan P
        JOIN _TDAUMinor M ON M.CompanySeq = P.CompanySeq AND M.MinorSeq = P.ModelSeq
        WHERE P.CompanySeq = 1 AND P.ModelSeq IS NOT NULL AND M.MinorName LIKE @Keyword
        UNION
        SELECT M.MinorSeq, ISNULL(M.MinorName, '')
        FROM _TDAUMinor M
        WHERE @HasKeyword = 1 AND M.CompanySeq = 1 AND M.MajorSeq = ${MODEL_MAJOR_SEQ}
          AND M.MinorName LIKE @Keyword
      ) X ORDER BY X.ModelName
    `);
    return (r.recordset ?? []) as Row[];
  }

  async fetchMapCandidates(q: MapCandidatesQueryDto): Promise<{
    candidates: Row[];
    virtProcs: Row[];
    truncated: boolean;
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
      FactUnit: q.factUnit ?? 0,
      // SP 원문 실측(.206): 날짜 필터는 무조건 적용(SrtDate<=@EndDate — 빈값이면 0행),
      // 숫자 필터는 NULL이면 (@X=0 OR …)이 전부 false → 미지정은 0/전범위로 보내야 함.
      // 무필터 전범위는 6만행+ 반환(브라우저 렌더 크래시 실측) → 기본 기간창 = 최근 90일
      SrtDate: q.fromDate ?? defaultFromDate(),
      EndDate: q.toDate ?? '99991231',
      ProdPlanNo: q.prodPlanNo ?? '',
      ModelSeq: 0,
      ItemClassSeq: 0,
      TemplateSeq: 0,
    });
    const all = (spRes.recordset ?? []) as Row[];
    // 상한 500행 — 초과분은 절단하고 플래그로 고지 (silent cap 금지)
    const truncated = all.length > MAP_CANDIDATE_CAP;
    const candidates = truncated ? all.slice(0, MAP_CANDIDATE_CAP) : all;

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
    return { candidates, virtProcs, truncated };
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
      seqReq.input(
        'Prefix',
        sql.NVarChar(20),
        buildVirtOrderNo(dto.factUnit, yyyymmdd, 0).slice(0, -4) + '%',
      );
      const seqRes = await seqReq.query(`
        SELECT ISNULL(MAX(CAST(RIGHT(VirtOrderNo, 4) AS INT)), 0) + 1 AS NextSeq
        FROM EVDM_TPDPOPVirtWorkOrder WITH (UPDLOCK, HOLDLOCK)
        WHERE VirtOrderNo LIKE @Prefix
      `);
      const virtOrderNo = buildVirtOrderNo(
        dto.factUnit,
        yyyymmdd,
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
        pReq.input(
          'TemplatProcNo',
          sql.NVarChar(50),
          String(p['TemplatProcNo'] ?? ''),
        );
        pReq.input('ProcTypeSeq', sql.Int, Number(p['ProcTypeSeq'] ?? 0));
        pReq.input(
          'ProcTypeProcNo',
          sql.NVarChar(50),
          String(p['ProcTypeProcNo'] ?? ''),
        );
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

  private nowParts() {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const hm = `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
    return { ymd, hm };
  }

  /**
   * 실적 저장.
   *
   * `vendorCtx` 는 **외주 경로 전용 선택 파라미터**다(설계 §6.1 가산 확장 AE-1~AE-5).
   * 없으면 업체 컬럼이 전부 NULL 로 들어가고 **발행되는 SQL 문장의 개수·순서·종류가 불변**이다 —
   * 사내 화면(`/pop/virt-work-entry`)의 동작이 바뀌지 않는다는 뜻이며,
   * 그 불변을 `pop-virt-work-entry.savework-shape.spec.ts`(증명 E)가 기계로 지킨다.
   *
   * ⚠ 이 값은 **서버 세션·서버 관측값**에서만 온다. 요청 body 에서 오면 안 된다 —
   *   외주가 자기 업체를 주장할 수 있게 되어 귀속 기록이 위조 가능해진다(AE-5).
   */
  async saveWork(
    dto: VirtWorkSaveDto,
    vendorCtx?: VendorContext,
  ): Promise<{ virtWorkSeq?: number }> {
    const { ymd, hm } = this.nowParts();
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      if (dto.action === 'start') {
        const empSeqs = dto.empSeqs ?? [];
        if (empSeqs.length === 0)
          throw new BadRequestException('투입 작업자를 선택하세요.');
        if (dto.procTypeSeq == null || dto.procSeq == null) {
          throw new BadRequestException(
            '공정 정보(procTypeSeq/procSeq)가 필요합니다.',
          );
        }
        // ① 중복 시작 차단 — 다른 가상 작업에서 작업중인 작업자
        const dupReq = new sql.Request(tx);
        // empSeqs는 class-validator 통과한 숫자 배열 — 안전 인라인
        const dupRes = await dupReq.query(`
          SELECT DISTINCT K.EmpSeq FROM EVDM_TPDPOPVirtDailyWorker K
          JOIN EVDM_TPDPOPVirtDailyWork W
            ON W.CompanySeq = K.CompanySeq AND W.VirtWorkSeq = K.VirtWorkSeq
          WHERE K.CompanySeq = 1 AND W.WorkStatus = 2000278001
            AND K.EmpSeq IN (${empSeqs.map(Number).join(',')})
        `);
        if ((dupRes.recordset ?? []).length > 0) {
          const seqs = dupRes.recordset.map((r: Row) => r['EmpSeq']).join(', ');
          throw new BadRequestException(
            `이미 작업중인 작업자가 있습니다 (EmpSeq: ${seqs}).`,
          );
        }
        // ①-2 실화면 교차 이중투입 차단 — 읽기 전용 (불변식: 실테이블 DML은 executeMap 한정)
        const dupRealReq = new sql.Request(tx);
        const dupRealRes = await dupRealReq.query(`
          SELECT DISTINCT K.EmpSeq FROM EVDM_TPDPOPDailyWorker K
          JOIN EVDM_TPDPOPDailyWork W ON W.CompanySeq = K.CompanySeq AND W.WorkSeq = K.WorkSeq
          WHERE K.CompanySeq = 1 AND W.WorkStatus = 2000278001
            AND K.EmpSeq IN (${empSeqs.map(Number).join(',')})
        `);
        if ((dupRealRes.recordset ?? []).length > 0) {
          const seqs = dupRealRes.recordset
            .map((r: Row) => r['EmpSeq'])
            .join(', ');
          throw new BadRequestException(
            `실적등록 화면에서 이미 작업중인 작업자가 있습니다 (EmpSeq: ${seqs}).`,
          );
        }
        // 지시 헤더에서 FactUnit 취득 + OPEN 검증
        const ordReq = new sql.Request(tx);
        ordReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
        const ordRes = await ordReq.query(`
          SELECT FactUnit FROM EVDM_TPDPOPVirtWorkOrder
          WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq AND Status = 1
        `);
        if ((ordRes.recordset ?? []).length === 0) {
          throw new BadRequestException('유효한(OPEN) 가상지시가 아닙니다.');
        }
        // ② 공정키 검증 — 가상지시 전개행에 존재하는 (ProcTypeSeq, ProcSeq)만 허용 (고아 실적행 방지)
        const procChkReq = new sql.Request(tx);
        procChkReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
        procChkReq.input('ProcTypeSeq', sql.Int, dto.procTypeSeq);
        procChkReq.input('ProcSeq', sql.Int, dto.procSeq);
        const procChkRes = await procChkReq.query(`
          SELECT 1 FROM EVDM_TPDPOPVirtPlanProc
          WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
            AND ProcTypeSeq = @ProcTypeSeq AND ProcSeq = @ProcSeq
        `);
        if ((procChkRes.recordset ?? []).length === 0) {
          throw new BadRequestException('해당 가상지시에 없는 공정입니다.');
        }
        const wReq = new sql.Request(tx);
        wReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
        wReq.input(
          'FactUnit',
          sql.Int,
          Number(ordRes.recordset[0]['FactUnit']),
        );
        wReq.input('ProcTypeSeq', sql.Int, dto.procTypeSeq);
        wReq.input('ProcSeq', sql.Int, dto.procSeq);
        wReq.input('Ymd', sql.NVarChar(8), ymd);
        wReq.input('Hm', sql.NVarChar(6), hm);
        wReq.input('Cnt', sql.Int, empSeqs.length);
        wReq.input('UserSeq', sql.Int, dto.userSeq);
        const wRes = await wReq.query(`
          INSERT EVDM_TPDPOPVirtDailyWork
            (CompanySeq, VirtOrderSeq, FactUnit, ProcTypeSeq, ProcSeq,
             WorkingSTDate, WorkingSTTime, ToTWorkerCNT, WorkStatus, EndYN, LastUserSeq)
          OUTPUT INSERTED.VirtWorkSeq
          VALUES (1, @VirtOrderSeq, @FactUnit, @ProcTypeSeq, @ProcSeq,
                  @Ymd, @Hm, @Cnt, 2000278001, '0', @UserSeq)
        `);
        const virtWorkSeq = Number(wRes.recordset[0]['VirtWorkSeq']);
        let serl = 0;
        for (const empSeq of empSeqs) {
          serl += 1;
          const kReq = new sql.Request(tx);
          kReq.input('VirtWorkSeq', sql.Int, virtWorkSeq);
          kReq.input('WorkSerl', sql.Int, serl);
          kReq.input('EmpSeq', sql.Int, Number(empSeq));
          kReq.input('Ymd', sql.NChar(8), ymd);
          kReq.input('Hm', sql.NChar(4), hm);
          kReq.input('UserSeq', sql.Int, dto.userSeq);
          // 가산 확장(AE-3·AE-4) — 컬럼 목록에만 더한다. vendorCtx 가 없으면 전부 NULL 이고
          // 발행 문장의 개수·순서는 그대로다. 사내 입력분이 VendorKey IS NULL 로 남는 것이 정상이다.
          kReq.input('VendorKey', sql.NVarChar(20), vendorCtx?.vendorKey ?? null);
          kReq.input('CustSeq', sql.Int, vendorCtx?.custSeq ?? null);
          kReq.input('VendorName', sql.NVarChar(100), vendorCtx?.vendorName ?? null);
          kReq.input('EntryPath', sql.NVarChar(60), vendorCtx?.entryPath ?? null);
          kReq.input('EntryIp', sql.NVarChar(45), vendorCtx?.entryIp ?? null);
          await kReq.query(`
            INSERT EVDM_TPDPOPVirtDailyWorker
              (CompanySeq, VirtWorkSeq, WorkSerl, EmpSeq, EmpSerl, DeptSeq,
               WorkingDate, WorkingHourFr, WorkStatus, ActualQty, ProcErrorYN, LastUserSeq,
               VendorKey, CustSeq, VendorName, EntryPath, EntryIp)
            VALUES (1, @VirtWorkSeq, @WorkSerl, @EmpSeq, 1,
                    (SELECT TOP 1 DeptSeq FROM _fnAdmEmpOrdResidId(1, CONVERT(NVARCHAR, GETDATE(), 112))
                     WHERE EmpSeq = @EmpSeq),
                    @Ymd, @Hm, 2000278001, 0, '0', @UserSeq,
                    @VendorKey, @CustSeq, @VendorName, @EntryPath, @EntryIp)
          `);
        }
        await tx.commit();
        return { virtWorkSeq };
      }

      if (dto.virtWorkSeq == null)
        throw new BadRequestException('virtWorkSeq가 필요합니다.');
      if (dto.action === 'end' || dto.action === 'stop') {
        const status = dto.action === 'end' ? 2000278004 : 2000278002;
        const uReq = new sql.Request(tx);
        uReq.input('VirtWorkSeq', sql.Int, dto.virtWorkSeq);
        uReq.input('Status', sql.Int, status);
        uReq.input('StopType', sql.Int, dto.stopType ?? null);
        uReq.input('Ymd', sql.NVarChar(8), ymd);
        uReq.input('Hm', sql.NVarChar(6), hm);
        // 실데이터 관행(.206 실측): EndYN/ProcErrorYN/IsTrans는 'Y/N'이 아니라 '0'/'1'
        uReq.input('EndYN', sql.NChar(1), dto.action === 'end' ? '1' : '0');
        uReq.input('UserSeq', sql.Int, dto.userSeq);
        const uRes = await uReq.query(`
          UPDATE EVDM_TPDPOPVirtDailyWork
          SET WorkingENDDate = @Ymd, WorkingENDTime = @Hm, WorkStatus = @Status,
              EndYN = @EndYN, StopType = @StopType,
              LastUserSeq = @UserSeq, LastDateTime = GETDATE()
          WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq
            AND WorkStatus = 2000278001 AND TransferredWorkSeq IS NULL
        `);
        if ((uRes.rowsAffected[0] ?? 0) === 0) {
          throw new BadRequestException(
            '작업중 상태가 아니거나 이미 이관된 실적입니다.',
          );
        }
        // 작업자 종료시각·근무시간·수량 일괄 반영 (점심 차감은 SQL로 동일 규칙)
        const kReq = new sql.Request(tx);
        kReq.input('VirtWorkSeq', sql.Int, dto.virtWorkSeq);
        kReq.input('Hm', sql.NChar(4), hm);
        kReq.input('ActualQty', sql.Decimal(19, 5), dto.actualQty ?? null);
        kReq.input('UserSeq', sql.Int, dto.userSeq);
        await kReq.query(`
          UPDATE K
          SET WorkingHourTo = @Hm,
              TotalWorkingHour = CONVERT(NVARCHAR(10),
                -- 음수 근무분 클램프 (밤샘 미종료건이 익일 종료되는 경우 @Hm < WorkingHourFr → 음수 방지, SQL2008 세이프)
                CASE WHEN (DATEDIFF(MINUTE,
                       CONVERT(datetime, STUFF(K.WorkingHourFr, 3, 0, ':')),
                       CONVERT(datetime, STUFF(@Hm, 3, 0, ':')))
                     - CASE WHEN K.WorkingHourFr <= '1200' AND @Hm >= '1300' THEN 60
                            WHEN K.WorkingHourFr > '1200' AND K.WorkingHourFr < '1300' AND @Hm > '1200' AND @Hm <= '1300'
                              THEN DATEDIFF(MINUTE, STUFF(K.WorkingHourFr, 3, 0, ':'), STUFF(@Hm, 3, 0, ':'))
                            WHEN K.WorkingHourFr <= '1200' AND @Hm > '1200' THEN DATEDIFF(MINUTE, '12:00', STUFF(@Hm, 3, 0, ':'))
                            WHEN K.WorkingHourFr < '1300' AND K.WorkingHourFr > '1200' AND @Hm >= '1300' THEN DATEDIFF(MINUTE, STUFF(K.WorkingHourFr, 3, 0, ':'), '13:00')
                            ELSE 0 END) < 0 THEN 0
                     ELSE (DATEDIFF(MINUTE,
                       CONVERT(datetime, STUFF(K.WorkingHourFr, 3, 0, ':')),
                       CONVERT(datetime, STUFF(@Hm, 3, 0, ':')))
                     - CASE WHEN K.WorkingHourFr <= '1200' AND @Hm >= '1300' THEN 60
                            WHEN K.WorkingHourFr > '1200' AND K.WorkingHourFr < '1300' AND @Hm > '1200' AND @Hm <= '1300'
                              THEN DATEDIFF(MINUTE, STUFF(K.WorkingHourFr, 3, 0, ':'), STUFF(@Hm, 3, 0, ':'))
                            WHEN K.WorkingHourFr <= '1200' AND @Hm > '1200' THEN DATEDIFF(MINUTE, '12:00', STUFF(@Hm, 3, 0, ':'))
                            WHEN K.WorkingHourFr < '1300' AND K.WorkingHourFr > '1200' AND @Hm >= '1300' THEN DATEDIFF(MINUTE, STUFF(K.WorkingHourFr, 3, 0, ':'), '13:00')
                            ELSE 0 END) END),
              WorkStatus = (SELECT WorkStatus FROM EVDM_TPDPOPVirtDailyWork
                            WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq),
              ActualQty = ISNULL(@ActualQty, K.ActualQty),
              LastUserSeq = @UserSeq, LastDateTime = GETDATE()
          FROM EVDM_TPDPOPVirtDailyWorker K
          WHERE K.CompanySeq = 1 AND K.VirtWorkSeq = @VirtWorkSeq
        `);
        await tx.commit();
        return {};
      }

      // delete — 물리 삭제 (이관 전만)
      const dReq = new sql.Request(tx);
      dReq.input('VirtWorkSeq', sql.Int, dto.virtWorkSeq);
      const chk = await dReq.query(`
        SELECT TransferredWorkSeq FROM EVDM_TPDPOPVirtDailyWork
        WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq
      `);
      if ((chk.recordset ?? []).length === 0)
        throw new BadRequestException('실적이 없습니다.');
      if (chk.recordset[0]['TransferredWorkSeq'] != null) {
        throw new BadRequestException('이미 이관된 실적은 삭제할 수 없습니다.');
      }
      const d1 = new sql.Request(tx);
      d1.input('VirtWorkSeq', sql.Int, dto.virtWorkSeq);
      await d1.query(
        `DELETE EVDM_TPDPOPVirtDailyWorker WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq`,
      );
      const d2 = new sql.Request(tx);
      d2.input('VirtWorkSeq', sql.Int, dto.virtWorkSeq);
      await d2.query(
        `DELETE EVDM_TPDPOPVirtDailyWork WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq`,
      );
      await tx.commit();
      return {};
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }

  async saveWorker(dto: VirtWorkerSaveDto): Promise<void> {
    const req = this.mssql.request();
    req.input('VirtWorkSeq', sql.Int, dto.virtWorkSeq);
    req.input('WorkSerl', sql.Int, dto.workSerl);
    req.input('EmpSeq', sql.Int, dto.empSeq);
    req.input('EmpSerl', sql.Int, dto.empSerl);
    req.input('UserSeq', sql.Int, dto.userSeq);
    if (dto.action === 'qty') {
      req.input('ActualQty', sql.Decimal(19, 5), dto.actualQty ?? 0);
      const r = await req.query(`
        UPDATE EVDM_TPDPOPVirtDailyWorker
        SET ActualQty = @ActualQty, LastUserSeq = @UserSeq, LastDateTime = GETDATE()
        WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq AND WorkSerl = @WorkSerl
          AND EmpSeq = @EmpSeq AND EmpSerl = @EmpSerl
      `);
      if ((r.rowsAffected[0] ?? 0) === 0)
        throw new BadRequestException('대상 작업자가 없습니다.');
      return;
    }
    // time — 시간수정: TotalWorkingHour는 앱에서 규칙 함수로 재계산해 저장
    if (!dto.workingHourFr || !dto.workingHourTo) {
      throw new BadRequestException('시작/종료 시각(HHMM)이 필요합니다.');
    }
    const total = calcTotalWorkingMinutes(dto.workingHourFr, dto.workingHourTo);
    if (total <= 0)
      throw new BadRequestException('종료 시각은 시작 시각 이후여야 합니다.');
    req.input('Fr', sql.NChar(4), dto.workingHourFr);
    req.input('To', sql.NChar(4), dto.workingHourTo);
    req.input('Total', sql.NChar(10), String(total));
    const r = await req.query(`
      UPDATE EVDM_TPDPOPVirtDailyWorker
      SET WorkingHourFr = @Fr, WorkingHourTo = @To, TotalWorkingHour = @Total,
          LastUserSeq = @UserSeq, LastDateTime = GETDATE()
      WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq AND WorkSerl = @WorkSerl
        AND EmpSeq = @EmpSeq AND EmpSerl = @EmpSerl
    `);
    if ((r.rowsAffected[0] ?? 0) === 0)
      throw new BadRequestException('대상 작업자가 없습니다.');
  }

  /**
   * 매핑 이관 — 스펙 §4. 실테이블 쓰기는 이 메서드가 유일 (리뷰 불변식).
   * 전량 공정매칭 검증 → VirtDailyWork별 실 WorkSeq MAX+1 재채번 INSERT →
   * Worker INSERT → 가상행 마킹 → 헤더 MAPPED.
   *
   * 트랜잭션은 이 메서드가 소유하지 않는다 — 호출자(자체 /map 엔드포인트인 executeMap,
   * 또는 pop-virt-link 원클릭 체인의 linkExecute)가 시작한 tx 안에서 실행된다
   * (task 3: executeMapWithin 추출 — 동작 무변경, /map 경로 회귀 없음).
   */
  async executeMapWithin(
    tx: sql.Transaction,
    dto: VirtMapDto,
  ): Promise<{ transferred: number }> {
    // ① 헤더 잠금 + OPEN 검증
    const hReq = new sql.Request(tx);
    hReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
    const hRes = await hReq.query(`
        SELECT Status, FactUnit FROM EVDM_TPDPOPVirtWorkOrder WITH (UPDLOCK, HOLDLOCK)
        WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
      `);
    if ((hRes.recordset ?? []).length === 0)
      throw new BadRequestException('가상지시가 없습니다.');
    if (Number(hRes.recordset[0]['Status']) !== 1) {
      throw new BadRequestException('이미 매핑되었거나 취소된 지시입니다.');
    }
    // ①-b 사업부 잠금 — 사용자 결정 ⑦ (CP 는 섀도 원장이 정본, 실테이블 이관 금지).
    //     헤더를 읽은 직후·어떤 DML 보다 앞이 유일한 차단 지점이다(DTO 엔 FactUnit 이 없다).
    const blockReason = mapBlockReason(Number(hRes.recordset[0]['FactUnit']));
    if (blockReason) throw new ForbiddenException(blockReason);

    // ② 실계획 전개행 존재 + 공정 전량매칭 검증
    const pReq = new sql.Request(tx);
    pReq.input('PoPProcSeq', sql.Int, dto.popProcSeq);
    pReq.input('ProdPlanSeq', sql.Int, dto.prodPlanSeq);
    const pRes = await pReq.query(`
        SELECT ProcTypeSeq, ProcSeq FROM EVDM_TPDPOPDailyProdPlan
        WHERE CompanySeq = 1 AND PoPProcSeq = @PoPProcSeq AND ProdPlanSeq = @ProdPlanSeq
      `);
    const planProcs = (pRes.recordset ?? []) as ProcKey[];
    if (planProcs.length === 0) {
      throw new BadRequestException('대상 생산계획의 공정 전개행이 없습니다.');
    }
    const vReq = new sql.Request(tx);
    vReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
    const vRes = await vReq.query(`
        SELECT VirtWorkSeq, FactUnit, ProcTypeSeq, ProcSeq, WorkType, WorkOutName,
               WorkingSTDate, WorkingSTTime, WorkingENDDate, WorkingENDTime,
               ToTWorkTime, ToTWorkerCNT, WorkStatus, EndYN, StopType
        FROM EVDM_TPDPOPVirtDailyWork
        WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
          AND TransferredWorkSeq IS NULL
        ORDER BY VirtWorkSeq
      `);
    const virtWorks = (vRes.recordset ?? []) as Row[];
    if (virtWorks.length === 0) {
      throw new BadRequestException(
        '이관할 가상 실적이 없습니다 — 실적 등록 후 매핑하세요.',
      );
    }
    const match = judgeProcMatch(
      virtWorks.map((w) => ({
        ProcTypeSeq: Number(w['ProcTypeSeq']),
        ProcSeq: Number(w['ProcSeq']),
      })),
      planProcs,
    );
    if (!match.fullMatch) {
      const miss = match.missing
        .map((m) => `공정흐름${m.ProcTypeSeq}/공정${m.ProcSeq}`)
        .join(', ');
      throw new BadRequestException(
        `실계획에 없는 공정의 실적이 있습니다: ${miss}`,
      );
    }

    // ③ 실 WorkSeq 재채번 + 이관 (행별. FactUnit 필수 — NULL INSERT 사고 전례)
    let transferred = 0;
    for (const w of virtWorks) {
      // 기존 채번 채널 재사용(.206 실측): 라이브 Check SP·MultiStart SP와 동일한
      // _SCOMCreateSeq(_TCOMCreateSeqMax 카운터, 행 X락으로 전 라이터 직렬화).
      // 반환값 = 이전 MaxSeq → 할당 seq = 반환+1 (MultiStart의 SET WorkSeq=@NewWorkSeq+1 관행).
      // 카운터 드리프트(카운터<실MAX) 시 기존행 충돌 위험 → 방어 검증 후 실패 시 롤백.
      const seqReq = new sql.Request(tx);
      const seqRes = await seqReq.query(`
          DECLARE @Seq INT;
          EXEC @Seq = _SCOMCreateSeq 1, N'EVDM_TPDPOPDailyWork', 'WorkSeq', 1;
          SELECT @Seq + 1 AS NextWorkSeq,
                 (SELECT ISNULL(MAX(WorkSeq), 0) FROM EVDM_TPDPOPDailyWork WHERE CompanySeq = 1) AS CurMax;
        `);
      const workSeq = Number(seqRes.recordset[0]['NextWorkSeq']);
      const curMax = Number(seqRes.recordset[0]['CurMax']);
      if (workSeq <= curMax) {
        throw new BadRequestException(
          `채번 카운터가 실데이터보다 뒤처져 있습니다 (채번 ${workSeq} <= MAX ${curMax}) — 관리자 확인 필요.`,
        );
      }

      const iReq = new sql.Request(tx);
      iReq.input('WorkSeq', sql.Int, workSeq);
      iReq.input('FactUnit', sql.Int, Number(w['FactUnit']));
      iReq.input('ProdPlanSeq', sql.Int, dto.prodPlanSeq);
      iReq.input('PoPProcSeq', sql.Int, dto.popProcSeq);
      iReq.input('ProcTypeSeq', sql.Int, Number(w['ProcTypeSeq']));
      iReq.input('ProcSeq', sql.Int, Number(w['ProcSeq']));
      iReq.input('WorkType', sql.Int, (w['WorkType'] as number) ?? null);
      iReq.input(
        'WorkOutName',
        sql.NVarChar(100),
        (w['WorkOutName'] as string) ?? null,
      );
      iReq.input(
        'STDate',
        sql.NVarChar(8),
        (w['WorkingSTDate'] as string) ?? null,
      );
      iReq.input(
        'STTime',
        sql.NVarChar(6),
        (w['WorkingSTTime'] as string) ?? null,
      );
      iReq.input(
        'ENDDate',
        sql.NVarChar(8),
        (w['WorkingENDDate'] as string) ?? null,
      );
      iReq.input(
        'ENDTime',
        sql.NVarChar(6),
        (w['WorkingENDTime'] as string) ?? null,
      );
      iReq.input(
        'ToTWorkTime',
        sql.NVarChar(20),
        (w['ToTWorkTime'] as string) ?? null,
      );
      iReq.input(
        'ToTWorkerCNT',
        sql.Int,
        (w['ToTWorkerCNT'] as number) ?? null,
      );
      iReq.input('WorkStatus', sql.Int, (w['WorkStatus'] as number) ?? null);
      iReq.input('EndYN', sql.NChar(1), (w['EndYN'] as string) ?? null);
      iReq.input('StopType', sql.Int, (w['StopType'] as number) ?? null);
      iReq.input('UserSeq', sql.Int, dto.userSeq);
      await iReq.query(`
          INSERT EVDM_TPDPOPDailyWork
            (CompanySeq, WorkSeq, FactUnit, ProdPlanSeq, PoPProcSeq, ProcTypeSeq, ProcSeq,
             WorkType, WorkOutName, WorkingSTDate, WorkingSTTime, WorkingENDDate, WorkingENDTime,
             ToTWorkTime, ToTWorkerCNT, WorkStatus, EndYN, StopType, LastUserSeq, LastDateTime)
          VALUES (1, @WorkSeq, @FactUnit, @ProdPlanSeq, @PoPProcSeq, @ProcTypeSeq, @ProcSeq,
                  @WorkType, @WorkOutName, @STDate, @STTime, @ENDDate, @ENDTime,
                  @ToTWorkTime, @ToTWorkerCNT, @WorkStatus, @EndYN, @StopType, @UserSeq, GETDATE())
        `);

      const kReq = new sql.Request(tx);
      kReq.input('VirtWorkSeq', sql.Int, Number(w['VirtWorkSeq']));
      kReq.input('WorkSeq', sql.Int, workSeq);
      kReq.input('UserSeq', sql.Int, dto.userSeq);
      await kReq.query(`
          INSERT EVDM_TPDPOPDailyWorker
            (CompanySeq, WorkSeq, WorkSerl, EmpSeq, EmpSerl, DeptSeq, WorkingDate,
             WorkingHourFr, WorkingHourTo, TotalWorkingHour, WorkingIssue, WorkStatus,
             IsTrans, ActualQty, ProcErrorYN, Remark, PgmSeq, LastUserSeq, LastDateTime)
          SELECT CompanySeq, @WorkSeq, WorkSerl, EmpSeq, EmpSerl, DeptSeq, WorkingDate,
                 WorkingHourFr, WorkingHourTo, TotalWorkingHour, WorkingIssue, WorkStatus,
                 '0', ActualQty, ProcErrorYN, Remark, PgmSeq, @UserSeq, GETDATE()
          FROM EVDM_TPDPOPVirtDailyWorker
          WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq
        `);

      const mReq = new sql.Request(tx);
      mReq.input('VirtWorkSeq', sql.Int, Number(w['VirtWorkSeq']));
      mReq.input('WorkSeq', sql.Int, workSeq);
      await mReq.query(`
          UPDATE EVDM_TPDPOPVirtDailyWork SET TransferredWorkSeq = @WorkSeq
          WHERE CompanySeq = 1 AND VirtWorkSeq = @VirtWorkSeq
        `);
      transferred += 1;
    }

    // ④ 헤더 MAPPED
    const fReq = new sql.Request(tx);
    fReq.input('VirtOrderSeq', sql.Int, dto.virtOrderSeq);
    fReq.input('ProdPlanSeq', sql.Int, dto.prodPlanSeq);
    fReq.input('PoPProcSeq', sql.Int, dto.popProcSeq);
    fReq.input('UserSeq', sql.Int, dto.userSeq);
    await fReq.query(`
        UPDATE EVDM_TPDPOPVirtWorkOrder
        SET Status = 2, MappedProdPlanSeq = @ProdPlanSeq, MappedPoPProcSeq = @PoPProcSeq,
            MappedDateTime = GETDATE(), MappedUserSeq = @UserSeq,
            LastUserSeq = @UserSeq, LastDateTime = GETDATE()
        WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
      `);
    return { transferred };
  }

  /** /map 엔드포인트 — 자체 트랜잭션을 열고 executeMapWithin을 실행하는 얇은 래퍼 (동작 무변경). */
  async executeMap(dto: VirtMapDto): Promise<{ transferred: number }> {
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      const result = await this.executeMapWithin(tx, dto);
      await tx.commit();
      return result;
    } catch (e) {
      await tx.rollback();
      throw e;
    }
  }
}
