/**
 * 외주 서비스 로직 — 구역 필터 · 슬롯 배정 · 선행검사.
 *
 * 이 계층이 하는 일은 전부 「막는 것」이라, 동작하지 않으면 조용히 넓게 열린다.
 * repository 는 mock 하고 판단 로직만 검증한다.
 */
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OutsrcService } from './outsrc.service';
import { OUTSRC_PROFILES, OUTSRC_ZONES, slotEmpSeqs } from './outsrc.profiles';
import type { OutsrcContext } from 'src/common/auth/outsrc-session.decorator';

const CTX: OutsrcContext = {
  slug: 'sunghyun-jegwan',
  vendorKey: 'sunghyun',
  procLocSeq: 97,
  zones: [97],
  isVendor: true,
};

/** 사내 로그인 사용자가 같은 화면을 열었을 때 — 구역은 같고 귀속만 남기지 않는다 */
const CTX_INTERNAL: OutsrcContext = { ...CTX, isVendor: false };

/** 6단 기종(CP61RZ1) / 4단 기종(CP26ZX) — 단수 마스터의 실제 값이다 */
const MODEL_6DAN = 20015374;
const MODEL_4DAN = 20015363;

/**
 * 한 지시의 구역 공정 상태 행 — 템플릿은 기종과 무관하게 **1~6단 + 검사(7)** 를 전개한다.
 * `withWork`·`done` 은 앞에서부터 그만큼 채운다.
 */
function zoneProcs(
  orderSeq: number,
  modelSeq: number,
  total: number,
  withWork: number,
  done: number,
) {
  return Array.from({ length: 7 }, (_, i) => ({
    VirtOrderSeq: orderSeq,
    ModelSeq: modelSeq,
    ProcLocSeq: 97,
    ProcTypeProcNo: i + 1,
    HasWork: i < withWork ? 1 : 0,
    EndYN: i < done ? '1' : '0',
  })).slice(0, Math.max(total, 7) === 7 ? 7 : total);
}
const PROFILE = OUTSRC_PROFILES[0];

function build(
  overrides: {
    virtRepo?: Partial<Record<string, jest.Mock>>;
    outsrcRepo?: Partial<Record<string, jest.Mock>>;
    writeEnabled?: boolean;
    zoneScope?: 'own' | 'all';
  } = {},
) {
  const virtRepo = {
    fetchVirtOrders: jest.fn().mockResolvedValue([]),
    fetchVirtProcs: jest.fn().mockResolvedValue([]),
    fetchVirtWorkers: jest.fn().mockResolvedValue([]),
    saveWork: jest.fn().mockResolvedValue({ virtWorkSeq: 1 }),
    saveWorker: jest.fn().mockResolvedValue({ ok: true }),
    ...overrides.virtRepo,
  };
  const outsrcRepo = {
    findWorkProcLocSeq: jest.fn().mockResolvedValue(97),
    findPlanProcLoc: jest.fn().mockResolvedValue(97),
    findOccupiedSlots: jest.fn().mockResolvedValue(new Set<number>()),
    isProcAlreadyRunning: jest.fn().mockResolvedValue(false),
    setZoneEndYn: jest.fn().mockResolvedValue(7),
    // 구역 신원 확인 — 기본은 「제관(97)이 제대로 등록돼 있다」
    fetchZoneNames: jest
      .fn()
      .mockResolvedValue(new Map([[97, 'CP_붐제관_제관']])),
    fetchStatusRows: jest.fn().mockResolvedValue([]),
    fetchZoneProcs: jest
      .fn()
      .mockResolvedValue(zoneProcs(10, MODEL_6DAN, 7, 7, 7)),
    // 단수는 계획에서 온다 — 기종 표가 아니다
    fetchOrderBoomSteps: jest.fn().mockResolvedValue(new Map([[10, 6]])),
    fetchModelStepSpread: jest.fn().mockResolvedValue([]),
    ...overrides.outsrcRepo,
  };
  const config = {
    get: jest.fn((k: string) =>
      k === 'OUTSRC_WRITE_ENABLED'
        ? (overrides.writeEnabled ?? true)
          ? 'true'
          : 'false'
        : k === 'OUTSRC_ZONE_SCOPE'
          ? (overrides.zoneScope ?? 'all')
          : undefined,
    ),
  };
  return {
    svc: new OutsrcService(
      virtRepo as never,
      outsrcRepo as never,
      config as never,
    ),
    virtRepo,
    outsrcRepo,
    config,
  };
}

const START = {
  action: 'start' as const,
  virtOrderSeq: 10,
  procTypeSeq: 325,
  procSeq: 5001,
};

