import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { validateItems, validateSchedule } from '../rules/template-rules';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { TemplateVerRow } from '../template-ver/dto/template-ver.dto';

const DEFAULT_COMPANY_SEQ = 1;

export interface HubStepsCounts {
  locations: number;
  processes: number;
  procTypes: number;
  procTypesWithoutItems: number;
  mappings: number;
  templates: number;
  templatesWithoutItems: number;
  schedules: number;
}

export interface HubViolationEntry {
  templateSeq: number;
  templateName: string;
  rule: 'R1' | 'R2';
  count: number;
}

export interface HubUsageEntry {
  templateSeq: number;
  templateName: string;
  planCount: number;
  startedPlanCount: number;
  version: number | null;
  status: string | null;
}

export interface HubSummary {
  steps: HubStepsCounts;
  violations: HubViolationEntry[];
  usage: HubUsageEntry[];
}

interface StepsRow {
  Locations: number;
  Processes: number;
  ProcTypes: number;
  ProcTypesWithoutItems: number;
  Mappings: number;
  Templates: number;
  TemplatesWithoutItems: number;
  Schedules: number;
}

interface UsageRow {
  TemplateSeq: number;
  TemplateName: string;
  PlanCount: number;
  StartedPlanCount: number;
}

interface ItemRow {
  TemplateSeq: number;
  ProcNo: number;
  ToProcNo: number;
  IsLastProc: string;
}

interface ScheduleRow {
  TemplateSeq: number;
  WorkStrDay: string;
  WorkEndDay: string;
  WorkerQty: number | null;
}

/**
 * POP 공정 메타 등록 5단계 체인(로케이션→공정→공정흐름→매핑→템플릿) 집계 허브 — 조회 전용, 쓰기 없음.
 * EVDM_TPDPOPTemplateVer는 DDL 게이트 대기 중이라 OBJECT_ID로 존재를 먼저 확인 후에만
 * TemplateVerRepository.listAll()을 호출한다 — 테이블 부재 시 usage.version/status는 null,
 * DDL 게이트와 무관하게 허브가 항상 뜬다(브리프 §요구사항).
 */
