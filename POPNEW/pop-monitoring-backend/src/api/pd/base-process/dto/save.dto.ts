import { BadRequestException } from '@nestjs/common';

/**
 * 공정명등록(3590) 저장 행.
 * 컬럼 근거: _TPDBaseProcess 8컬럼 (CompanySeq/ProcSeq/ProcName/LastUserSeq/LastDateTime/FileSeq/FileName/Remark)
 * 봉투 payload는 SP가 쓰는 6개만: WorkingTag, ProcSeq, ProcName, Remark, FileSeq, FileName
 * (CompanySeq/LastUserSeq/LastDateTime은 SP가 파라미터·GETDATE()로 채운다)
 */
export interface MasterSaveRow {
  WorkingTag: 'A' | 'U' | 'D';
  ProcSeq: number;
  ProcName: string;
  /**
   * ★ null 보존 (QA R03-3). `_TPDBaseProcess`는 Remark/FileName이 NULL 허용이고
   * 조회 API는 실제로 상당수 행에서 NULL을 돌려준다(운영 CompanySeq=1 기준 293행 = 22.1%).
   * 이를 `''`로 바꿔 저장하면 "조회 → 수정 → 저장" 왕복만으로 NULL이 빈 문자열로 변질된다.
   * 엔진 `rowXml`은 null 필드를 봉투에서 **생략**하고, OPENXML은 없는 필드를 NULL로 읽으므로
   * null을 그대로 흘려보내면 원본 NULL이 보존된다.
   */
  Remark: string | null;
  FileSeq: number;
  FileName: string | null;
}

const TAGS = new Set(['A', 'U', 'D']);

/**
 * ★ 길이 상한은 **문자수**다 (2026-07-28 정정, QA R01 #1).
 *
 * `sys.columns.max_length`는 **바이트**이고 nvarchar/nchar은 문자당 2바이트다.
 * 최초 구현은 max_length를 문자수로 오독해 세 값 모두 **정확히 2배**로 넣었고,
 * 그 결과 50자 초과 공정명이 검증을 통과한 뒤 OPENXML이 **예외 없이 50자로 잘라 저장**했다.
 * API는 200 OK를 돌려주므로 사용자도 우리도 손실을 알 수 없는 무음 데이터 손상이었다.
 *
 * 운영 DB(ERP-DB-MAIN/EVDM) `_TPDBaseProcess` 실측:
 *   ProcName nvarchar max_length=100B → 50자
 *   FileName nvarchar max_length=1000B → 500자
 *   Remark   nvarchar max_length=2000B → 1000자
 * ※ 이 값들은 pd-base-process.int.spec.ts가 sys.columns로 매 실행마다 재검증한다.
 */
const PROC_NAME_MAX = 50;
const REMARK_MAX = 1000;
const FILE_NAME_MAX = 500;

/** 컬럼 폭 자동 검증용 — 테스트가 sys.columns 실측치와 대조한다 */
export const PD_BASE_PROCESS_COLUMN_LIMITS = {
  ProcName: PROC_NAME_MAX,
  Remark: REMARK_MAX,
  FileName: FILE_NAME_MAX,
} as const;

