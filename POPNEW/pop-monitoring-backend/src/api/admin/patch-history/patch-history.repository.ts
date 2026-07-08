import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface WorksQuery { from: string; to: string; module?: string; evdmOnly?: boolean; keyword?: string; failOnly?: boolean; }
export interface SummaryQuery { from: string; to: string; groupBy: 'month' | 'module'; evdmOnly?: boolean; }
export interface WorkRow { module: string | null; dbPatchSeq: number; dbWorkSeq: number; workName: string | null; applyCount: number; failCount: number; startAt: string | null; endAt: string | null; userName: string | null; isConfirm: string | null; }
export interface ItemRow { seq: number; patchList: string | null; fromDb: string | null; toDb: string | null; result: '성공' | '실패'; remark: string | null; userName: string | null; lastDateTime: string | null; }
export interface SummaryRow { bucket: string; applyCount: number; failCount: number; workCount: number; }
export interface ModuleRow { dbPatchSeq: number; dbPatchName: string; }

const H = 'EVDMCommon.dbo._TDEVDBPatchListHistory';
const W = 'EVDMCommon.dbo._TDEVDBPatchWork';
const P = 'EVDMCommon.dbo._TDEVDBPatch';
const U = 'EVDMCommon.dbo._TCAUser';
const EVDM_LIKE = `EXISTS (SELECT 1 FROM ${H} H2 WHERE H2.DBPatchSeq = H.DBPatchSeq AND H2.DBWorkSeq = H.DBWorkSeq AND H2.PatchList LIKE '%[_]evdm%')`;

@Injectable()
export class PatchHistoryRepository {
  constructor(private readonly mssql: MssqlService) {}

  async listWorks(q: WorksQuery): Promise<WorkRow[]> {
    const req = this.mssql
      .request()
      .input('from', sql.DateTime, new Date(q.from))
      .input('to', sql.DateTime, new Date(q.to));
    const where: string[] = ['H.LastDateTime >= @from', 'H.LastDateTime < @to', 'H.DBWorkSeq > 0'];
    if (q.module) { req.input('module', sql.NVarChar(200), q.module); where.push('P.DBPatchName = @module'); }
    if (q.keyword) { req.input('kw', sql.NVarChar(400), `%${q.keyword}%`); where.push('(H.PatchList LIKE @kw OR W.WorkName LIKE @kw)'); }
    if (q.evdmOnly) where.push(EVDM_LIKE);
    const having = q.failOnly ? "HAVING SUM(CASE WHEN H.IsFail = N'1' THEN 1 ELSE 0 END) > 0" : '';
    const result = await req.query(`
      SELECT MAX(P.DBPatchName) AS module, H.DBPatchSeq AS dbPatchSeq, H.DBWorkSeq AS dbWorkSeq,
             MAX(W.WorkName) AS workName, COUNT(*) AS applyCount,
             SUM(CASE WHEN H.IsFail = N'1' THEN 1 ELSE 0 END) AS failCount,
             CONVERT(varchar(23), MIN(H.LastDateTime), 120) AS startAt, CONVERT(varchar(23), MAX(H.LastDateTime), 120) AS endAt,
             MAX(W.UserName) AS userName, MAX(W.IsConfirm) AS isConfirm
        FROM ${H} H
        LEFT JOIN ${W} W ON W.DBPatchSeq = H.DBPatchSeq AND W.DBWorkSeq = H.DBWorkSeq
        LEFT JOIN ${P} P ON P.DBPatchSeq = H.DBPatchSeq
       WHERE ${where.join(' AND ')}
       GROUP BY H.DBPatchSeq, H.DBWorkSeq
       ${having}
       ORDER BY MAX(H.LastDateTime) DESC`);
    return (result.recordset ?? []) as WorkRow[];
  }

  async listItems(dbPatchSeq: number, dbWorkSeq: number): Promise<ItemRow[]> {
    const result = await this.mssql
      .request()
      .input('ps', sql.Int, dbPatchSeq)
      .input('ws', sql.Int, dbWorkSeq)
      .query(`
        SELECT H.Seq AS seq, H.PatchList AS patchList, H.FromDB AS fromDb, H.ToDB AS toDb,
               CASE WHEN H.IsFail = N'1' THEN N'실패' ELSE N'성공' END AS result,
               H.Remark AS remark, U.UserName AS userName, CONVERT(varchar(23), H.LastDateTime, 120) AS lastDateTime
          FROM ${H} H
          LEFT JOIN ${U} U ON U.UserSeq = H.LastUserSeq
         WHERE H.DBPatchSeq = @ps AND H.DBWorkSeq = @ws
         ORDER BY H.LastDateTime DESC, H.Seq DESC`);
    return (result.recordset ?? []) as ItemRow[];
  }

  async summary(q: SummaryQuery): Promise<SummaryRow[]> {
    const req = this.mssql
      .request()
      .input('from', sql.DateTime, new Date(q.from))
      .input('to', sql.DateTime, new Date(q.to));
    const where = ['H.LastDateTime >= @from', 'H.LastDateTime < @to', 'H.DBWorkSeq > 0'];
    if (q.evdmOnly) where.push(EVDM_LIKE);
    const workKey = "CONVERT(varchar(20), H.DBPatchSeq) + '-' + CONVERT(varchar(20), H.DBWorkSeq)";
    const bucketExpr = q.groupBy === 'month' ? "CONVERT(char(7), H.LastDateTime, 23)" : "ISNULL(MAX(P.DBPatchName), N'(미분류)')";
    const groupBy = q.groupBy === 'month' ? "CONVERT(char(7), H.LastDateTime, 23)" : 'H.DBPatchSeq';
    const join = q.groupBy === 'module' ? `LEFT JOIN ${P} P ON P.DBPatchSeq = H.DBPatchSeq` : '';
    const result = await req.query(`
      SELECT ${bucketExpr} AS bucket, COUNT(*) AS applyCount,
             SUM(CASE WHEN H.IsFail = N'1' THEN 1 ELSE 0 END) AS failCount,
             COUNT(DISTINCT ${workKey}) AS workCount
        FROM ${H} H ${join}
       WHERE ${where.join(' AND ')}
       GROUP BY ${groupBy}
       ORDER BY 1 DESC`);
    return (result.recordset ?? []) as SummaryRow[];
  }

  async listModules(): Promise<ModuleRow[]> {
    const result = await this.mssql
      .request()
      .query(`SELECT DBPatchSeq AS dbPatchSeq, DBPatchName AS dbPatchName FROM ${P} ORDER BY DBPatchName`);
    return (result.recordset ?? []) as ModuleRow[];
  }
}
