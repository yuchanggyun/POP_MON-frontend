import { SvcReceptionService } from './reception.service';
import { SvcReceptionRepository } from './reception.repository';

describe('SvcReceptionService', () => {
  function mockRepo(master: Record<string, unknown>[], items: Record<string, unknown>[]) {
    return {
      queryMaster: jest.fn().mockResolvedValue(master),
      queryItems: jest.fn().mockResolvedValue(items),
    } as unknown as SvcReceptionRepository;
  }

  it('recvSeq가 유효하면 마스터+시트를 조회해 조립한다', async () => {
    const repo = mockRepo([{ RecvSeq: 12345, RecvNo: 'SI0001' }], [{ RecvSeq: 12345, SuffName: 'A' }]);
    const service = new SvcReceptionService(repo);

    const result = await service.detail({ recvSeq: '12345' });

    expect(result.master).toEqual({ RecvSeq: 12345, RecvNo: 'SI0001' });
    expect(result.items).toEqual([{ RecvSeq: 12345, SuffName: 'A' }]);
    expect(repo.queryMaster).toHaveBeenCalledWith(12345);
    expect(repo.queryItems).toHaveBeenCalledWith(12345);
  });

  it('recvSeq 미지정이면 조회하지 않고 빈 결과를 반환한다', async () => {
    const repo = mockRepo([], []);
    const service = new SvcReceptionService(repo);

    const result = await service.detail({});

    expect(result).toEqual({ master: null, items: [] });
    expect(repo.queryMaster).not.toHaveBeenCalled();
  });

  it('recvSeq가 0/음수/비정수면 조회하지 않는다', async () => {
    const repo = mockRepo([], []);
    const service = new SvcReceptionService(repo);

    expect(await service.detail({ recvSeq: '0' })).toEqual({ master: null, items: [] });
    expect(await service.detail({ recvSeq: '-5' })).toEqual({ master: null, items: [] });
    expect(await service.detail({ recvSeq: 'abc' })).toEqual({ master: null, items: [] });
    expect(repo.queryMaster).not.toHaveBeenCalled();
  });

  it('마스터가 없으면 master null, items는 SP 결과 그대로', async () => {
    const repo = mockRepo([], [{ RecvSeq: 1 }]);
    const service = new SvcReceptionService(repo);

    const result = await service.detail({ recvSeq: '1' });

    expect(result.master).toBeNull();
    expect(result.items).toEqual([{ RecvSeq: 1 }]);
  });
});
