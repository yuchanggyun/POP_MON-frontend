import { HedWipService } from './wip.service';
import { HedWipRepository } from './wip.repository';
import { UnitRaw } from './wip.mapper';

const unit = (over: Partial<UnitRaw>): UnitRaw => ({
  prodPlanSeq: 1,
  procLocSeq: 10,
  model: 'ERL53U',
  serialNo: '2026009',
  prodPlanNo: 'AT202607010001',
  lastActDate: '20260707',
  staleDays: 7,
  ...over,
});

const repoWith = (units: UnitRaw[]) =>
  ({
    fetchWip: jest.fn().mockResolvedValue({
      locs: [{ procLocSeq: 10, procLocName: 'AT_BREAKER_파워셀조립' }],
      units,
    }),
  }) as unknown as HedWipRepository;

describe('HedWipService', () => {
  it('bu 매핑: fe→(2,3), cp→(1,2), at→(5,4)로 리포지토리 호출', async () => {
    const repo = repoWith([]);
    const svc = new HedWipService(repo);
    await svc.getWip('fe');
    await svc.getWip('cp');
    await svc.getWip('at');
    expect(repo.fetchWip).toHaveBeenNthCalledWith(1, 2, 3);
    expect(repo.fetchWip).toHaveBeenNthCalledWith(2, 1, 2);
    expect(repo.fetchWip).toHaveBeenNthCalledWith(3, 5, 4);
  });

  it('at은 로트번호 치환, fe는 SerialNo 유지', async () => {
    const svcAt = new HedWipService(repoWith([unit({})]));
    const at = await svcAt.getWip('at');
    expect(at.locations[0].units[0].serialNo).toBe('AT202607010001');

    const svcFe = new HedWipService(repoWith([unit({})]));
    const fe = await svcFe.getWip('fe');
    expect(fe.locations[0].units[0].serialNo).toBe('2026009');
  });

  it('summary 조립 + 메타(bu/bizUnit/factUnit/generatedAt ISO)', async () => {
    const svc = new HedWipService(
      repoWith([unit({ prodPlanSeq: 1, staleDays: 7 }), unit({ prodPlanSeq: 2, staleDays: 90 }), unit({ prodPlanSeq: 3, procLocSeq: null })]),
    );
    const d = await svc.getWip('fe');
    expect(d.bu).toBe('fe');
    expect(d.bizUnit).toBe(2);
    expect(d.factUnit).toBe(3);
    expect(d.summary).toEqual({ liveUnits: 1, fossilUnits: 1, unmappedUnits: 1 });
    expect(new Date(d.generatedAt).toString()).not.toBe('Invalid Date');
  });
});
