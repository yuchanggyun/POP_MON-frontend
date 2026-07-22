import { HubRepository } from './hub.repository';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { TemplateVerRow } from '../template-ver/dto/template-ver.dto';
import { validateItems, validateSchedule } from '../rules/template-rules';

jest.mock('../rules/template-rules', () => {
  const actual = jest.requireActual('../rules/template-rules');
  return {
    ...actual,
    validateItems: jest.fn(actual.validateItems),
    validateSchedule: jest.fn(actual.validateSchedule),
  };
});

interface Route {
  marker: string;
  recordset: unknown[];
}

function mockMssql(routes: Route[]) {
  const query = jest.fn((sqlText: string) => {
    const match = routes.find((route) => sqlText.includes(route.marker));
    if (!match) {
      throw new Error(`no mock route for query: ${sqlText.slice(0, 120)}`);
    }
    return Promise.resolve({ recordset: match.recordset });
  });
  const request = { input: jest.fn().mockReturnThis(), query };
  const mssql = { request: jest.fn(() => request), getPool: jest.fn() };
  return { mssql, request, query };
}

const EMPTY_STEPS_ROW = {
  Locations: 1, Processes: 1, ProcTypes: 1, ProcTypesWithoutItems: 0,
  Mappings: 1, Templates: 1, TemplatesWithoutItems: 0, Schedules: 1,
};

