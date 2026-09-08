import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { OUTSRC_ZONES } from './outsrc.profiles';

/**
 * 외주 전용 조회 — 구역 판정과 슬롯 점유.
 *
 * 기존 `pop-virt-work-entry` repository 는 **건드리지 않는다**(설계 §6.1 허용 diff ①:
 * 외주 전용 함수 추가만 허용). 여기 있는 것은 전부 신규 읽기 쿼리다.
 *
 * ★ 구역 집합은 요청에서 받지 않는다(서버 상수) — `./outsrc.profiles` 의 `OUTSRC_ZONES`.
 *   2026-09-08 부터 붐제관(진천)·프레임제관(초평) 두 family 로 나뉘므로, 호출측이
 *   어느 family 를 쓸지 넘겨야 한다. 기본값은 붐(하위호환)이다.
 */

export interface StatusRow {
  VirtOrderSeq: number;
  VirtOrderNo: string;
  ModelSeq: number;
  ModelName: string;
  SerialNo: string | null;
  ProcLocSeq: number;
  ProcSeq: number;
  ProcName: string;
  ProcTypeSeq: number;
  TemplatProcNo: string;
  /**
   * 구역 안에서의 순번 — 1~6 이 곧 **단**, 그보다 크면 검사 공정이다.
   *
   * ⚠ 원본 컬럼은 `nvarchar(50)` 이다(int 가 아니다). 문자열 그대로 두면
   * `'7' > 6` 같은 암묵 변환에 기대게 되고 한 자리 수에서만 우연히 맞는다.
   * SQL 에서 `TRY_CAST` 로 정수화하며, 숫자가 아니면 `null` — 그때는 **감추지 않는다**.
   */
  ProcTypeProcNo: number | null;
  WorkStatus: number | null;
  /** 계획 시작·종료 — 계획행(VirtPlanProc)에 있다. 실적이 없어도 항상 있다 */
  PlanSrtDate: string | null;
  PlanEndDate: string | null;
  /** 실적 시작·종료 — 실적행이 있어야 있다 */
  WorkingSTDate: string | null;
  WorkingENDDate: string | null;
  /** 완료 체크(구역 단위 완료가 세운다) — 진행상태와 별개 축이다 */
  EndYN: string | null;
}

/** 한 구역의 공정 한 줄 — 집계 전 상태 */
export interface ZoneProcState {
  VirtOrderSeq: number;
  ModelSeq: number;
  /** 어느 구역의 공정인가 — 한 페이지가 여러 구역을 다룰 수 있다 */
  ProcLocSeq: number;
  /** 단 번호(1~6) 또는 검사(7↑). 숫자가 아니면 null — 감추지 않는다 */
  ProcTypeProcNo: number | null;
  /** 실적행이 있으면 1 */
  HasWork: number;
  EndYN: string | null;
}

/** 기종 단수의 관측 근거 — 마스터 화면용 */
export interface ModelStepEvidence {
  ModelSeq: number;
  ModelName: string;
  /** 실적이 붙은 공정의 최대 단(검사 제외). 0 이면 관측 없음 */
  ObservedMaxStep: number;
  WorkRows: number;
  Orders: number;
}

@Injectable()
export class OutsrcRepository {
  constructor(private readonly mssql: MssqlService) {}

