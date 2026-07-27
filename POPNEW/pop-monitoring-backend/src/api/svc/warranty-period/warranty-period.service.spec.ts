import { BadRequestException } from '@nestjs/common';
import { SvcWarrantyPeriodService } from './warranty-period.service';

function makeService(query = jest.fn(), write = jest.fn().mockResolvedValue({ ok: true })) {
  const repo = { query };
  const writeRepo = { write };
  return new SvcWarrantyPeriodService(repo as never, writeRepo as never);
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

  it('update: writeRepo.write를 mode=update·전체 5필드로 위임한다', async () => {
    const write = jest.fn().mockResolvedValue({ ok: true });
    const svc = makeService(jest.fn(), write);
    const dto = {
      assureDateFr: '20260101',
      assureDateTo: '20261231',
      remark: 'x',
      buyerSellDate: '20260102',
      buyerCustSeq: '40131',
    };

    const result = await svc.update(123, dto);

    expect(result).toEqual({ ok: true });
    expect(write).toHaveBeenCalledWith({
      mode: 'update',
      assureSeq: 123,
      assureDateFr: '20260101',
      assureDateTo: '20261231',
      remark: 'x',
      buyerSellDate: '20260102',
      buyerCustSeq: '40131',
    });
  });

  it('remove: writeRepo.write를 mode=delete로 위임한다', async () => {
    const write = jest.fn().mockResolvedValue({ ok: true });
    const svc = makeService(jest.fn(), write);

    const result = await svc.remove(123);

    expect(result).toEqual({ ok: true });
    expect(write).toHaveBeenCalledWith({ mode: 'delete', assureSeq: 123, userSeq: undefined });
  });

  // E2 개방 전 수정 FIX2(감사 귀속) — dto/파라미터의 userSeq가 writeRepo.write 호출까지 전달돼야 한다.
  it('update: dto.userSeq를 writeRepo.write 호출에 포함한다', async () => {
    const write = jest.fn().mockResolvedValue({ ok: true });
    const svc = makeService(jest.fn(), write);
    const dto = {
      assureDateFr: '20260101',
      assureDateTo: '20261231',
      remark: 'x',
      buyerSellDate: '20260102',
      buyerCustSeq: '40131',
      userSeq: 4321,
    };

    await svc.update(123, dto);

    expect(write).toHaveBeenCalledWith(expect.objectContaining({ userSeq: 4321 }));
  });

  it('remove: userSeq 인자를 writeRepo.write 호출에 포함한다', async () => {
    const write = jest.fn().mockResolvedValue({ ok: true });
    const svc = makeService(jest.fn(), write);

    await svc.remove(123, 4321);

    expect(write).toHaveBeenCalledWith({ mode: 'delete', assureSeq: 123, userSeq: 4321 });
  });
});
