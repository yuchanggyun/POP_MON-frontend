import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { WhStockQueryDto } from './dto/request/wh-stock.query.dto';
import { ComboRow, WhStockRepository } from './wh-stock.repository';
import { assembleStock, RawCellRow, RawFixedRow, RawSummaryRow, RawTitleRow, StockResult } from './wh-stock.util';

@Injectable()
export class WhStockProcRepository extends WhStockRepository {
  constructor(private readonly mssql: MssqlService, private readonly logger: PinoLogger) {
    super();
    this.logger.setContext(WhStockProcRepository.name);
  }

  private mapCombo(rs: Record<string, unknown>[], seqKey: string, nameKey: string): ComboRow[] {
    return rs.map((r) => ({ seq: Number(r[seqKey]), name: String(r[nameKey] ?? '').trim() }));
  }

  async fetchBizUnits(): Promise<ComboRow[]> {
    const r = await this.mssql.request().query(
      `SELECT BizUnit, BizUnitName FROM _TDABizUnit WITH(NOLOCK)
        WHERE CompanySeq = 1 AND IsUse = '1' ORDER BY BizUnit`);
    return this.mapCombo(r.recordset, 'BizUnit', 'BizUnitName');
  }

  async fetchWhKinds(): Promise<ComboRow[]> {
    const r = await this.mssql.request().query(
      `SELECT MinorSeq, MinorName FROM _TDASMinor WITH(NOLOCK)
        WHERE CompanySeq = 1 AND MajorSeq = 8002 AND ISNULL(IsUse, '1') <> '0'
        ORDER BY MinorSort, MinorName`);
    return this.mapCombo(r.recordset, 'MinorSeq', 'MinorName');
  }

  async fetchWarehouses(bizUnit: number): Promise<ComboRow[]> {
    const r = await this.mssql.request().input('bizUnit', sql.Int, bizUnit).query(
      `SELECT WHSeq, WHName FROM _TDAWH WITH(NOLOCK)
        WHERE CompanySeq = 1 AND ISNULL(IsNotUse, '0') <> '1'
          AND ( @bizUnit = 0 OR BizUnit = @bizUnit )
        ORDER BY SortSeq, WHName`);
    return this.mapCombo(r.recordset, 'WHSeq', 'WHName');
  }

  async fetchItemAssets(): Promise<ComboRow[]> {
    const r = await this.mssql.request().query(
      `SELECT AssetSeq, AssetName FROM _TDAItemAsset WITH(NOLOCK)
        WHERE CompanySeq = 1 ORDER BY AssetSeq`);
    return this.mapCombo(r.recordset, 'AssetSeq', 'AssetName');
  }

  /** 품목분류 콤보 — 원본 SP와 동일한 UMinor 체인(실측 §1) 기준 DISTINCT */
  async fetchItemClasses(level: 'L' | 'M' | 'S', parentSeq: number): Promise<ComboRow[]> {
    const sqlByLevel: Record<string, string> = {
      // 소분류: 품목에 실제 매핑된 분류만
      S: `SELECT DISTINCT C.MinorSeq AS Seq, C.MinorName AS Name
            FROM _TDAItemClass B WITH(NOLOCK)
            JOIN _TDAUMinor C WITH(NOLOCK) ON B.UMItemClass = C.MinorSeq AND B.CompanySeq = C.CompanySeq AND C.IsUse = '1'
           WHERE B.CompanySeq = 1 AND B.UMajorItemClass IN (2001, 2004)
             AND ( @parentSeq = 0 OR EXISTS (
                   SELECT 1 FROM _TDAUMinorValue D WITH(NOLOCK)
                    WHERE D.MinorSeq = C.MinorSeq AND D.MajorSeq = C.MajorSeq AND D.CompanySeq = C.CompanySeq
                      AND D.Serl IN (1001, 2001) AND D.ValueSeq = @parentSeq ) )
           ORDER BY C.MinorName`,
      // 중분류: 소분류의 상위(ValueSeq) 집합
      M: `SELECT DISTINCT E.MinorSeq AS Seq, E.MinorName AS Name
            FROM _TDAUMinorValue D WITH(NOLOCK)
            JOIN _TDAUMinor E WITH(NOLOCK) ON D.ValueSeq = E.MinorSeq AND D.CompanySeq = E.CompanySeq AND E.IsUse = '1'
           WHERE D.CompanySeq = 1 AND D.Serl IN (1001, 2001)
             AND ( @parentSeq = 0 OR EXISTS (
                   SELECT 1 FROM _TDAUMinorValue F WITH(NOLOCK)
                    WHERE F.MinorSeq = E.MinorSeq AND F.MajorSeq = E.MajorSeq AND F.CompanySeq = E.CompanySeq
                      AND F.Serl = 2001 AND F.ValueSeq = @parentSeq ) )
           ORDER BY E.MinorName`,
      // 대분류: 중분류의 상위 집합
      L: `SELECT DISTINCT G.MinorSeq AS Seq, G.MinorName AS Name
            FROM _TDAUMinorValue F WITH(NOLOCK)
            JOIN _TDAUMinor G WITH(NOLOCK) ON F.ValueSeq = G.MinorSeq AND F.CompanySeq = G.CompanySeq AND G.IsUse = '1'
           WHERE F.CompanySeq = 1 AND F.Serl = 2001
           ORDER BY G.MinorName`,
    };
    const r = await this.mssql.request().input('parentSeq', sql.Int, parentSeq).query(sqlByLevel[level]);
    return this.mapCombo(r.recordset, 'Seq', 'Name');
  }