  /**
   * family 구역 전체의 공정 진행 상태 — 현황 페이지용(읽기 전용).
   *
   * 표준 경로(`/plans`·`/procs`)로는 이 데이터를 볼 수 없다 — 가상지시 실적은
   * 매핑 전까지 실테이블에 존재하지 않기 때문이다. 그래서 섀도 테이블을 직접 읽는다.
   *
   * `zones` 는 호출측(서비스)이 세션 slug 의 family 로 정한다 — 기본값(붐 9구역)은
   * 이 인자를 생략한 옛 호출과의 하위호환용이다.
   */
  async fetchStatusRows(
    status?: number,
    zones: readonly number[] = OUTSRC_ZONES.boom,
  ): Promise<StatusRow[]> {
    // 구역 집합이 비어 있으면 쿼리하지 않는다 — IN () SQL 문법 오류 차단
    if (zones.length === 0) return [];
    const req = this.mssql.request();
    req.input('Status', sql.Int, status ?? 1); // 기본 OPEN
    const zoneList = zones.join(',');
    const r = await req.query(`
      SELECT O.VirtOrderSeq, O.VirtOrderNo,
             O.ModelSeq, ISNULL(M.MinorName, '') AS ModelName, O.SerialNo,
             P.ProcLocSeq, P.ProcSeq, ISNULL(BP.ProcName, '') AS ProcName,
             P.ProcTypeSeq, P.TemplatProcNo,
             TRY_CAST(P.ProcTypeProcNo AS int) AS ProcTypeProcNo,
             P.SrtDate AS PlanSrtDate, P.EndDate AS PlanEndDate,
             W.WorkStatus, W.WorkingSTDate, W.WorkingENDDate, W.EndYN
      FROM EVDM_TPDPOPVirtPlanProc P
      JOIN EVDM_TPDPOPVirtWorkOrder O
        ON O.CompanySeq = P.CompanySeq AND O.VirtOrderSeq = P.VirtOrderSeq
      LEFT JOIN _TDAUMinor M
        ON M.CompanySeq = O.CompanySeq AND M.MinorSeq = O.ModelSeq
      LEFT JOIN EVDM_TPDPOPBaseProcess BP
        ON BP.CompanySeq = P.CompanySeq AND BP.ProcSeq = P.ProcSeq
      -- 최신 작업행 1건만 (재시작 시 다중행 팬아웃 방지)
      OUTER APPLY (
        SELECT TOP 1 X.WorkStatus, X.WorkingSTDate, X.WorkingENDDate, X.EndYN
        FROM EVDM_TPDPOPVirtDailyWork X
        WHERE X.CompanySeq = P.CompanySeq AND X.VirtOrderSeq = P.VirtOrderSeq
          AND X.ProcTypeSeq = P.ProcTypeSeq AND X.ProcSeq = P.ProcSeq
        ORDER BY X.VirtWorkSeq DESC
      ) AS W
      WHERE P.CompanySeq = 1 AND O.Status = @Status
        AND P.ProcLocSeq IN (${zoneList})
      ORDER BY O.VirtOrderNo, P.ProcLocSeq, P.TemplatProcNo
    `);
    return (r.recordset ?? []) as unknown as StatusRow[];
  }

  /**
   * 이 가상 실적행(VirtWorkSeq)이 속한 작업구역을 돌려준다. 없으면 null.
   *
   * 실적행 자체에는 구역이 없다 — 구역은 지시 전개행(`VirtPlanProc`)에 있으므로
   * (VirtOrderSeq, ProcTypeSeq, ProcSeq) 로 되짚는다.
   */
  async findWorkProcLocSeq(virtWorkSeq: number): Promise<number | null> {
    const req = this.mssql.request();
    req.input('VirtWorkSeq', sql.Int, virtWorkSeq);
    const r = await req.query(`
      SELECT TOP 1 P.ProcLocSeq
      FROM EVDM_TPDPOPVirtDailyWork W
      JOIN EVDM_TPDPOPVirtPlanProc P
        ON P.CompanySeq = W.CompanySeq
       AND P.VirtOrderSeq = W.VirtOrderSeq
       AND P.ProcTypeSeq = W.ProcTypeSeq
       AND P.ProcSeq = W.ProcSeq
      WHERE W.CompanySeq = 1 AND W.VirtWorkSeq = @VirtWorkSeq
    `);
    const row = r.recordset?.[0] as { ProcLocSeq?: number } | undefined;
    return row?.ProcLocSeq ?? null;
  }

