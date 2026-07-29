// app/(protected)/pop/mm-out-req-item/_components/SearchForm.tsx
// 원화면 2002757 조회조건 재현. 항목·배치는 원화면 컨트롤 순서를 따른다.
//
// 노출 조건 = "SP가 실제로 적용하는 조건"만. 무시되는 조건을 노출하면
// 사용자가 필터링됐다고 오해해 데이터를 잘못 읽는다. (_lib/constants.ts 근거 참조)
import type {
  DeptRow,
  FactUnitRow,
  MmOutReqItemQuery,
  WarehouseRow,
} from "../_lib/api";
import {
  DB_PRODUCT_DATE_CHECK,
  PRODUCT_DATE_CHECK_NOTICE,
  PROG_STATUS_OPTIONS,
  USE_TYPE_OPTIONS,
} from "../_lib/constants";
import EmpPicker from "./EmpPicker";

export interface FormState {
  reqDate: string;
  reqDateTo: string;
  factUnit: number;
  deptSeq: number;
  empSeq: number;
  empLabel: string;
  inWHSeq: number;
  outWHSeq: number;
  outReqNo: string;
  workOrderNo: string;
  procName: string;
  workDate: string;
  workDateTo: string;
  itemName: string;
  itemNo: string;
  /** 진행상태 코드(int) — 0=전체 */
  progStatus: number;
  useType: number;
  prodPlanNo: string;
  workCenterName: string;
  /** 호기 — SP가 int 비교라 숫자만 (QA Q2). 빈 입력은 "" 로 두고 전송 시 제외 */
  modelFrom: string;
  modelTo: string;
  productDate: string;
  productDateTo: string;
  dbProductDateCheck: boolean;
}

export const INITIAL_FORM: Omit<FormState, "reqDate" | "reqDateTo"> = {
  factUnit: 0,
  deptSeq: 0,
  empSeq: 0,
  empLabel: "",
  inWHSeq: 0,
  outWHSeq: 0,
  outReqNo: "",
  workOrderNo: "",
  procName: "",
  workDate: "",
  workDateTo: "",
  itemName: "",
  itemNo: "",
  progStatus: 0,
  useType: 0,
  prodPlanNo: "",
  workCenterName: "",
  modelFrom: "",
  modelTo: "",
  productDate: "",
  productDateTo: "",
  dbProductDateCheck: false,
};

/** 숫자 문자열 → number (빈값·비숫자는 undefined). 호기 전용 */
function numOrUndef(v: string): number | undefined {
  const s = v.trim();
  if (s === "") return undefined;
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 ? n : undefined;
}

/** 'YYYY-MM-DD' → 'YYYYMMDD' (빈값은 undefined) */
function ymd(v: string): string | undefined {
  const s = v.replaceAll("-", "");
  return s.length === 8 ? s : undefined;
}

/** 폼 상태 → API 쿼리 (빈값은 보내지 않는다) */
export function toQuery(f: FormState): MmOutReqItemQuery {
  return {
    reqDate: ymd(f.reqDate),
    reqDateTo: ymd(f.reqDateTo),
    factUnit: f.factUnit || undefined,
    deptSeq: f.deptSeq || undefined,
    empSeq: f.empSeq || undefined,
    inWHSeq: f.inWHSeq || undefined,
    outWHSeq: f.outWHSeq || undefined,
    outReqNo: f.outReqNo || undefined,
    workOrderNo: f.workOrderNo || undefined,
    procName: f.procName || undefined,
    workDate: ymd(f.workDate),
    workDateTo: ymd(f.workDateTo),
    itemName: f.itemName || undefined,
    itemNo: f.itemNo || undefined,
    progStatus: f.progStatus || undefined,
    useType: f.useType || undefined,
    prodPlanNo: f.prodPlanNo || undefined,
    workCenterName: f.workCenterName || undefined,
    // 호기는 숫자만 — 비숫자를 보내면 SP가 int 변환에 실패해 500 (QA Q2)
    modelFrom: numOrUndef(f.modelFrom),
    modelTo: numOrUndef(f.modelTo),
    productDate: ymd(f.productDate),
    productDateTo: ymd(f.productDateTo),
    // ★ 원화면 체크박스 — 미체크도 반드시 '0'을 보낸다.
    //   생략하면 SP가 '1'(체크)과 같은 결과를 준다(실측: ''→1,665행 = '1'과 동일, '0'→2,459행).
    dbProductDateCheck: f.dbProductDateCheck
      ? DB_PRODUCT_DATE_CHECK.on
      : DB_PRODUCT_DATE_CHECK.off,
  };
}

