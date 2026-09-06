import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  POP_WORK_ENTRY_SP_WHITELIST,
  POP_WORK_ENTRY_PGM_SEQ,
  POP_WORK_ENTRY_DEFAULT_FACT_UNIT,
  POP_PRODUCTION_DEPTS,
  resolvePopLine,
  PopWorkEntryWhitelistedSp,
  assertPopSpWhitelisted,
  buildPopEnvelope,
} from './pop-work-entry.sp.util';
import {
  POP_WRITE_CHAINS,
  POP_WRITE_SP_WHITELIST,
  POP_WRITE_SERVICE_SEQ,
  PopWriteChainKey,
  PopWriteResultRow,
  buildWriteEnvelope,
  recordsToRows,
  hasErrorRows,
} from './pop-work-entry.write.util';
import { PopWorkEntryRepository } from './pop-work-entry.repository';
import {
  PopWorkEntryZoneRow,
  PopWorkEntryWorkerPairRow,
  PopWorkEntryPlanRow,
  PopWorkEntryProcRow,
  PopWorkEntryProcWorkerRow,
  PopPbomRow,
  PopProcTypeStatusResult,
  PopProcFlowLookupsResult,
} from './dto/internal';
import {
  PopZonesQueryDto,
  PopWorkersQueryDto,
  PopPlansQueryDto,
  PopProcsQueryDto,
  PopProcWorkersQueryDto,
  PopPbomQueryDto,
  PopProcTypeStatusQueryDto,
  PopProcFlowLookupsQueryDto,
} from './dto/request';
import { toLookupItem, PopLookupDbRow } from './pop-proc-flow.util';
import {
  PopProcFlowEntriesQueryDto,
  PopProcFlowPlansQueryDto,
} from './dto/request/proc-flow-manage.dto';

const SP_WHITELIST = POP_WORK_ENTRY_SP_WHITELIST;
const PGM_SEQ = POP_WORK_ENTRY_PGM_SEQ;
const DEFAULT_FACT_UNIT = POP_WORK_ENTRY_DEFAULT_FACT_UNIT;
type WhitelistedSp = PopWorkEntryWhitelistedSp;