describe('HubRepository', () => {
  beforeEach(() => {
    (validateItems as jest.Mock).mockClear();
    (validateSchedule as jest.Mock).mockClear();
  });

  describe('summary — Ver 테이블 부재 경로', () => {
    it('tableExists()가 false면 usage.version/status는 null이고 listAll()은 호출되지 않는다', async () => {
      const { mssql } = mockMssql([
        { marker: 'HUB_STEPS', recordset: [EMPTY_STEPS_ROW] },
        {
          marker: 'HUB_USAGE',
          recordset: [{ TemplateSeq: 33, TemplateName: '템플릿33', PlanCount: 5, StartedPlanCount: 2 }],
        },
        { marker: 'HUB_ITEMS', recordset: [] },
        { marker: 'HUB_SCHEDULES', recordset: [] },
        { marker: 'HUB_TEMPLATE_NAMES', recordset: [] },
      ]);
      const listAll = jest.fn();
      const tableExists = jest.fn().mockResolvedValue(false);
      const templateVer = { listAll, tableExists } as unknown as TemplateVerRepository;
      const repo = new HubRepository(mssql as never, templateVer);

      const result = await repo.summary();

      expect(result.usage).toHaveLength(1);
      expect(result.usage[0]).toEqual({
        templateSeq: 33,
        templateName: '템플릿33',
        planCount: 5,
        startedPlanCount: 2,
        version: null,
        status: null,
      });
      expect(tableExists).toHaveBeenCalledTimes(1);
      expect(listAll).not.toHaveBeenCalled();
    });

    it('tableExists()가 true면 listAll() 결과를 TemplateSeq로 조인해 version/status를 채운다', async () => {
      const { mssql } = mockMssql([
        { marker: 'HUB_STEPS', recordset: [EMPTY_STEPS_ROW] },
        {
          marker: 'HUB_USAGE',
          recordset: [{ TemplateSeq: 33, TemplateName: '템플릿33', PlanCount: 5, StartedPlanCount: 2 }],
        },
        { marker: 'HUB_ITEMS', recordset: [] },
        { marker: 'HUB_SCHEDULES', recordset: [] },
        { marker: 'HUB_TEMPLATE_NAMES', recordset: [] },
      ]);
      const verRow: TemplateVerRow = {
        VerSeq: 1, CompanySeq: 1, TemplateSeq: 33, RootSeq: 30, Version: 2, SourceSeq: 30, Status: 'A', RevisionNote: null,
      };
      const listAll = jest.fn().mockResolvedValue([verRow]);
      const tableExists = jest.fn().mockResolvedValue(true);
      const templateVer = { listAll, tableExists } as unknown as TemplateVerRepository;
      const repo = new HubRepository(mssql as never, templateVer);

      const result = await repo.summary();

      expect(listAll).toHaveBeenCalledTimes(1);
      expect(result.usage[0].version).toBe(2);
      expect(result.usage[0].status).toBe('A');
    });
  });

  describe('summary — violations 집계(템플릿 그룹별)', () => {
    it('validateItems/validateSchedule을 템플릿 그룹당 1회씩 호출하고, 위반 있는 그룹만 결과에 포함한다', async () => {
      // TemplateSeq 10: 유효한 R1 체인(최종행 IsLastProc='1', 자기참조=종단 정상 컨벤션) → 위반 없음
      // TemplateSeq 20: 최종행 없음(둘 다 IsLastProc='0') → R1 위반 2건
      //   (row2 ToProcNo=0인데 집합 내 미실존이라 댕글링 위반 + "최종 공정 없음" 위반)
      const items = [
        { TemplateSeq: 10, ProcNo: 1, ToProcNo: 1, IsLastProc: '1' },
        { TemplateSeq: 20, ProcNo: 1, ToProcNo: 2, IsLastProc: '0' },
        { TemplateSeq: 20, ProcNo: 2, ToProcNo: 0, IsLastProc: '0' },
      ];
      // TemplateSeq 10: 유효 → 위반 없음. TemplateSeq 20: WorkerQty=-1 → R2 위반 1건
      const schedules = [
        { TemplateSeq: 10, WorkStrDay: '1', WorkEndDay: '2', WorkerQty: 5 },
        { TemplateSeq: 20, WorkStrDay: '1', WorkEndDay: '2', WorkerQty: -1 },
      ];
      const { mssql } = mockMssql([
        { marker: 'HUB_STEPS', recordset: [EMPTY_STEPS_ROW] },
        { marker: 'HUB_USAGE', recordset: [] },
        { marker: 'HUB_ITEMS', recordset: items },
        { marker: 'HUB_SCHEDULES', recordset: schedules },
        {
          marker: 'HUB_TEMPLATE_NAMES',
          recordset: [
            { TemplateSeq: 10, TemplateName: 'A템플릿' },
            { TemplateSeq: 20, TemplateName: 'B템플릿' },
          ],
        },
      ]);
      const templateVer = {
        listAll: jest.fn(),
        tableExists: jest.fn().mockResolvedValue(false),
      } as unknown as TemplateVerRepository;
      const repo = new HubRepository(mssql as never, templateVer);

      const result = await repo.summary();

      // 그룹(TemplateSeq 10, 20) 수만큼 정확히 호출 — 전체를 한 번에 합쳐서 검증하지 않는다.
      expect(validateItems).toHaveBeenCalledTimes(2);
      expect(validateSchedule).toHaveBeenCalledTimes(2);

      expect(result.violations).toEqual([
        { templateSeq: 20, templateName: 'B템플릿', rule: 'R1', count: 2 },
        { templateSeq: 20, templateName: 'B템플릿', rule: 'R2', count: 1 },
      ]);
    });
  });

  describe('summary — steps', () => {
    it('스칼라 서브쿼리 결과를 그대로 매핑한다', async () => {
      const { mssql } = mockMssql([
        {
          marker: 'HUB_STEPS',
          recordset: [{
            Locations: 52, Processes: 30, ProcTypes: 12, ProcTypesWithoutItems: 1,
            Mappings: 80, Templates: 42, TemplatesWithoutItems: 3, Schedules: 900,
          }],
        },
        { marker: 'HUB_USAGE', recordset: [] },
        { marker: 'HUB_ITEMS', recordset: [] },
        { marker: 'HUB_SCHEDULES', recordset: [] },
        { marker: 'HUB_TEMPLATE_NAMES', recordset: [] },
      ]);
      const templateVer = {
        listAll: jest.fn(),
        tableExists: jest.fn().mockResolvedValue(false),
      } as unknown as TemplateVerRepository;
      const repo = new HubRepository(mssql as never, templateVer);

      const result = await repo.summary();

      expect(result.steps).toEqual({
        locations: 52, processes: 30, procTypes: 12, procTypesWithoutItems: 1,
        mappings: 80, templates: 42, templatesWithoutItems: 3, schedules: 900,
      });
    });
  });
});
