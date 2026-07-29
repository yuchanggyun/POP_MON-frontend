// 실DB 통합 parity 게이트 — 웹 서비스 결과 ↔ 원화면 SP 직접 실행 동등성 (조회 전용, 쓰기 없음).
//
// 설계 스펙 §6.2 parity 게이트의 자동화 버전.
// 기준 조건: ReqDate=20260701~20260731, FactUnit=4 (probe 실측 1,665행 / 9.67초)
//
// 부트스트랩은 base-location.int.spec.ts 준거:
//   MssqlService 는 PinoLogger 의존 → provider 직결 + 스텁 로거 + app.init().
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { MmOutReqItemRepository } from './mm-out-req-item.repository';
import { MmOutReqItemProcRepository } from './mm-out-req-item.proc.repository';
import { MmOutReqItemService } from './mm-out-req-item.service';
import {
  mapMmOutReqItemRow,
  mmOutReqItemRowKey,
  MM_OUT_REQ_ITEM_PGM_SEQ,
  RawMmOutReqItemRow,
  sumMmOutReqItemRows,
} from './mm-out-req-item.util';
import type { MmOutReqItemQueryDto } from './dto/request';

jest.setTimeout(120000); // SP 실측 9.67초 × 복수 회

const BASE_QUERY = {
  reqDate: '20260701',
  reqDateTo: '20260731',
  factUnit: 4,
};

const createStubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