@Injectable()
export class PopWorkEntryProcRepository extends PopWorkEntryRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(PopWorkEntryProcRepository.name);
  }

  private async execSp(
    spName: WhitelistedSp,
    fields: Record<string, unknown>,
    userSeq = 0,
  ): Promise<sql.IProcedureResult<unknown>> {
    assertPopSpWhitelisted(spName);
    const xml = buildPopEnvelope(fields);
    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, SP_WHITELIST[spName].serviceSeq);
    request.input('WorkingTag', sql.NVarChar(10), 'Q');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, userSeq);
    request.input('PgmSeq', sql.Int, PGM_SEQ);

    const startedAt = Date.now();
    const result = await request.execute(spName);
    this.logger.debug(
      {
        event: 'pop-work-entry.sp',
        sp: spName,
        elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length),
      },
      'SP executed',
    );
    return result;
  }

  /** POP 작업구역이 구성된 생산사업장 목록 (콤보 소스) */
  async fetchFactUnits(): Promise<{ FactUnit: number; FactUnitName: string }[]> {
    const result = await this.mssql.request().query(`
      SELECT E.FactUnit, E.FactUnitName
      FROM _TDAUMinor A
      JOIN _TDAUMinorValue B ON A.CompanySeq=B.CompanySeq AND A.MajorSeq=B.MajorSeq AND A.MinorSeq=B.MinorSeq AND B.Serl=1000001
      JOIN _TDAUMinorValue D ON A.CompanySeq=D.CompanySeq AND A.MajorSeq=D.MajorSeq AND A.MinorSeq=D.MinorSeq AND D.Serl=1000003
      JOIN _TDAFactUnit E ON B.CompanySeq=E.CompanySeq AND B.ValueSeq=E.FactUnit
      JOIN EVDM_TPDPOPLocation G ON D.CompanySeq=G.CompanySeq AND D.ValueSeq=G.ProcLocSeq
      WHERE A.CompanySeq=1 AND A.MajorSeq=2000301
      GROUP BY E.FactUnit, E.FactUnitName
      ORDER BY E.FactUnit
    `);
    return (result.recordset ?? []) as { FactUnit: number; FactUnitName: string }[];
  }

  async fetchZones(query: PopZonesQueryDto): Promise<PopWorkEntryZoneRow[]> {
    const line = resolvePopLine(query.line);
    const factUnit = line ? line.factUnit : (query.factUnit ?? DEFAULT_FACT_UNIT);
    let rows: PopWorkEntryZoneRow[];
    if (line?.zoneSource === 'location') {
      rows = await this.fetchZonesFromLocation(factUnit);
    } else {
      const result = await this.execSp('evdm_SPDPOPDailyWorkProcLocAllQuery', {
        FactUnit: factUnit,
        ShopCode: query.shopCode ?? 0,
      });
      rows = (result.recordset ?? []) as PopWorkEntryZoneRow[];
    }
    // 결함1 — 라인 프로파일의 zoneInclude/zoneExclude로 구역을 재분배한다
    // (cp-fab=제관만, cp-assy=제관 제외). 상세 근거는 sp.util.ts POP_LINE_PROFILES 주석 참고.
    if (line?.zoneInclude) {
      rows = rows.filter((r) => line.zoneInclude!.test(r.ProcLocName));
    }
    if (line?.zoneExclude) {
      rows = rows.filter((r) => !line.zoneExclude!.test(r.ProcLocName));
    }
    return rows;
  }

  /**
   * 구역 — 위치 테이블 직접 조회 (단말 매핑 2000301 미등록 라인, 현재 RD).
   * 행 모양은 SP 결과와 동일하게 맞춘다(ShopCode=0, Shop='').
   * Location.BizUnit ≠ FactUnit 이므로 _TDAFactUnit.BizUnit 으로 잇는다.
   */
  private async fetchZonesFromLocation(
    factUnit: number,
  ): Promise<PopWorkEntryZoneRow[]> {
    const request = this.mssql.request();
    request.input('factUnit', sql.Int, factUnit);
    const result = await request.query(`
      SELECT F.FactUnit, F.FactUnitName,
             0 AS ShopCode, N'' AS Shop,
             L.ProcLocSeq, L.ProcLocName
      FROM EVDM_TPDPOPLocation L
      JOIN _TDAFactUnit F ON F.CompanySeq = L.CompanySeq AND F.BizUnit = L.BizUnit
      WHERE L.CompanySeq = 1 AND F.FactUnit = @factUnit
      ORDER BY L.ProcLocSeq
    `);
    return (result.recordset ?? []) as PopWorkEntryZoneRow[];
  }

  /**
   * 작업자 목록 — 선택 사업부의 생산부서 인원만 (POP_PRODUCTION_DEPTS).
   * 원화면 Init SP(로그인 부서 기준)와 달리 사업부 기준 직접 조회로 대체 (2026-07-07 요청).
   * 재직자(_fnAdmEmpOrdResidId) + 파견(EVDM_TPDPOPDailyDispWorker) 합집합, 파라미터화 조회.
   */
  async fetchWorkers(
    query: PopWorkersQueryDto,
  ): Promise<{ DeptSeq: number; EmpSeq: number; EmpName: string }[]> {
    const line = resolvePopLine(query.line);
    const factUnit = query.factUnit ?? DEFAULT_FACT_UNIT;
    const depts = line ? line.depts : (POP_PRODUCTION_DEPTS[factUnit] ?? []);
    if (depts.length === 0) return [];
    // depts는 서버측 상수(숫자)만 — SQL 인라인 안전
    const deptList = depts.join(', ');
    const request = this.mssql.request();
    const result = await request.query(`
      SELECT DISTINCT A.DeptSeq, A.EmpSeq, A.EmpName
      FROM (
        SELECT DeptSeq, EmpSeq,
               EmpName + '(' + SUBSTRING(RTRIM(LTRIM(ISNULL(EmpID, '00'))), 1, 2) + ')' AS EmpName
        FROM _fnAdmEmpOrdResidId(1, CONVERT(NVARCHAR, GETDATE(), 112))
        WHERE RetireDate = '99991231' AND DeptSeq IN (${deptList})
        UNION
        SELECT W.DispDeptSeq, E.EmpSeq,
               E.EmpName + '(' + SUBSTRING(RTRIM(LTRIM(ISNULL(E.EmpID, '00'))), 1, 2) + ')' AS EmpName
        FROM EVDM_TPDPOPDailyDispWorker W
        JOIN _TDAEmp E ON E.CompanySeq = W.CompanySeq AND E.EmpSeq = W.EmpSeq
        WHERE W.CompanySeq = 1 AND W.DispDeptSeq IN (${deptList})
          AND W.StartDate <= CONVERT(NVARCHAR, GETDATE(), 112)
          AND W.EndDate   >= CONVERT(NVARCHAR, GETDATE(), 112)
      ) AS A
      ORDER BY A.EmpName, A.EmpSeq
    `);
    return (result.recordset ?? []) as {
      DeptSeq: number;
      EmpSeq: number;
      EmpName: string;
    }[];
  }

  async fetchPlans(query: PopPlansQueryDto): Promise<PopWorkEntryPlanRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkModelSerialQuery', {
      FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
      ProcLocSeq: query.procLocSeq,
      ModelSeq: query.modelSeq ?? 0,
      ItemSeq: 0,
      ProdPlanNo: query.prodPlanNo ?? '',
      StartDate: query.startDate,
      EndDate: query.endDate,
    });
    const rows = (result.recordset ?? []) as PopWorkEntryPlanRow[];

    // 결함2 — 라인·통합 공통 적용(2026-09-06 사용자 지시). 처음엔 라인 전용 페이지에만
    // 붙였으나, 통합 페이지(/pop/work-entry)와 발주 페이지(/pop/order-entry)도 SP의
    // '중단'→'공정이상' 승격을 그대로 노출하고 있어 같은 재판정이 필요하다고 확정됐다.
    // line 지정 여부와 무관하게 항상 실제 공정이상 여부를 집계해 덧붙인다.
    // procLocSeq는 이미 필수 파라미터라 그대로 넘긴다 — 쿼리 1회가 늘 뿐 N+1은 없다.
    if (rows.length > 0) {
      const realErrorSeqs = await this.fetchProcErrorFlags(
        rows.map((r) => r.ProdPlanSeq),
        query.procLocSeq,
      );
      return rows.map((r) => ({
        ...r,
        HasProcError: realErrorSeqs.has(r.ProdPlanSeq) ? 1 : 0,
      }));
    }
    return rows;
  }

  /**
   * 계획별 "진짜" 공정이상 존재 여부 (결함2 실측 — .206 SP 본문, 2026-09-06 READ-ONLY).
   * evdm_SPDPOPDailyWorkModelSerialQuery의 종합 상태 계산이 아래처럼 '중단'을
   * '공정이상'으로 승격한다(SP 본문 169~170행):
   *   WHEN SUM(CASE WHEN ProcStatus IN ('공정이상','중단') THEN 1 ELSE 0 END) > 0 THEN '공정이상'
   * 최근 1년 실측(FE=FactUnit 3): 진짜 공정이상(ProcErrorYN=1) 1건 vs 중단 7,071건 / 전체 8,881건
   * (표본 EVDM_TPDPOPDailyProdPlan 'FE202601010023' 등). 운영 SP는 고치지 않고 이 보조쿼리로
   * 사실(EVDM_TPDPOPDailyWork ⋈ EVDM_TPDPOPDailyWorker의 ProcErrorYN='1')을 구해 웹에서
   * 재판정한다(_lib/planStatus.ts resolvePlanStatus — _line/lineTheme.ts가 재노출해서 쓴다).
   * 계획 N개를 IN(...) 한 번으로 묶어 N+1을 피한다 — 파라미터는 전부 sql.Int로 바인딩
   * (파라미터화 쿼리). 라인 전용 페이지뿐 아니라 통합·발주 페이지의 fetchPlans에서도
   * 항상 호출된다(2026-09-06 사용자 지시로 적용 범위 확대).
   *
   * ★ 범위는 SP 와 정확히 같아야 한다(2026-09-06 교정). SP 의 #ProcStatus 는
   *     FROM #EVDM_TPDPOPDailyProdPlan A
   *     OUTER APPLY (SELECT TOP 1 WorkSeq FROM EVDM_TPDPOPDailyWork
   *                  WHERE ProdPlanSeq=A.ProdPlanSeq AND ProcTypeSeq=A.ProcTypeSeq AND ProcSeq=A.ProcSeq
   *                  ORDER BY WorkSeq) W
   *     WHERE A.ProcLocSeq = @ProcLocSeq
   *   즉 (1) 선택 구역의 공정만 보고 (2) 공정마다 첫 WorkSeq 하나만 본다.
   *   구역 조건을 빼면 다른 구역에서 난 이상이 이 구역 계획에 묻어난다 —
   *   실측: FE 진짜 공정이상 1건(ProdPlanSeq 551163)은 구역 28(FE_사다리 사다리제관)에서 났는데
   *   그 계획이 28개 구역에 걸쳐 있어 구역 2(FE_아웃트리거)에서도 공정이상으로 표시됐다.
   */
  private async fetchProcErrorFlags(
    prodPlanSeqs: number[],
    procLocSeq: number,
  ): Promise<Set<number>> {
    const unique = [...new Set(prodPlanSeqs)];
    if (unique.length === 0) return new Set();
    const request = this.mssql.request();
    const placeholders = unique.map((seq, i) => {
      request.input(`p${i}`, sql.Int, seq);
      return `@p${i}`;
    });
    request.input('procLocSeq', sql.Int, procLocSeq);
    const result = await request.query(`
      SELECT DISTINCT P.ProdPlanSeq
      FROM EVDM_TPDPOPDailyProdPlan P
      CROSS APPLY (
        SELECT TOP 1 WorkSeq
        FROM EVDM_TPDPOPDailyWork
        WHERE CompanySeq = P.CompanySeq
          AND ProdPlanSeq = P.ProdPlanSeq
          AND ProcTypeSeq = P.ProcTypeSeq
          AND ProcSeq     = P.ProcSeq
        ORDER BY WorkSeq
      ) AS W
      JOIN EVDM_TPDPOPDailyWorker K
        ON K.CompanySeq = P.CompanySeq AND K.WorkSeq = W.WorkSeq
      WHERE P.CompanySeq = 1
        AND P.ProcLocSeq = @procLocSeq
        AND K.ProcErrorYN = '1'
        AND P.ProdPlanSeq IN (${placeholders.join(', ')})
    `);
    const rows = (result.recordset ?? []) as { ProdPlanSeq: number }[];
    return new Set(rows.map((r) => r.ProdPlanSeq));
  }

  async fetchProcs(query: PopProcsQueryDto): Promise<PopWorkEntryProcRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkProcQuery_AT', {
      FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
      ProcLocSeq: query.procLocSeq,
      ProdPlanSeq: query.prodPlanSeq,
      ProcSeq: query.procSeq ?? 0,
      ModelSeq: query.modelSeq ?? 0,
      SerialNo: query.serialNo ?? '',
    });
    return (result.recordset ?? []) as PopWorkEntryProcRow[];
  }

  /**
   * 쓰기 체인 실행 — 원화면 K-WF 러너 재현.
   * 단계 전체를 단일 트랜잭션으로 감싸고(원화면 TransactionType 143001/143002),
   * 어느 단계든 Status != 0 행이 나오면 ROLLBACK 후 해당 행(메시지)을 반환한다.
   */
  async execWriteChain(
    chainKey: PopWriteChainKey,
    rows: Record<string, unknown>[],
    userSeq: number,
  ): Promise<{ ok: boolean; rows: PopWriteResultRow[] }> {
    const chain = POP_WRITE_CHAINS[chainKey];
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      const originalXml = buildWriteEnvelope(rows);
      let prevRows = rows;
      let lastRows: PopWriteResultRow[] = [];

      for (const step of chain) {
        if (!POP_WRITE_SP_WHITELIST.has(step.sp)) {
          throw new Error(`SP not in write whitelist: ${step.sp}`);
        }
        const xml =
          step.input === 'original' ? originalXml : buildWriteEnvelope(prevRows);
        const request = new sql.Request(tx);
        request.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
        request.input('xmlFlags', sql.Int, 2);
        request.input(
          'ServiceSeq',
          sql.Int,
          step.serviceSeq ?? POP_WRITE_SERVICE_SEQ,
        );
        request.input('WorkingTag', sql.NVarChar(10), '');
        request.input('CompanySeq', sql.Int, 1);
        request.input('LanguageSeq', sql.Int, 1);
        request.input('UserSeq', sql.Int, userSeq);
        request.input('PgmSeq', sql.Int, POP_WORK_ENTRY_PGM_SEQ);

        const startedAt = Date.now();
        const result = await request.execute(step.sp);
        const records = (result.recordset ?? []) as PopWriteResultRow[];
        this.logger.info(
          {
            event: 'pop-work-entry.write',
            sp: step.sp,
            chain: chainKey,
            elapsedMs: Date.now() - startedAt,
            rows: records.length,
          },
          'write SP executed',
        );
        lastRows = records;
        if (hasErrorRows(records)) {
          await tx.rollback();
          this.logger.warn(
            { event: 'pop-work-entry.write', sp: step.sp, outcome: 'rolled_back' },
            'write chain rolled back (Status != 0)',
          );
          return { ok: false, rows: records };
        }
        prevRows = recordsToRows(records as Record<string, unknown>[]);
        if (prevRows.length === 0) break; // 처리 대상 없음 → 후속 단계 생략
      }

      await tx.commit();
      return { ok: true, rows: lastRows };
    } catch (err) {
      try {
        await tx.rollback();
      } catch {
        // begin 실패/이미 롤백된 경우 무시
      }
      throw err;
    }
  }

  async fetchProcWorkers(
    query: PopProcWorkersQueryDto,
  ): Promise<PopWorkEntryProcWorkerRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkerQry', {
      FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
      ProdPlanSeq: query.prodPlanSeq,
      ProcTypeSeq: query.procTypeSeq,
      ProcSeq: query.procSeq,
    });
    return (result.recordset ?? []) as PopWorkEntryProcWorkerRow[];
  }

  async fetchPopupRows(
    sp: string,
    fields: Record<string, unknown>,
    userSeq = 0,
  ): Promise<Record<string, unknown>[]> {
    assertPopSpWhitelisted(sp);
    const result = await this.execSp(sp, fields, userSeq);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  async fetchPbom(query: PopPbomQueryDto): Promise<PopPbomRow[]> {
    const result = await this.execSp('evdm_SPDPOPDailyWorkPBOMQuery', {
      ProdPlanSeq: query.prodPlanSeq,
      ProcTypeSeq: query.procTypeSeq,
    });
    return (result.recordset ?? []) as PopPbomRow[];
  }

  async fetchProcTypeStatus(
    query: PopProcTypeStatusQueryDto,
  ): Promise<PopProcTypeStatusResult> {
    // 3결과셋 계약: [동적컬럼 정의, 고정행, 셀 희소행렬] (popup_2003812.md §③)
    // 월 범위(FromYm/ToYm)를 살린 _WEB 포크 사용. 빈값이면 원본과 등가인 최근 1년 윈도우.
    const result = await this.execSp(
      'evdm_TPDPOPDailyWorkProcTypeWorkEndQuery_WEB',
      {
        FactUnit: query.factUnit ?? DEFAULT_FACT_UNIT,
        ModelSeq: query.modelSeq ?? 0,
        SerialNo: query.serialNo ?? '',
        SpecSeq: query.specSeq ?? 0,
        WorkingENDDate: '',
        FromYm: query.fromYm ?? '',
        ToYm: query.toYm ?? '',
      },
    );
    const sets = result.recordsets as unknown as [
      PopProcTypeStatusResult['columns'],
      PopProcTypeStatusResult['rows'],
      PopProcTypeStatusResult['cells'],
    ];
    return {
      columns: sets[0] ?? [],
      rows: sets[1] ?? [],
      cells: sets[2] ?? [],
    };
  }

  /**
   * 사양구조/기종 목록 — 독립화면(2003812) 검색형 드롭다운 소스.
   * 실적(EVDM_TPDPOPDailyProdPlan)이 존재하는 값만 노출, SP와 동일한
   * _TPDMPSDailyProdPlan.FactUnit 필터 기준 (스펙 §2.2).
   * 사양구조=_TDAUMinor MajorSeq 2002, 기종=MajorSeq 2001 (2026-07-07 실측).
   * CP_COMMON 기종은 SP 고정행에서 제외되므로 목록에서도 제외.
   */
  async fetchProcFlowLookups(
    query: PopProcFlowLookupsQueryDto,
  ): Promise<PopProcFlowLookupsResult> {
    const factUnit = query.factUnit ?? 0;
    const specSeq = query.specSeq ?? 0;

    // 두 쿼리는 서로 독립 — 동시 실행으로 왕복 1회 절약
    const specReq = this.mssql.request();
    specReq.input('factUnit', sql.Int, factUnit);
    const specQuery = specReq.query(`
      SELECT X.Seq, M.MinorName AS Name
      FROM (
        SELECT DISTINCT P.ItemClassSeq AS Seq
        FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
        JOIN _TPDMPSDailyProdPlan S WITH(NOLOCK)
          ON S.CompanySeq = P.CompanySeq AND S.ProdPlanSeq = P.ProdPlanSeq
        WHERE P.CompanySeq = 1 AND P.ItemClassSeq <> 0
          AND (@factUnit = 0 OR S.FactUnit = @factUnit)
      ) X
      LEFT JOIN _TDAUMinor M WITH(NOLOCK)
        ON M.CompanySeq = 1 AND M.MajorSeq = 2002 AND M.MinorSeq = X.Seq
      ORDER BY M.MinorName, X.Seq
    `);

    const modelReq = this.mssql.request();
    modelReq.input('factUnit', sql.Int, factUnit);
    modelReq.input('specSeq', sql.Int, specSeq);
    const modelQuery = modelReq.query(`
      SELECT X.Seq, M.MinorName AS Name
      FROM (
        SELECT DISTINCT P.ModelSeq AS Seq
        FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
        JOIN _TPDMPSDailyProdPlan S WITH(NOLOCK)
          ON S.CompanySeq = P.CompanySeq AND S.ProdPlanSeq = P.ProdPlanSeq
        WHERE P.CompanySeq = 1 AND P.ModelSeq <> 0
          AND (@factUnit = 0 OR S.FactUnit = @factUnit)
          AND (@specSeq = 0 OR P.ItemClassSeq = @specSeq)
      ) X
      LEFT JOIN _TDAUMinor M WITH(NOLOCK)
        ON M.CompanySeq = 1 AND M.MajorSeq = 2001 AND M.MinorSeq = X.Seq
      WHERE M.MinorName IS NULL OR M.MinorName <> 'CP_COMMON'
      ORDER BY M.MinorName, X.Seq
    `);

    const [specResult, modelResult] = await Promise.all([
      specQuery,
      modelQuery,
    ]);

    return {
      specs: ((specResult.recordset ?? []) as PopLookupDbRow[]).map(toLookupItem),
      models: ((modelResult.recordset ?? []) as PopLookupDbRow[]).map(toLookupItem),
    };
  }

  /**
   * SS1 생산계획 — evdm_SPDPOPProdPlanModelSerialQuery (svc 2003282/1).
   * SP 실사용 필터는 FactUnit + (ProdPlanNo 선택)뿐 — ModelSeq/ItemSeq 파싱만,
   * StartDate/EndDate(지정년월)는 WHERE 주석 = 사문화 (스펙 §1.3, 2026-07-07 소스 검증).
   * 정렬은 SP가 보장 (ModelName, SerialNo, ProdPlanNo DESC).
   */
  async fetchProcFlowPlans(
    query: PopProcFlowPlansQueryDto,
  ): Promise<Record<string, unknown>[]> {
    const result = await this.execSp('evdm_SPDPOPProdPlanModelSerialQuery', {
      FactUnit: query.factUnit,
      ModelSeq: 0,
      ItemSeq: 0,
      ProdPlanNo: '',
      StartDate: '',
      EndDate: '',
    });
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /**
   * SS2 실적입력 — evdm_SPDPOPProcTypeInfoChkQuery (svc 2003282/2).
   * FactUnit + ProdPlanNo 정확 일치. 정렬은 SP가 보장 (… CAST(TemplatProcNo AS INT)).
   */
  async fetchProcFlowEntries(
    query: PopProcFlowEntriesQueryDto,
  ): Promise<Record<string, unknown>[]> {
    const result = await this.execSp('evdm_SPDPOPProcTypeInfoChkQuery', {
      FactUnit: query.factUnit,
      ModelSeq: 0,
      ItemSeq: 0,
      ProdPlanNo: query.prodPlanNo,
    });
    return (result.recordset ?? []) as Record<string, unknown>[];
  }
}