  async fetchStock(q: WhStockQueryDto): Promise<StockResult> {
    const req = this.mssql.request();
    req.input('CompanySeq', sql.Int, 1);
    req.input('BizUnit', sql.Int, q.bizUnit);
    req.input('FactUnit', sql.Int, q.factUnit ?? 0);
    req.input('DateFr', sql.NChar(8), q.dateFr);
    req.input('DateTo', sql.NChar(8), q.dateTo);
    req.input('WHSeq', sql.Int, q.whSeq ?? 0);
    req.input('FunctionWHSeq', sql.Int, 0);
    req.input('SMWHKind', sql.Int, q.smWHKind ?? 0);
    req.input('AssetSeq', sql.Int, q.assetSeq ?? 0);
    req.input('ItemName', sql.NVarChar(200), q.itemName ?? '');
    req.input('ItemNo', sql.NVarChar(100), q.itemNo ?? '');
    req.input('Spec', sql.NVarChar(100), q.spec ?? '');
    req.input('ItemSeq', sql.Int, 0);
    req.input('CustSeq', sql.Int, 0);
    req.input('ConvUnitSeq', sql.Int, 0);
    req.input('IsUnitQry', sql.NChar(1), q.isUnitQry === '1' ? '1' : '');
    req.input('IsSubDisplay', sql.NChar(1), '');
    req.input('QryType', sql.NChar(1), q.qryType === 'B' ? 'B' : 'S');
    req.input('IsSetItem', sql.NChar(1), '');
    req.input('IsTrustCust', sql.NChar(1), '');
    req.input('WHCustSeq', sql.Int, 0);
    req.input('MngDeptSeq', sql.Int, 0);
    req.input('ItemClassLSeq', sql.Int, q.itemClassLSeq ?? 0);
    req.input('ItemClassMSeq', sql.Int, q.itemClassMSeq ?? 0);
    req.input('ItemClassSSeq', sql.Int, q.itemClassSSeq ?? 0);
    req.input('CategorySeq', sql.Int, q.categorySeq ?? 0);

    const startedAt = Date.now();
    const result = await req.execute('EVDM_SLGWHStockListCategoryQuery_WEB');
    const [titles, fixed, cells, summary] = result.recordsets as unknown as [
      RawTitleRow[] | undefined, RawFixedRow[] | undefined,
      RawCellRow[] | undefined, RawSummaryRow[] | undefined,
    ];
    this.logger.debug(
      { event: 'parts.wh-stock.sp', elapsedMs: Date.now() - startedAt,
        rows: (result.recordsets as unknown[][]).map((r) => r.length) },
      'wh-stock SP executed');
    return assembleStock(titles, fixed, cells, summary);
  }
}