  /**
   * 지시의 이 공정이 속한 작업구역. 없으면 null.
   * `start` 는 아직 실적행이 없으므로 전개행(`VirtPlanProc`)에서 구역을 읽는다.
   */
  async findPlanProcLoc(
    virtOrderSeq: number,
    procTypeSeq: number,
    procSeq: number,
  ): Promise<number | null> {
    const req = this.mssql.request();
    req.input('VirtOrderSeq', sql.Int, virtOrderSeq);
    req.input('ProcTypeSeq', sql.Int, procTypeSeq);
    req.input('ProcSeq', sql.Int, procSeq);
    const r = await req.query(`
      SELECT TOP 1 ProcLocSeq
      FROM EVDM_TPDPOPVirtPlanProc
      WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
        AND ProcTypeSeq = @ProcTypeSeq AND ProcSeq = @ProcSeq
    `);
    const row = r.recordset?.[0] as { ProcLocSeq?: number } | undefined;
    return row?.ProcLocSeq ?? null;
  }

  /**
   * 이 슬롯 대역 중 지금 작업중(WorkStatus=2000278001)인 EmpSeq 집합.
   *
   * ⚠ 술어를 `saveWork` 의 중복차단(`W.WorkStatus`, 헤더 테이블)과 **똑같이** 맞춘다.
   *   작업자행(`K.WorkStatus`)으로 세면 배정과 차단이 어긋나 현장에서 원인 불명 400 이 난다.
   */
  async findOccupiedSlots(empSeqs: number[]): Promise<Set<number>> {
    if (empSeqs.length === 0) return new Set();
    const req = this.mssql.request();
    // empSeqs 는 서버 상수에서 계산된 값이며 요청에서 오지 않는다 — 인라인 안전
    const list = empSeqs.map((n) => Number(n)).join(',');
    const r = await req.query(`
      SELECT DISTINCT K.EmpSeq
      FROM EVDM_TPDPOPVirtDailyWorker K
      JOIN EVDM_TPDPOPVirtDailyWork W
        ON W.CompanySeq = K.CompanySeq AND W.VirtWorkSeq = K.VirtWorkSeq
      WHERE K.CompanySeq = 1 AND W.WorkStatus = 2000278001
        AND K.EmpSeq IN (${list})
    `);
    return new Set(
      (r.recordset ?? []).map((x) => Number((x as { EmpSeq: number }).EmpSeq)),
    );
  }

  /**
   * 작업구역의 **등록명** — 프로필의 `expectedLocName` 과 대조하기 위한 것.
   *
   * 구역 번호는 우리가 정하지 않는다(템플릿 등록 세션이 정한다). 번호만 믿으면
   * 다른 번호로 등록됐을 때 **엉뚱한 구역의 데이터를 자기 것처럼 보여 준다** —
   * 그리고 번호만으로는 그 사실을 알 방법이 없다.
   */
  async fetchZoneNames(
    zones: readonly number[] = [...OUTSRC_ZONES.boom, ...OUTSRC_ZONES.frame],
  ): Promise<Map<number, string>> {
    // 구역 집합이 비어 있으면 쿼리하지 않는다 — IN () SQL 문법 오류 차단
    if (zones.length === 0) return new Map();
    const r = await this.mssql.request().query(`
      SELECT ProcLocSeq, ISNULL(ProcLocName, '') AS ProcLocName
      FROM EVDM_TPDPOPLocation
      WHERE CompanySeq = 1 AND ProcLocSeq IN (${zones.join(',')})
    `);
    const out = new Map<number, string>();
    for (const row of (r.recordset ?? []) as Record<string, unknown>[]) {
      out.set(Number(row.ProcLocSeq), String(row.ProcLocName ?? '').trim());
    }
    return out;
  }

