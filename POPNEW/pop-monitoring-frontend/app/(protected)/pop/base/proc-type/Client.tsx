"use client";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import config from "../../../../../screen-config/pop-meta/base-proc-type.json";
import { MessageDialog } from "../../work-entry/_components/MessageDialog";
import CrudToolbar from "../../_meta-crud/CrudToolbar";
import EditableGrid from "../../_meta-crud/EditableGrid";
import SearchBar from "../../_meta-crud/SearchBar";
import { apiBase, getJson, getObject } from "../../_meta-crud/api";
import { LookupRow, ScreenColumn, ScreenConfig } from "../../_meta-crud/types";
import { useCrudGrid } from "../../_meta-crud/useCrudGrid";
import {
  procTypeBehaviors as behaviors,
  DETAIL_CODEHELP,
  DETAIL_COMBO_KEY,
  enrichDetailNames,
  lastProcKeysToClear,
  Lookups,
} from "./behaviors";

const screen = config as unknown as ScreenConfig;
const DIALOG_TITLE = "POP 공정흐름유형등록";

// 마스터/디테일 행은 컬럼 수가 많고(디테일 ~21컬럼) SP가 반환하는 seq 자원 컬럼을 편집 왕복에 그대로 보존해야
// 하므로(BizUnit/TimeUnit/WC/ProcSeq/SMToProcMovQty/Serl 등) 관대한 record 스키마로 전 컬럼을 통과시킨다.
const anyRow = z.record(z.string(), z.unknown());

const lookupRow = z.object({ seq: z.number(), name: z.string() });
const lookupsSchema = z.object({
  procs: z.array(lookupRow),
  workCenters: z.array(lookupRow),
  factUnits: z.array(lookupRow),
  movTypes: z.array(lookupRow),
  timeUnits: z.array(lookupRow),
});

// 화면4 저장 응답은 { ok, results:{ saveMaster, saveItem, saveSub } }(3체인)로,
// 화면3의 { ok, master, detail }(2체인)·엔진 postJson의 { ok, rows }(단일)와 형태가 모두 다르다.
// 엔진을 수정하지 않고 화면 로컬 POST 유틸로 이 계약만 언랩한다(이스케이프 해치). 분기 흐름에 따라
// 일부 체인 키가 부재(계단삭제=saveMaster만, 부모미확정=saveMaster+saveItem)하므로 optional·nullable.
const chainResult = z.object({
  ok: z.boolean(),
  rows: z.array(z.record(z.string(), z.unknown())),
});
const saveResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      ok: z.boolean(),
      results: z.object({
        saveMaster: chainResult.nullable().optional(),
        saveItem: chainResult.nullable().optional(),
        saveSub: chainResult.nullable().optional(),
      }),
    })
    .nullable(),
});
type SaveResult = NonNullable<z.infer<typeof saveResponseSchema>["data"]>;

