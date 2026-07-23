import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { MonitorRepository } from './monitor.repository';
import { MonitorEvent, SummaryRow, RouteRow, ErrorRow, BucketRow } from './monitor.types';

const CHUNK = 100; // 100행 * 10필드 = 1000 파라미터 < 2100

@Injectable()
export class MonitorProcRepository extends MonitorRepository {
  constructor(private readonly mssql: MssqlService) { super(); }

  async insertBatch(events: MonitorEvent[]): Promise<void> {
    for (let i = 0; i < events.length; i += CHUNK) {
      const chunk = events.slice(i, i + CHUNK);
      const req = this.mssql.request();
      const rows = chunk.map((e, j) => {
        req.input(`t${j}`, sql.NChar(3), e.type);
        req.input(`m${j}`, sql.NVarChar(10), e.method.slice(0, 10));
        req.input(`p${j}`, sql.NVarChar(500), (e.path.split('?')[0] ?? e.path).slice(0, 500));
        req.input(`r${j}`, sql.NVarChar(300), e.route.slice(0, 300));
        req.input(`s${j}`, sql.Int, e.statusCode | 0);
        req.input(`l${j}`, sql.Int, e.latencyMs | 0);
        req.input(`c${j}`, sql.NVarChar(100), e.errCode ? e.errCode.slice(0, 100) : null);
        req.input(`g${j}`, sql.NVarChar(2000), e.errMessage ? e.errMessage.slice(0, 2000) : null);
        req.input(`q${j}`, sql.NVarChar(64), e.requestId ? e.requestId.slice(0, 64) : null);
        return `(@t${j},@m${j},@p${j},@r${j},@s${j},@l${j},@c${j},@g${j},@q${j},GETUTCDATE())`;
      });
      await req.query(
        `INSERT INTO EVDM_WebMonitorEvent
           (EventType, Method, Path, Route, StatusCode, LatencyMs, ErrCode, ErrMessage, RequestId, CreatedAt)
         VALUES ${rows.join(',')}`,
      );
    }
  }

  async summary(from: string, to: string): Promise<SummaryRow> {
    const r = await this.mssql.request()
      .input('from', sql.DateTime, new Date(from)).input('to', sql.DateTime, new Date(to))
      .query(`
        SELECT
          SUM(CASE WHEN EventType='REQ' THEN 1 ELSE 0 END) AS TotalReq,
          SUM(CASE WHEN EventType='ERR' THEN 1 ELSE 0 END) AS TotalErr,
          COUNT(DISTINCT Route) AS DistinctRoutes,
          MIN(CreatedAt) AS FirstAt, MAX(CreatedAt) AS LastAt
        FROM EVDM_WebMonitorEvent
        WHERE CreatedAt >= @from AND CreatedAt < @to`);
    const x = r.recordset[0] as Record<string, unknown>;
    return {
      totalReq: Number(x.TotalReq ?? 0), totalErr: Number(x.TotalErr ?? 0),
      distinctRoutes: Number(x.DistinctRoutes ?? 0),
      firstAt: x.FirstAt ? new Date(x.FirstAt as string).toISOString() : null,
      lastAt: x.LastAt ? new Date(x.LastAt as string).toISOString() : null,
    };
  }

  async byRoute(from: string, to: string, limit: number): Promise<RouteRow[]> {
    const r = await this.mssql.request()
      .input('from', sql.DateTime, new Date(from)).input('to', sql.DateTime, new Date(to))
      .input('limit', sql.Int, Math.min(Math.max(limit, 1), 500))
      .query(`
        SELECT TOP (@limit) Route,
          SUM(CASE WHEN EventType='REQ' THEN 1 ELSE 0 END) AS ReqCount,
          SUM(CASE WHEN EventType='ERR' THEN 1 ELSE 0 END) AS ErrCount,
          AVG(CASE WHEN EventType='REQ' THEN LatencyMs END) AS AvgLatency,
          MAX(CASE WHEN EventType='REQ' THEN LatencyMs END) AS MaxLatency,
          MAX(CreatedAt) AS LastAt
        FROM EVDM_WebMonitorEvent
        WHERE CreatedAt >= @from AND CreatedAt < @to
        GROUP BY Route ORDER BY (SUM(CASE WHEN EventType='REQ' THEN 1 ELSE 0 END) + SUM(CASE WHEN EventType='ERR' THEN 1 ELSE 0 END)) DESC`);
    return (r.recordset as Record<string, unknown>[]).map((x) => ({
      route: String(x.Route), reqCount: Number(x.ReqCount ?? 0), errCount: Number(x.ErrCount ?? 0),
      avgLatency: Math.round(Number(x.AvgLatency ?? 0)), maxLatency: Number(x.MaxLatency ?? 0),
      lastAt: new Date(x.LastAt as string).toISOString(),
    }));
  }

  async errors(from: string, to: string, limit: number): Promise<ErrorRow[]> {
    const r = await this.mssql.request()
      .input('from', sql.DateTime, new Date(from)).input('to', sql.DateTime, new Date(to))
      .input('limit', sql.Int, Math.min(Math.max(limit, 1), 500))
      .query(`
        SELECT TOP (@limit) CreatedAt, Route, StatusCode,
               ISNULL(ErrCode,'') AS ErrCode, ISNULL(ErrMessage,'') AS ErrMessage, ISNULL(RequestId,'') AS RequestId
        FROM EVDM_WebMonitorEvent
        WHERE EventType='ERR' AND CreatedAt >= @from AND CreatedAt < @to
        ORDER BY EventSeq DESC`);
    return (r.recordset as Record<string, unknown>[]).map((x) => ({
      createdAt: new Date(x.CreatedAt as string).toISOString(), route: String(x.Route),
      statusCode: Number(x.StatusCode ?? 0), errCode: String(x.ErrCode), errMessage: String(x.ErrMessage),
      requestId: String(x.RequestId),
    }));
  }

  async timeseries(from: string, to: string, bucket: 'hour' | 'day'): Promise<BucketRow[]> {
    const len = bucket === 'day' ? 10 : 13; // yyyy-mm-dd | yyyy-mm-ddThh
    const r = await this.mssql.request()
      .input('from', sql.DateTime, new Date(from)).input('to', sql.DateTime, new Date(to))
      .query(`
        SELECT CONVERT(CHAR(${len}), CreatedAt, 126) AS Bucket,
          SUM(CASE WHEN EventType='REQ' THEN 1 ELSE 0 END) AS ReqCount,
          SUM(CASE WHEN EventType='ERR' THEN 1 ELSE 0 END) AS ErrCount
        FROM EVDM_WebMonitorEvent
        WHERE CreatedAt >= @from AND CreatedAt < @to
        GROUP BY CONVERT(CHAR(${len}), CreatedAt, 126)
        ORDER BY Bucket`);
    return (r.recordset as Record<string, unknown>[]).map((x) => ({
      bucket: String(x.Bucket), reqCount: Number(x.ReqCount ?? 0), errCount: Number(x.ErrCount ?? 0),
    }));
  }
}
