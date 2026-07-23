import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

@Injectable()
export class SvcMenuRepository {
  constructor(private readonly mssql: MssqlService) {}
  // _TCAGroupMember(UserSeq→GroupSeq) ⋈ _TCAGroupSecu(GroupSeq→PgmSeq, Secu). 12 PgmSeq만 대조.
  async findGrantedPgmSeqs(userSeq: number, companySeq: number, pgmSeqs: number[]): Promise<{ pgmSeq: number; secu: string }[]> {
    if (pgmSeqs.length === 0) return [];
    const req = this.mssql.request().input('u', sql.Int, userSeq).input('c', sql.Int, companySeq);
    const inList = pgmSeqs.map((p, i) => { req.input(`p${i}`, sql.Int, p); return `@p${i}`; }).join(',');
    const rs = await req.query(`
      SELECT gs.PgmSeq AS pgmSeq, MIN(gs.Secu) AS secu
        FROM _TCAGroupMember gm
        JOIN _TCAGroupSecu gs ON gs.GroupSeq = gm.GroupSeq AND gs.CompanySeq = gm.CompanySeq
       WHERE gm.UserSeq = @u AND gm.CompanySeq = @c
         AND gs.PgmSeq IN (${inList})
       GROUP BY gs.PgmSeq`);
    return rs.recordset.map((r: { pgmSeq: number; secu: string }) => ({ pgmSeq: r.pgmSeq, secu: String(r.secu).trim() }));
  }
}
