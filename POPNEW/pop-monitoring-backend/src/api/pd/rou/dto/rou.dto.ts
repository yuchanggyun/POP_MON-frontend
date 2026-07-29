import { BadRequestException } from '@nestjs/common';
import { assertInt32 } from '../../../pop/meta-crud/numeric-range.util';

/**
 * 품목별공정흐름유형등록(969) 입출력 계약.
 *
 * 측정: ERP-DB-MAIN / EVDM · 2026-07-28 22:05 · READ-ONLY
 * 계약 출처는 **SP 원문**이다(화면 컨트롤 메타가 아니라):
 *   조회: `_SPDROUItemProcTypeQuery` L43 `OPENXML(N'/ROOT/DataBlock1')` + WITH 절
 *   저장: `_SPDROUItemProcTypeSave` → `_TPDROUItemProcRev` (★화면명과 테이블명이 다르다)
 *
 * 길이 상한은 **문자수**다. `sys.columns.max_length`는 바이트라 nvarchar는 ÷2 해야 한다
 * (공정명등록에서 이걸 오독해 무음 절단이 났다).
 */

// ── 조회 입력 (SP WITH 절 선언 폭) ──────────────────────────────────────────
const Q_PROC_TYPE_NAME_MAX = 80; // NVARCHAR(80)
const Q_ITEM_NAME_MAX = 400; // NVARCHAR(400)
const Q_ITEM_NO_MAX = 200; // NVARCHAR(200)
const Q_SPEC_MAX = 200; // NVARCHAR(200)

// ── 저장 대상 컬럼 폭 (_TPDROUItemProcRev, max_chars 기준) ──────────────────
const PROC_REV_MAX = 2; // nchar(2)
const IS_PROC_TYPE_MAX = 1; // nchar(1)
const PROC_REV_NAME_MAX = 40; // nvarchar(40) NULL

/** 쿼리스트링은 배열·객체로 올 수 있다. 문자열만 통과시키고 나머지는 400. */
function text(v: unknown, name: string, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') {
    throw new BadRequestException(
      `${name}: 문자열 하나여야 합니다(받은 형태: ${Array.isArray(v) ? 'array' : typeof v})`,
    );
  }
  if (v.length > max) throw new BadRequestException(`${name}: 최대 ${max}자`);
  return v;
}

function int(v: unknown, name: string): number {
  if (v === undefined || v === null || v === '') return 0;
  if (typeof v !== 'string' && typeof v !== 'number') {
    throw new BadRequestException(`${name}: 정수여야 합니다`);
  }
  return assertInt32(Number(v), name);
}

export interface RouListQuery {
  ProcTypeName: string;
  ItemName: string;
  ItemNo: string;
  Spec: string;
  ItemLClass: number;
  ItemMClass: number;
  ItemSClass: number;
}

export function buildListQuery(q: Record<string, unknown>): RouListQuery {
  return {
    ProcTypeName: text(q.procTypeName, 'procTypeName', Q_PROC_TYPE_NAME_MAX),
    ItemName: text(q.itemName, 'itemName', Q_ITEM_NAME_MAX),
    ItemNo: text(q.itemNo, 'itemNo', Q_ITEM_NO_MAX),
    Spec: text(q.spec, 'spec', Q_SPEC_MAX),
    ItemLClass: int(q.itemLClass, 'itemLClass'),
    ItemMClass: int(q.itemMClass, 'itemMClass'),
    ItemSClass: int(q.itemSClass, 'itemSClass'),
  };
}

// ── 저장 ────────────────────────────────────────────────────────────────────

export interface RouSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  ItemSeq: number;
  ProcRev: string;
  ProcTypeSeq: number;
  IsProcType: string;
  ProcRevName: string | null;
}

const TAGS = new Set(['A', 'U', 'D']);

export function validateSaveRows(input: unknown): RouSaveRow[] {
  if (!Array.isArray(input)) {
    throw new BadRequestException('rows: 배열이어야 합니다');
  }
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const tag = r.WorkingTag as string;
    if (!TAGS.has(tag)) {
      throw new BadRequestException(`rows[${i}].WorkingTag: A/U/D 중 하나`);
    }

    // PK 구성열 — 전 태그에서 필수. Check SP가 (ItemSeq, ProcTypeSeq) 중복을 막고,
    // 삭제가드는 (ItemSeq, ProcRev) 복합키로 참조를 검사한다.
    const itemSeq = int(r.ItemSeq, `rows[${i}].ItemSeq`);
    if (itemSeq <= 0) {
      throw new BadRequestException(`rows[${i}].ItemSeq: 필수(양의 정수)`);
    }
    const procTypeSeq = int(r.ProcTypeSeq, `rows[${i}].ProcTypeSeq`);
    if (tag !== 'D' && procTypeSeq <= 0) {
      throw new BadRequestException(
        `rows[${i}].ProcTypeSeq: 공정흐름유형 선택 필수(양의 정수)`,
      );
    }

    // ProcRev는 Save SP가 MAX+1로 채번하지만, U/D는 대상 차수를 특정해야 한다.
    const procRev = text(r.ProcRev, `rows[${i}].ProcRev`, PROC_REV_MAX);
    if (tag !== 'A' && procRev.length === 0) {
      throw new BadRequestException(
        `rows[${i}].ProcRev: 수정/삭제는 대상 차수가 필요합니다`,
      );
    }

    // NOT NULL 컬럼 — 미지정 시 '0'
    const isProcType = text(
      r.IsProcType,
      `rows[${i}].IsProcType`,
      IS_PROC_TYPE_MAX,
    );

    // NULL 허용 컬럼 — null을 ''로 바꾸면 왕복에서 NULL이 소실된다(공정명등록 교훈).
    // 엔진 rowXml이 null 필드를 봉투에서 생략 → OPENXML이 NULL로 읽는다.
    let procRevName: string | null = null;
    if (r.ProcRevName !== null && r.ProcRevName !== undefined) {
      procRevName = text(
        r.ProcRevName,
        `rows[${i}].ProcRevName`,
        PROC_REV_NAME_MAX,
      );
    }

    return {
      WorkingTag: tag as RouSaveRow['WorkingTag'],
      ItemSeq: itemSeq,
      ProcRev: procRev,
      ProcTypeSeq: procTypeSeq,
      IsProcType: isProcType === '1' ? '1' : '0',
      ProcRevName: procRevName,
    };
  });
}
