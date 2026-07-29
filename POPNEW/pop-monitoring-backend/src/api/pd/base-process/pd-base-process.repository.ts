import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { PD_BASE_PROCESS_DELETE_GUARD_TABLES } from './pd-base-process.registry';

/** 웹 executor가 CompanySeq를 1로 고정 바인딩하므로 여기서도 1을 스코프로 쓴다. */
const COMPANY_SEQ = 1;

@Injectable()
export class PdBaseProcessRepository {
  constructor(private readonly mssql: MssqlService) {}

  /**
   * 삭제가드에 걸리는 ProcSeq 집합.
   *
   * `_SPDBaseProcessCheck` → `_SCOMCodeDeleteCheck`가 `_TCOMCodeDeleteCheck`의 22개 활성 가드
   * 테이블을 순회하며 `B.CompanySeq` 스코프로 참조를 확인한다. 그 판정을 조회 시점에 미리 재현해
   * UI가 삭제 버튼을 행 단위로 비활성화할 수 있게 한다.
   *
   * 성능(QA R02-3 정정): 최초 기재한 "UNION이 EXISTS보다 3배 빠름(0.3s vs 0.89s)"은
   * **개발 DB에서 잰 값이라 대상 DB에서 재현되지 않는다.** 운영(ERP-DB-MAIN/EVDM) 실측은
   * UNION 0.39~0.66s / EXISTS 0.37~0.64s로 **사실상 동등**하다.
   * → UNION을 유지하는 이유는 속도가 아니라 **반환 형태**다. 참조된 ProcSeq 집합을 한 번에 받아
   *   행 단위 판정을 메모리에서 끝낼 수 있어, 목록 N행에 대해 쿼리를 N번 돌리지 않아도 된다.
   * ProcSeq 인덱스는 22개 중 6개 테이블에만 있어 대부분 스캔이다. 목록이 더 커지면 재평가할 것.
   */
  async listGuardedProcSeqs(): Promise<Set<number>> {
    const unionSql = PD_BASE_PROCESS_DELETE_GUARD_TABLES.map(
      (t) => `SELECT DISTINCT ProcSeq FROM ${t} WHERE CompanySeq = @companySeq`,
    ).join(' UNION ');

    const r = await this.mssql
      .request()
      .input('companySeq', COMPANY_SEQ)
      .query(unionSql);

    const out = new Set<number>();
    for (const row of (r.recordset ?? []) as { ProcSeq: unknown }[]) {
      const n = Number(row.ProcSeq);
      if (Number.isFinite(n)) out.add(n);
    }
    return out;
  }
}