  /**
   * 지시별 **그 구역의 공정 상태** — 좌측 표의 진행률·완료 체크의 재료다.
   *
   * 집계하지 않고 공정 한 줄씩 돌려준다. 기종마다 단수가 달라(4단짜리 호기에도 템플릿은
   * 6단을 전개한다) **어디까지가 그 호기의 단인지는 기종을 알아야 정해지기 때문**이다.
   * 그 판정은 {@link boomStepsOf} 를 아는 서비스가 한다.
   */
  async fetchZoneProcs(zones: readonly number[]): Promise<ZoneProcState[]> {
    // 구역 집합은 **서버 상수**에서 온 값이라 요청이 주장할 수 없다.
    // 그래도 정수만 통과시켜 인라인 전개가 안전하도록 한 번 더 거른다.
    const list = zones.map((z) => Number(z)).filter(Number.isInteger);
    if (list.length === 0) return [];
    const req = this.mssql.request();
    const r = await req.query(`
      SELECT P.VirtOrderSeq, O.ModelSeq, P.ProcLocSeq,
             TRY_CAST(P.ProcTypeProcNo AS int) AS ProcTypeProcNo,
             CASE WHEN W.VirtWorkSeq IS NULL THEN 0 ELSE 1 END AS HasWork,
             W.EndYN
      FROM EVDM_TPDPOPVirtPlanProc P
      JOIN EVDM_TPDPOPVirtWorkOrder O
        ON O.CompanySeq = P.CompanySeq AND O.VirtOrderSeq = P.VirtOrderSeq
      OUTER APPLY (
        SELECT TOP 1 X.VirtWorkSeq, X.EndYN
        FROM EVDM_TPDPOPVirtDailyWork X
        WHERE X.CompanySeq = P.CompanySeq AND X.VirtOrderSeq = P.VirtOrderSeq
          AND X.ProcTypeSeq = P.ProcTypeSeq AND X.ProcSeq = P.ProcSeq
        ORDER BY X.VirtWorkSeq DESC
      ) AS W
      WHERE P.CompanySeq = 1 AND P.ProcLocSeq IN (${list.join(',')})
    `);
    return (r.recordset ?? []).map((row: Record<string, unknown>) => ({
      VirtOrderSeq: Number(row.VirtOrderSeq),
      ModelSeq: Number(row.ModelSeq),
      ProcLocSeq: Number(row.ProcLocSeq),
      ProcTypeProcNo:
        row.ProcTypeProcNo === null || row.ProcTypeProcNo === undefined
          ? null
          : Number(row.ProcTypeProcNo),
      HasWork: Number(row.HasWork),
      EndYN: (row.EndYN as string | null) ?? null,
    }));
  }

  /**
   * 지시별 **단수** — 계획이 정본이다.
   *
   * ★ 단수는 기종 속성이 **아니다**. 같은 기종이라도 호기마다 다르다(실측: 35종 중
   *   16종이 호기별로 갈린다 — CP42RZ 1~5단, CP38RZ 2~5단). 계획 전개가 호기별 단수를
   *   그대로 담고 있으므로(전개 공정수 = 단수 × 7구역 + 검사 2), 계획에서 읽는다.
   *
   * 검사 공정(`ProcTypeProcNo` > 6)은 단이 아니므로 제외한다.
   */
  async fetchOrderBoomSteps(): Promise<Map<number, number>> {
    const r = await this.mssql.request().query(`
      SELECT P.VirtOrderSeq,
             MAX(TRY_CAST(P.ProcTypeProcNo AS int)) AS Steps
      FROM EVDM_TPDPOPVirtPlanProc P
      WHERE P.CompanySeq = 1
        AND TRY_CAST(P.ProcTypeProcNo AS int) BETWEEN 1 AND 6
      GROUP BY P.VirtOrderSeq
    `);
    const out = new Map<number, number>();
    for (const row of (r.recordset ?? []) as Record<string, unknown>[]) {
      out.set(Number(row.VirtOrderSeq), Number(row.Steps));
    }
    return out;
  }

