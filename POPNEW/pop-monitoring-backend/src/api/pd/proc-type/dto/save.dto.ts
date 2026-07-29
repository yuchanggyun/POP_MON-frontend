import { BadRequestException } from '@nestjs/common';
import { PD_PROC_TYPE_COLUMN_LIMITS } from '../pd-proc-type.registry';

/**
 * 공정흐름유형등록(145) 저장 입력 검증.
 *
 * 규율은 3590(공정명등록)에서 확립된 것을 그대로 따른다. 특히:
 *   · **타입을 먼저 좁힌다** — `Number()` 강제변환이 `true`→1, `[5]`→5로 통과시킨다(QA R04 m-1)
 *   · **null은 NULL로 보존** — `''`로 뭉개면 조회→수정→저장 왕복에서 값이 손상된다(R03-3)
 *   · **U는 전체 필드 필수** — 저장 SP가 무조건 덮어쓰므로 누락 시 기존 값이 소실된다
 *
 * ★ 3590과 다른 점: 이 화면은 **마스터/아이템 2개 체인**이고 태그별 위험이 달라
 *   `allowedTags`를 인자로 받아 **허용된 태그만** 통과시킨다(ARCH-03 분할 개방).
 */

const TAGS = new Set(['A', 'U', 'D']);
const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

export interface MasterRow extends Record<string, unknown> {
  WorkingTag: string;
  ProcTypeSeq: number;
  ProcTypeName: string;
  FileSeq: number;
  FileName: string | null;
  Remark: string | null;
}

export interface ItemRow extends Record<string, unknown> {
  WorkingTag: string;
  ProcTypeSeq: number;
  Serl: number;
  ProcSeq: number;
  ProcNo: number;
}

/** 공용 — 숫자. `Number()`에 넣기 **전에** 타입을 좁힌다(QA R04 m-1). */
function intOr400(v: unknown, where: string): number {
  if (v !== undefined && v !== null) {
    if (typeof v !== 'number' && typeof v !== 'string') {
      throw new BadRequestException(
        `${where}: 숫자여야 합니다(받은 형태: ${
          Array.isArray(v) ? 'array' : typeof v
        })`,
      );
    }
    if (typeof v === 'string' && v.trim() === '') {
      throw new BadRequestException(`${where}: 빈 문자열은 숫자가 아닙니다`);
    }
  }
  const n = Number(v ?? 0);
  if (!Number.isInteger(n)) {
    throw new BadRequestException(`${where}: 정수여야 합니다`);
  }
  if (n < INT32_MIN || n > INT32_MAX) {
    throw new BadRequestException(
      `${where}: SQL int 범위(${INT32_MIN}~${INT32_MAX})를 벗어났습니다`,
    );
  }
  return n;
}

/** 공용 — 소수. `decimal(9,x)` 계열. NaN·Infinity 차단. */
function decimalOr400(v: unknown, where: string): number {
  if (v !== undefined && v !== null) {
    if (typeof v !== 'number' && typeof v !== 'string') {
      throw new BadRequestException(
        `${where}: 숫자여야 합니다(받은 형태: ${
          Array.isArray(v) ? 'array' : typeof v
        })`,
      );
    }
    if (typeof v === 'string' && v.trim() === '') {
      throw new BadRequestException(`${where}: 빈 문자열은 숫자가 아닙니다`);
    }
  }
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) {
    throw new BadRequestException(`${where}: 유효한 숫자여야 합니다`);
  }
  return n;
}

/**
 * 공용 — 문자. **null/undefined는 NULL로 보존**하고 객체·배열·불리언만 거부한다.
 * (`''`로 뭉개면 저장 SP의 U 분기가 그 빈 값을 덮어써 원본 값이 소실된다 — R03-3)
 */
function textOr400(v: unknown, where: string, max: number): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') v = String(v);
  if (typeof v !== 'string') {
    throw new BadRequestException(
      `${where}: 문자열이어야 합니다(받은 형태: ${
        Array.isArray(v) ? 'array' : typeof v
      })`,
    );
  }
  if (v.length > max) {
    throw new BadRequestException(`${where}: 최대 ${max}자`);
  }
  return v;
}

/** nchar(1) 플래그 — '0'/'1'만. 불리언도 받아 준다(프론트 편의). */
function flagOr400(v: unknown, where: string): string {
  if (v === undefined || v === null) return '0';
  if (typeof v === 'boolean') return v ? '1' : '0';
  const s = typeof v === 'number' ? String(v) : v;
  if (typeof s !== 'string' || (s !== '0' && s !== '1')) {
    throw new BadRequestException(`${where}: '0' 또는 '1'이어야 합니다`);
  }
  return s;
}

/**
 * 태그 검증 — **허용 집합 밖이면 거부한다**(ARCH-03 분할 개방).
 * `allowedTags`는 서비스가 게이트(env)에서 읽어 넘긴다. 코드 상수가 아니다.
 */
function assertTag(
  tag: unknown,
  where: string,
  allowedTags: readonly string[],
): string {
  if (typeof tag !== 'string' || !TAGS.has(tag)) {
    throw new BadRequestException(`${where}.WorkingTag: A/U/D 중 하나`);
  }
  if (!allowedTags.includes(tag)) {
    throw new BadRequestException(
      `${where}.WorkingTag='${tag}': 이 화면에서 현재 허용되지 않은 작업입니다 ` +
        `(허용: ${allowedTags.join('/') || '없음'}). ` +
        `개방은 PD_PROC_TYPE_WRITE_ENABLED 설정 + 사장 결재 사항입니다.`,
    );
  }
  return tag;
}

