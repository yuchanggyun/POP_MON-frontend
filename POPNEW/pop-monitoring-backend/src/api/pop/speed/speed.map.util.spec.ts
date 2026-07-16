import {
  mapBottleneckRow,
  mapCompletedLotRow,
  mapCycleTimeRow,
  mapDistributionRow,
  mapFlowSpeedRow,
  mapFlowStepRow,
  mapStepUnitRow,
  mapWaitingDetailRow,
  mapWeeklyTrendRow,
} from './speed.map.util';

describe('speed.map.util — 세부공정 축 (2026-07-16 구조 교정)', () => {
  describe('mapFlowSpeedRow (공정흐름 랭킹)', () => {
    it('실작업분→시간 환산(소수2자리) + 리드타임/체류 분리', () => {
      expect(
        mapFlowSpeedRow({
          ProcTypeSeq: 267,
          ProcTypeName: ' CP_BP_메인조립 ',
          stepCount: 4,
          avgWorkMin: 1053,
          workSampleN: 18,
          avgLeadDays: 3.19047,
          maxLeadDays: 12,
          completedCount: 42,
          inProgressCount: 6,
          waitingCount: 2,
          fossilCount: 5,
          maxStayDays: 171,
        }),
      ).toEqual({
        procTypeSeq: 267,
        procTypeName: 'CP_BP_메인조립',
        stepCount: 4,
        avgWorkHours: 17.55,
        workSampleN: 18,
        avgLeadDays: 3.2,
        maxLeadDays: 12,
        completedCount: 42,
        inProgressCount: 6,
        waitingCount: 2,
        fossilCount: 5,
        maxStayDays: 171,
      });
    });

    it('표본 없는 흐름: 평균은 null 유지 (0으로 위장 금지)', () => {
      const r = mapFlowSpeedRow({
        ProcTypeSeq: 9,
        ProcTypeName: 'X',
        stepCount: 1,
        avgWorkMin: null,
        workSampleN: 0,
        avgLeadDays: null,
        maxLeadDays: null,
        completedCount: 0,
        inProgressCount: 0,
        waitingCount: 0,
        fossilCount: 3,
        maxStayDays: null,
      });
      expect(r.avgWorkHours).toBeNull();
      expect(r.avgLeadDays).toBeNull();
      expect(r.maxLeadDays).toBeNull();
      expect(r.maxStayDays).toBeNull();
      expect(r.fossilCount).toBe(3);
    });
  });

  describe('mapFlowStepRow (세부공정 흐름도 단계)', () => {
    it('흐름도 순서(procNo) + 세부공정명 + 지표 매핑', () => {
      expect(
        mapFlowStepRow({
          procNo: 2,
          ProcSeq: 469,
          ProcName: ' CP_BP_서브스트럭처조립 ',
          avgWorkMin: 1053,
          workSampleN: 18,
          avgLeadDays: 1.5,
          completedCount: 157,
          inProgressCount: 4,
          waitingCount: 1,
          fossilCount: 0,
          maxStayDays: 12,
        }),
      ).toEqual({
        procNo: 2,
        procSeq: 469,
        procName: 'CP_BP_서브스트럭처조립',
        avgWorkHours: 17.55,
        workSampleN: 18,
        avgLeadDays: 1.5,
        completedCount: 157,
        inProgressCount: 4,
        waitingCount: 1,
        fossilCount: 0,
        maxStayDays: 12,
      });
    });

    it('계획에만 있고 실적 0인 단계도 행 유지(흐름도 결번 방지)', () => {
      const r = mapFlowStepRow({
        procNo: 3,
        ProcSeq: 470,
        ProcName: 'CP_BP_이송관조립',
        avgWorkMin: null,
        workSampleN: 0,
        avgLeadDays: null,
        completedCount: 0,
        inProgressCount: 0,
        waitingCount: 0,
        fossilCount: 0,
        maxStayDays: null,
      });
      expect(r.procNo).toBe(3);
      expect(r.avgWorkHours).toBeNull();
      expect(r.completedCount).toBe(0);
    });
  });

  describe('mapStepUnitRow (세부공정 미종결 호기 — 팬아웃 교정)', () => {
    it('상태 판정 + 화석 플래그', () => {
      expect(
        mapStepUnitRow({
          SerialNo: ' CP2601 ',
          model: ' 32X ',
          WorkStatus: 2000278001,
          WorkingSTDate: '20260601',
          stayDays: 45,
          idleDays: 3,
          isFossil: 0,
        }),
      ).toEqual({
        serialNo: 'CP2601',
        model: '32X',
        status: 'inProgress',
        workingStDate: '20260601',
        stayDays: 45,
        idleDays: 3,
        isFossil: false,
      });
    });

    it('60일 무활동 = 화석, 작업중단은 waiting 판정', () => {
      const r = mapStepUnitRow({
        SerialNo: 'FE2401',
        model: null,
        WorkStatus: 2000278002,
        WorkingSTDate: '20240716',
        stayDays: 730,
        idleDays: 730,
        isFossil: 1,
      });
      expect(r.status).toBe('waiting');
      expect(r.isFossil).toBe(true);
      expect(r.idleDays).toBe(730);
    });
  });
});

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
