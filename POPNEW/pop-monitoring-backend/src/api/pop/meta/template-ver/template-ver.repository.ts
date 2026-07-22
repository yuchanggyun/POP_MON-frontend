import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  InsertApplyParams,
  InsertVerParams,
  TemplateVerRow,
  TemplateVerUpdateStatus,
} from './dto/template-ver.dto';

const INSERT_STATUSES = new Set(['D', 'A']);
const UPDATE_STATUSES = new Set(['A', 'R']);

const SELECT_COLS =
  'VerSeq, CompanySeq, TemplateSeq, RootSeq, Version, SourceSeq, RTRIM(Status) AS Status, RevisionNote';

/**
 * TemplateVer/TemplateApply 사이드카 repository.
 * 테이블 미생성(DDL 게이트 대기) — 컬럼 계약은 dto/template-ver.dto.ts 헤더 주석 참조.
 * CompanySeq는 항상 1(DEFAULT_COMPANY_SEQ, 기존 repo 관행).
 */
@Injectable()
export class TemplateVerRepository {
  private readonly DEFAULT_COMPANY_SEQ = 1;

  constructor(private readonly mssql: MssqlService) {}

  /** TemplateSeq(실제 materialize된 화면5 템플릿 키)로 단건 조회. 없으면 null. */
  async findByTemplate(templateSeq: number): Promise<TemplateVerRow | null> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, this.DEFAULT_COMPANY_SEQ)
      .input('TemplateSeq', sql.Int, templateSeq)
      .query(`
        SELECT ${SELECT_COLS}
          FROM EVDM_TPDPOPTemplateVer
         WHERE CompanySeq = @CompanySeq AND TemplateSeq = @TemplateSeq
      `);
    const rows = (r.recordset ?? []) as TemplateVerRow[];
    return rows[0] ?? null;
  }

  /** RootSeq(버전 계보) 전체 조회 — Version DESC(최신 우선). */
  async findLineage(rootSeq: number): Promise<TemplateVerRow[]> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, this.DEFAULT_COMPANY_SEQ)
      .input('RootSeq', sql.Int, rootSeq)
      .query(`
        SELECT ${SELECT_COLS}
          FROM EVDM_TPDPOPTemplateVer
         WHERE CompanySeq = @CompanySeq AND RootSeq = @RootSeq
         ORDER BY Version DESC
      `);
    return (r.recordset ?? []) as TemplateVerRow[];
  }

  /** 전체 버전 목록 조회. */
  async listAll(): Promise<TemplateVerRow[]> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, this.DEFAULT_COMPANY_SEQ)
      .query(`
        SELECT ${SELECT_COLS}
          FROM EVDM_TPDPOPTemplateVer
         WHERE CompanySeq = @CompanySeq
         ORDER BY RootSeq, Version DESC
      `);
    return (r.recordset ?? []) as TemplateVerRow[];
  }

  /** 새 버전행 삽입 — 반환값은 신규 VerSeq. status는 D(초안)/A(활성)만 허용(R은 updateStatus 경유). */
  async insertVer(p: InsertVerParams): Promise<number> {
    if (!INSERT_STATUSES.has(p.status)) {
      throw new BadRequestException(
        `insertVer: status는 'D'|'A'만 허용 — 입력값: ${String(p.status)}`,
      );
    }
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, this.DEFAULT_COMPANY_SEQ)
      .input('TemplateSeq', sql.Int, p.templateSeq)
      .input('RootSeq', sql.Int, p.rootSeq)
      .input('Version', sql.Int, p.version)
      .input('SourceSeq', sql.Int, p.sourceSeq)
      .input('Status', sql.NChar(2), p.status)
      .input('RevisionNote', sql.NVarChar(400), p.note)
      .input('UserSeq', sql.Int, p.userSeq)
      .query(`
        INSERT INTO EVDM_TPDPOPTemplateVer
            (CompanySeq, TemplateSeq, RootSeq, Version, SourceSeq, Status, RevisionNote, LastUserSeq)
        OUTPUT INSERTED.VerSeq
        VALUES (@CompanySeq, @TemplateSeq, @RootSeq, @Version, @SourceSeq, @Status, @RevisionNote, @UserSeq)
      `);
    return Number(r.recordset[0].VerSeq);
  }

  /** 상태 전이 — A(활성화)/R(폐기)만 허용. 대상 행이 없으면(0행 갱신) NotFoundException(이전엔 무음 no-op). */
  async updateStatus(
    templateSeq: number,
    status: TemplateVerUpdateStatus,
    userSeq: number,
  ): Promise<void> {
    if (!UPDATE_STATUSES.has(status)) {
      throw new BadRequestException(
        `updateStatus: status는 'A'|'R'만 허용 — 입력값: ${String(status)}`,
      );
    }
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, this.DEFAULT_COMPANY_SEQ)
      .input('TemplateSeq', sql.Int, templateSeq)
      .input('Status', sql.NChar(2), status)
      .input('UserSeq', sql.Int, userSeq)
      .query(`
        UPDATE EVDM_TPDPOPTemplateVer
           SET Status = @Status, LastUserSeq = @UserSeq, LastDateTime = GETDATE()
         WHERE CompanySeq = @CompanySeq AND TemplateSeq = @TemplateSeq
      `);
    const affected = Array.isArray(r.rowsAffected) ? Number(r.rowsAffected[0] ?? 0) : 0;
    if (affected === 0) {
      throw new NotFoundException(
        `updateStatus: TemplateSeq=${templateSeq}에 해당하는 Ver 행이 없습니다`,
      );
    }
  }

  /**
   * 개정 보상 삭제 — status='D'(초안)인 행만 지운다(WHERE Status='D' 가드로 활성화(A)/폐기(R) 행은
   * 절대 삭제 못함). 이 사이드카 테이블은 ERP 테이블(MERGE-only 계약)과 달리 직접 DELETE가 허용된다.
   * StudioService.revise()가 스케줄 복제 실패 시 insertVer로 만든 초안행을 되돌리는 용도로만 호출한다.
   */
  async deleteVer(templateSeq: number): Promise<void> {
    await this.mssql
      .request()
      .input('CompanySeq', sql.Int, this.DEFAULT_COMPANY_SEQ)
      .input('TemplateSeq', sql.Int, templateSeq)
      .query(`
        DELETE FROM EVDM_TPDPOPTemplateVer
         WHERE CompanySeq = @CompanySeq AND TemplateSeq = @TemplateSeq AND Status = 'D'
      `);
  }

  /** EVDM_TPDPOPTemplateVer 존재 여부 — DDL 백필 전(테이블 미생성)을 다른 repository가 조용히 폭발하지 않게 확인. */
  async tableExists(): Promise<boolean> {
    const r = await this.mssql
      .request()
      .query(`-- TEMPLATE_VER_EXISTS\nSELECT OBJECT_ID('EVDM_TPDPOPTemplateVer') AS oid`);
    const oid = (r.recordset?.[0] as { oid: number | null } | undefined)?.oid;
    return oid != null;
  }

  /**
   * 템플릿 적용 이력 삽입. tx가 지정되면 mssql.request() 대신 new sql.Request(tx)로 실행 —
   * Task 6이 교체 트랜잭션 내부에서 호출할 때 사용.
   */
  async insertApply(p: InsertApplyParams, tx?: sql.Transaction): Promise<void> {
    const request = tx ? new sql.Request(tx) : this.mssql.request();
    await request
      .input('CompanySeq', sql.Int, this.DEFAULT_COMPANY_SEQ)
      .input('ProdPlanSeq', sql.Int, p.prodPlanSeq)
      .input('PoPProcSeq', sql.Int, p.popProcSeq)
      .input('FromTemplateSeq', sql.Int, p.fromTemplateSeq)
      .input('ToTemplateSeq', sql.Int, p.toTemplateSeq)
      .input('KeptSteps', sql.Int, p.kept)
      .input('ReplacedSteps', sql.Int, p.replaced)
      .input('AddedSteps', sql.Int, p.added)
      .input('UserSeq', sql.Int, p.userSeq)
      .query(`
        INSERT INTO EVDM_TPDPOPTemplateApply
            (CompanySeq, ProdPlanSeq, PoPProcSeq, FromTemplateSeq, ToTemplateSeq,
             KeptSteps, ReplacedSteps, AddedSteps, LastUserSeq)
        VALUES (@CompanySeq, @ProdPlanSeq, @PoPProcSeq, @FromTemplateSeq, @ToTemplateSeq,
             @KeptSteps, @ReplacedSteps, @AddedSteps, @UserSeq)
      `);
  }
}