async function postSave(body: unknown): Promise<SaveResult> {
  const res = await fetch(`${apiBase()}/api/pop/base/proc-type/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (raw as { message?: string; error?: { message?: string } } | null)?.error?.message ??
      (raw as { message?: string } | null)?.message ??
      `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return saveResponseSchema.parse(raw).data ?? { ok: false, results: {} };
}

/** nchar 패딩 체크박스값 정규화: 트림 후 '1'만 '1', 그 외 '0'(백엔드 normBool 동형). */
function normBool(v: unknown): string {
  return String(v ?? "").trim() === "1" ? "1" : "0";
}

const WRITE_ENABLED = true; // 게이트는 백엔드가 최종 차단(403) — UI는 시도 허용, 실패 메시지 표출

export default function Client() {
  const masterGridDef = screen.grids[0];
  const detailGridDef = screen.grids[1];

  // 디테일 코드헬프 컬럼에 seqField 주입 + codeHelpConst를 합성 콤보키로 치환(19998 2컬럼 분기, behaviors 참조).
  const detailColumns: ScreenColumn[] = useMemo(
    () =>
      detailGridDef.columns.map((c) => {
        const map = DETAIL_CODEHELP[c.dataField];
        return map
          ? { ...c, seqField: map.seqField, codeHelpConst: DETAIL_COMBO_KEY[c.dataField] }
          : c;
      }),
    [detailGridDef],
  );

  // searchControls 중복 제거(Task 1 발견: txtProcTypeName/txtProcTypeNameQ가 동일 dataField ProcTypeName) —
  // 같은 조회조건이 두 번 렌더되지 않도록 dataField 기준 1회만.
  const searchControls = useMemo(() => {
    const seen = new Set<string>();
    return screen.searchControls.filter((c) => {
      if (seen.has(c.dataField)) return false;
      seen.add(c.dataField);
      return true;
    });
  }, []);

  const master = useCrudGrid("ProcTypeSeq");
  const detail = useCrudGrid("Serl");
  const [search, setSearch] = useState<Record<string, string>>({ ProcTypeName: "" });
  const [lk, setLk] = useState<Lookups>({
    procs: [],
    workCenters: [],
    factUnits: [],
    movTypes: [],
    timeUnits: [],
  });
  const [selectedProcTypeSeq, setSelectedProcTypeSeq] = useState<number>(0);
  // 드릴로 로드한 디테일 원본(SP 반환 그대로) — lookups 로드 순서와 무관하게 이름을 재해석하기 위한 원천.
  const [rawDetail, setRawDetail] = useState<Record<string, unknown>[]>([]);
  const [masterSel, setMasterSel] = useState<string | null>(null);
  const [detailSel, setDetailSel] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 디테일 코드헬프 comboItems: 합성 콤보키 → {seq,name}[] (컬럼별 분기 — 19998 2컬럼 충돌 해소).
  const comboItems = useMemo<Record<number, LookupRow[]>>(
    () => ({
      [DETAIL_COMBO_KEY.ProcName]: lk.procs,
      [DETAIL_COMBO_KEY.WCName]: lk.workCenters,
      [DETAIL_COMBO_KEY.BizUnitName]: lk.factUnits,
      [DETAIL_COMBO_KEY.SMToProcMovTypeName]: lk.movTypes,
      [DETAIL_COMBO_KEY.TimeUnitName]: lk.timeUnits,
    }),
    [lk],
  );

  useEffect(() => {
    // lookups는 { success, data:{procs,...} }(객체) → getObject 언랩.
    getObject<Lookups>(
      "/api/pop/base/proc-type/lookups",
      lookupsSchema as unknown as z.ZodType<Lookups>,
    )
      .then(setLk)
      .catch((e: Error) => setMessage(`콤보 로드 실패: ${e.message}`));
  }, []);

  // 표시 시점 이름 해석(스펙 §5): 원본 디테일 + 현재 lookups로 3 이름 컬럼을 채워 그리드에 로드.
  // rawDetail(드릴) 또는 lk(콤보 늦게 도착) 변경 시 재해석 → 로드 순서에 견고. seq 코드는 보존되어 편집 왕복 정상.
  useEffect(() => {
    detail.load(enrichDetailNames(rawDetail, lk));
    // detail.load는 useCrudGrid가 매 렌더 새로 만드는 함수라 deps에 넣으면 루프 → 의도적 제외.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawDetail, lk]);

  const queryMaster = async () => {
    setLoading(true);
    try {
      const data = await getJson(
        `/api/pop/base/proc-type/list?procTypeName=${encodeURIComponent(search.ProcTypeName ?? "")}`,
        anyRow,
      );
      master.load(data as unknown as Record<string, unknown>[]);
      setRawDetail([]); // 디테일 비움(effect가 load([]))
      setSelectedProcTypeSeq(0);
      setMasterSel(null);
      setDetailSel(null);
    } catch (e) {
      setMessage(`조회 실패: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const drillDetail = async (procTypeSeq: number) => {
    setSelectedProcTypeSeq(procTypeSeq);
    setDetailSel(null);
    try {
      const data = await getJson(
        `/api/pop/base/proc-type/detail?procTypeSeq=${procTypeSeq}`,
        anyRow,
      );
      setRawDetail(data as unknown as Record<string, unknown>[]); // effect가 이름 해석 후 detail.load
    } catch (e) {
      setMessage(`디테일 조회 실패: ${(e as Error).message}`);
    }
  };

  const onMasterSelect = (key: string) => {
    setMasterSel(key);
    const row = master.rows.find((r) => r.key === key);
    if (row && Number(row.data.ProcTypeSeq) > 0) drillDetail(Number(row.data.ProcTypeSeq));
  };

  // 디테일 셀 변경: 코드헬프 왕복(behaviors) + IsLastProc 단일선택 상호배제(mtd12).
  const onDetailCellChange = (key: string, field: string, value: unknown) => {
    detail.updateCell(key, field, value, (d, f, v) =>
      behaviors.applyDetailCellChange(d, f, v, lk),
    );
    if (field === "IsLastProc") {
      lastProcKeysToClear(detail.rows, key, value).forEach((k) =>
        detail.updateCell(k, "IsLastProc", "0"),
      );
    }
  };

  const nextProcNo = useMemo(
    () => Math.max(0, ...detail.rows.map((r) => Number(r.data.ProcNo) || 0)) + 1,
    [detail.rows],
  );

  const save = async () => {
    // 마스터: 신규 ProcTypeSeq=0(채번), 그 외 실 ProcTypeSeq.
    const masterPayload = master.dirtyRows.map((r) => ({
      WorkingTag: r.state,
      ProcTypeSeq: r.state === "A" ? 0 : Number(r.data.ProcTypeSeq),
      ProcTypeName: String(r.data.ProcTypeName ?? ""),
      Remark: String(r.data.Remark ?? ""),
    }));
    // 디테일 전량 전송(교차행 불변식은 Check SP 위임 §3·§11-3). 부모키(ProcTypeSeq)·A행 Serl은 백엔드 주입.
    // ⚠ Serl은 U/D 기존키로 백엔드 DTO가 요구(save.dto L87) → 로드된 실 Serl 전송(A=0). "backend threads it"은
    //    A행 채번·Sub 피드포워드를 뜻하며 U/D 식별키까지 생략하란 의미가 아니다(DTO 근거).
    const detailPayload = detail.dirtyRows.map((r) => ({
      WorkingTag: r.state,
      Serl: r.state === "A" ? 0 : Number(r.data.Serl ?? 0),
      ProcNo: Number(r.data.ProcNo ?? 0),
      ProcSeq: Number(r.data.ProcSeq ?? 0),
      ProcName: String(r.data.ProcName ?? ""),
      IsProcQC: normBool(r.data.IsProcQC),
      IsLastProc: normBool(r.data.IsLastProc),
      IsBNProc: normBool(r.data.IsBNProc),
      IsCriticalPath: normBool(r.data.IsCriticalPath),
      OverLapRate: Number(r.data.OverLapRate ?? 0),
      ToProcNo: Number(r.data.ToProcNo ?? 0),
      SMToProcMovQty: Number(r.data.SMToProcMovQty ?? 0),
      SMToProcMovTypeName: String(r.data.SMToProcMovTypeName ?? ""),
      BizUnit: Number(r.data.BizUnit ?? 0),
      BizUnitName: String(r.data.BizUnitName ?? ""),
      WC: Number(r.data.WC ?? 0),
      WCName: String(r.data.WCName ?? ""),
      TimeUnit: Number(r.data.TimeUnit ?? 0),
      TimeUnitName: String(r.data.TimeUnitName ?? ""),
      StdWorkTime: Number(r.data.StdWorkTime ?? 0),
      MatCostRate: Number(r.data.MatCostRate ?? 0),
      LabCostRate: Number(r.data.LabCostRate ?? 0),
      EtcCostRate: Number(r.data.EtcCostRate ?? 0),
    }));
    if (masterPayload.length === 0 && detailPayload.length === 0) {
      setMessage("변경사항이 없습니다.");
      return;
    }
    try {
      const res = await postSave({
        master: masterPayload,
        detail: detailPayload,
        selectedProcTypeSeq,
      });
      if (!res.ok) {
        // 3체인 rows 평탄화 후 Check SP 거부행(Status!=0)의 Result 표면화(교차행 검증 메시지).
        const rows = [
          ...(res.results.saveMaster?.rows ?? []),
          ...(res.results.saveItem?.rows ?? []),
          ...(res.results.saveSub?.rows ?? []),
        ];
        const bad = rows.find((x) => Number(x.Status ?? 0) !== 0);
        setMessage(`저장 실패: ${String(bad?.Result ?? "체크 SP 거부")}`);
        return;
      }
      setMessage("저장되었습니다.");
      await queryMaster();
    } catch (e) {
      setMessage(`저장 실패: ${(e as Error).message}`);
    }
  };

  return (
    <main className="mx-auto flex max-w-[1600px] flex-col gap-4 p-6">
      <h1 className="text-lg font-semibold">{screen.caption.replace("_evdm", "")}</h1>
      <SearchBar
        controls={searchControls}
        values={search}
        onChange={(field, v) => setSearch((prev) => ({ ...prev, [field]: v }))}
        comboItems={comboItems}
        onSubmit={queryMaster}
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <section className="flex min-w-0 flex-col gap-2 lg:w-2/5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-gray-700">공정흐름유형 (마스터)</h2>
            <CrudToolbar
              onQuery={queryMaster}
              onAddRow={() => master.addRow({ ProcTypeSeq: 0, ProcTypeName: "", Remark: "" })}
              onDeleteRow={() => masterSel && master.toggleDelete(masterSel)}
              onSave={save}
              dirtyCount={master.dirtyRows.length + detail.dirtyRows.length}
              writeEnabled={WRITE_ENABLED}
            />
          </div>
          {loading && <p className="text-sm text-gray-400">조회 중…</p>}
          <EditableGrid
            columns={masterGridDef.columns}
            rows={master.rows}
            selectedKey={masterSel}
            onSelect={onMasterSelect}
            onRowDoubleClick={(k) => behaviors.requireDoubleClickToEdit && master.setEditing(k, true)}
            onCellChange={(k, f, v) => master.updateCell(k, f, v)}
            comboItems={comboItems}
          />
        </section>

        <section className="flex min-w-0 flex-col gap-2 lg:w-3/5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-gray-700">
              공정 항목 (디테일)
              {selectedProcTypeSeq > 0
                ? ` — ProcTypeSeq ${selectedProcTypeSeq}`
                : " — 공정흐름유형 행을 선택하세요"}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!WRITE_ENABLED || selectedProcTypeSeq <= 0}
                className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
                onClick={() =>
                  selectedProcTypeSeq > 0 &&
                  detail.addRow({
                    ProcTypeSeq: selectedProcTypeSeq,
                    Serl: 0,
                    ProcNo: nextProcNo,
                    ProcSeq: 0,
                    ProcName: "",
                    IsProcQC: "0",
                    IsLastProc: "0",
                    IsBNProc: "0",
                    IsCriticalPath: "0",
                    OverLapRate: 0,
                    ToProcNo: 0,
                    SMToProcMovQty: 0,
                    SMToProcMovTypeName: "",
                    BizUnit: 0,
                    BizUnitName: "",
                    WC: 0,
                    WCName: "",
                    TimeUnit: 0,
                    TimeUnitName: "",
                    StdWorkTime: 0,
                    MatCostRate: 0,
                    LabCostRate: 0,
                    EtcCostRate: 0,
                  })
                }
              >
                행추가
              </button>
              <button
                type="button"
                disabled={!WRITE_ENABLED}
                className="h-8 rounded border border-gray-300 bg-white px-3 text-sm disabled:opacity-40"
                onClick={() => detailSel && detail.toggleDelete(detailSel)}
              >
                행삭제
              </button>
            </div>
          </div>
          <EditableGrid
            columns={detailColumns}
            rows={detail.rows}
            selectedKey={detailSel}
            onSelect={setDetailSel}
            onRowDoubleClick={(k) => behaviors.requireDoubleClickToEdit && detail.setEditing(k, true)}
            onCellChange={onDetailCellChange}
            comboItems={comboItems}
          />
        </section>
      </div>

      <MessageDialog
        state={message ? { title: DIALOG_TITLE, message } : null}
        onClose={() => setMessage(null)}
      />
    </main>
  );
}
