import { compareByModelSerial, serialNum } from './outsrc.sort';

const row = (ModelName: string, SerialNo: unknown, VirtOrderSeq = 0) => ({
  ModelName,
  SerialNo,
  VirtOrderSeq,
});

describe('외주 목록 정렬 — 기종 → 호기', () => {
  it('기종이 다르면 기종 이름 순이다', () => {
    const out = [row('CP61RZ_붐제관', '0001'), row('CP26ZX_붐제관', '9999')]
      .sort(compareByModelSerial)
      .map((r) => r.ModelName);
    expect(out).toEqual(['CP26ZX_붐제관', 'CP61RZ_붐제관']);
  });

  it('같은 기종이면 호기 순이다', () => {
    const out = [row('A', '0003'), row('A', '0001'), row('A', '0002')]
      .sort(compareByModelSerial)
      .map((r) => r.SerialNo);
    expect(out).toEqual(['0001', '0002', '0003']);
  });

  it('🔴 호기를 숫자로 비교한다 — 자릿수가 섞여도 어긋나지 않는다', () => {
    // 사전식이면 '1042' < '92' 가 되어 92 호기가 맨 뒤로 밀린다
    const out = [row('A', '1042'), row('A', '92'), row('A', '7')]
      .sort(compareByModelSerial)
      .map((r) => r.SerialNo);
    expect(out).toEqual(['7', '92', '1042']);
  });

  it('🔴 자리 채움이 있어도 같은 결과다 — 채움에 기대지 않는다', () => {
    const out = [row('A', '1042'), row('A', '0092'), row('A', '0007')]
      .sort(compareByModelSerial)
      .map((r) => serialNum(r.SerialNo));
    expect(out).toEqual([7, 92, 1042]);
  });

  it('숫자로 못 읽는 호기는 뒤로 보내고 사전식으로 둔다', () => {
    const out = [row('A', 'B-2'), row('A', '5'), row('A', 'B-1'), row('A', null)]
      .sort(compareByModelSerial)
      .map((r) => r.SerialNo);
    expect(out).toEqual(['5', null, 'B-1', 'B-2']);
  });

  it('🔴 같은 기종·호기면 지시번호로 갈라 순서가 흔들리지 않는다', () => {
    const out = [row('A', '1', 30), row('A', '1', 10), row('A', '1', 20)]
      .sort(compareByModelSerial)
      .map((r) => r.VirtOrderSeq);
    expect(out).toEqual([10, 20, 30]);
  });

  it('serialNum 은 공백·빈값·비숫자를 null 로 본다', () => {
    expect(serialNum(' 0042 ')).toBe(42);
    expect(serialNum('')).toBeNull();
    expect(serialNum(null)).toBeNull();
    expect(serialNum('12A')).toBeNull();
  });
});
