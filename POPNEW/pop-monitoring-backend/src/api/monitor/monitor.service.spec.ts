import { MonitorService } from './monitor.service';
import { MonitorRepository } from './monitor.repository';

function makeRepo(insertBatch = jest.fn().mockResolvedValue(undefined)) {
  return { insertBatch } as unknown as MonitorRepository;
}
const ev = (type: 'REQ' | 'ERR' = 'REQ') => ({ type, method: 'GET', path: '/x', route: '/x', statusCode: 200, latencyMs: 1 });

describe('MonitorService', () => {
  it('임계(50건) 도달 시 자동 flush', async () => {
    const repo = makeRepo();
    const svc = new MonitorService(repo);
    for (let i = 0; i < 50; i++) svc.record(ev());
    await Promise.resolve(); await Promise.resolve();
    expect((repo.insertBatch as any)).toHaveBeenCalledTimes(1);
    expect(((repo.insertBatch as any).mock.calls[0][0] as unknown[]).length).toBe(50);
    svc.onModuleDestroy();
  });

  it('record는 repo가 throw해도 예외를 전파하지 않는다 (요청 경로 격리)', () => {
    const repo = makeRepo(jest.fn().mockRejectedValue(new Error('db down')));
    const svc = new MonitorService(repo);
    expect(() => { for (let i = 0; i < 50; i++) svc.record(ev()); }).not.toThrow();
    svc.onModuleDestroy();
  });

  it('onModuleDestroy가 잔여 버퍼를 flush', async () => {
    const repo = makeRepo();
    const svc = new MonitorService(repo);
    svc.record(ev()); svc.record(ev('ERR'));
    await svc.onModuleDestroy();
    expect((repo.insertBatch as any)).toHaveBeenCalledTimes(1);
    expect(((repo.insertBatch as any).mock.calls[0][0] as unknown[]).length).toBe(2);
  });
});
