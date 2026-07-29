// 공정흐름유형등록(145) 저장 — 게이트·DTO 단위 검증. **DB 불필요**.
//
// ★ 이 파일이 지키는 것: ARCH-03이 요구한 두 제약을 **문서가 아니라 코드가** 강제하는가.
//     ① 태그별 분할 개방 (A → D → U). U는 사장 별도 결재
//     ② 145 + 969 동시 개방 금지 (같은 테이블 `_TPDROUItemProcRev` 락 경합)
//   실행 경로를 만들기 전에 **막히는지부터** 증명한다. 게이트가 새면 나머지 검증이 무의미하다.
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { PdProcTypeService } from './pd-proc-type.service';
import { validateMasterRows, validateItemRows } from './dto/save.dto';
import {
  PD_PROC_TYPE_REGISTRY,
  PD_PROC_TYPE_WRITE_TAGS,
  PD_PROC_TYPE_CONFLICTING_GATES,
  PD_PROC_TYPE_DELETE_GUARDS,
} from './pd-proc-type.registry';
import type { MetaCrudExecutor } from '../../pop/meta-crud/meta-crud.executor';

/** 체인이 실제로 불렸는지 관측한다 — 게이트가 샜는지 판정하는 유일한 신호다. */
const makeService = (env: Record<string, string | undefined>) => {
  const execWriteChain = jest.fn().mockResolvedValue({ ok: true, rows: [] });
  const executor = { execWriteChain } as unknown as MetaCrudExecutor;
  const config = {
    get: (k: string) => env[k],
  } as unknown as ConfigService;
  return {
    service: new PdProcTypeService(executor, config),
    execWriteChain,
  };
};

const masterRow = (over: Record<string, unknown> = {}) => ({
  WorkingTag: 'A',
  ProcTypeSeq: 0,
  ProcTypeName: '신규유형',
  FileSeq: 0,
  FileName: '',
  Remark: '',
  ...over,
});

const USER = 1109001;

