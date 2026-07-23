import { BadRequestException } from '@nestjs/common';
import { SvcWarrantyPeriodService } from './warranty-period.service';

function makeService(query = jest.fn()) {
  const repo = { query };
  return new SvcWarrantyPeriodService(repo as never);
}

describe('SvcWarrantyPeriodService', () => {
  it('list: repo.query 결과를 {total, rows}로 감싸고 필터를 그대로 전달한다', async () => {
    const rows = [
      { AssureSeq: 1, ItemNo: 'ITM-1', SerialNo: 'SN-1' },
      { AssureSeq: 2, ItemNo: 'ITM-2', SerialNo: 'SN-2' },
    ];
    const query = jest.fn().mockResolvedValue(rows);
    const svc = makeService(query);

    const result = await svc.list({ itemNo: 'ITM', serialNo: 'SN-1' });

    expect(result).toEqual({ total: 2, rows });
    expect(query).toHaveBeenCalledWith({ itemNo: 'ITM', serialNo: 'SN-1' });
  });

  it('list: 빈 결과는 total 0 (필터 있음)', async () => {
    const svc = makeService(jest.fn().mockResolvedValue([]));
    const result = await svc.list({ custSeq: '113730' });
    expect(result).toEqual({ total: 0, rows: [] });
  });

  it('list: 무필터 가드 — 검색조건이 전혀 없으면 400 (SP 일자필터가 INSERT 단계에 적용 안 돼 90일 강제가 무의미)', async () => {
    const query = jest.fn();
    const svc = makeService(query);
    await expect(svc.list({})).rejects.toThrow(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('list: 무필터 가드 — 필터값이 전부 "0"/빈문자열이면(SP상 "전체" 의미) 400', async () => {
    const query = jest.fn();
    const svc = makeService(query);
    await expect(svc.list({ custSeq: '0', itemNo: '', bizUnit: '0' })).rejects.toThrow(
      BadRequestException,
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('update: 쓰기 게이트 개방 전까지 미구현 — 항상 reject', async () => {
    const svc = makeService();
    await expect(
      svc.update(123, { remark: 'x' }),
    ).rejects.toThrow(/미구현/);
  });

  it('remove: 쓰기 게이트 개방 전까지 미구현 — 항상 reject', async () => {
    const svc = makeService();
    await expect(svc.remove(123)).rejects.toThrow(/미구현/);
  });
});
