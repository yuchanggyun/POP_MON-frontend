import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { SvcLookupService } from './lookup.service';
import { SvcLookupRepository } from './lookup.repository';
import { SvcLookupController } from './lookup.controller';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { assertLookupSpWhitelisted } from './lookup.whitelist';

describe('SvcLookupService', () => {
  function mockRepo(rows: Record<string, unknown>[]) {
    return {
      execCodeHelp: jest.fn().mockResolvedValue(rows),
    } as unknown as SvcLookupRepository & { execCodeHelp: jest.Mock };
  }

  it('cust: CustSeq/CustName → seq/name, extra 매핑', async () => {
    const repo = mockRepo([
      { CustSeq: 100, CustName: '에버다임 ', CustNo: 'C-1', BizNo: '123-45-67890' },
    ]);
    const svc = new SvcLookupService(repo);
    const res = await svc.lookup('cust', { keyword: '에버' });

    expect(res.items).toEqual([
      { seq: 100, name: '에버다임', extra: { custNo: 'C-1', bizNo: '123-45-67890' } },
    ]);
    // 부분일치 keyword + code별 기본 codeHelpSeq/defQueryOption
    const call = (repo.execCodeHelp as jest.Mock).mock.calls[0];
    expect(call[0]).toBe('_SCACodeHelpCust');
    expect(call[1]).toMatchObject({ codeHelpSeq: 17001, defQueryOption: 1, keyword: '%에버%' });
  });

  it('빈 keyword → % (전체), keyword 있으면 %kw%', async () => {
    const repo = mockRepo([]);
    const svc = new SvcLookupService(repo);
    await svc.lookup('dept', {});
    expect((repo.execCodeHelp as jest.Mock).mock.calls[0][1].keyword).toBe('%');
    await svc.lookup('dept', { keyword: '생산' });
    expect((repo.execCodeHelp as jest.Mock).mock.calls[1][1].keyword).toBe('%생산%');
  });

  it('unit: 출력컬럼 Value/MinorName 을 seq/name 으로 읽는다', async () => {
    const repo = mockRepo([{ MinorName: 'EA', Value: 7 }]);
    const svc = new SvcLookupService(repo);
    const res = await svc.lookup('unit', {});
    expect(res.items).toEqual([{ seq: 7, name: 'EA' }]);
  });

  it('item: acceptsUserSeq → userSeq 전달', async () => {
    const repo = mockRepo([]);
    const svc = new SvcLookupService(repo);
    await svc.lookup('item', { userSeq: 42 });
    expect((repo.execCodeHelp as jest.Mock).mock.calls[0][1]).toMatchObject({
      acceptsUserSeq: true,
      userSeq: 42,
    });
  });

  it('param1~4 를 SP 파라미터로 전달', async () => {
    const repo = mockRepo([]);
    const svc = new SvcLookupService(repo);
    await svc.lookup('lot', { param1: '5001', param2: '9' });
    expect((repo.execCodeHelp as jest.Mock).mock.calls[0][1]).toMatchObject({
      param1: '5001',
      param2: '9',
    });
  });

  it('알 수 없는 code → BadRequest', async () => {
    const svc = new SvcLookupService(mockRepo([]));
    await expect(svc.lookup('nope', {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('combo: table U/S 검증 + major 를 Param1 로', async () => {
    const repo = mockRepo([{ Value: 1, MinorName: '갑' }]);
    const svc = new SvcLookupService(repo);
    const res = await svc.combo('U', 8014);
    expect(res.items).toEqual([{ seq: 1, name: '갑' }]);
    expect((repo.execCodeHelp as jest.Mock).mock.calls[0][0]).toBe('_SCACodeHelpComboUMinor');
    expect((repo.execCodeHelp as jest.Mock).mock.calls[0][1].param1).toBe('8014');

    await expect(svc.combo('X', 1)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.combo('U', 0)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('siasclass: 대(1)=ComboUMinor major 10010, 중(2)=89017, 소(3)=89018', async () => {
    const repo = mockRepo([{ ASMClass: 5, ASMClassName: '중분류A' }]);
    const svc = new SvcLookupService(repo);

    await svc.siasClass(1);
    expect((repo.execCodeHelp as jest.Mock).mock.calls[0][0]).toBe('_SCACodeHelpComboUMinor');
    expect((repo.execCodeHelp as jest.Mock).mock.calls[0][1].param1).toBe('10010');

    const res2 = await svc.siasClass(2, '77');
    expect((repo.execCodeHelp as jest.Mock).mock.calls[1][0]).toBe('_SCACodeHelpSIASClass');
    expect((repo.execCodeHelp as jest.Mock).mock.calls[1][1]).toMatchObject({
      codeHelpSeq: 89017,
      param1: '77',
    });
    expect(res2.items).toEqual([{ seq: 5, name: '중분류A' }]);

    await svc.siasClass(3);
    expect((repo.execCodeHelp as jest.Mock).mock.calls[2][1].codeHelpSeq).toBe(89018);

    await expect(svc.siasClass(9)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('assertLookupSpWhitelisted', () => {
  it('등재 SP 통과, 미등재 SP 차단', () => {
    expect(() => assertLookupSpWhitelisted('_SCACodeHelpCust')).not.toThrow();
    expect(() => assertLookupSpWhitelisted('_SCACodeHelpSIASClass')).not.toThrow();
    expect(() => assertLookupSpWhitelisted('_SPDMMOutProcSave')).toThrow(/not whitelisted/);
  });
});

describe('SvcLookup DI 부팅', () => {
  it('컨트롤러/서비스/리포지토리가 정상 생성된다', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SvcLookupController],
      providers: [
        SvcLookupService,
        SvcLookupRepository,
        { provide: MssqlService, useValue: { request: () => ({}) } },
      ],
    }).compile();

    expect(moduleRef.get(SvcLookupController)).toBeInstanceOf(SvcLookupController);
    expect(moduleRef.get(SvcLookupService)).toBeInstanceOf(SvcLookupService);
    expect(moduleRef.get(SvcLookupRepository)).toBeInstanceOf(SvcLookupRepository);
  });
});
