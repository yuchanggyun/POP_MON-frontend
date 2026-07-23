import * as sql from 'mssql';
import { StdWorktimeProcRepository } from './std-worktime.proc.repository';

/**
 * 브리프 F/H.1(a) 검증: 0건 결과 시 SP가 SQL 오류 156을 던지는 결함을
 * repository가 빈 배열로 흡수하는지(그 외 오류는 rethrow하는지) 확인한다.
 */
describe('StdWorktimeProcRepository', () => {
  function buildRepository(execute: jest.Mock) {
    const request = { input: jest.fn().mockReturnThis(), execute };
    const mssql = { request: jest.fn().mockReturnValue(request) } as any;
    const logger = {
      setContext: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      info: jest.fn(),
    } as any;
    return new StdWorktimeProcRepository(mssql, logger);
  }

  it('SP 오류 156(0건 시 dead ORDER BY 결함)은 빈 배열로 흡수한다', async () => {
    const err = new sql.RequestError(
      "Incorrect syntax near the keyword 'ORDER'.",
      'EREQUEST',
    );
    err.number = 156;
    const execute = jest.fn().mockRejectedValue(err);
    const repo = buildRepository(execute);

    await expect(repo.fetchRows({ factUnit: 3 } as any)).resolves.toEqual([]);
  });

  it('156이 아닌 RequestError는 그대로 rethrow한다', async () => {
    const err = new sql.RequestError('Invalid object name.', 'EREQUEST');
    err.number = 208;
    const execute = jest.fn().mockRejectedValue(err);
    const repo = buildRepository(execute);

    await expect(repo.fetchRows({ factUnit: 3 } as any)).rejects.toBe(err);
  });

  it('정상 결과는 recordset을 camelCase로 매핑해 반환한다', async () => {
    const execute = jest.fn().mockResolvedValue({
      recordset: [
        {
          TemplateSeq: 3,
          ProdPlanNo: 'FE202412010002',
          ModelName: 'ESPVS',
          SerialNo: '2025001',
          Process1: null,
          Process2: null,
          Process3: null,
          Process4: null,
          Process5: null,
        },
      ],
      recordsets: [[{}]],
    });
    const repo = buildRepository(execute);

    await expect(repo.fetchRows({ factUnit: 3 } as any)).resolves.toEqual([
      {
        templateSeq: 3,
        prodPlanNo: 'FE202412010002',
        modelName: 'ESPVS',
        serialNo: '2025001',
        process1: null,
        process2: null,
        process3: null,
        process4: null,
        process5: null,
      },
    ]);
  });
});
