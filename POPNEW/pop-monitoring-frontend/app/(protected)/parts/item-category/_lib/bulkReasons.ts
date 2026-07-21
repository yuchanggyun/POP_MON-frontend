// app/(protected)/parts/item-category/_lib/bulkReasons.ts
// 일괄등록 실패 사유(짧은 코드)를 원인별로 묶고, 왜/어떻게 고칠지 문구로 매핑한다.
// 순수 함수 — 백엔드 무변경, 프론트에서만 표현 강화.

export interface BulkError {
  line: number;
  itemNo: string;
  categoryCode: string;
  reason: string;
}

export interface ReasonGroup {
  reason: string; // 원문 사유 코드 (예: "코드없음")
  title: string; // 배너 제목
  count: number;
  cause: string; // 왜 실패했는지
  fix: string; // 어떻게 고칠지
}

interface ReasonMeta {
  title: string;
  cause: (errors: BulkError[]) => string;
  fix: string;
}

const REASON_META: Record<string, ReasonMeta> = {
  코드없음: {
    title: "카테고리코드 미등록",
    cause: (errors) => {
      const codes = [...new Set(errors.map((e) => e.categoryCode).filter(Boolean))].sort();
      const list = codes.join("·");
      return `코드 ${list} 가 카테고리 마스터에 등록되어 있지 않습니다`;
    },
    fix: "'카테고리 마스터' 탭에서 해당 코드를 먼저 등록한 뒤 다시 업로드하세요",
  },
  품번없음: {
    title: "품번 없음",
    cause: () => "품목마스터에 존재하지 않는 품번입니다",
    fix: "품번 철자·형식(예: 00016 001.006017)을 확인해 수정하세요",
  },
  품번중복매칭: {
    title: "품번 중복 매칭",
    cause: () => "같은 품번에 해당하는 품목이 2개 이상입니다",
    fix: "규격 등으로 품번을 더 구체적으로 지정하세요",
  },
  파일내중복: {
    title: "파일 내 중복",
    cause: () => "엑셀 파일 안에 같은 품번이 여러 번 있습니다",
    fix: "한 품번은 한 행만 남기세요",
  },
  빈값: {
    title: "빈 값",
    cause: () => "품번 또는 카테고리코드 칸이 비어 있습니다",
    fix: "품번과 카테고리코드 두 칸을 모두 채우세요",
  },
};

/** 실패 목록을 사유별로 묶어 건수 내림차순(동률은 첫 등장 순)으로 반환. */
export function groupBulkErrors(errors: BulkError[]): ReasonGroup[] {
  const order: string[] = [];
  const buckets = new Map<string, BulkError[]>();
  for (const e of errors) {
    if (!buckets.has(e.reason)) {
      buckets.set(e.reason, []);
      order.push(e.reason);
    }
    buckets.get(e.reason)!.push(e);
  }

  return order
    .map((reason) => {
      const rows = buckets.get(reason)!;
      const meta = REASON_META[reason];
      return {
        reason,
        title: meta ? meta.title : reason,
        count: rows.length,
        cause: meta ? meta.cause(rows) : "",
        fix: meta ? meta.fix : "",
      };
    })
    .sort((a, b) => b.count - a.count);
}