/**
 * 마스터(공정흐름유형) 행 검증.
 *
 * 채번 계약: `A`는 `ProcTypeSeq=0`이어야 한다 — `_SPDProcTypeCheck` L71-73이
 * `_SCOMCreateSeq` + `@ProcTypeSeq + DataSeq`로 매긴다(ARCH-01 해당 화면).
 * 클라이언트가 키를 정하면 예약범위 밖 키가 INSERT되어 이후 신규 등록이 영구 불가해진다.
 */
export function validateMasterRows(
  input: unknown,
  allowedTags: readonly string[],
): MasterRow[] {
  if (!Array.isArray(input)) {
    throw new BadRequestException('master: 배열이어야 합니다');
  }
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const where = `master[${i}]`;
    const tag = assertTag(r.WorkingTag, where, allowedTags);

    const procTypeSeq = intOr400(r.ProcTypeSeq, `${where}.ProcTypeSeq`);
    if (tag !== 'A' && procTypeSeq <= 0) {
      throw new BadRequestException(
        `${where}.ProcTypeSeq: U/D는 기존 키(양의 정수)`,
      );
    }
    if (tag === 'A' && procTypeSeq !== 0) {
      throw new BadRequestException(
        `${where}.ProcTypeSeq: 신규(A)는 0이어야 합니다(채번은 Check SP가 수행)`,
      );
    }

    // ★ U는 전체 필드를 보내야 한다 — Save SP L88-91이 무조건 덮어쓰므로 누락 = 값 소실
    if (tag === 'U') {
      for (const f of ['ProcTypeName', 'FileSeq', 'FileName', 'Remark']) {
        if (!(f in r)) {
          throw new BadRequestException(
            `${where}.${f}: 수정(U)은 전체 필드를 보내야 합니다 — ` +
              `저장 SP가 무조건 덮어쓰므로 누락 시 기존 값이 소실됩니다`,
          );
        }
      }
    }

    // D는 키만 있으면 된다(Save SP가 키로 지운다)
    const name =
      tag === 'D'
        ? (textOr400(
            r.ProcTypeName,
            `${where}.ProcTypeName`,
            PD_PROC_TYPE_COLUMN_LIMITS.ProcTypeName,
          ) ?? '')
        : textOr400(
            r.ProcTypeName,
            `${where}.ProcTypeName`,
            PD_PROC_TYPE_COLUMN_LIMITS.ProcTypeName,
          );
    if (tag !== 'D' && (name === null || name.trim() === '')) {
      throw new BadRequestException(`${where}.ProcTypeName: 필수입니다`);
    }

    return {
      WorkingTag: tag,
      ProcTypeSeq: procTypeSeq,
      ProcTypeName: name ?? '',
      FileSeq: intOr400(r.FileSeq, `${where}.FileSeq`),
      FileName: textOr400(
        r.FileName,
        `${where}.FileName`,
        PD_PROC_TYPE_COLUMN_LIMITS.FileName,
      ),
      Remark: textOr400(
        r.Remark,
        `${where}.Remark`,
        PD_PROC_TYPE_COLUMN_LIMITS.Remark,
      ),
    };
  });
}

/**
 * 아이템(유형별 공정 순서) 행 검증.
 *
 * ★ 아이템은 **부모키(ProcTypeSeq)가 필수**다 — 마스터와 달리 채번 대상이 아니고
 *   `Serl`이 순번이다. 부모 없이 저장하면 고아 행이 된다.
 * ★ 아이템 가드(937)는 `IsUpdateCheck='1'`이라 **U도 차단**된다(마스터와 다르다).
 */
export function validateItemRows(
  input: unknown,
  allowedTags: readonly string[],
): ItemRow[] {
  if (!Array.isArray(input)) {
    throw new BadRequestException('item: 배열이어야 합니다');
  }
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const where = `item[${i}]`;
    const tag = assertTag(r.WorkingTag, where, allowedTags);

    const procTypeSeq = intOr400(r.ProcTypeSeq, `${where}.ProcTypeSeq`);
    if (procTypeSeq <= 0) {
      throw new BadRequestException(
        `${where}.ProcTypeSeq: 부모 공정흐름유형 키(양의 정수)가 필요합니다`,
      );
    }

    const procSeq = intOr400(r.ProcSeq, `${where}.ProcSeq`);
    if (tag !== 'D' && procSeq <= 0) {
      throw new BadRequestException(`${where}.ProcSeq: 공정 키가 필요합니다`);
    }

    return {
      WorkingTag: tag,
      ProcTypeSeq: procTypeSeq,
      Serl: intOr400(r.Serl, `${where}.Serl`),
      ProcSeq: procSeq,
      ProcNo: intOr400(r.ProcNo, `${where}.ProcNo`),
      ToProcNo: intOr400(r.ToProcNo, `${where}.ToProcNo`),
      SMToProcMovQty: intOr400(r.SMToProcMovQty, `${where}.SMToProcMovQty`),
      IsProcQC: flagOr400(r.IsProcQC, `${where}.IsProcQC`),
      IsLastProc: flagOr400(r.IsLastProc, `${where}.IsLastProc`),
      IsBNProc: flagOr400(r.IsBNProc, `${where}.IsBNProc`),
      IsCriticalPath: flagOr400(r.IsCriticalPath, `${where}.IsCriticalPath`),
      OverLapRate: decimalOr400(r.OverLapRate, `${where}.OverLapRate`),
      MatCostRate: decimalOr400(r.MatCostRate, `${where}.MatCostRate`),
      LabCostRate: decimalOr400(r.LabCostRate, `${where}.LabCostRate`),
      EtcCostRate: decimalOr400(r.EtcCostRate, `${where}.EtcCostRate`),
    };
  });
}