  /**
   * 기종별 단수의 **분포** — 마스터 화면용. 계획에서 뽑는다.
   *
   * 기종 하나에 단수가 여러 개 나올 수 있다(호기별로 다르다). 그 사실을 감추지 않고
   * 최소~최대로 보여 준다 — 하나로 뭉치면 「이 기종은 5단」이라는 거짓이 된다.
   */
  async fetchModelStepSpread(): Promise<
    {
      ModelSeq: number;
      ModelName: string;
      MinStep: number;
      MaxStep: number;
      Units: number;
    }[]
  > {
    const r = await this.mssql.request().query(`
      SELECT M.MinorSeq AS ModelSeq, ISNULL(M.MinorName,'') AS ModelName,
             MIN(D.Steps) AS MinStep, MAX(D.Steps) AS MaxStep, COUNT(*) AS Units
      FROM (
        SELECT P.VirtOrderSeq, MAX(TRY_CAST(P.ProcTypeProcNo AS int)) AS Steps
        FROM EVDM_TPDPOPVirtPlanProc P
        WHERE P.CompanySeq = 1
          AND TRY_CAST(P.ProcTypeProcNo AS int) BETWEEN 1 AND 6
        GROUP BY P.VirtOrderSeq
      ) D
      JOIN EVDM_TPDPOPVirtWorkOrder O
        ON O.CompanySeq = 1 AND O.VirtOrderSeq = D.VirtOrderSeq
      JOIN _TDAUMinor M ON M.CompanySeq = 1 AND M.MinorSeq = O.ModelSeq
      GROUP BY M.MinorSeq, M.MinorName
      ORDER BY M.MinorName
    `);
    return (r.recordset ?? []).map((row: Record<string, unknown>) => ({
      ModelSeq: Number(row.ModelSeq),
      ModelName: String(row.ModelName ?? ''),
      MinStep: Number(row.MinStep),
      MaxStep: Number(row.MaxStep),
      Units: Number(row.Units),
    }));
  }

  /**
   * 기종별 단수의 **근거** — 마스터 화면이 「왜 이 값인가」를 보여 주기 위한 관측치.
   *
   * 실적이 붙은 공정의 `ProcTypeProcNo` 최댓값(단만, 검사 제외)과 실적 행수다.
   * 행수가 적으면 관측이 실제보다 작을 수 있다 — 그 판단은 화면이 한다.
   */
  async fetchModelStepEvidence(): Promise<ModelStepEvidence[]> {
    const r = await this.mssql.request().query(`
      SELECT M.MinorSeq AS ModelSeq, ISNULL(M.MinorName,'') AS ModelName,
             ISNULL(E.MaxStep, 0) AS ObservedMaxStep,
             ISNULL(E.WorkRows, 0) AS WorkRows,
             ISNULL(E.Orders, 0)   AS Orders
      FROM (SELECT DISTINCT O.ModelSeq FROM EVDM_TPDPOPVirtWorkOrder O
             WHERE O.CompanySeq = 1) D
      JOIN _TDAUMinor M ON M.CompanySeq = 1 AND M.MinorSeq = D.ModelSeq
      LEFT JOIN (
        SELECT O.ModelSeq,
               MAX(CASE WHEN TRY_CAST(P.ProcTypeProcNo AS int) BETWEEN 1 AND 6
                    THEN TRY_CAST(P.ProcTypeProcNo AS int) END) AS MaxStep,
               COUNT(*) AS WorkRows,
               COUNT(DISTINCT O.VirtOrderSeq) AS Orders
        FROM EVDM_TPDPOPVirtWorkOrder O
        JOIN EVDM_TPDPOPVirtDailyWork W
          ON W.CompanySeq = O.CompanySeq AND W.VirtOrderSeq = O.VirtOrderSeq
        JOIN EVDM_TPDPOPVirtPlanProc P
          ON P.CompanySeq = W.CompanySeq AND P.VirtOrderSeq = W.VirtOrderSeq
         AND P.ProcTypeSeq = W.ProcTypeSeq AND P.ProcSeq = W.ProcSeq
        WHERE O.CompanySeq = 1
        GROUP BY O.ModelSeq
      ) E ON E.ModelSeq = M.MinorSeq
      ORDER BY M.MinorName
    `);
    return (r.recordset ?? []).map((row: Record<string, unknown>) => ({
      ModelSeq: Number(row.ModelSeq),
      ModelName: String(row.ModelName ?? ''),
      ObservedMaxStep: Number(row.ObservedMaxStep),
      WorkRows: Number(row.WorkRows),
      Orders: Number(row.Orders),
    }));
  }

