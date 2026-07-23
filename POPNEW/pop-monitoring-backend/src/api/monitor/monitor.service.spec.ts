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

  it('record는 repo가 reject해도 unhandledRejection 없이 삼킨다 (요청 경로 격리)', async () => {
    const rejections: unknown[] = [];
    const onRej = (e: unknown) => rejections.push(e);
    process.on('unhandledRejection', onRej);
    const insertBatch = jest.fn().mockRejectedValue(new Error('db down'));
    const svc = new MonitorService(makeRepo(insertBatch));
    expect(() => { for (let i = 0; i < 50; i++) svc.record(ev()); }).not.toThrow();
    await svc.onModuleDestroy();               // triggers/awaits flush → insertBatch rejects
    await new Promise((r) => setImmediate(r));  // let any escaped rejection surface
    process.off('unhandledRejection', onRej);
    expect(insertBatch).toHaveBeenCalled();     // flush actually attempted the write
    expect(rejections).toHaveLength(0);         // rejection swallowed — none escaped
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