/** 원화면 SP를 웹 경유 없이 직접 실행 (기준 조건 + 추가 필드) */
async function execSpDirectWith(
  mssql: MssqlService,
  extra: Record<string, string | number>,
  pgmSeq: number = MM_OUT_REQ_ITEM_PGM_SEQ,
): Promise<RawMmOutReqItemRow[]> {
  const fields: Record<string, string | number> = {
    ReqDate: BASE_QUERY.reqDate,
    ReqDateTo: BASE_QUERY.reqDateTo,
    FactUnit: BASE_QUERY.factUnit,
    // ★ 서비스가 기본으로 채우는 값과 동일하게 맞춘다.
    //   생략하면 SP가 '1'(체크)처럼 동작해 서비스(=' 0')와 기준이 달라진다.
    DBProductDateCheck: '0',
    ...extra,
  };
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${v}</${k}>`)
    .join('');

  const request = mssql.request();
  request.input(
    'xmlDocument',
    sql.NVarChar(sql.MAX),
    `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`,
  );
  request.input('xmlFlags', sql.Int, 2);
  request.input('ServiceSeq', sql.Int, 2000385);
  request.input('WorkingTag', sql.NVarChar(10), 'Q');
  request.input('CompanySeq', sql.Int, 1);
  request.input('LanguageSeq', sql.Int, 1);
  request.input('UserSeq', sql.Int, 0);
  request.input('PgmSeq', sql.Int, pgmSeq);
  const result = await request.execute('EVDM_SPDMMOutReqItemListQuery');
  return (result.recordset ?? []) as RawMmOutReqItemRow[];
}

/** 기준 조건만으로 실행 */
function execSpDirect(
  mssql: MssqlService,
  pgmSeq: number,
): Promise<RawMmOutReqItemRow[]> {
  return execSpDirectWith(mssql, {}, pgmSeq);
}

describe('mm-out-req-item parity (int)', () => {
  let app: INestApplication | null = null;
  let service: MmOutReqItemService;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        MmOutReqItemProcRepository,
        {
          provide: MmOutReqItemRepository,
          useExisting: MmOutReqItemProcRepository,
        },
        MmOutReqItemService,
        { provide: PinoLogger, useValue: createStubLogger() },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    service = moduleRef.get(MmOutReqItemService);
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('행수·합계가 SP 직접 실행과 일치한다', async () => {
    // 동시각 재조회 원칙 — 라이브 드리프트 오판 방지를 위해 연속 실행
    const viaService = await service.fetchRows({ ...BASE_QUERY });
    const direct = await execSpDirect(mssql, MM_OUT_REQ_ITEM_PGM_SEQ);

    expect(viaService.rowCount).toBe(direct.length);
    // S-10: 상한이 없으므로 total 은 rowCount 와 같아야 한다(추정치가 아니다)
    expect(viaService.total).toBe(direct.length);
    // 스냅샷은 잘리지 않았다 — 화면이 "총 N건"을 단정해도 되는 상태
    expect(viaService.atCap).toBe(false);
    expect(viaService.totalsPartial).toBe(false);

    const directTotals = sumMmOutReqItemRows(direct.map(mapMmOutReqItemRow));
    // 부동소수 합산 오차 허용
    expect(viaService.totals.qty).toBeCloseTo(directTotals.qty, 4);
    expect(viaService.totals.progQty).toBeCloseTo(directTotals.progQty, 4);
    expect(viaService.totals.leftQty).toBeCloseTo(directTotals.leftQty, 4);
    expect(viaService.totals.amt).toBeCloseTo(directTotals.amt, 2);
  });

  it('결과셋 컬럼 계약이 유지된다 (SP 73컬럼 → 웹 매핑 누락 없음)', async () => {
    const direct = await execSpDirect(mssql, MM_OUT_REQ_ITEM_PGM_SEQ);
    if (direct.length === 0) {
      throw new Error(
        'parity 기준 데이터가 0건이다 — 기준 조건을 재설정해야 한다',
      );
    }
    const spCols = Object.keys(direct[0]);
    const webCols = Object.keys(mapMmOutReqItemRow(direct[0]));

    // ★ QA Q7 — 개수만 세면 매퍼가 고정 키를 반환하므로 **항상 참**이 된다(자기참조).
    //   SP 컬럼명을 camelCase로 정규화해 **이름 집합**을 비교한다.
    //   SP가 컬럼을 바꾸면 여기서 잡힌다.
    // 언더스코어 제거 + 소문자화로 표기 차이를 흡수한다
    // (예: SP `IDX_NO` ↔ 웹 `idxNo`, SP `PJTSeq` ↔ 웹 `pjtSeq`)
    const norm = (s: string) => s.replace(/_/g, '').toLowerCase();
    const spSet = new Set(spCols.map(norm));
    const webSet = new Set(webCols.map(norm));

    const missing = [...spSet].filter((c) => !webSet.has(c));
    const extra = [...webSet].filter((c) => !spSet.has(c));

    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
    expect(spCols.length).toBe(webCols.length);
  });

  /* ================================================================== */
  /* ★ G1-1 — 페이징 순회 무결성 (운영 DB 실데이터)                        */
  /* ================================================================== */
  //
  // 총괄 지시: "전 페이지 순회 후 PK 집합 = 전체 집합, 중복 0 / 누락 0."
  //
  // 이 int 테스트는 **운영 실데이터**로 그것을 확인한다.
  // (같은 성질을 SP 반환순서가 흔들리는 조건에서 확인하는 것은 `.paging.spec.ts`,
  //  거기서는 SP 실행 횟수까지 센다 — 두 테스트는 역할이 다르며 서로를 대체하지 않는다.)
  it('★ G1-1 전 페이지 순회 = 전체 집합 (중복 0 / 누락 0)', async () => {
    const snap = await service.fetchRows({ ...BASE_QUERY });
    if (snap.rowCount < 2) {
      throw new Error(
        `G1-1 기준 데이터가 ${snap.rowCount}건이다 — 순회 검증이 성립하지 않는다. 기준 조건 재설정 필요`,
      );
    }

    const PAGE = 50;
    const seen: string[] = [];
    // 화면이 하는 것과 같은 표시 분할. **서버에 다시 묻지 않는다.**
    for (let p = 0; p * PAGE < snap.rows.length; p++) {
      seen.push(
        ...snap.rows.slice(p * PAGE, (p + 1) * PAGE).map(mmOutReqItemRowKey),
      );
    }

    const all = snap.rows.map(mmOutReqItemRowKey);
    expect(seen).toHaveLength(all.length); // 누락 0
    expect(new Set(seen).size).toBe(new Set(all).size); // 중복 0
    expect(new Set(seen)).toEqual(new Set(all)); // 집합 일치

    // PK가 실제로 유일한지도 함께 본다 — 유일하지 않으면 위 단언이 무의미해진다.
    expect(new Set(all).size).toBe(all.length);
  });

  it('★ 폐지된 서버 페이징 파라미터는 400으로 거절한다 (S-10)', async () => {
    await expect(
      service.fetchRows({ ...BASE_QUERY, page: 2 } as MmOutReqItemQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.fetchRows({
        ...BASE_QUERY,
        pageSize: 50,
      } as MmOutReqItemQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('★ PgmSeq를 접수자 화면(5536)으로 바꾸면 결과가 달라진다 — 고정 전달이 필수임을 실증', async () => {
    const correct = await execSpDirect(mssql, MM_OUT_REQ_ITEM_PGM_SEQ);
    const wrong = await execSpDirect(mssql, 5536);
    // SP 내부 IF @PgmSeq IN (5536,5538) 분기가 로그인 사원 관리창고로 결과를 제한한다.
    expect(wrong.length).not.toBe(correct.length);
  });

  /**
   * ★ 회귀 방지 — 화면 콤보에 넣은 **모든 값을 실제로 SP에 던져본다**.
   *
   * 2026-07-28 E2E에서 진행상태를 표시용 문자열('작성')로 보내 500이 났다.
   * 단위/통합 테스트가 상수만 보고 있었고, 실제 값을 전달하는 케이스가 없어 못 잡았다.
   * 콤보 값이 늘어나면 이 테스트에도 추가해야 한다.
   */
  describe('★ 진행상태 콤보 전 값이 SP에서 동작한다', () => {
    // _TDASMinor 6036: 1작성 2확정 3진행중 4완료 5중단 / 6=미완료 묶음(1+2+3)
    const CODES = [0, 6036001, 6036002, 6036003, 6036004, 6036005, 6036006];

    it.each(CODES)('progStatus=%i 는 오류 없이 조회된다', async (code) => {
      const r = await service.fetchRows({ ...BASE_QUERY, progStatus: code });
      expect(r.rowCount).toBeGreaterThanOrEqual(0);
    });

    it('★ 5개 상태의 합 = 전체 (QA Q5 — 부등식으로 약화하지 말 것)', async () => {
      // R01에서 '진행중'을 빠뜨려 실패하자 부등식으로 완화했는데, 그건 과잉 완화였다.
      // 6036001~6036005 는 상호배타·전수이므로 **등식이 성립해야 한다**.
      // 등식이 깨지면 분류되지 않은 상태가 생긴 것이므로 반드시 알아야 한다.
      const [all, ...each] = await Promise.all(
        [0, 6036001, 6036002, 6036003, 6036004, 6036005].map((c) =>
          service.fetchRows({ ...BASE_QUERY, progStatus: c }),
        ),
      );
      const sum = each.reduce((a, r) => a + r.rowCount, 0);
      expect(sum).toBe(all.rowCount);
    });

    it('6036006(미완료)은 작성+확정+진행중 묶음이다', async () => {
      const [pending, draft, fixed, inProg] = await Promise.all(
        [6036006, 6036001, 6036002, 6036003].map((c) =>
          service.fetchRows({ ...BASE_QUERY, progStatus: c }),
        ),
      );
      expect(pending.rowCount).toBe(
        draft.rowCount + fixed.rowCount + inProg.rowCount,
      );
    });
  });

  it('★ 생산일자 체크는 미체크(0)가 체크(1)보다 넓다 — 기본값 반전 방지', async () => {
    const [off, on] = await Promise.all([
      service.fetchRows({ ...BASE_QUERY, dbProductDateCheck: '0' }),
      service.fetchRows({ ...BASE_QUERY, dbProductDateCheck: '1' }),
    ]);
    expect(off.rowCount).toBeGreaterThan(on.rowCount);

    // 생략 시 서버가 '0'을 채우므로 미체크와 같아야 한다(빈 문자열이면 체크와 같아진다)
    const omitted = await service.fetchRows({ ...BASE_QUERY });
    expect(omitted.rowCount).toBe(off.rowCount);
  });

  it('조회기간 31일 초과는 400으로 거부한다 (SP 미실행)', async () => {
    await expect(
      service.fetchRows({ reqDate: '20260601', reqDateTo: '20260731' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('조회기간 미입력은 400으로 거부한다 (무제한 조회 방지)', async () => {
    await expect(service.fetchRows({})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('★ SP가 무시하는 조건(기종/납품거래처)은 결과를 바꾸지 않는다 — 제외 근거 실증', async () => {
    // SP WHERE 절에서 ItemClassName은 주석 처리, DelvCustSeq는 본문 사용 0회다.
    // 존재하지 않을 법한 값을 넣어도 행수가 그대로면 "조건이 무시된다"는 뜻이며,
    // 그렇기에 웹 API/화면에서 제외하는 것이 옳다(넣으면 필터된 줄 오해).
    const base = await execSpDirectWith(mssql, {});
    const withIgnored = await execSpDirectWith(mssql, {
      ItemClassName: '__NO_SUCH_CLASS__',
      DelvCustSeq: 999999999,
    });
    expect(withIgnored.length).toBe(base.length);
  });

  it('반대로 적용되는 조건(자재명)은 결과를 줄인다 — 대조군', async () => {
    const base = await execSpDirectWith(mssql, {});
    const filtered = await execSpDirectWith(mssql, {
      ItemName: '__NO_SUCH_ITEM__',
    });
    expect(filtered.length).toBeLessThan(base.length);
  });

  it('★ 생산사업장 미지정은 400으로 거부한다 (전체 24,029행/104초 = 타임아웃 확정)', async () => {
    await expect(
      service.fetchRows({ reqDate: '20260701', reqDateTo: '20260731' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.fetchRows({
        reqDate: '20260701',
        reqDateTo: '20260731',
        factUnit: 0,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