  /**
   * **구역 단위 완료** — 그 지시의 그 구역에 속한 실적행 전부의 `EndYN` 을 한 번에 세운다.
   *
   * 현장은 공정 하나하나가 아니라 「이 호기의 제관공정이 끝났다」로 판단한다.
   * 실적행이 없는 공정은 세울 대상이 없으므로 건너뛴다 — 그래서 갱신 건수를 돌려주고,
   * 호출측이 「전부 끝났는지」를 다시 조회해 판정한다.
   *
   * 이관된 행은 건드리지 않는다.
   */
  async setZoneEndYn(
    virtOrderSeq: number,
    procLocSeq: number,
    done: boolean,
    userSeq: number,
  ): Promise<number> {
    const req = this.mssql.request();
    req.input('VirtOrderSeq', sql.Int, virtOrderSeq);
    req.input('ProcLocSeq', sql.Int, procLocSeq);
    req.input('EndYN', sql.NChar(1), done ? '1' : '0');
    req.input('UserSeq', sql.Int, userSeq);
    const r = await req.query(`
      UPDATE W
      SET W.EndYN = @EndYN, W.LastUserSeq = @UserSeq, W.LastDateTime = GETDATE()
      FROM EVDM_TPDPOPVirtDailyWork W
      JOIN EVDM_TPDPOPVirtPlanProc P
        ON P.CompanySeq = W.CompanySeq
       AND P.VirtOrderSeq = W.VirtOrderSeq
       AND P.ProcTypeSeq = W.ProcTypeSeq
       AND P.ProcSeq = W.ProcSeq
      WHERE W.CompanySeq = 1 AND W.VirtOrderSeq = @VirtOrderSeq
        AND P.ProcLocSeq = @ProcLocSeq
        AND W.TransferredWorkSeq IS NULL
    `);
    return r.rowsAffected[0] ?? 0;
  }

  /**
   * 이 지시의 이 공정이 이미 작업중인가 — 「같은 공정 두 번 시작」 차단용.
   *
   * `saveWork` 의 공정키 검증은 **존재 확인**뿐이고 중복차단은 `EmpSeq` 만 보므로,
   * 슬롯이 달라지면 같은 공정이 두 번 열린다. 그 구멍을 여기서 막는다.
   * ⚠ 이 검사와 실제 INSERT 사이에는 틈이 있다(TOCTOU) — 완전한 차단이 아니라 사고 축소다.
   */
  async isProcAlreadyRunning(
    virtOrderSeq: number,
    procTypeSeq: number,
    procSeq: number,
  ): Promise<boolean> {
    const req = this.mssql.request();
    req.input('VirtOrderSeq', sql.Int, virtOrderSeq);
    req.input('ProcTypeSeq', sql.Int, procTypeSeq);
    req.input('ProcSeq', sql.Int, procSeq);
    const r = await req.query(`
      SELECT TOP 1 1 AS Running
      FROM EVDM_TPDPOPVirtDailyWork
      WHERE CompanySeq = 1 AND VirtOrderSeq = @VirtOrderSeq
        AND ProcTypeSeq = @ProcTypeSeq AND ProcSeq = @ProcSeq
        AND WorkStatus = 2000278001
    `);
    return (r.recordset?.length ?? 0) > 0;
  }
}