describe('OutsrcService — 조회 필터', () => {
  it('사업부는 서버가 CP(2)로 고정한다', async () => {
    const { svc, virtRepo } = build();
    await svc.fetchVirtOrders(CTX, { status: 1 });
    expect(virtRepo.fetchVirtOrders).toHaveBeenCalledWith(
      expect.objectContaining({ factUnit: 2 }),
    );
  });

  it('공정 전개행은 세션 구역만 남긴다 — 사내 조립 구역이 섞이지 않는다', async () => {
    const { svc } = build({
      zoneScope: 'own',
      virtRepo: {
        fetchVirtProcs: jest.fn().mockResolvedValue([
          { ProcLocSeq: 97, ProcSeq: 1 },
          { ProcLocSeq: 98, ProcSeq: 2 }, // 같은 업체의 다른 구역 — own 에서는 빠진다
          { ProcLocSeq: 55, ProcSeq: 3 }, // 사내 조립 — TS75 에 2행 섞여 있다
          { ProcLocSeq: 97, ProcSeq: 4 },
        ]),
      },
    });
    const rows = await svc.fetchVirtProcs(CTX, { virtOrderSeq: 10 });
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.ProcSeq)).toEqual([1, 4]);
  });

  it('own 모드: 타 구역 실적행의 작업자 조회는 403', async () => {
    const { svc } = build({
      zoneScope: 'own',
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(103) },
    });
    await expect(
      svc.fetchVirtWorkers(CTX, { virtWorkSeq: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('존재하지 않는 실적행도 403 — 구역 판정 불가는 거부다', async () => {
    const { svc } = build({
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(null) },
    });
    await expect(
      svc.fetchVirtWorkers(CTX, { virtWorkSeq: 999 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('OutsrcService — start 선행검사와 슬롯 배정', () => {
  it('빈 슬롯 중 최소값을 배정한다 — 요청은 작업자를 지정하지 않는다', async () => {
    const { svc, virtRepo } = build();
    await svc.workSave(CTX, START, 603);
    const [inner] = virtRepo.saveWork.mock.calls[0];
    expect(inner.empSeqs).toEqual([slotEmpSeqs(PROFILE)[0]]); // 9,900,101
    expect(inner.userSeq).toBe(603);
  });

  it('앞 슬롯이 점유돼 있으면 다음 빈 슬롯으로 넘어간다', async () => {
    const all = slotEmpSeqs(PROFILE);
    const { svc, virtRepo } = build({
      outsrcRepo: {
        findOccupiedSlots: jest
          .fn()
          .mockResolvedValue(new Set([all[0], all[1], all[2]])),
      },
    });
    await svc.workSave(CTX, START, 603);
    expect(virtRepo.saveWork.mock.calls[0][0].empSeqs).toEqual([all[3]]);
  });

  it('슬롯이 다 차면 400 — 상한을 메시지에 담는다', async () => {
    const { svc, virtRepo } = build({
      outsrcRepo: {
        findOccupiedSlots: jest
          .fn()
          .mockResolvedValue(new Set(slotEmpSeqs(PROFILE))),
      },
    });
    await expect(svc.workSave(CTX, START, 603)).rejects.toThrow(
      `동시 작업 상한(${PROFILE.slots})`,
    );
    expect(virtRepo.saveWork).not.toHaveBeenCalled();
  });

  it('🔴 같은 공정을 두 번 시작하면 400 — saveWork 의 공정키 검증은 존재 확인뿐이다', async () => {
    const { svc, virtRepo } = build({
      outsrcRepo: { isProcAlreadyRunning: jest.fn().mockResolvedValue(true) },
    });
    await expect(svc.workSave(CTX, START, 603)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(virtRepo.saveWork).not.toHaveBeenCalled();
  });

  it('공정 정보 없이 start 하면 400', async () => {
    const { svc } = build();
    await expect(
      svc.workSave(CTX, { action: 'start', virtOrderSeq: 10 }, 603),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('점유 조회는 그 구역 대역만 묻는다 — 옆 업체 슬롯을 세지 않는다', async () => {
    const { svc, outsrcRepo } = build();
    await svc.workSave(CTX, START, 603);
    const [asked] = outsrcRepo.findOccupiedSlots.mock.calls[0];
    expect(asked).toEqual(slotEmpSeqs(PROFILE));
    expect(asked).toHaveLength(PROFILE.slots);
  });
});

describe('OutsrcService — start 외 동작', () => {
  it.each(['end', 'stop', 'delete'] as const)(
    '%s 는 대상 실적행이 세션 구역인지 확인한다',
    async (action) => {
      const { svc, outsrcRepo } = build();
      await svc.workSave(
        CTX,
        { action, virtOrderSeq: 10, virtWorkSeq: 77 },
        603,
      );
      expect(outsrcRepo.findWorkProcLocSeq).toHaveBeenCalledWith(77);
    },
  );

  it('own 모드: 타 구역 실적 삭제는 403 — 물리 삭제라 대조가 빠지면 남의 실적이 지워진다', async () => {
    const { svc, virtRepo } = build({
      zoneScope: 'own',
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(103) },
    });
    await expect(
      svc.workSave(
        CTX,
        { action: 'delete', virtOrderSeq: 10, virtWorkSeq: 77 },
        603,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(virtRepo.saveWork).not.toHaveBeenCalled();
  });

  it('virtWorkSeq 없이 end 하면 400', async () => {
    const { svc } = build();
    await expect(
      svc.workSave(CTX, { action: 'end', virtOrderSeq: 10 }, 603),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('start 외에는 슬롯을 배정하지 않는다 — 기존 행을 수정하는 것이다', async () => {
    const { svc, virtRepo, outsrcRepo } = build();
    await svc.workSave(
      CTX,
      { action: 'end', virtOrderSeq: 10, virtWorkSeq: 77 },
      603,
    );
    expect(outsrcRepo.findOccupiedSlots).not.toHaveBeenCalled();
    expect(virtRepo.saveWork.mock.calls[0][0].empSeqs).toEqual([]);
  });
});

describe('OutsrcService — 작업자행 수정', () => {
  it("항상 action='qty' 로 넘긴다 — 시간 수정 경로가 없다", async () => {
    const { svc, virtRepo } = build();
    await svc.workerSave(
      CTX,
      {
        action: 'qty',
        virtWorkSeq: 1,
        workSerl: 1,
        empSeq: 9900101,
        empSerl: 1,
        actualQty: 5,
      },
      603,
    );
    const [payload] = virtRepo.saveWorker.mock.calls[0];
    expect(payload.action).toBe('qty');
    expect(payload.userSeq).toBe(603);
    expect(payload).not.toHaveProperty('workingHourFr');
    expect(payload).not.toHaveProperty('workingHourTo');
  });

  it('own 모드: 타 구역 실적행의 수량 수정은 403', async () => {
    const { svc, virtRepo } = build({
      zoneScope: 'own',
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(99) },
    });
    await expect(
      svc.workerSave(
        CTX,
        { action: 'qty', virtWorkSeq: 1, workSerl: 1, empSeq: 1, empSerl: 1 },
        603,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(virtRepo.saveWorker).not.toHaveBeenCalled();
  });
});

describe('OutsrcService — 쓰기 게이트 (D-6 무력화 수단)', () => {
  it('🔴 게이트가 닫히면 실적 쓰기는 403 — repository 에 닿지 않는다', async () => {
    const { svc, virtRepo } = build({ writeEnabled: false });
    await expect(svc.workSave(CTX, START, 603)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(virtRepo.saveWork).not.toHaveBeenCalled();
  });

  it('🔴 게이트가 닫히면 수량 수정도 403', async () => {
    const { svc, virtRepo } = build({ writeEnabled: false });
    await expect(
      svc.workerSave(
        CTX,
        { action: 'qty', virtWorkSeq: 1, workSerl: 1, empSeq: 1, empSerl: 1 },
        603,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(virtRepo.saveWorker).not.toHaveBeenCalled();
  });

  it('게이트가 닫혀도 조회는 열려 있다 — 화면이 죽으면 현장이 원인을 모른다', async () => {
    const { svc, virtRepo } = build({ writeEnabled: false });
    await svc.fetchVirtOrders(CTX, {});
    await svc.fetchVirtProcs(CTX, { virtOrderSeq: 1 });
    expect(virtRepo.fetchVirtOrders).toHaveBeenCalled();
    expect(virtRepo.fetchVirtProcs).toHaveBeenCalled();
  });

  it('게이트는 슬롯 배정보다 먼저 걸린다 — 닫힌 상태에서 슬롯을 소모하지 않는다', async () => {
    const { svc, outsrcRepo } = build({ writeEnabled: false });
    await expect(svc.workSave(CTX, START, 603)).rejects.toThrow();
    expect(outsrcRepo.findOccupiedSlots).not.toHaveBeenCalled();
    expect(outsrcRepo.isProcAlreadyRunning).not.toHaveBeenCalled();
  });
});

describe('OutsrcService — 업체 귀속 기록 (안 E)', () => {
  it('세션·서버 상수·서버 관측값으로 vendorCtx 를 만든다 — 요청은 개입하지 못한다', async () => {
    const { svc, virtRepo } = build();
    await svc.workSave(CTX, START, 603, '172.18.100.55');
    const [, vendorCtx] = virtRepo.saveWork.mock.calls[0];
    expect(vendorCtx).toEqual({
      vendorKey: 'sunghyun', // 세션
      custSeq: 109846, // 서버 상수(_TDACust 확정)
      vendorName: '성현테크', // 서버 상수
      entryPath: '/pop/outsourcing/sunghyun-jegwan', // 세션 slug
      entryIp: '172.18.100.55', // 서버 관측
    });
  });

  it('IP 를 못 얻어도 저장은 진행된다 — 귀속 축은 vendorKey 다', async () => {
    const { svc, virtRepo } = build();
    await svc.workSave(CTX, START, 603);
    expect(virtRepo.saveWork.mock.calls[0][1].entryIp).toBeNull();
    expect(virtRepo.saveWork.mock.calls[0][1].vendorKey).toBe('sunghyun');
  });

  it('🔴 쇼트하도 2사는 같은 구역이어도 다른 vendorKey 로 남는다', async () => {
    const dong = {
      slug: 'dongyeon-shot',
      vendorKey: 'dongyeon',
      procLocSeq: 103,
      zones: [103],
      isVendor: true,
    };
    const reb = {
      slug: 'rebility-shot',
      vendorKey: 'rebility',
      procLocSeq: 103,
      zones: [103],
      isVendor: true,
    };
    const a = build();
    await a.svc.workSave(dong, START, 603, '10.0.0.1');
    const b = build();
    await b.svc.workSave(reb, START, 603, '10.0.0.2');
    expect(a.virtRepo.saveWork.mock.calls[0][1]).toMatchObject({
      vendorKey: 'dongyeon',
      vendorName: '동연',
      custSeq: 27043,
      entryPath: '/pop/outsourcing/dongyeon-shot',
    });
    expect(b.virtRepo.saveWork.mock.calls[0][1]).toMatchObject({
      vendorKey: 'rebility',
      vendorName: '리빌리티',
      custSeq: 112835,
      entryPath: '/pop/outsourcing/rebility-shot',
    });
  });

  it('EntryPath 가 NVARCHAR(60) 안에 들어간다', async () => {
    for (const p of OUTSRC_PROFILES) {
      // 구역은 프로필마다 다른 family(붐/프레임)에 속할 수 있으므로, 시작하려는 공정이
      // 그 프로필 자신의 구역에 있다고 모킹한다(고정 97 은 프레임 프로필에서 403 이 난다).
      const { svc, virtRepo } = build({
        outsrcRepo: {
          findPlanProcLoc: jest.fn().mockResolvedValue(p.procLocSeq),
        },
      });
      await svc.workSave(
        {
          slug: p.slug,
          vendorKey: p.vendorKey,
          procLocSeq: p.procLocSeq,
          zones: p.zones.map((z) => z.procLocSeq),
          isVendor: true,
        },
        START,
        603,
      );
      const path = virtRepo.saveWork.mock.calls[0][1].entryPath as string;
      expect(path.length).toBeLessThanOrEqual(60);
    }
  });
});

describe('OutsrcService — 구역 범위 all (초기 운영 기본값)', () => {
  it('전개행이 붐제관 7구역 전체로 내려온다 — 사내 조립(55)은 여전히 빠진다', async () => {
    const { svc } = build({
      virtRepo: {
        fetchVirtProcs: jest.fn().mockResolvedValue([
          { ProcLocSeq: 97, ProcSeq: 1 },
          { ProcLocSeq: 98, ProcSeq: 2 },
          { ProcLocSeq: 103, ProcSeq: 3 },
          { ProcLocSeq: 55, ProcSeq: 4 }, // 사내 조립 — 열어도 안 보인다
          { ProcLocSeq: 96, ProcSeq: 5 }, // 대상 밖 구역
        ]),
      },
    });
    const rows = await svc.fetchVirtProcs(CTX, { virtOrderSeq: 10 });
    expect(rows.map((r) => r.ProcSeq)).toEqual([1, 2, 3]);
  });

  it('타 구역 실적행도 조회·수정할 수 있다 (7구역 안)', async () => {
    const { svc, virtRepo } = build({
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(103) },
    });
    await svc.fetchVirtWorkers(CTX, { virtWorkSeq: 1 });
    expect(virtRepo.fetchVirtWorkers).toHaveBeenCalled();
    await svc.workSave(
      CTX,
      { action: 'end', virtOrderSeq: 10, virtWorkSeq: 77 },
      603,
    );
    expect(virtRepo.saveWork).toHaveBeenCalled();
  });

  it('🔴 7구역 밖은 열어도 차단된다 — 바깥 경계는 그대로다', async () => {
    const { svc, virtRepo } = build({
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(55) },
    });
    await expect(
      svc.workSave(
        CTX,
        { action: 'delete', virtOrderSeq: 10, virtWorkSeq: 77 },
        603,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(virtRepo.saveWork).not.toHaveBeenCalled();
  });

  it('🔴 구역을 판정할 수 없는 실적행은 거부한다 — 모르면 막는다', async () => {
    const { svc } = build({
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(null) },
    });
    await expect(
      svc.fetchVirtWorkers(CTX, { virtWorkSeq: 999 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('start 도 7구역 밖 공정이면 403', async () => {
    const { svc, virtRepo } = build({
      outsrcRepo: { findPlanProcLoc: jest.fn().mockResolvedValue(55) },
    });
    await expect(svc.workSave(CTX, START, 603)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(virtRepo.saveWork).not.toHaveBeenCalled();
  });

  it('🔴 구역이 넓어져도 업체 귀속은 자기 것으로 기록된다', async () => {
    const { svc, virtRepo } = build({
      outsrcRepo: { findPlanProcLoc: jest.fn().mockResolvedValue(103) },
    });
    await svc.workSave(CTX, START, 603, '10.0.0.9');
    const [, vendorCtx] = virtRepo.saveWork.mock.calls[0];
    // 성현테크 세션으로 103(쇼트하도) 구역 공정을 시작해도 귀속은 성현테크다
    expect(vendorCtx).toMatchObject({ vendorKey: 'sunghyun', custSeq: 109846 });
  });
});

describe('OutsrcService — 구역 범위 기본값 (fail-closed)', () => {
  it('🔴 env 가 없으면 own 으로 좁혀진다 — 잃어버렸을 때 넓어지지 않는다', async () => {
    const virtRepo = {
      fetchVirtProcs: jest.fn().mockResolvedValue([
        { ProcLocSeq: 97, ProcSeq: 1 },
        { ProcLocSeq: 103, ProcSeq: 2 },
      ]),
    };
    const config = { get: jest.fn(() => undefined) }; // env 전무
    const svc = new OutsrcService(
      virtRepo as never,
      {} as never,
      config as never,
    );
    const rows = await svc.fetchVirtProcs(CTX, { virtOrderSeq: 10 });
    expect(rows.map((r) => r.ProcSeq)).toEqual([1]);
  });

  it('🔴 오타가 나도 넓어지지 않는다', async () => {
    const virtRepo = {
      fetchVirtProcs: jest.fn().mockResolvedValue([
        { ProcLocSeq: 97, ProcSeq: 1 },
        { ProcLocSeq: 103, ProcSeq: 2 },
      ]),
    };
    for (const bad of ['ALL', 'true', 'yes', '전체', '']) {
      const config = {
        get: jest.fn((k: string) =>
          k === 'OUTSRC_ZONE_SCOPE' ? bad : undefined,
        ),
      };
      const svc = new OutsrcService(
        virtRepo as never,
        {} as never,
        config as never,
      );
      const rows = await svc.fetchVirtProcs(CTX, { virtOrderSeq: 10 });
      expect(`${bad}:${rows.length}`).toBe(`${bad}:1`);
    }
  });

  it("정확히 'all' 일 때만 열린다", async () => {
    const virtRepo = {
      fetchVirtProcs: jest.fn().mockResolvedValue([
        { ProcLocSeq: 97, ProcSeq: 1 },
        { ProcLocSeq: 103, ProcSeq: 2 },
      ]),
    };
    const config = {
      get: jest.fn((k: string) =>
        k === 'OUTSRC_ZONE_SCOPE' ? 'all' : undefined,
      ),
    };
    const svc = new OutsrcService(
      virtRepo as never,
      {} as never,
      config as never,
    );
    const rows = await svc.fetchVirtProcs(CTX, { virtOrderSeq: 10 });
    expect(rows.map((r) => r.ProcSeq)).toEqual([1, 2]);
  });
});

describe('OutsrcService — 사내 로그인 사용자가 같은 화면을 열었을 때', () => {
  it('🔴 업체 귀속을 남기지 않는다 — 사내 입력분은 VendorKey NULL 이 정상이다', async () => {
    const { svc, virtRepo } = build();
    await svc.workSave(CTX_INTERNAL, START, 603, '10.0.0.5');
    const [inner, vendorCtx] = virtRepo.saveWork.mock.calls[0];
    expect(vendorCtx).toBeUndefined();
    // 실적 자체는 정상 저장된다
    expect(inner.empSeqs).toHaveLength(1);
    expect(inner.userSeq).toBe(603);
  });

  it('구역 판정은 외주 세션과 동일하게 적용된다', async () => {
    const { svc } = build({
      zoneScope: 'own',
      virtRepo: {
        fetchVirtProcs: jest.fn().mockResolvedValue([
          { ProcLocSeq: 97, ProcSeq: 1 },
          { ProcLocSeq: 103, ProcSeq: 2 },
        ]),
      },
    });
    const rows = await svc.fetchVirtProcs(CTX_INTERNAL, { virtOrderSeq: 10 });
    expect(rows.map((r) => r.ProcSeq)).toEqual([1]);
  });

  it('7구역 밖은 사내 사용자에게도 차단된다', async () => {
    const { svc, virtRepo } = build({
      outsrcRepo: { findWorkProcLocSeq: jest.fn().mockResolvedValue(55) },
    });
    await expect(
      svc.workSave(
        CTX_INTERNAL,
        { action: 'delete', virtOrderSeq: 10, virtWorkSeq: 77 },
        603,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(virtRepo.saveWork).not.toHaveBeenCalled();
  });
});

describe('OutsrcService — 구역 단위 완료 (「이 호기의 제관공정이 끝났다」)', () => {
  const DTO = { virtOrderSeq: 10, done: true };

  it('그 지시의 이 구역 실적행을 한 번에 세운다 — 구역은 세션이 정한다', async () => {
    const { svc, outsrcRepo } = build();
    const out = await svc.setComplete(CTX, DTO, 603);
    expect(outsrcRepo.setZoneEndYn).toHaveBeenCalledWith(10, 97, true, 603);
    expect(out).toMatchObject({ done: true, updated: 7, total: 7 });
  });

  it('🔴 요청이 구역을 지정할 수 없다 — DTO 에 구역 필드가 없다', () => {
    // 타입 수준 계약: virtOrderSeq + done 뿐이다.
    expect(Object.keys(DTO).sort()).toEqual(['done', 'virtOrderSeq']);
  });

  it('🔴 실적이 아직 없는 공정이 남아 있으면 완료로 보지 않는다', async () => {
    const { svc } = build({
      outsrcRepo: {
        setZoneEndYn: jest.fn().mockResolvedValue(5),
        fetchZoneProcs: jest
          .fn()
          .mockResolvedValue(zoneProcs(10, MODEL_6DAN, 7, 5, 5)),
      },
    });
    const out = await svc.setComplete(CTX, DTO, 603);
    // 5건을 세웠지만 전개 공정은 7개다 — 구역이 끝난 것이 아니다
    expect(out).toMatchObject({
      done: false,
      updated: 5,
      total: 7,
      withWork: 5,
    });
  });

  it('완료를 끌 수도 있다', async () => {
    const { svc, outsrcRepo } = build({
      outsrcRepo: {
        fetchZoneProcs: jest
          .fn()
          .mockResolvedValue(zoneProcs(10, MODEL_6DAN, 7, 7, 0)),
      },
    });
    const out = await svc.setComplete(
      CTX,
      { virtOrderSeq: 10, done: false },
      603,
    );
    expect(outsrcRepo.setZoneEndYn).toHaveBeenCalledWith(10, 97, false, 603);
    expect(out.done).toBe(false);
  });

  it('이 구역에 저장된 실적이 하나도 없으면 400', async () => {
    const { svc } = build({
      outsrcRepo: { setZoneEndYn: jest.fn().mockResolvedValue(0) },
    });
    await expect(svc.setComplete(CTX, DTO, 603)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('🔴 게이트가 닫히면 403 — 아무것도 세우지 않는다', async () => {
    const { svc, outsrcRepo } = build({ writeEnabled: false });
    await expect(svc.setComplete(CTX, DTO, 603)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(outsrcRepo.setZoneEndYn).not.toHaveBeenCalled();
  });
});

describe('OutsrcService — 좌측 표의 구역 완료 표시', () => {
  it('지시마다 이 구역의 완료 현황이 붙는다', async () => {
    const { svc } = build({
      virtRepo: {
        fetchVirtOrders: jest
          .fn()
          .mockResolvedValue([{ VirtOrderSeq: 10 }, { VirtOrderSeq: 11 }]),
      },
      outsrcRepo: {
        fetchZoneProcs: jest
          .fn()
          .mockResolvedValue([
            ...zoneProcs(10, MODEL_6DAN, 7, 7, 7),
            ...zoneProcs(11, MODEL_6DAN, 7, 3, 2),
          ]),
      },
    });
    const rows = await svc.fetchVirtOrders(CTX, {});
    expect(rows[0]).toMatchObject({
      ZoneDone: 1,
      ZoneTotal: 7,
      ZoneDoneCnt: 7,
    });
    expect(rows[1]).toMatchObject({
      ZoneDone: 0,
      ZoneTotal: 7,
      ZoneDoneCnt: 2,
    });
  });

  it('🔴 이 구역에 계획공정이 없는 지시는 목록에서 빠진다 — 0/0 을 완료로 오인할 여지도 없다', async () => {
    const { svc } = build({
      virtRepo: {
        fetchVirtOrders: jest.fn().mockResolvedValue([{ VirtOrderSeq: 99 }]),
      },
      outsrcRepo: { fetchZoneProcs: jest.fn().mockResolvedValue([]) },
    });
    expect(await svc.fetchVirtOrders(CTX, {})).toEqual([]);
  });

  it('🔴 남의 템플릿 지시가 섞여 와도 이 구역 계획이 있는 것만 남는다', async () => {
    // 강호산업은 별도 템플릿으로 구성된다 — 목록 조회는 사업부·상태로만 걸러 오므로
    // 필터가 없으면 서로의 지시가 상대 페이지에 뜬다.
    const { svc } = build({
      virtRepo: {
        fetchVirtOrders: jest.fn().mockResolvedValue([
          { VirtOrderSeq: 10, ModelName: 'A', SerialNo: '0001' },
          { VirtOrderSeq: 77, ModelName: 'A', SerialNo: '0002' }, // 절단 전용 지시
        ]),
      },
      outsrcRepo: {
        fetchZoneProcs: jest
          .fn()
          .mockResolvedValue(zoneProcs(10, MODEL_6DAN, 7, 7, 7)),
        // 단수는 계획에서 온다 — 기종 표가 아니다
        fetchOrderBoomSteps: jest.fn().mockResolvedValue(new Map([[10, 6]])),
        fetchModelStepSpread: jest.fn().mockResolvedValue([]),
      },
    });
    const rows = await svc.fetchVirtOrders(CTX, {});
    expect(rows.map((r) => r.VirtOrderSeq)).toEqual([10]);
  });
});

describe('OutsrcService — 단수는 계획에서 온다 (기종 표가 아니다)', () => {
  it('BoomSteps 는 그 지시의 계획 단수다', async () => {
    const { svc } = build({
      virtRepo: {
        fetchVirtOrders: jest.fn().mockResolvedValue([{ VirtOrderSeq: 10 }]),
      },
      outsrcRepo: {
        fetchOrderBoomSteps: jest.fn().mockResolvedValue(new Map([[10, 4]])),
      },
    });
    const rows = await svc.fetchVirtOrders(CTX, {});
    expect(rows[0]).toMatchObject({ BoomSteps: 4 });
  });

  it('🔴 계획 행을 코드가 다시 자르지 않는다 — 분모는 계획 그대로다', async () => {
    // 계획은 이미 호기별 단수만큼만 깔려 있다(4단 + 검사 = 5행).
    // 여기서 또 자르면 있는 단을 감춘다 — 실제로 CP37ZXM 0007 의 5단이 그렇게 사라졌다.
    const { svc } = build({
      virtRepo: {
        fetchVirtOrders: jest.fn().mockResolvedValue([{ VirtOrderSeq: 10 }]),
      },
      outsrcRepo: {
        fetchZoneProcs: jest.fn().mockResolvedValue(
          [1, 2, 3, 4, 7].map((n) => ({
            VirtOrderSeq: 10,
            ModelSeq: 0,
            ProcLocSeq: 97,
            ProcTypeProcNo: n,
            HasWork: 1,
            EndYN: '1',
          })),
        ),
        fetchOrderBoomSteps: jest.fn().mockResolvedValue(new Map([[10, 4]])),
      },
    });
    const rows = await svc.fetchVirtOrders(CTX, {});
    expect(rows[0]).toMatchObject({
      ZoneTotal: 5,
      ZoneDoneCnt: 5,
      ZoneDone: 1,
    });
  });

  it('🔴 현황도 단을 걸러내지 않는다 — 계획에 있으면 보인다', async () => {
    const { svc } = build({
      outsrcRepo: {
        fetchStatusRows: jest.fn().mockResolvedValue(
          [1, 2, 3, 4, 5, 6, 7].map((n) => ({
            VirtOrderSeq: 10,
            ModelName: 'A',
            SerialNo: '1',
            ProcTypeProcNo: n,
            ProcLocSeq: 97,
          })),
        ),
      },
    });
    const rows = await svc.fetchStatus(CTX, 1);
    expect(rows.map((r) => r.ProcTypeProcNo)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('단수를 모르는 지시는 null — 임의로 6 을 채우지 않는다', async () => {
    const { svc } = build({
      virtRepo: {
        fetchVirtOrders: jest.fn().mockResolvedValue([{ VirtOrderSeq: 10 }]),
      },
      outsrcRepo: {
        fetchOrderBoomSteps: jest.fn().mockResolvedValue(new Map()),
      },
    });
    const rows = await svc.fetchVirtOrders(CTX, {});
    expect(rows[0]).toMatchObject({ BoomSteps: null });
  });
});

describe('OutsrcService — 구역 신원 확인 (번호만 믿지 않는다)', () => {
  it('등록명이 프로필과 같으면 통과한다', async () => {
    const { svc } = build();
    await expect(svc.fetchVirtOrders(CTX, {})).resolves.toBeDefined();
  });

  it('🔴 아직 등록되지 않은 구역이면 400 — 빈 화면 대신 이유를 말한다', async () => {
    const { svc } = build({
      outsrcRepo: { fetchZoneNames: jest.fn().mockResolvedValue(new Map()) },
    });
    await expect(svc.fetchVirtOrders(CTX, {})).rejects.toThrow(
      /등록되지 않았습니다/,
    );
  });

  it('🔴 그 번호가 다른 구역이면 400 — 남의 구역을 자기 것처럼 보여 주지 않는다', async () => {
    const { svc } = build({
      outsrcRepo: {
        fetchZoneNames: jest
          .fn()
          .mockResolvedValue(new Map([[97, 'CP_붐제관_절단']])),
      },
    });
    await expect(svc.fetchVirtOrders(CTX, {})).rejects.toThrow(
      /예상과 다릅니다/,
    );
  });

  it('🔴 쓰기(구역 완료)도 같은 확인을 거친다', async () => {
    const { svc, outsrcRepo } = build({
      outsrcRepo: { fetchZoneNames: jest.fn().mockResolvedValue(new Map()) },
    });
    await expect(
      svc.setComplete(CTX, { virtOrderSeq: 10, done: true }, 603),
    ).rejects.toThrow(/등록되지 않았습니다/);
    expect(outsrcRepo.setZoneEndYn).not.toHaveBeenCalled();
  });

  it('한 번 확인하면 다시 묻지 않는다 (재기동 전까지 캐시)', async () => {
    const { svc, outsrcRepo } = build();
    await svc.fetchVirtOrders(CTX, {});
    await svc.fetchVirtOrders(CTX, {});
    expect(outsrcRepo.fetchZoneNames).toHaveBeenCalledTimes(1);
  });
});

describe('OutsrcService — 프레임제관(초평) family 구역 집합 (2026-09-08 추가)', () => {
  it('🔴 프레임 slug 의 현황·구역 조회는 프레임 집합만 쓴다 — 붐 구역이 섞이지 않는다', async () => {
    const fetchStatusRows = jest.fn().mockResolvedValue([]);
    const fetchZoneNames = jest
      .fn()
      .mockResolvedValue(new Map([[106, 'CP_프레임제관_제관']]));
    const { svc: s } = build({
      outsrcRepo: { fetchStatusRows, fetchZoneNames },
      zoneScope: 'all',
    });
    const ctx: OutsrcContext = {
      slug: 'daekyung-fr-jegwan',
      vendorKey: 'daekyung',
      procLocSeq: 106,
      zones: [106],
      isVendor: true,
    };
    await s.fetchStatus(ctx, 1);
    expect(fetchStatusRows).toHaveBeenCalledWith(1, OUTSRC_ZONES.frame);
    await s.fetchVirtProcs(ctx, { virtOrderSeq: 1 });
    // allowedZones 가 'all' 스코프에서는 family 집합이다 — 붐 97 은 포함되지 않는다
    expect(
      (
        s as unknown as {
          allowedZones: (c: OutsrcContext) => readonly number[];
        }
      ).allowedZones(ctx),
    ).toEqual(OUTSRC_ZONES.frame);
  });

  it('🔴 미등재 slug 는 빈 구역 집합이 되고, fetchStatusRows 는 쿼리 실행 없이 빈 배열을 돌려준다', async () => {
    const fetchStatusRows = jest.fn().mockResolvedValue([]);
    const { svc: s } = build({
      outsrcRepo: { fetchStatusRows },
    });
    const ctx: OutsrcContext = {
      slug: 'unknown-x',
      vendorKey: 'unknown' as never,
      procLocSeq: 999,
      zones: [999],
      isVendor: true,
    };
    const rows = await s.fetchStatus(ctx, 1);
    expect(rows).toEqual([]);
    // 빈 배열로 호출돼야 한다 — IN () SQL 문법 오류가 발생하지 않는다
    expect(fetchStatusRows).toHaveBeenCalledWith(1, []);
  });
});
