import {
  mapBottleneckRow,
  mapCompletedLotRow,
  mapCycleTimeRow,
  mapDistributionRow,
  mapWaitingDetailRow,
  mapWeeklyTrendRow,
} from './speed.map.util';

describe('speed.map.util', () => {
  describe('mapCycleTimeRow', () => {
    it('정상행: 숫자/문자 매핑 + 트림', () => {
      expect(
        mapCycleTimeRow({
          ProcTypeSeq: 267,
          ProcTypeName: 'CP_BP_메인조립  ',
          avgHours: 2.53,
          sampleN: 41,
        }),
      ).toEqual({
        procTypeSeq: 267,
        procTypeName: 'CP_BP_메인조립',
        avgHours: 2.53,
        sampleN: 41,
      });
    });

    it('널행: 숫자 0 / 문자 빈값 안전화', () => {
      expect(
        mapCycleTimeRow({
          ProcTypeSeq: null,
          ProcTypeName: null,
          avgHours: null,
          sampleN: null,
        }),
      ).toEqual({ procTypeSeq: 0, procTypeName: '', avgHours: 0, sampleN: 0 });
    });

    it('문자 숫자/비유한값 가드', () => {
      const r = mapCycleTimeRow({
        ProcTypeSeq: '267' as unknown as number,
        ProcTypeName: 'X',
        avgHours: 'abc' as unknown as number,
        sampleN: Infinity,
      });
      expect(r.procTypeSeq).toBe(267);
      expect(r.avgHours).toBe(0);
      expect(r.sampleN).toBe(0);
    });
  });

  describe('mapBottleneckRow', () => {
    it('정상행 + 평균 소수1자리 반올림(구버전 가공 동일)', () => {
      expect(
        mapBottleneckRow({
          ProcTypeSeq: 10,
          ProcTypeName: ' FE_제관 ',
          avgWorkingDays: 3.14159,
          maxWorkingDays: 12,
          waitingCount: 5,
          inProgressCount: 2,
          completedCount: 30,
          totalCount: 37,
        }),
      ).toEqual({
        procTypeSeq: 10,
        procTypeName: 'FE_제관',
        avgWorkingDays: 3.1,
        maxWorkingDays: 12,
        waitingCount: 5,
        inProgressCount: 2,
        completedCount: 30,
        totalCount: 37,
      });
    });

    it('널행 안전화', () => {
      const r = mapBottleneckRow({
        ProcTypeSeq: null,
        ProcTypeName: null,
        avgWorkingDays: null,
        maxWorkingDays: null,
        waitingCount: null,
        inProgressCount: null,
        completedCount: null,
        totalCount: null,
      });
      expect(r).toEqual({
        procTypeSeq: 0,
        procTypeName: '',
        avgWorkingDays: 0,
        maxWorkingDays: 0,
        waitingCount: 0,
        inProgressCount: 0,
        completedCount: 0,
        totalCount: 0,
      });
    });
  });

  describe('mapWeeklyTrendRow', () => {
    it('정상행 + 평균 소수1자리', () => {
      expect(
        mapWeeklyTrendRow({
          ProcTypeName: '조립',
          weekNum: 28,
          weekYear: 2026,
          weekStart: '20260706',
          avgWorkingDays: 1.267,
          completedCount: 9,
        }),
      ).toEqual({
        procTypeName: '조립',
        weekNum: 28,
        weekYear: 2026,
        weekStart: '20260706',
        avgWorkingDays: 1.3,
        completedCount: 9,
      });
    });

    it('널행 안전화', () => {
      const r = mapWeeklyTrendRow({
        ProcTypeName: null,
        weekNum: null,
        weekYear: null,
        weekStart: null,
        avgWorkingDays: null,
        completedCount: null,
      });
      expect(r.weekStart).toBe('');
      expect(r.avgWorkingDays).toBe(0);
    });
  });

  describe('mapWaitingDetailRow', () => {
    it('정상행: 진행중 판정 = WorkStatus 2000278001 (구버전 =1 결함 교체)', () => {
      expect(
        mapWaitingDetailRow({
          SerialNo: ' 1151 ',
          model: ' CP56CXN ',
          WorkStatus: 2000278001,
          WorkingSTDate: '20260701',
          waitingDays: 13,
        }),
      ).toEqual({
        serialNo: '1151',
        model: 'CP56CXN',
        status: 'inProgress',
        workingStDate: '20260701',
        waitingDays: 13,
      });
    });

    it('작업중단/미지정은 waiting', () => {
      expect(
        mapWaitingDetailRow({
          SerialNo: '1',
          model: '',
          WorkStatus: 2000278002,
          WorkingSTDate: null,
          waitingDays: null,
        }).status,
      ).toBe('waiting');
      expect(
        mapWaitingDetailRow({
          SerialNo: '1',
          model: '',
          WorkStatus: null,
          WorkingSTDate: null,
          waitingDays: null,
        }).status,
      ).toBe('waiting');
    });
  });

  describe('mapDistributionRow', () => {
    it('버킷/카운트 매핑', () => {
      expect(mapDistributionRow({ bucket: '0-2일', count: 7 })).toEqual({
        bucket: '0-2일',
        count: 7,
      });
      expect(mapDistributionRow({ bucket: null, count: null })).toEqual({
        bucket: '',
        count: 0,
      });
    });
  });

  describe('mapCompletedLotRow', () => {
    it('정상행: 완성 로트 매핑 + 트림', () => {
      expect(
        mapCompletedLotRow({
          ProdPlanSeq: 565735,
          ModelName: ' CP56CXN ',
          SerialNo: ' 1151 ',
          CompleteDate: '20260710',
        }),
      ).toEqual({
        prodPlanSeq: 565735,
        modelName: 'CP56CXN',
        serialNo: '1151',
        completeDate: '20260710',
      });
    });

    it('널행 안전화', () => {
      expect(
        mapCompletedLotRow({
          ProdPlanSeq: null,
          ModelName: null,
          SerialNo: null,
          CompleteDate: null,
        }),
      ).toEqual({
        prodPlanSeq: 0,
        modelName: '',
        serialNo: '',
        completeDate: '',
      });
    });
  });
});
