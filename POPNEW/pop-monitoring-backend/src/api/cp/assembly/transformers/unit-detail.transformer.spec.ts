import { buildUnitDetailTracks } from './unit-detail.transformer';

describe('buildUnitDetailTracks', () => {
  it('groups rows, parses steps, and normalizes fields', () => {
    const rows = [
      {
        ProdPlanSeq: 100,
        ProdPlanNo: 'PLAN100',
        ModelSeq: 200,
        SerialNo: 'S001',
        ModelName: 'Model-A',
        RowBlock: 1,
        Proc1: ' STEP1 ',
        Work1: '완료 / 1시간 20분(20250101)',
        Proc2: 'STEP2',
        Work2: '미완 / 40분',
        Proc3: null,
        Work3: null,
        Proc4: null,
        Work4: null,
        Proc5: null,
        Work5: null,
      },
      {
        ProdPlanSeq: 100,
        ProdPlanNo: 'PLAN100',
        ModelSeq: 200,
        SerialNo: 'S001',
        ModelName: 'Model-A',
        RowBlock: 2,
        Proc1: 'STEP3',
        Work1: '완성 / 2시간(20250102)',
        Proc2: null,
        Work2: null,
        Proc3: null,
        Work3: null,
        Proc4: null,
        Work4: null,
        Proc5: null,
        Work5: null,
      },
      {
        ProdPlanSeq: 101,
        ProdPlanNo: 'PLAN101',
        ModelSeq: 201,
        SerialNo: 'S002',
        ModelName: 'Model-B',
        RowBlock: 1,
        Proc1: 'STEPX',
        Work1: '진행 / 30분',
        Proc2: null,
        Work2: null,
        Proc3: null,
        Work3: null,
        Proc4: null,
        Work4: null,
        Proc5: null,
        Work5: null,
      },
    ];

    const result = buildUnitDetailTracks(rows);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      prodPlanSeq: 100,
      prodPlanNo: 'PLAN100',
      modelSeq: 200,
      serialNo: 'S001',
      modelName: 'Model-A',
    });

    expect(result[0].steps).toHaveLength(3);
    expect(result[0].steps[0]).toMatchObject({
      name: 'STEP1',
      status: 'COMPLETED',
      completedAt: '2025-01-01',
      durationMinutes: 80,
      durationText: '1시간 20분',
    });
    expect(result[0].steps[1]).toMatchObject({
      name: 'STEP2',
      status: 'NOT_STARTED',
      completedAt: null,
      durationMinutes: 40,
      durationText: '40분',
    });
    expect(result[0].steps[2]).toMatchObject({
      name: 'STEP3',
      status: 'COMPLETED',
      completedAt: '2025-01-02',
      durationMinutes: 120,
      durationText: '2시간',
    });

    expect(result[1]).toMatchObject({
      serialNo: 'S002',
    });
    expect(result[1].steps[0]).toMatchObject({
      name: 'STEPX',
      status: 'IN_PROGRESS',
      durationMinutes: 30,
      durationText: '30분',
    });
  });

  // 실측(ERP-DB-MAIN, 2026-09-08): 소요시간이 비어 있는 스텝의 Work 문자열은
  // '미완 / 시간 분 (...)' 형태라 durationText 가 숫자 없는 '시간 분' 으로 남아
  // 화면에 '· 시간 분' 이라는 빈 꼬리표가 붙었다. 숫자가 없으면 표기하지 않는다.
  it('drops a duration label that carries no number', () => {
    const [track] = buildUnitDetailTracks([
      {
        ProdPlanSeq: 1,
        ProdPlanNo: 'P1',
        ModelSeq: 10,
        ModelName: 'M',
        SerialNo: 'S',
        RowBlock: 1,
        Proc1: 'CP_BP_붐탑재',
        Work1: '미완 / 시간 분 (20260907)',
        Proc2: 'CP_BP_메인조립',
        Work2: '완료 / 12시간 50분 (20260907)',
      } as never,
    ]);

    expect(track.steps[0].durationText).toBeNull();
    expect(track.steps[0].durationMinutes).toBeNull();
    expect(track.steps[1].durationText).toBe('12시간 50분');
  });
});
