import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';

/**
 * 외주 전용 조회 — 세션 구역 소속 판정.
 *
 * 기존 `pop-virt-work-entry` repository 는 **건드리지 않는다**(설계 §6.1 허용 diff ①:
 * 외주 전용 함수 추가만 허용). 여기 있는 것은 전부 신규 읽기 쿼리다.
 */
@Injectable()
export class OutsrcRepository {
  constructor(private readonly mssql: MssqlService) {}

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
