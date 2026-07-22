import * as sql from 'mssql';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TemplateVerRepository } from './template-ver.repository';
import { TemplateVerRow } from './dto/template-ver.dto';

jest.mock('mssql', () => ({
  Transaction: jest.fn(),
  Request: jest.fn(),
  Int: 'Int',
  NChar: jest.fn((n: number) => `NChar(${n})`),
  NVarChar: jest.fn((n: number) => `NVarChar(${n})`),
}));

function mockRequest(recordset: unknown[] = [], rowsAffected: number[] = [1]) {
  return {
    input: jest.fn().mockReturnThis(),
    query: jest.fn().mockResolvedValue({ recordset, rowsAffected }),
  };
}

function mockMssql(recordset: unknown[] = [], rowsAffected: number[] = [1]) {
  const request = mockRequest(recordset, rowsAffected);
  const mssql = { request: jest.fn(() => request), getPool: jest.fn() };
  return { mssql, request };
}

function inputCalls(request: ReturnType<typeof mockRequest>) {
  return (request.input as jest.Mock).mock.calls as [string, unknown, unknown][];
}

function inputByName(request: ReturnType<typeof mockRequest>) {
  return Object.fromEntries(
    inputCalls(request).map(([name, , value]) => [name, value]),
  );
}

describe('TemplateVerRepository', () => {
  beforeEach(() => {
    (sql.Request as unknown as jest.Mock).mockReset();
    (sql.NChar as unknown as jest.Mock).mockClear();
    (sql.NVarChar as unknown as jest.Mock).mockClear();
  });

  describe('insertVer', () => {
    it('파라미터 바인딩 후 OUTPUT INSERTED.VerSeq를 반환한다', async () => {
      const { mssql, request } = mockMssql([{ VerSeq: 501 }]);
      const repo = new TemplateVerRepository(mssql as never);

      const verSeq = await repo.insertVer({
        templateSeq: 3001,
        rootSeq: 3000,
        version: 2,
        sourceSeq: 3000,
        status: 'D',
        note: '수정본',
        userSeq: 603,
      });

      expect(verSeq).toBe(501);
      const byName = inputByName(request);
      expect(byName.TemplateSeq).toBe(3001);
      expect(byName.RootSeq).toBe(3000);
      expect(byName.Version).toBe(2);
      expect(byName.SourceSeq).toBe(3000);
      expect(byName.Status).toBe('D');
      expect(byName.RevisionNote).toBe('수정본');
      expect(byName.UserSeq).toBe(603);
      expect(byName.CompanySeq).toBe(1);
      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining('OUTPUT INSERTED.VerSeq'),
      );
    });

    it('sourceSeq/note가 null이어도 그대로 바인딩한다', async () => {
      const { mssql, request } = mockMssql([{ VerSeq: 1 }]);
      const repo = new TemplateVerRepository(mssql as never);

      await repo.insertVer({
        templateSeq: 1, rootSeq: 1, version: 1,
        sourceSeq: null, status: 'A', note: null, userSeq: 603,
      });

      const byName = inputByName(request);
      expect(byName.SourceSeq).toBeNull();
      expect(byName.RevisionNote).toBeNull();
    });

    it("status가 'D'/'A' 외 값이면 쿼리 실행 없이 거부한다", async () => {
      const { mssql, request } = mockMssql();
      const repo = new TemplateVerRepository(mssql as never);

      await expect(
        repo.insertVer({
          templateSeq: 1, rootSeq: 1, version: 1,
          sourceSeq: null, status: 'R' as never, note: null, userSeq: 603,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(request.query).not.toHaveBeenCalled();
    });
  });

  describe('updateStatus', () => {
    it("'A'/'R' 외 값이면 거부하고 쿼리를 실행하지 않는다", async () => {
      const { mssql, request } = mockMssql();
      const repo = new TemplateVerRepository(mssql as never);

      await expect(
        repo.updateStatus(3001, 'D' as never, 603),
      ).rejects.toThrow(BadRequestException);
      expect(request.query).not.toHaveBeenCalled();
    });

    it("status='A'는 허용되고 TemplateSeq/UserSeq를 바인딩한다", async () => {
      const { mssql, request } = mockMssql();
      const repo = new TemplateVerRepository(mssql as never);

      await repo.updateStatus(3001, 'A', 603);

      const byName = inputByName(request);
      expect(byName.TemplateSeq).toBe(3001);
      expect(byName.Status).toBe('A');
      expect(byName.UserSeq).toBe(603);
      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE EVDM_TPDPOPTemplateVer'),
      );
    });

    it("status='R'도 허용된다", async () => {
      const { mssql, request } = mockMssql();
      const repo = new TemplateVerRepository(mssql as never);

      await expect(repo.updateStatus(3001, 'R', 603)).resolves.toBeUndefined();
      expect(request.query).toHaveBeenCalledTimes(1);
    });

    it('대상 행이 없으면(rowsAffected 0) NotFoundException을 던진다(이전엔 무음 no-op)', async () => {
      const { mssql } = mockMssql([], [0]);
      const repo = new TemplateVerRepository(mssql as never);

      await expect(repo.updateStatus(9999, 'A', 603)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('rowsAffected가 없는 응답이어도(방어) 0건 취급으로 NotFoundException을 던진다', async () => {
      const request = {
        input: jest.fn().mockReturnThis(),
        query: jest.fn().mockResolvedValue({ recordset: [] }),
      };
      const mssql = { request: jest.fn(() => request), getPool: jest.fn() };
      const repo = new TemplateVerRepository(mssql as never);

      await expect(repo.updateStatus(9999, 'A', 603)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('deleteVer', () => {
    it("CompanySeq/TemplateSeq를 바인딩하고 Status='D' 가드가 포함된 DELETE를 실행한다", async () => {
      const { mssql, request } = mockMssql();
      const repo = new TemplateVerRepository(mssql as never);

      await repo.deleteVer(999);

      const byName = inputByName(request);
      expect(byName.CompanySeq).toBe(1);
      expect(byName.TemplateSeq).toBe(999);
      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM EVDM_TPDPOPTemplateVer'),
      );
      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining("Status = 'D'"),
      );
    });
  });

  describe('tableExists', () => {
    it('OBJECT_ID가 값을 반환하면 true', async () => {
      const { mssql, request } = mockMssql([{ oid: 123456 }]);
      const repo = new TemplateVerRepository(mssql as never);

      await expect(repo.tableExists()).resolves.toBe(true);
      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining("OBJECT_ID('EVDM_TPDPOPTemplateVer')"),
      );
    });

    it('OBJECT_ID가 null이면 false', async () => {
      const { mssql } = mockMssql([{ oid: null }]);
      const repo = new TemplateVerRepository(mssql as never);

      await expect(repo.tableExists()).resolves.toBe(false);
    });
  });

  describe('findLineage', () => {
    it('Version DESC로 정렬 조회하고 recordset을 그대로 반환한다', async () => {
      const rows: TemplateVerRow[] = [
        { VerSeq: 2, CompanySeq: 1, TemplateSeq: 3002, RootSeq: 3000, Version: 2, SourceSeq: 3001, Status: 'A', RevisionNote: null },
        { VerSeq: 1, CompanySeq: 1, TemplateSeq: 3000, RootSeq: 3000, Version: 1, SourceSeq: null, Status: 'R', RevisionNote: null },
      ];
      const { mssql, request } = mockMssql(rows);
      const repo = new TemplateVerRepository(mssql as never);

      const result = await repo.findLineage(3000);

      expect(result).toEqual(rows);
      expect(inputByName(request).RootSeq).toBe(3000);
      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY Version DESC'),
      );
    });
  });

  describe('findByTemplate', () => {
    it('일치하는 행이 없으면 null을 반환한다', async () => {
      const { mssql } = mockMssql([]);
      const repo = new TemplateVerRepository(mssql as never);

      const result = await repo.findByTemplate(9999);

      expect(result).toBeNull();
    });

    it('일치하는 행이 있으면 첫 행을 반환한다', async () => {
      const row: TemplateVerRow = {
        VerSeq: 1, CompanySeq: 1, TemplateSeq: 3000, RootSeq: 3000,
        Version: 1, SourceSeq: null, Status: 'A', RevisionNote: null,
      };
      const { mssql, request } = mockMssql([row]);
      const repo = new TemplateVerRepository(mssql as never);

      const result = await repo.findByTemplate(3000);

      expect(result).toEqual(row);
      expect(inputByName(request).TemplateSeq).toBe(3000);
    });

    it('SELECT에 RTRIM(Status) AS Status가 포함되어 nchar(2) 패딩을 방어한다', async () => {
      const { mssql, request } = mockMssql([]);
      const repo = new TemplateVerRepository(mssql as never);

      await repo.findByTemplate(3000);

      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining('RTRIM(Status) AS Status'),
      );
    });
  });

  describe('listAll', () => {
    it('recordset을 그대로 반환한다', async () => {
      const rows: TemplateVerRow[] = [
        { VerSeq: 1, CompanySeq: 1, TemplateSeq: 3000, RootSeq: 3000, Version: 1, SourceSeq: null, Status: 'A', RevisionNote: null },
      ];
      const { mssql } = mockMssql(rows);
      const repo = new TemplateVerRepository(mssql as never);

      const result = await repo.listAll();

      expect(result).toEqual(rows);
    });
  });

  describe('insertApply', () => {
    it('tx 없이 호출하면 mssql.request()로 파라미터를 바인딩한다', async () => {
      const { mssql, request } = mockMssql();
      const repo = new TemplateVerRepository(mssql as never);

      await repo.insertApply({
        prodPlanSeq: 501, popProcSeq: 42,
        fromTemplateSeq: 3000, toTemplateSeq: 3002,
        kept: 5, replaced: 2, added: 1, userSeq: 603,
      });

      expect(mssql.request).toHaveBeenCalled();
      expect(sql.Request).not.toHaveBeenCalled();
      const byName = inputByName(request);
      expect(byName.ProdPlanSeq).toBe(501);
      expect(byName.PoPProcSeq).toBe(42);
      expect(byName.FromTemplateSeq).toBe(3000);
      expect(byName.ToTemplateSeq).toBe(3002);
      expect(byName.KeptSteps).toBe(5);
      expect(byName.ReplacedSteps).toBe(2);
      expect(byName.AddedSteps).toBe(1);
      expect(byName.UserSeq).toBe(603);
      expect(request.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO EVDM_TPDPOPTemplateApply'),
      );
    });

    it('tx가 지정되면 mssql.request() 대신 new sql.Request(tx)를 사용한다', async () => {
      const { mssql, request: poolRequest } = mockMssql();
      const txRequest = mockRequest();
      (sql.Request as unknown as jest.Mock).mockImplementation(() => txRequest);
      const repo = new TemplateVerRepository(mssql as never);
      const tx = {} as sql.Transaction;

      await repo.insertApply(
        {
          prodPlanSeq: 501, popProcSeq: 42,
          fromTemplateSeq: 3000, toTemplateSeq: 3002,
          kept: 5, replaced: 2, added: 1, userSeq: 603,
        },
        tx,
      );

      expect(sql.Request).toHaveBeenCalledWith(tx);
      expect(mssql.request).not.toHaveBeenCalled();
      expect(poolRequest.query).not.toHaveBeenCalled();
      expect(txRequest.query).toHaveBeenCalledTimes(1);
    });
  });
});
