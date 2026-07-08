import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { CategoryBodyDto } from './dto/request/category.dto';
import { CategoryRow, ItemCategoryRepository } from './item-category.repository';

const MASTER_COLS = `CategorySeq, CategoryCode, StockPolicy, RiskLevel, LifeCycle,
                     ExampleAT, ExampleDR, ExampleCP, Remark, SortSeq, IsUse`;

/** 마스터 스냅샷을 Log로 복사 (A/U/D 공통, 트랜잭션 내에서 호출) */
const LOG_MASTER_SQL = `
  INSERT INTO EVDM_TDAItemCategoryLog
      (WorkingTag, LogUserSeq, CompanySeq, ${MASTER_COLS})
  SELECT @tag, @userSeq, CompanySeq, ${MASTER_COLS}
    FROM EVDM_TDAItemCategory WHERE CompanySeq = 1 AND CategorySeq = @categorySeq`;

@Injectable()
export class ItemCategoryProcRepository extends ItemCategoryRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ItemCategoryProcRepository.name);
  }

  private userSeqOr(userSeq: number): number {
    return userSeq > 0 ? userSeq : Number(this.config.get('PARTS_CATEGORY_USER_SEQ') ?? 0);
  }

  async fetchCategories(): Promise<CategoryRow[]> {
    const r = await this.mssql.request().query(`
      SELECT C.CategorySeq, C.CategoryCode,
             ISNULL(C.StockPolicy,'') AS StockPolicy, ISNULL(C.RiskLevel,'') AS RiskLevel,
             ISNULL(C.LifeCycle,'') AS LifeCycle, ISNULL(C.ExampleAT,'') AS ExampleAT,
             ISNULL(C.ExampleDR,'') AS ExampleDR, ISNULL(C.ExampleCP,'') AS ExampleCP,
             ISNULL(C.Remark,'') AS Remark, C.SortSeq, C.IsUse,
             (SELECT COUNT(*) FROM EVDM_TDAItemCategoryItem M
               WHERE M.CompanySeq = C.CompanySeq AND M.CategorySeq = C.CategorySeq) AS ItemCount
        FROM EVDM_TDAItemCategory AS C
       WHERE C.CompanySeq = 1
       ORDER BY C.SortSeq, C.CategoryCode`);
    return (r.recordset as Record<string, unknown>[]).map((x) => ({
      categorySeq: Number(x.CategorySeq), categoryCode: String(x.CategoryCode).trim(),
      stockPolicy: String(x.StockPolicy), riskLevel: String(x.RiskLevel),
      lifeCycle: String(x.LifeCycle), exampleAT: String(x.ExampleAT),
      exampleDR: String(x.ExampleDR), exampleCP: String(x.ExampleCP),
      remark: String(x.Remark), sortSeq: Number(x.SortSeq),
      isUse: String(x.IsUse).trim(), itemCount: Number(x.ItemCount),
    }));
  }

  async createCategory(body: CategoryBodyDto, userSeq: number): Promise<number> {
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      const dup = await new sql.Request(tx)
        .input('code', sql.NVarChar(20), body.categoryCode.trim())
        .query(`SELECT 1 FROM EVDM_TDAItemCategory WITH (UPDLOCK, HOLDLOCK)
                 WHERE CompanySeq = 1 AND CategoryCode = @code`);
      if (dup.recordset.length) throw new ConflictException(`카테고리 코드 중복: ${body.categoryCode}`);

      const req = this.bindBody(new sql.Request(tx), body)
        .input('userSeq', sql.Int, this.userSeqOr(userSeq));
      const ins = await req.query(`
        DECLARE @new INT
        SELECT @new = ISNULL(MAX(CategorySeq), 0) + 1
          FROM EVDM_TDAItemCategory WITH (UPDLOCK, HOLDLOCK) WHERE CompanySeq = 1
        INSERT INTO EVDM_TDAItemCategory
            (CompanySeq, CategorySeq, CategoryCode, StockPolicy, RiskLevel, LifeCycle,
             ExampleAT, ExampleDR, ExampleCP, Remark, SortSeq, IsUse, LastUserSeq)
        VALUES (1, @new, @code, @stockPolicy, @riskLevel, @lifeCycle,
             @exampleAT, @exampleDR, @exampleCP, @remark, @sortSeq, @isUse, @userSeq)
        SELECT @new AS NewSeq`);
      const newSeq = Number(ins.recordset[0].NewSeq);
      await new sql.Request(tx)
        .input('tag', sql.NChar(1), 'A').input('userSeq', sql.Int, this.userSeqOr(userSeq))
        .input('categorySeq', sql.Int, newSeq).query(LOG_MASTER_SQL);
      await tx.commit();
      return newSeq;
    } catch (e) {
      try {
        await tx.rollback();
      } catch {
        // begin 실패/이미 롤백된 경우 무시
      }
      throw e;
    }
  }

  async updateCategory(categorySeq: number, body: CategoryBodyDto, userSeq: number): Promise<void> {
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      const req = this.bindBody(new sql.Request(tx), body)
        .input('categorySeq', sql.Int, categorySeq)
        .input('userSeq', sql.Int, this.userSeqOr(userSeq));
      const upd = await req.query(`
        UPDATE EVDM_TDAItemCategory
           SET CategoryCode = @code, StockPolicy = @stockPolicy, RiskLevel = @riskLevel,
               LifeCycle = @lifeCycle, ExampleAT = @exampleAT, ExampleDR = @exampleDR,
               ExampleCP = @exampleCP, Remark = @remark, SortSeq = @sortSeq, IsUse = @isUse,
               LastUserSeq = @userSeq, LastDateTime = GETDATE()
         WHERE CompanySeq = 1 AND CategorySeq = @categorySeq
        SELECT @@ROWCOUNT AS N`);
      if (Number(upd.recordset[0].N) === 0) throw new NotFoundException(`카테고리 없음: ${categorySeq}`);
      await new sql.Request(tx)
        .input('tag', sql.NChar(1), 'U').input('userSeq', sql.Int, this.userSeqOr(userSeq))
        .input('categorySeq', sql.Int, categorySeq).query(LOG_MASTER_SQL);
      await tx.commit();
    } catch (e) {
      try {
        await tx.rollback();
      } catch {
        // begin 실패/이미 롤백된 경우 무시
      }
      throw e;
    }
  }

  async deleteCategory(categorySeq: number, userSeq: number): Promise<void> {
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      const used = await new sql.Request(tx).input('categorySeq', sql.Int, categorySeq)
        .query(`SELECT COUNT(*) AS N FROM EVDM_TDAItemCategoryItem WITH (HOLDLOCK)
                 WHERE CompanySeq = 1 AND CategorySeq = @categorySeq`);
      const n = Number(used.recordset[0].N);
      if (n > 0) throw new ConflictException(`매핑 품목 ${n}건 존재 — 해제 후 삭제하세요`);
      // 삭제 전 스냅샷을 D로 Log
      await new sql.Request(tx)
        .input('tag', sql.NChar(1), 'D').input('userSeq', sql.Int, this.userSeqOr(userSeq))
        .input('categorySeq', sql.Int, categorySeq).query(LOG_MASTER_SQL);
      const del = await new sql.Request(tx).input('categorySeq', sql.Int, categorySeq)
        .query(`DELETE FROM EVDM_TDAItemCategory WHERE CompanySeq = 1 AND CategorySeq = @categorySeq
                SELECT @@ROWCOUNT AS N`);
      if (Number(del.recordset[0].N) === 0) throw new NotFoundException(`카테고리 없음: ${categorySeq}`);
      await tx.commit();
    } catch (e) {
      try {
        await tx.rollback();
      } catch {
        // begin 실패/이미 롤백된 경우 무시
      }
      throw e;
    }
  }

  private bindBody(req: sql.Request, body: CategoryBodyDto): sql.Request {
    return req
      .input('code', sql.NVarChar(20), body.categoryCode.trim())
      .input('stockPolicy', sql.NVarChar(100), body.stockPolicy ?? null)
      .input('riskLevel', sql.NVarChar(50), body.riskLevel ?? null)
      .input('lifeCycle', sql.NVarChar(50), body.lifeCycle ?? null)
      .input('exampleAT', sql.NVarChar(200), body.exampleAT ?? null)
      .input('exampleDR', sql.NVarChar(200), body.exampleDR ?? null)
      .input('exampleCP', sql.NVarChar(200), body.exampleCP ?? null)
      .input('remark', sql.NVarChar(500), body.remark ?? null)
      .input('sortSeq', sql.Int, body.sortSeq ?? 0)
      .input('isUse', sql.NChar(1), body.isUse ?? '1');
  }
}