const LABEL = "flex items-center gap-1 text-sm whitespace-nowrap";
const INPUT = "rounded border px-2 py-1";

export default function SearchForm({
  form,
  setForm,
  factUnits,
  depts,
  warehouses,
  loading,
  onSearch,
  onReset,
}: {
  form: FormState;
  setForm: (patch: Partial<FormState>) => void;
  factUnits: FactUnitRow[];
  depts: DeptRow[];
  warehouses: WarehouseRow[];
  loading: boolean;
  onSearch: () => void;
  onReset: () => void;
}) {
  const onEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && form.factUnit > 0) onSearch();
  };

  // 생산일자 NULL 체크가 켜지면 SP가 창고 조건을 무시한다 (QA Q3)
  const whDisabled = form.dbProductDateCheck;

  const text = (
    key: keyof FormState,
    label: string,
    width = "w-32",
    placeholder?: string,
  ) => (
    <label className={LABEL}>
      {label}
      <input
        type="text"
        className={`${INPUT} ${width}`}
        value={String(form[key] ?? "")}
        placeholder={placeholder}
        onChange={(e) => setForm({ [key]: e.target.value } as Partial<FormState>)}
        onKeyDown={onEnter}
      />
    </label>
  );

  const dateRange = (
    fromKey: keyof FormState,
    toKey: keyof FormState,
    label: string,
    required = false,
  ) => (
    <label className={LABEL}>
      {label}
      {required && <span className="text-red-500">*</span>}
      <input
        type="date"
        className={INPUT}
        value={String(form[fromKey] ?? "")}
        onChange={(e) => setForm({ [fromKey]: e.target.value } as Partial<FormState>)}
      />
      <span className="text-zinc-400">~</span>
      <input
        type="date"
        className={INPUT}
        value={String(form[toKey] ?? "")}
        onChange={(e) => setForm({ [toKey]: e.target.value } as Partial<FormState>)}
      />
    </label>
  );

  return (
    <section className="rounded border border-zinc-200 bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* 1행 — 원화면 상단 */}
        {dateRange("reqDate", "reqDateTo", "요청일", true)}
        <label className={LABEL}>
          생산사업장<span className="text-red-500">*</span>
          <select
            className={INPUT}
            value={form.factUnit}
            onChange={(e) => setForm({ factUnit: Number(e.target.value) })}
          >
            {/* '전체' 미제공 — 전체 조회는 24,029행/104초로 타임아웃 확정 */}
            {factUnits.length === 0 && <option value={0}>불러오는 중…</option>}
            {factUnits.map((f) => (
              <option key={f.factUnit} value={f.factUnit}>
                {f.factUnitName}
              </option>
            ))}
          </select>
        </label>
        {text("outReqNo", "요청번호", "w-32")}
        <label className={LABEL}>
          진행상태
          <select
            className={INPUT}
            value={form.progStatus}
            onChange={(e) => setForm({ progStatus: Number(e.target.value) })}
          >
            {PROG_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        {/* 2행 — 요청 주체(코드헬프) */}
        <label className={LABEL}>
          요청부서
          <select
            className={INPUT}
            value={form.deptSeq}
            onChange={(e) => setForm({ deptSeq: Number(e.target.value) })}
          >
            <option value={0}>전체</option>
            {depts.map((d) => (
              <option key={d.deptSeq} value={d.deptSeq}>
                {d.deptName}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          요청자
          <EmpPicker
            empSeq={form.empSeq}
            empLabel={form.empLabel}
            onPick={(empSeq, label) => setForm({ empSeq, empLabel: label })}
          />
        </label>
        {/* ★ QA Q3 — 생산일자 NULL 체크 시 SP 분기가 바뀌어 창고 조건이 무효화된다.
            비활성화하지 않으면 "걸렀는데 안 걸러진" 결과를 사용자가 신뢰하게 된다. */}
        <label className={LABEL} title={whDisabled ? PRODUCT_DATE_CHECK_NOTICE : undefined}>
          출고창고
          <select
            className={`${INPUT} ${whDisabled ? "bg-zinc-100 text-zinc-400" : ""}`}
            value={whDisabled ? 0 : form.outWHSeq}
            disabled={whDisabled}
            onChange={(e) => setForm({ outWHSeq: Number(e.target.value) })}
          >
            <option value={0}>전체</option>
            {warehouses.map((w) => (
              <option key={w.whSeq} value={w.whSeq}>
                {w.whName}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL} title={whDisabled ? PRODUCT_DATE_CHECK_NOTICE : undefined}>
          입고창고
          <select
            className={`${INPUT} ${whDisabled ? "bg-zinc-100 text-zinc-400" : ""}`}
            value={whDisabled ? 0 : form.inWHSeq}
            disabled={whDisabled}
            onChange={(e) => setForm({ inWHSeq: Number(e.target.value) })}
          >
            <option value={0}>전체</option>
            {warehouses.map((w) => (
              <option key={w.whSeq} value={w.whSeq}>
                {w.whName}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          출고구분
          <select
            className={INPUT}
            value={form.useType}
            onChange={(e) => setForm({ useType: Number(e.target.value) })}
          >
            {USE_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        {/* 3행 — 작업지시·공정 */}
        {text("workOrderNo", "작업지시번호", "w-36")}
        {dateRange("workDate", "workDateTo", "작업일")}
        {text("procName", "공정", "w-28")}
        {text("workCenterName", "워크센터", "w-32")}
        {text("prodPlanNo", "생산계획번호", "w-36")}

        {/* 3행 — 자재·호기 */}
        {text("itemName", "자재명", "w-32")}
        {text("itemNo", "자재번호", "w-32")}
        {/* 호기 — SP가 int 비교라 숫자만 받는다(QA Q2) */}
        <label className={LABEL}>
          호기
          <input
            type="number"
            min={0}
            step={1}
            className={`${INPUT} w-24`}
            value={form.modelFrom}
            onChange={(e) => setForm({ modelFrom: e.target.value })}
            onKeyDown={onEnter}
          />
          <span className="text-zinc-400">~</span>
          <input
            type="number"
            min={0}
            step={1}
            className={`${INPUT} w-24`}
            value={form.modelTo}
            onChange={(e) => setForm({ modelTo: e.target.value })}
            onKeyDown={onEnter}
          />
        </label>

        {/* 4행 — 생산일자 (프로젝트·프로젝트번호는 항상 0행이라 제거 — QA Q4) */}
        {dateRange("productDate", "productDateTo", "생산일자")}
        <label className={LABEL}>
          <input
            type="checkbox"
            checked={form.dbProductDateCheck}
            onChange={(e) => setForm({ dbProductDateCheck: e.target.checked })}
          />
          생산일자가 NULL인 DATA만 조회
        </label>
        {form.dbProductDateCheck && (
          <span className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-700">
            {PRODUCT_DATE_CHECK_NOTICE}
          </span>
        )}

        {/* 실행 */}
        <span className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            disabled={loading}
            className="rounded border px-3 py-1.5 text-sm disabled:opacity-50"
          >
            초기화
          </button>
          <button
            type="button"
            onClick={onSearch}
            disabled={loading || form.factUnit <= 0}
            className="rounded bg-zinc-800 px-4 py-1.5 text-sm text-white disabled:opacity-50"
          >
            {loading ? "조회 중..." : "조회"}
          </button>
        </span>
      </div>
    </section>
  );
}
