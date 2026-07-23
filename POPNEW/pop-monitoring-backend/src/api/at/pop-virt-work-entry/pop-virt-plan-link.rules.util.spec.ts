// 계약 권위: docs/pop-virt-plan-link/2026-07-22-mps-chain-recon.md §B/§C/§D
import {
  buildMpsCheckRow,
  buildPopPlanRows,
  derivePlanDates,
  validatePlanDates,
} from './pop-virt-plan-link.rules.util';

describe('derivePlanDates', () => {
  it('실적 기간 우선 (min STDate ~ max ENDDate)', () => {
    const r = derivePlanDates(
      {
        works: [
          { WorkingSTDate: '20260710', WorkingENDDate: '20260711' },
          { WorkingSTDate: '20260708', WorkingENDDate: null },
        ],
        srtDate: '20260701',
        endDate: '20260731',
      },
      '20260722',
    );
    expect(r).toEqual({ srtDate: '20260708', endDate: '20260711' });
  });

  it('실적 없으면 가상 예정기간', () => {
    expect(
      derivePlanDates(
        { works: [], srtDate: '20260701', endDate: '20260731' },
        '20260722',
      ),
    ).toEqual({ srtDate: '20260701', endDate: '20260731' });
  });

  it('둘 다 없으면 today', () => {
    expect(
      derivePlanDates({ works: [], srtDate: null, endDate: null }, '20260722'),
    ).toEqual({ srtDate: '20260722', endDate: '20260722' });
  });

  it('종료 미기록 실적만 있으면 endDate는 STDate max로 폴백', () => {
    expect(
      derivePlanDates(
        {
          works: [{ WorkingSTDate: '20260710', WorkingENDDate: null }],
          srtDate: null,
          endDate: null,
        },
        '20260722',
      ),
    ).toEqual({ srtDate: '20260710', endDate: '20260710' });
  });

  it('여러 실적 중 ENDDate 일부만 기록 — min/max는 각각 존재값 기준', () => {
    const r = derivePlanDates(
      {
        works: [
          { WorkingSTDate: '20260705', WorkingENDDate: null },
          { WorkingSTDate: '20260703', WorkingENDDate: '20260709' },
          { WorkingSTDate: '20260710', WorkingENDDate: null },
        ],
        srtDate: '20260701',
        endDate: '20260731',
      },
      '20260722',
    );
    // srtDate = min(STDate) = 20260703, endDate = max(존재하는 ENDDate) = 20260709
    expect(r).toEqual({ srtDate: '20260703', endDate: '20260709' });
  });
});

describe('buildMpsCheckRow', () => {
  it('recon §B 계약 필드가 전부 존재하고 값 도메인이 맞다 (field-by-field)', () => {
    const row = buildMpsCheckRow({
      factUnit: 4,
      itemSeq: 123,
      prodQty: 1,
      srtDate: '20260722',
      endDate: '20260723',
      remark: '가상지시 계획연결',
    });

    // recon §B.4: WorkingTag 도메인 'A'(추가)/'U'(수정)/'D'(삭제) — 원클릭 생성은 항상 신규 추가
    expect(row['WorkingTag']).toBe('A');
    // recon §B.4: Status 도메인 0(정상)/1(Check 반려) — 최초 페이로드는 항상 0
    expect(row['Status']).toBe(0);
    // recon §B.3: FactUnit INT
    expect(row['FactUnit']).toBe(4);
    // recon §B.3: ItemSeq INT
    expect(row['ItemSeq']).toBe(123);
    // recon §B.3: ProdPlanQty DECIMAL(19,5)
    expect(row['ProdPlanQty']).toBe(1);
    // recon §B.3: ProdPlanSrtDate NCHAR(8) — Save는 사용 안 하나(§C.1(6)) Check 계약엔 존재하므로 전달
    expect(row['ProdPlanSrtDate']).toBe('20260722');
    // recon §B.3/§C.1(6): ProdPlanEndDate NCHAR(8) — Save가 SrtDate/EndDate 둘 다 이 값으로 세팅
    expect(row['ProdPlanEndDate']).toBe('20260723');
    // recon §B.3: Remark NVARCHAR(200)
    expect(row['Remark']).toBe('가상지시 계획연결');

    // recon §C.2: Remark는 실테이블 NOT NULL — 그 외 발명된 필드가 섞이지 않았는지 상한 확인
    expect(Object.keys(row).sort()).toEqual(
      [
        'WorkingTag',
        'Status',
        'FactUnit',
        'ItemSeq',
        'ProdPlanQty',
        'ProdPlanSrtDate',
        'ProdPlanEndDate',
        'ProdPlanNo',
        'Remark',
      ].sort(),
    );
    // 채번 센티널(.206 실측): 법인별 채번 커서는 ProdPlanNo=''인 행만 채번
    expect(row['ProdPlanNo']).toBe('');
  });

  it('remark 미지정 시 빈 문자열(§C.2 Remark NOT NULL 대응)', () => {
    const row = buildMpsCheckRow({
      factUnit: 2,
      itemSeq: 999,
      prodQty: 10,
      srtDate: '20260722',
      endDate: '20260722',
    });
    expect(row['Remark']).toBe('');
  });
});

