import type {
  AtPlanRowResponseDto,
  AtProcRowResponseDto,
} from '../../at/assembly/monitoring/dto/response';
import { buildWaitingCards, daysBetweenYmd } from './waiting.util';

const proc = (over: Partial<AtProcRowResponseDto>): AtProcRowResponseDto => ({
  prodPlanSeq: 1, prodPlanNo: 'AT202607010001', procLocSeq: 10,
  modelSeq: 5, modelName: 'EAP70', serialNo: '#001',
  procTypeProcNo: null, procTypeSeq: null, procTypeName: '',
  procSeq: 100, procName: '밸브조립', workStatusName: '미진행',
  procError: false, workingStDate: null, workingEndDate: null,
  startDate: '20260701', totalWorkingHour: null,
  plannedQty: 1, completedQty: 0,
  ...over,
});

const plan = (over: Partial<AtPlanRowResponseDto>): AtPlanRowResponseDto => ({
  prodPlanSeq: 1, prodPlanNo: 'AT202607010001', procLocSeq: 10,
  modelSeq: 5, modelName: 'EAP70', serialNo: '#001',
  itemSeq: 9, itemNo: 'AB136-0046C', itemName: 'POWER CELL ASSY',
  plannedQty: 1, actualQty: 0, workStatusName: '미진행',
  ...over,
});

describe('daysBetweenYmd', () => {
  it('자정 기준 일수 차 (음수는 0 클램프)', () => {
    expect(daysBetweenYmd('20260706', '20260713')).toBe(7);
    expect(daysBetweenYmd('20260713', '20260713')).toBe(0);
    expect(daysBetweenYmd('20260720', '20260713')).toBe(0);
  });
  it('형식 불일치는 null', () => {
    expect(daysBetweenYmd('2026-07-06', '20260713')).toBeNull();
    expect(daysBetweenYmd('', '20260713')).toBeNull();
  });
});

describe('buildWaitingCards', () => {
  it('미진행/부분진행만 카드화, 작업중/완료 제외', () => {
    const cards = buildWaitingCards(
      [proc({}), proc({ procSeq: 101, workStatusName: '부분진행' }),
       proc({ procSeq: 102, workStatusName: '작업중' }),
       proc({ procSeq: 103, workStatusName: '완료' })],
      [plan({})], new Map(), '20260713');
    expect(cards.map((c) => c.workStatusName)).toEqual(['미진행', '부분진행']);
  });

  it('procSeq를 카드에 전달 (key 유일성 근거 — null도 통과)', () => {
    const cards = buildWaitingCards(
      [proc({ procSeq: 100 }), proc({ prodPlanSeq: 2, procSeq: null })],
      [], new Map(), '20260713');
    expect(cards.find((c) => c.prodPlanSeq === 1)?.procSeq).toBe(100);
    expect(cards.find((c) => c.prodPlanSeq === 2)?.procSeq).toBeNull();
  });

  it('itemName은 plan(prodPlanSeq+procLocSeq) 조인, 미매칭은 빈문자 보존', () => {
    const cards = buildWaitingCards(
      [proc({}), proc({ prodPlanSeq: 99, procSeq: 200 })],
      [plan({})], new Map(), '20260713');
    expect(cards.find((c) => c.prodPlanSeq === 1)?.itemName).toBe('POWER CELL ASSY');
    expect(cards.find((c) => c.prodPlanSeq === 99)?.itemName).toBe('');
  });

  it('대기일수 = 최종 작업활동일 기준, 없으면 계획시작일 폴백', () => {
    const cards = buildWaitingCards(
      [proc({}), proc({ prodPlanSeq: 2, procSeq: 201, startDate: '20260703' })],
      [plan({}), plan({ prodPlanSeq: 2 })],
      new Map([[1, '20260706']]), '20260713');
    const withActivity = cards.find((c) => c.prodPlanSeq === 1);
    const fallback = cards.find((c) => c.prodPlanSeq === 2);
    expect(withActivity?.lastWorkDate).toBe('20260706');
    expect(withActivity?.waitingDays).toBe(7);
    expect(fallback?.lastWorkDate).toBeNull();
    expect(fallback?.waitingDays).toBe(10); // 20260703 → 20260713
  });

  it('최종 작업 공정 = 플랜 공정행 중 활동일 최댓값 행의 공정명 (활동 전무면 null)', () => {
    const cards = buildWaitingCards(
      [proc({}),
       proc({ procSeq: 300, procName: '바렐연마', workStatusName: '완료',
              workingStDate: '20260701', workingEndDate: '20260706' }),
       proc({ procSeq: 301, procName: '용접', workStatusName: '완료',
              workingStDate: '20260629', workingEndDate: '20260702' })],
      [plan({})], new Map([[1, '20260706']]), '20260713');
    const card = cards.find((c) => c.workStatusName === '미진행');
    expect(card?.lastWorkProcName).toBe('바렐연마');
  });

  it('활동/계획일 모두 없으면 waitingDays=null·lastWork null', () => {
    const cards = buildWaitingCards(
      [proc({ startDate: null })], [plan({})], new Map(), '20260713');
    expect(cards[0].waitingDays).toBeNull();
    expect(cards[0].lastWorkProcName).toBeNull();
  });

  it('정렬: waitingDays 내림차순, null 마지막, 동률 prodPlanNo 오름차순', () => {
    const cards = buildWaitingCards(
      [proc({ prodPlanSeq: 1, prodPlanNo: 'B', startDate: '20260708' }),   // 5일
       proc({ prodPlanSeq: 2, prodPlanNo: 'A', procSeq: 400, startDate: '20260708' }), // 5일
       proc({ prodPlanSeq: 3, procSeq: 401, startDate: null }),            // null
       proc({ prodPlanSeq: 4, procSeq: 402, startDate: '20260613' })],     // 30일
      [], new Map(), '20260713');
    expect(cards.map((c) => c.prodPlanSeq)).toEqual([4, 2, 1, 3]);
  });
});