describe('145 저장 — 게이트 (ARCH-03 분할 개방)', () => {
  it('게이트 미설정이면 전부 차단이다 (기본값)', async () => {
    const { service, execWriteChain } = makeService({});
    await expect(
      service.saveMaster({ master: [masterRow()] }, USER),
    ).rejects.toThrow(ForbiddenException);
    // ★ SP가 한 번도 불리지 않아야 한다 — "예외는 났지만 이미 실행됨"을 배제
    expect(execWriteChain).not.toHaveBeenCalled();
  });

  it("★ 'true'는 열리지 않는다 — 이 게이트는 불리언이 아니라 태그 집합이다", async () => {
    // 다른 화면 게이트가 전부 'true'라서 습관적으로 넣기 쉽다.
    // 조용히 무시하거나 전부 열지 않고 **설정 오류로 실패**시킨다.
    const { service, execWriteChain } = makeService({
      PD_PROC_TYPE_WRITE_ENABLED: 'true',
    });
    await expect(
      service.saveMaster({ master: [masterRow()] }, USER),
    ).rejects.toThrow(/태그 집합/);
    expect(execWriteChain).not.toHaveBeenCalled();
  });

  it("'A'는 신규만 허용하고 U/D를 거부한다 (969 파급 0인 단계)", async () => {
    const { service, execWriteChain } = makeService({
      PD_PROC_TYPE_WRITE_ENABLED: 'A',
    });
    await expect(
      service.saveMaster({ master: [masterRow()] }, USER),
    ).resolves.toMatchObject({ ok: true });
    expect(execWriteChain).toHaveBeenCalledTimes(1);

    for (const tag of ['U', 'D']) {
      await expect(
        service.saveMaster(
          { master: [masterRow({ WorkingTag: tag, ProcTypeSeq: 1 })] },
          USER,
        ),
      ).rejects.toThrow(/허용되지 않은 작업/);
    }
    expect(execWriteChain).toHaveBeenCalledTimes(1); // 늘지 않았다
  });

  it("'AD'는 U만 거부한다 (U는 파급 최대 3,435행 + 가드 없음)", async () => {
    const { service, execWriteChain } = makeService({
      PD_PROC_TYPE_WRITE_ENABLED: 'AD',
    });
    await expect(
      service.saveMaster(
        { master: [masterRow({ WorkingTag: 'D', ProcTypeSeq: 1 })] },
        USER,
      ),
    ).resolves.toMatchObject({ ok: true });

    await expect(
      service.saveMaster(
        {
          master: [
            masterRow({
              WorkingTag: 'U',
              ProcTypeSeq: 1,
              ProcTypeName: '수정',
            }),
          ],
        },
        USER,
      ),
    ).rejects.toThrow(/허용되지 않은 작업/);
    expect(execWriteChain).toHaveBeenCalledTimes(1); // D만 실행됐다
  });

  it("'ADU'는 전부 허용한다 (★ 사장 별도 결재 사항)", async () => {
    const { service } = makeService({ PD_PROC_TYPE_WRITE_ENABLED: 'ADU' });
    await expect(
      service.saveMaster(
        {
          master: [
            masterRow({ WorkingTag: 'U', ProcTypeSeq: 1, ProcTypeName: 'x' }),
          ],
        },
        USER,
      ),
    ).resolves.toMatchObject({ ok: true });
  });

  it('★ 969 게이트가 열려 있으면 145 저장을 거부한다 (락 경합)', async () => {
    const { service, execWriteChain } = makeService({
      PD_PROC_TYPE_WRITE_ENABLED: 'A',
      PD_ROU_ITEM_PROC_TYPE_WRITE_ENABLED: 'true',
    });
    await expect(
      service.saveMaster({ master: [masterRow()] }, USER),
    ).rejects.toThrow(/동시 개방|락 경합|PD_ROU_ITEM_PROC_TYPE_WRITE_ENABLED/);
    expect(execWriteChain).not.toHaveBeenCalled();
  });

  it('세션 사용자가 없으면 저장하지 않는다 (감사 귀속 위조 차단)', async () => {
    const { service, execWriteChain } = makeService({
      PD_PROC_TYPE_WRITE_ENABLED: 'A',
    });
    for (const bad of [0, -1, NaN, 1.5]) {
      await expect(
        service.saveMaster({ master: [masterRow()] }, bad),
      ).rejects.toThrow(ForbiddenException);
    }
    expect(execWriteChain).not.toHaveBeenCalled();
  });

  it('빈 배열은 SP를 부르지 않고 성공으로 끝난다', async () => {
    const { service, execWriteChain } = makeService({
      PD_PROC_TYPE_WRITE_ENABLED: 'A',
    });
    await expect(
      service.saveMaster({ master: [] }, USER),
    ).resolves.toMatchObject({ ok: true });
    await expect(service.saveItem({ item: [] }, USER)).resolves.toMatchObject({
      ok: true,
    });
    expect(execWriteChain).not.toHaveBeenCalled();
  });

  it('아이템 저장도 같은 게이트를 탄다', async () => {
    const { service, execWriteChain } = makeService({});
    await expect(
      service.saveItem(
        { item: [{ WorkingTag: 'A', ProcTypeSeq: 1, ProcSeq: 1 }] },
        USER,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(execWriteChain).not.toHaveBeenCalled();
  });
});

describe('145 저장 — registry 계약', () => {
  it('★ 마스터 봉투는 DataBlock1, 아이템은 DataBlock2다', () => {
    // ARCH-03 ①: Save SP가 DataBlock2도 열지만 **데이터를 읽지 않는다**(스키마 확보용).
    // 채우면 실테이블 조인 행이 누적되고 로그가 중복된다 — **빈 쪽이 원본 동등**이다.
    expect(PD_PROC_TYPE_REGISTRY.chainDataBlocks).toEqual({
      saveMaster: 'DataBlock1',
      saveItem: 'DataBlock2',
    });
  });

  it('체인 2개가 Check → Save 순서다 (input original → previous)', () => {
    expect(PD_PROC_TYPE_REGISTRY.chains.saveMaster).toEqual([
      { sp: '_SPDProcTypeCheck', input: 'original' },
      { sp: '_SPDProcTypeSave', input: 'previous' },
    ]);
    expect(PD_PROC_TYPE_REGISTRY.chains.saveItem).toEqual([
      { sp: '_SPDProcTypeItemCheck', input: 'original' },
      { sp: '_SPDProcTypeItemSave', input: 'previous' },
    ]);
  });

  it('defaultServiceSeq는 inner(929)다 — outer(933)면 쓰기만 조용히 깨진다', () => {
    expect(PD_PROC_TYPE_REGISTRY.defaultServiceSeq).toBe(929);
  });

  it('★ 삭제가드의 U 정책이 마스터/아이템 서로 다르다 (복붙 금지)', () => {
    const master = PD_PROC_TYPE_DELETE_GUARDS.find(
      (g) => g.table === '_TPDProcType',
    );
    const item = PD_PROC_TYPE_DELETE_GUARDS.find(
      (g) => g.table === '_TPDProcTypeItem',
    );
    expect(master).toMatchObject({ blocksDelete: true, blocksUpdate: false });
    expect(item).toMatchObject({ blocksDelete: true, blocksUpdate: true });
  });

  it('충돌 게이트 목록에 969가 있다', () => {
    expect(PD_PROC_TYPE_CONFLICTING_GATES).toContain(
      'PD_ROU_ITEM_PROC_TYPE_WRITE_ENABLED',
    );
  });

  it('U는 결재 필요 태그로 표시돼 있다', () => {
    expect(PD_PROC_TYPE_WRITE_TAGS.APPROVAL_REQUIRED).toContain('U');
  });
});

describe('145 저장 — DTO 검증', () => {
  const ALL = ['A', 'U', 'D'];

  it('★ 신규(A)는 ProcTypeSeq=0이어야 한다 (채번은 Check SP가 한다)', () => {
    // 클라이언트가 키를 정하면 _SCOMCreateSeq 예약범위 밖 키가 INSERT되어
    // 이후 신규 등록이 영구 불가해진다(ARCH-01).
    expect(() =>
      validateMasterRows([masterRow({ ProcTypeSeq: 999 })], ALL),
    ).toThrow(/신규\(A\)는 0/);
    expect(() => validateMasterRows([masterRow()], ALL)).not.toThrow();
  });

  it('U/D는 기존 키가 필요하다', () => {
    for (const tag of ['U', 'D']) {
      expect(() =>
        validateMasterRows(
          [masterRow({ WorkingTag: tag, ProcTypeSeq: 0 })],
          ALL,
        ),
      ).toThrow(/기존 키/);
    }
  });

  it('★ U는 전체 필드를 보내야 한다 (저장 SP가 무조건 덮어쓴다)', () => {
    expect(() =>
      validateMasterRows(
        [{ WorkingTag: 'U', ProcTypeSeq: 1, ProcTypeName: '이름만' }],
        ALL,
      ),
    ).toThrow(/전체 필드/);
  });

  it('숫자 필드는 타입을 먼저 좁힌다 (QA R04 m-1 회귀)', () => {
    for (const bad of [true, [5], {}, '', '  ']) {
      expect(() =>
        validateMasterRows([masterRow({ FileSeq: bad })], ALL),
      ).toThrow(BadRequestException);
    }
  });

  it('ProcTypeName은 nvarchar(40)다 — 3590(50)과 다르다', () => {
    expect(() =>
      validateMasterRows([masterRow({ ProcTypeName: 'x'.repeat(41) })], ALL),
    ).toThrow(/40자/);
    expect(() =>
      validateMasterRows([masterRow({ ProcTypeName: 'x'.repeat(40) })], ALL),
    ).not.toThrow();
  });

  it('null은 NULL로 보존한다 (왕복 손상 차단)', () => {
    const [row] = validateMasterRows([masterRow({ Remark: null })], ALL);
    expect(row.Remark).toBeNull();
  });

  it('아이템은 부모키(ProcTypeSeq)가 필수다 — 고아 행 차단', () => {
    expect(() =>
      validateItemRows([{ WorkingTag: 'A', ProcTypeSeq: 0, ProcSeq: 1 }], ALL),
    ).toThrow(/부모 공정흐름유형 키/);
  });

  it("아이템 플래그는 '0'/'1'만 (불리언은 변환해 준다)", () => {
    const [row] = validateItemRows(
      [{ WorkingTag: 'A', ProcTypeSeq: 1, ProcSeq: 1, IsProcQC: true }],
      ALL,
    );
    expect(row.IsProcQC).toBe('1');
    expect(() =>
      validateItemRows(
        [{ WorkingTag: 'A', ProcTypeSeq: 1, ProcSeq: 1, IsProcQC: 'Y' }],
        ALL,
      ),
    ).toThrow(/'0' 또는 '1'/);
  });
});