export function validateMasterRows(input: unknown): MasterSaveRow[] {
  if (!Array.isArray(input))
    throw new BadRequestException('master: 배열이어야 합니다');
  return input.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const tag = r.WorkingTag as string;
    if (!TAGS.has(tag))
      throw new BadRequestException(`master[${i}].WorkingTag: A/U/D 중 하나`);

    // ★ 숫자 필드는 NaN과 INT 범위 초과를 400으로 선제 차단한다 (QA R01 #6 → R02-7).
    //   Number('abc') = NaN → SQL 오류 245 → 500.
    //   2147483648 → SQL 오류 248(int 변환 오버플로) → 역시 500.
    //   둘 다 입력 오류이므로 400이어야 한다. 500으로 새면 원인 추적이 불가능해진다.
    const INT32_MIN = -2147483648;
    const INT32_MAX = 2147483647;
    const intOr400 = (v: unknown, field: string): number => {
      /**
       * ★ 타입을 **먼저** 좁힌다 (QA R04 m-1). `Number()`의 강제변환이 위험하다:
       *     `Number(true)  === 1`      → `{WorkingTag:'U', ProcSeq:true}` 가
       *                                   ProcSeq=1 **실존 행을 덮어쓴다**
       *     `Number([5])   === 5`      → 배열이 조용히 통과
       *     `Number([])    === 0`      → 빈 배열이 0으로
       *     `Number(null)  === 0`      → 아래 `?? 0`이 의도한 경로(허용)
       *   같은 파일 `textOr400`은 배열·불리언을 400으로 막는데 **숫자 경로만 뚫려 있었다**.
       *   `Number.isInteger` 검사로는 못 잡는다 — 변환 결과가 이미 정수이기 때문이다.
       */
      if (v !== undefined && v !== null) {
        if (typeof v !== 'number' && typeof v !== 'string') {
          throw new BadRequestException(
            `master[${i}].${field}: 숫자여야 합니다(받은 형태: ${
              Array.isArray(v) ? 'array' : typeof v
            })`,
          );
        }
        // 공백만 있는 문자열은 Number('') === 0 으로 새므로 함께 막는다
        if (typeof v === 'string' && v.trim() === '') {
          throw new BadRequestException(
            `master[${i}].${field}: 빈 문자열은 숫자가 아닙니다`,
          );
        }
      }
      const n = Number(v ?? 0);
      if (!Number.isInteger(n))
        throw new BadRequestException(`master[${i}].${field}: 정수여야 합니다`);
      if (n < INT32_MIN || n > INT32_MAX)
        throw new BadRequestException(
          `master[${i}].${field}: SQL int 범위(${INT32_MIN}~${INT32_MAX})를 벗어났습니다`,
        );
      return n;
    };

    /**
     * ★ 문자 필드의 null/객체를 400으로 막는다 (QA R02-8).
     *
     * `asText()`는 문자열/숫자가 아니면 `''`를 돌려준다. 그런데 저장 SP의 U 분기는
     * 그 값을 **무조건 덮어쓰므로**, 클라이언트가 `Remark: null`을 보내면
     * "값을 지우려는 의도"인지 "직렬화 사고"인지 구분 없이 조용히 빈 문자열이 저장된다.
     * 조회 API는 실제로 상당수 행에서 NULL을 반환하므로, 받은 걸 그대로 되보내는
     * 정상 왕복(조회 → 수정 → 저장)에서 NULL이 ''로 바뀌는 손상이 일어난다.
     * → null/undefined는 **NULL 그대로 보존**하고(엔진 rowXml이 봉투에서 생략 → OPENXML이 NULL로 읽음),
     *   객체/배열/불리언만 거부한다.
     */
    const textOr400 = (v: unknown, field: string): string | null => {
      if (v === null || v === undefined) return null; // NULL 보존 (R03-3)
      if (typeof v === 'string') return v;
      if (typeof v === 'number' || typeof v === 'bigint') return String(v);
      throw new BadRequestException(
        `master[${i}].${field}: 문자열이어야 합니다(받은 타입: ${typeof v})`,
      );
    };

    const procSeq = intOr400(r.ProcSeq, 'ProcSeq');
    if (tag !== 'A' && procSeq <= 0)
      throw new BadRequestException(
        `master[${i}].ProcSeq: U/D는 기존 키(양의 정수)`,
      );
    if (tag === 'A' && procSeq !== 0)
      throw new BadRequestException(
        `master[${i}].ProcSeq: 신규(A)는 0이어야 합니다(채번은 Check SP가 수행)`,
      );

    // ★ U는 부분 payload를 허용하지 않는다 (QA R01 #4).
    //   _SPDBaseProcessSave의 U 분기는 ProcName/Remark/FileSeq/FileName을 무조건 덮어쓴다.
    //   호출자가 일부만 보내면 DTO 기본값(''/0)이 그대로 저장되어 나머지가 무음 소실된다.
    //   "패스스루로 보존" 의도가 오히려 소실을 만들던 자리라, 아예 명시를 강제한다.
    if (tag === 'U') {
      for (const f of ['ProcName', 'Remark', 'FileSeq', 'FileName'] as const) {
        if (!(f in r))
          throw new BadRequestException(
            `master[${i}].${f}: 수정(U)은 전체 필드를 보내야 합니다 — ` +
              `저장 SP가 무조건 덮어쓰므로 누락 시 기존 값이 소실됩니다`,
          );
      }
    }

    const procName = (textOr400(r.ProcName, 'ProcName') ?? '').trim();
    if (
      tag !== 'D' &&
      (procName.length === 0 || procName.length > PROC_NAME_MAX)
    )
      throw new BadRequestException(
        `master[${i}].ProcName: 1~${PROC_NAME_MAX}자 (공정명은 회사 내 유일해야 합니다)`,
      );

    const remark = textOr400(r.Remark, 'Remark');
    if ((remark ?? '').length > REMARK_MAX)
      throw new BadRequestException(
        `master[${i}].Remark: 최대 ${REMARK_MAX}자`,
      );

    // ★ FileName 패스스루 필수 (스펙 §4.4 확증)
    //   _SPDBaseProcessSave의 U 분기가 `FileName = B.FileName`으로 봉투값을 그대로 덮어쓴다.
    //   봉투에서 누락하면 기존 FileName이 NULL로 소실된다. FileSeq/Remark도 동일 구조.
    const fileName = textOr400(r.FileName, 'FileName');
    if ((fileName ?? '').length > FILE_NAME_MAX)
      throw new BadRequestException(
        `master[${i}].FileName: 최대 ${FILE_NAME_MAX}자`,
      );

    return {
      WorkingTag: tag as MasterSaveRow['WorkingTag'],
      ProcSeq: procSeq,
      ProcName: procName,
      Remark: remark,
      FileSeq: intOr400(r.FileSeq, 'FileSeq'),
      FileName: fileName,
    };
  });
}