@Injectable()
export class HubRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly templateVer: TemplateVerRepository,
  ) {}

  async summary(): Promise<HubSummary> {
    const [steps, usage, violations] = await Promise.all([
      this.loadSteps(),
      this.loadUsage(),
      this.loadViolations(),
    ]);
    return { steps, usage, violations };
  }

  /** §3.1 6단계 카드 카운트 — 단일 라운드트립(스칼라 서브쿼리). */
  private async loadSteps(): Promise<HubStepsCounts> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .query(`
        -- HUB_STEPS
        SELECT
          (SELECT COUNT(*) FROM EVDM_TPDPOPLocation WHERE CompanySeq = @CompanySeq) AS Locations,
          (SELECT COUNT(*) FROM EVDM_TPDPOPBaseProcess WHERE CompanySeq = @CompanySeq) AS Processes,
          (SELECT COUNT(*) FROM EVDM_TPDPOPProcType WHERE CompanySeq = @CompanySeq) AS ProcTypes,
          (SELECT COUNT(*) FROM EVDM_TPDPOPProcType PT
             WHERE PT.CompanySeq = @CompanySeq
               AND NOT EXISTS (
                 SELECT 1 FROM EVDM_TPDPOPProcTypeItem PTI
                  WHERE PTI.CompanySeq = PT.CompanySeq AND PTI.ProcTypeSeq = PT.ProcTypeSeq
               )) AS ProcTypesWithoutItems,
          (SELECT COUNT(*) FROM EVDM_TPDPOPLocationProc WHERE CompanySeq = @CompanySeq) AS Mappings,
          (SELECT COUNT(*) FROM EVDM_TPDPOPTemplate WHERE CompanySeq = @CompanySeq) AS Templates,
          (SELECT COUNT(*) FROM EVDM_TPDPOPTemplate T
             WHERE T.CompanySeq = @CompanySeq
               AND NOT EXISTS (
                 SELECT 1 FROM EVDM_TPDPOPTemplateItem TI
                  WHERE TI.CompanySeq = T.CompanySeq AND TI.TemplateSeq = T.TemplateSeq
               )) AS TemplatesWithoutItems,
          (SELECT COUNT(*) FROM EVDM_TPDPOPTemplatePlan WHERE CompanySeq = @CompanySeq) AS Schedules
      `);
    const row = (r.recordset?.[0] ?? {}) as Partial<StepsRow>;
    return {
      locations: Number(row.Locations ?? 0),
      processes: Number(row.Processes ?? 0),
      procTypes: Number(row.ProcTypes ?? 0),
      procTypesWithoutItems: Number(row.ProcTypesWithoutItems ?? 0),
      mappings: Number(row.Mappings ?? 0),
      templates: Number(row.Templates ?? 0),
      templatesWithoutItems: Number(row.TemplatesWithoutItems ?? 0),
      schedules: Number(row.Schedules ?? 0),
    };
  }

  /** 템플릿별 사용 계획 수 + 시작 계획 수(스펙 §2.3-b 4키 공식) + Ver 존재 시 version/status 조인. */
  private async loadUsage(): Promise<HubUsageEntry[]> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .query(`
        -- HUB_USAGE
        SELECT T.TemplateSeq, T.TemplateName,
               COUNT(DISTINCT P.ProdPlanSeq) AS PlanCount,
               COUNT(DISTINCT CASE WHEN W.ProdPlanSeq IS NOT NULL THEN P.ProdPlanSeq END) AS StartedPlanCount
        FROM EVDM_TPDPOPTemplate T
        LEFT JOIN EVDM_TPDPOPDailyProdPlan P
          ON P.CompanySeq = T.CompanySeq AND P.TemplateSeq = T.TemplateSeq
        LEFT JOIN EVDM_TPDPOPDailyWork W
          ON W.CompanySeq = P.CompanySeq AND W.ProdPlanSeq = P.ProdPlanSeq
         AND W.PoPProcSeq = P.PoPProcSeq AND W.ProcTypeSeq = P.ProcTypeSeq AND W.ProcSeq = P.ProcSeq
        WHERE T.CompanySeq = @CompanySeq
        GROUP BY T.TemplateSeq, T.TemplateName
      `);
    const rows = (r.recordset ?? []) as UsageRow[];
    const verByTemplate = await this.loadVerByTemplate();

    return rows.map((row) => {
      const ver = verByTemplate.get(row.TemplateSeq) ?? null;
      return {
        templateSeq: row.TemplateSeq,
        templateName: row.TemplateName,
        planCount: Number(row.PlanCount),
        startedPlanCount: Number(row.StartedPlanCount),
        version: ver ? ver.Version : null,
        status: ver ? ver.Status : null,
      };
    });
  }

  /** EVDM_TPDPOPTemplateVer 부재 시 빈 Map(→ usage.version/status 전부 null) — listAll() 미호출. */
  private async loadVerByTemplate(): Promise<Map<number, TemplateVerRow>> {
    const exists = await this.templateVerTableExists();
    if (!exists) return new Map();

    const rows = await this.templateVer.listAll();
    const map = new Map<number, TemplateVerRow>();
    for (const row of rows) {
      const current = map.get(row.TemplateSeq);
      if (!current || row.Version > current.Version) map.set(row.TemplateSeq, row);
    }
    return map;
  }

  private async templateVerTableExists(): Promise<boolean> {
    const r = await this.mssql
      .request()
      .query(`-- HUB_VER_EXISTS\nSELECT OBJECT_ID('EVDM_TPDPOPTemplateVer') AS oid`);
    const oid = (r.recordset?.[0] as { oid: number | null } | undefined)?.oid;
    return oid != null;
  }

  /** 템플릿별 R1(Item 체인)·R2(TemplatePlan 일정) 위반 집계 — Task 1 순수 함수 재사용, 그룹당 1회 호출. */
  private async loadViolations(): Promise<HubViolationEntry[]> {
    const [items, schedules, names] = await Promise.all([
      this.loadAllItems(),
      this.loadAllSchedules(),
      this.loadTemplateNames(),
    ]);

    const violations: HubViolationEntry[] = [];

    for (const [templateSeq, rows] of groupByTemplateSeq(items)) {
      const result = validateItems(
        rows.map((row) => ({ ProcNo: row.ProcNo, ToProcNo: row.ToProcNo, IsLastProc: row.IsLastProc })),
      );
      if (result.length > 0) {
        violations.push({
          templateSeq,
          templateName: names.get(templateSeq) ?? '',
          rule: 'R1',
          count: result.length,
        });
      }
    }

    for (const [templateSeq, rows] of groupByTemplateSeq(schedules)) {
      const result = validateSchedule(
        rows.map((row) => ({ WorkStrDay: row.WorkStrDay, WorkEndDay: row.WorkEndDay, WorkerQty: row.WorkerQty })),
      );
      if (result.length > 0) {
        violations.push({
          templateSeq,
          templateName: names.get(templateSeq) ?? '',
          rule: 'R2',
          count: result.length,
        });
      }
    }

    return violations;
  }

  private async loadAllItems(): Promise<ItemRow[]> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .query(`
        -- HUB_ITEMS
        SELECT TemplateSeq, ProcNo, ToProcNo, IsLastProc
        FROM EVDM_TPDPOPTemplateItem
        WHERE CompanySeq = @CompanySeq
        ORDER BY TemplateSeq, Serl
      `);
    return (r.recordset ?? []) as ItemRow[];
  }

  private async loadAllSchedules(): Promise<ScheduleRow[]> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .query(`
        -- HUB_SCHEDULES
        SELECT TemplateSeq, WorkStrDay, WorkEndDay, WorkerQty
        FROM EVDM_TPDPOPTemplatePlan
        WHERE CompanySeq = @CompanySeq
      `);
    return (r.recordset ?? []) as ScheduleRow[];
  }

  private async loadTemplateNames(): Promise<Map<number, string>> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .query(`
        -- HUB_TEMPLATE_NAMES
        SELECT TemplateSeq, TemplateName
        FROM EVDM_TPDPOPTemplate
        WHERE CompanySeq = @CompanySeq
      `);
    const rows = (r.recordset ?? []) as { TemplateSeq: number; TemplateName: string }[];
    return new Map(rows.map((row) => [row.TemplateSeq, row.TemplateName]));
  }
}

function groupByTemplateSeq<T extends { TemplateSeq: number }>(rows: T[]): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const row of rows) {
    const list = map.get(row.TemplateSeq);
    if (list) list.push(row);
    else map.set(row.TemplateSeq, [row]);
  }
  return map;
}