describe('buildPopPlanRows', () => {
  const header = {
    itemClassSeq: 2002026,
    modelSeq: 20012070,
    serialNo: 'T',
    templateSeq: 33,
    srtDate: '20260722',
    endDate: '20260723',
  };

  it('공정별 SrtDate/EndDate — proc 미보유 시 계획기간 적용(.206 실측: SS6 기간필터 필수)', () => {
    const rows = buildPopPlanRows(1510, 999999, header, [
      { VirtProcSerl: 1, TemplatProcNo: '1', ProcTypeSeq: 254, ProcTypeProcNo: '1', ProcSeq: 329, ProcLocSeq: 36 },
      { VirtProcSerl: 2, TemplatProcNo: '2', ProcTypeSeq: 255, ProcTypeProcNo: '2', ProcSeq: 330, ProcLocSeq: 37, SrtDate: '20260725', EndDate: '20260726' },
    ]);
    expect(rows[0]['SrtDate']).toBe('20260722');
    expect(rows[0]['EndDate']).toBe('20260723');
    expect(rows[1]['SrtDate']).toBe('20260725');
    expect(rows[1]['EndDate']).toBe('20260726');
  });

  it('전개행 수만큼, PoPProcSeq/ProdPlanSeq 공통·PoPProcSerl 승계', () => {
    const rows = buildPopPlanRows(1510, 999999, header, [
      {
        VirtProcSerl: 1,
        TemplateSeq: 33,
        TemplatProcNo: '1',
        ProcTypeSeq: 254,
        ProcTypeProcNo: '1',
        ProcSeq: 329,
        ProcLocSeq: 36,
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]['PoPProcSeq']).toBe(1510);
    expect(rows[0]['PoPProcSerl']).toBe(1);
    expect(rows[0]['ProdPlanSeq']).toBe(999999);
    expect(rows[0]['ProcTypeSeq']).toBe(254);
  });

  it('recon §D.4 INSERT 목록 전 컬럼(페이로드로 결정 가능한 것) — field-by-field', () => {
    const rows = buildPopPlanRows(1510, 999999, header, [
      {
        VirtProcSerl: 1,
        TemplatProcNo: '1',
        TemplatToProcNo: '2',
        ProcTypeSeq: 254,
        ProcTypeProcNo: '1',
        ProcTypeToProcNo: '2',
        ProcSeq: 329,
        ProcLocSeq: 36,
        SrtDate: '20260722',
        SrtTime: '0800',
        EndDate: '20260722',
        EndTime: '1700',
      },
    ]);
    const row = rows[0];

    // recon §D.4: WorkingTag='A'/Status=0 — Save WHERE 절 필터(WorkingTag='A' AND Status=0) 충족 필수
    expect(row['WorkingTag']).toBe('A');
    expect(row['Status']).toBe(0);
    // recon §D.4: PoPProcSeq는 페이로드 그대로 INSERT(공통, Check가 채번한 값)
    expect(row['PoPProcSeq']).toBe(1510);
    // 브리프: PoPProcSerl=VirtProcSerl 승계
    expect(row['PoPProcSerl']).toBe(1);
    expect(row['ProdPlanSeq']).toBe(999999);
    // header 공통 필드(§D.3 스키마 컬럼)
    expect(row['ItemClassSeq']).toBe(2002026);
    expect(row['ModelSeq']).toBe(20012070);
    expect(row['SerialNo']).toBe('T');
    expect(row['TemplateSeq']).toBe(33);
    // proc별 전개 필드(§D.3/§D.4)
    expect(row['TemplatProcNo']).toBe('1');
    expect(row['TemplatToProcNo']).toBe('2');
    expect(row['ProcTypeSeq']).toBe(254);
    expect(row['ProcTypeProcNo']).toBe('1');
    expect(row['ProcTypeToProcNo']).toBe('2');
    expect(row['ProcSeq']).toBe(329);
    expect(row['ProcLocSeq']).toBe(36);
    // recon §D.4(3): SrtDate/SrtTime/EndDate/EndTime은 실테이블 NULL 허용 — proc이 갖고 있으면 그대로 전달
    expect(row['SrtDate']).toBe('20260722');
    expect(row['SrtTime']).toBe('0800');
    expect(row['EndDate']).toBe('20260722');
    expect(row['EndTime']).toBe('1700');

    expect(Object.keys(row).sort()).toEqual(
      [
        'WorkingTag',
        'Status',
        'PoPProcSeq',
        'PoPProcSerl',
        'ProdPlanSeq',
        'ItemClassSeq',
        'ModelSeq',
        'SerialNo',
        'TemplateSeq',
        'TemplatProcNo',
        'TemplatToProcNo',
        'ProcTypeSeq',
        'ProcTypeProcNo',
        'ProcTypeToProcNo',
        'ProcSeq',
        'ProcLocSeq',
        'SrtDate',
        'SrtTime',
        'EndDate',
        'EndTime',
      ].sort(),
    );
  });

  it('TemplatToProcNo/ProcTypeToProcNo/일정 필드 미기재 시 null (마지막 공정 등, §D.4(3) NULL 허용)', () => {
    const rows = buildPopPlanRows(1510, 999999, header, [
      {
        VirtProcSerl: 2,
        TemplatProcNo: '2',
        ProcTypeSeq: 255,
        ProcTypeProcNo: '2',
        ProcSeq: 330,
        ProcLocSeq: 37,
      },
    ]);
    const row = rows[0];
    expect(row['TemplatToProcNo']).toBeNull();
    expect(row['ProcTypeToProcNo']).toBeNull();
    // SrtDate/EndDate는 proc 미보유 시 계획기간 폴백(.206 실측 — SS6 기간필터 필수), 시간만 null
    expect(row['SrtDate']).toBe(header.srtDate);
    expect(row['SrtTime']).toBeNull();
    expect(row['EndDate']).toBe(header.endDate);
    expect(row['EndTime']).toBeNull();
  });

  it('procs 여러 건이면 그 수만큼 전개, PoPProcSeq/ProdPlanSeq/header는 전 행 공통', () => {
    const rows = buildPopPlanRows(1510, 999999, header, [
      {
        VirtProcSerl: 1,
        TemplatProcNo: '1',
        ProcTypeSeq: 254,
        ProcTypeProcNo: '1',
        ProcSeq: 329,
        ProcLocSeq: 36,
      },
      {
        VirtProcSerl: 2,
        TemplatProcNo: '2',
        ProcTypeSeq: 255,
        ProcTypeProcNo: '2',
        ProcSeq: 330,
        ProcLocSeq: 37,
      },
    ]);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row['PoPProcSeq']).toBe(1510);
      expect(row['ProdPlanSeq']).toBe(999999);
      expect(row['TemplateSeq']).toBe(33);
      expect(row['ItemClassSeq']).toBe(2002026);
    }
    expect(rows[0]['PoPProcSerl']).toBe(1);
    expect(rows[1]['PoPProcSerl']).toBe(2);
    expect(rows[0]['ProcSeq']).toBe(329);
    expect(rows[1]['ProcSeq']).toBe(330);
  });

  it('procs 0건이면 빈 배열', () => {
    expect(buildPopPlanRows(1510, 999999, header, [])).toEqual([]);
  });
});

describe('validatePlanDates', () => {
  it('유효 범위 → null (통과)', () => {
    expect(validatePlanDates('20260722', '20260725')).toBeNull();
  });
  it('시작=종료 동일 → null (허용)', () => {
    expect(validatePlanDates('20260722', '20260722')).toBeNull();
  });
  it('실존하지 않는 월(13) → 시작일 오류', () => {
    expect(validatePlanDates('20261301', '20261305')).toMatch(/시작일/);
  });
  it('말일 초과(2월 30일) → 시작일 오류', () => {
    expect(validatePlanDates('20260230', '20260305')).toMatch(/시작일/);
  });
  it('종료일 비실존(1399) → 종료일 오류', () => {
    expect(validatePlanDates('20260722', '20261399')).toMatch(/종료일/);
  });
  it('종료일 < 시작일 → 순서 오류', () => {
    expect(validatePlanDates('20260725', '20260722')).toMatch(/이후여야/);
  });
  it('8자리 아님 → 시작일 오류', () => {
    expect(validatePlanDates('2026072', '20260725')).toMatch(/시작일/);
  });
});
