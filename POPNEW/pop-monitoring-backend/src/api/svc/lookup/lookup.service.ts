import { BadRequestException, Injectable } from '@nestjs/common';
import { SvcLookupRepository } from './lookup.repository';
import {
  COMBO_NAME_COL,
  COMBO_SEQ_COL,
  COMBO_SP,
  LOOKUP_ENTRIES,
  LookupEntry,
  SIAS_CLASS_LEVELS,
} from './lookup.whitelist';

/** 단일 lookup 항목 */
export interface LookupItem {
  seq: number | string | null;
  name: string | null;
  extra?: Record<string, unknown>;
}
export interface LookupResult {
  items: LookupItem[];
}

/** 기본 반환 상한 — 코드도움 팝업 용도. keyword 로 좁히는 것이 정상 사용. */
const DEFAULT_PAGE_COUNT = 200;
const MAX_PAGE_COUNT = 2000;

/** 문자열 트림 정규화 (NCHAR 패딩 제거) */
function norm(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null;
}

function toSeq(v: unknown): number | string | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) && String(v).trim() !== '' ? n : norm(v);
}

/**
 * ★ 코드도움 SP는 keyword 를 `LIKE @Keyword`(자동 % 없음) 또는 `LIKE @Keyword+'%'`(접두)로 쓴다.
 *   두 형태 모두에서 "부분일치 검색"과 "빈검색=전체"가 성립하는 유일한 값이 아래 규칙이다:
 *     빈 keyword → '%'  (전체)
 *     그 외      → '%kw%' (부분일치; 접두형 SP에선 '%kw%%'가 되어도 여전히 부분일치)
 *   Cust/Item 은 keyword 의 작은따옴표를 SP가 자체 이스케이프하므로 별도 처리 불필요.
 */
function buildKeyword(keyword?: string): string {
  const k = (keyword ?? '').trim();
  return k.length > 0 ? `%${k}%` : '%';
}

function clampPageCount(raw?: number): number {
  if (raw == null || !Number.isFinite(raw) || raw <= 0) return DEFAULT_PAGE_COUNT;
  return Math.min(Math.trunc(raw), MAX_PAGE_COUNT);
}

export interface LookupQuery {
  keyword?: string;
  param1?: string;
  param2?: string;
  param3?: string;
  param4?: string;
  pageCount?: number;
  /** SP 분기/조회구분 오버라이드 (미지정 시 code별 기본) */
  codeHelpSeq?: number;
  defQueryOption?: number;
  /** 세션 사원 seq (Item 로그인정보 경로에서만 사용) */
  userSeq?: number;
}

@Injectable()
export class SvcLookupService {
  constructor(private readonly repo: SvcLookupRepository) {}

  /** code 기반 코드도움 조회 */
  async lookup(code: string, query: LookupQuery): Promise<LookupResult> {
    const entry = LOOKUP_ENTRIES[code];
    if (!entry) {
      throw new BadRequestException(`알 수 없는 lookup code: ${code}`);
    }
    const rows = await this.repo.execCodeHelp(entry.sp, {
      codeHelpSeq: query.codeHelpSeq ?? entry.codeHelpSeq,
      defQueryOption: query.defQueryOption ?? entry.defQueryOption,
      keyword: buildKeyword(query.keyword),
      pageCount: clampPageCount(query.pageCount),
      // 원화면 컨트롤 메타가 고정 파라미터를 갖는 코드(costtype '8907|1' 등)는
      // 요청 미지정 시 entry.defaultParams 로 재현한다.
      param1: query.param1 ?? entry.defaultParams?.param1,
      param2: query.param2 ?? entry.defaultParams?.param2,
      param3: query.param3 ?? entry.defaultParams?.param3,
      param4: query.param4 ?? entry.defaultParams?.param4,
      acceptsUserSeq: entry.acceptsUserSeq,
      userSeq: query.userSeq,
    });
    return { items: rows.map((r) => this.mapEntryRow(r, entry)) };
  }

  /** 고정콤보 (기타코드) — table U|S, major=MajorSeq */
  async combo(table: string, major: number): Promise<LookupResult> {
    const key = (table ?? '').toUpperCase();
    if (key !== 'U' && key !== 'S') {
      throw new BadRequestException(`table 은 U 또는 S 여야 합니다: ${table}`);
    }
    if (!Number.isFinite(major) || major <= 0) {
      throw new BadRequestException('major(MajorSeq) 가 필요합니다');
    }
    const rows = await this.repo.execCodeHelp(COMBO_SP[key], {
      codeHelpSeq: major, // 참고용(SP 본문 미사용) — MajorSeq 는 Param1 로 필터
      defQueryOption: 0,
      keyword: '',
      pageCount: MAX_PAGE_COUNT,
      param1: String(major),
    });
    return {
      items: rows.map((r) => ({
        seq: toSeq(r[COMBO_SEQ_COL]),
        name: norm(r[COMBO_NAME_COL]),
      })),
    };
  }

  /** AS 분류 종속조회 (대/중/소) */
  async siasClass(level: number, parent?: string): Promise<LookupResult> {
    const def = SIAS_CLASS_LEVELS[level as 1 | 2 | 3];
    if (!def) {
      throw new BadRequestException('level 은 1|2|3 이어야 합니다');
    }
    if (def.via === 'combo') {
      // 대분류 — SIASClass SP에 분기 없음 → ComboUMinor(major=10010)
      const rows = await this.repo.execCodeHelp(COMBO_SP.U, {
        codeHelpSeq: def.comboMajor,
        defQueryOption: 0,
        keyword: '',
        pageCount: MAX_PAGE_COUNT,
        param1: String(def.comboMajor),
      });
      return {
        items: rows.map((r) => ({
          seq: toSeq(r[def.seqCol]),
          name: norm(r[def.nameCol]),
        })),
      };
    }
    // 중/소분류 — 상위분류 seq 를 Param1 로 전달
    const rows = await this.repo.execCodeHelp(def.sp, {
      codeHelpSeq: def.codeHelpSeq,
      defQueryOption: 1,
      keyword: '%',
      pageCount: MAX_PAGE_COUNT,
      param1: parent && parent.trim().length > 0 ? parent.trim() : '',
    });
    return {
      items: rows.map((r) => ({
        seq: toSeq(r[def.seqCol]),
        name: norm(r[def.nameCol]),
      })),
    };
  }

  private mapEntryRow(
    raw: Record<string, unknown>,
    entry: LookupEntry,
  ): LookupItem {
    const item: LookupItem = {
      seq: toSeq(raw[entry.seqCol]),
      name: norm(raw[entry.nameCol]),
    };
    if (entry.extra) {
      const extra: Record<string, unknown> = {};
      for (const [key, col] of Object.entries(entry.extra)) {
        const v = raw[col];
        extra[key] = typeof v === 'number' ? v : norm(v);
      }
      item.extra = extra;
    }
    return item;
  }
}
