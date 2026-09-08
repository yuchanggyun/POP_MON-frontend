// app/(protected)/pop/virt-plan-link/Client.tsx
// 가상지시 계획연결(관리자) — OPEN 가상지시 선택 → link-preview로 기본값 취득 →
// 품목/수량/기간 파라미터 조정 → 원클릭 실행(link-execute: Check→Save→표적승인→POP계획→매핑).
// 그리드/다이얼로그 관례는 ../virt-work-entry, ../work-entry를 참고(그 폴더 파일은 읽기/재사용만
// 하고 수정하지 않는다). 요청 토큰(stale-response guard) 패턴은
// ../virt-work-entry/_components/MappingTab.tsx의 searchSeqRef를 복제한다.

"use client";

import { useEffect, useRef, useState } from "react";
import { GroupBox } from "../work-entry/_components/GroupBox";
import { MessageDialog, type DialogState } from "../work-entry/_components/MessageDialog";
import { VirtOrderGrid, formatYmd } from "../virt-work-entry/_components/EntryGrids";
import {
  planLinkApi,
  fetchFactUnits,
  type VirtOrderRow,
  type ItemSearchRow,
  type PlanLinkPreviewResult,
  type FactUnitRow,
} from "./_lib/api";

const DEFAULT_FACT_UNIT = 4; // ATT 우선 — ../virt-work-entry/Client.tsx와 동일 결정(설계 스펙 §0 결정1)
const YMD_RE = /^\d{8}$/;

const LABEL = "shrink-0 text-[13px] font-bold text-[#333c48]";
const INPUT =
  "h-[30px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none disabled:bg-[#e8eaee]";
const BTN_CLS =
  "h-[44px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 text-[14px] font-bold text-[#1b2430] shadow-sm hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";

function validationMessage(params: {
  itemSeq: number | null;
  prodQty: string;
  srtDate: string;
  endDate: string;
}): string | null {
  if (params.itemSeq == null) return "품목을 선택하여 주시기 바랍니다.";
  const qty = Number(params.prodQty);
  if (!params.prodQty.trim() || !Number.isFinite(qty) || qty <= 0) {
    return "수량을 올바르게 입력하여 주시기 바랍니다.";
  }
  if (!YMD_RE.test(params.srtDate.trim())) {
    return "시작일은 YYYYMMDD 8자리로 입력하세요.";
  }
  if (!YMD_RE.test(params.endDate.trim())) {
    return "종료일은 YYYYMMDD 8자리로 입력하세요.";
  }
  return null;
}

export default function VirtPlanLinkClient() {
  const [factUnit, setFactUnit] = useState<number>(DEFAULT_FACT_UNIT);
  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);

  const [orders, setOrders] = useState<VirtOrderRow[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<VirtOrderRow | null>(null);

  const [preview, setPreview] = useState<PlanLinkPreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(false);

  const [itemSeq, setItemSeq] = useState<number | null>(null);
  const [itemNo, setItemNo] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemKeyword, setItemKeyword] = useState("");
  const [itemOptions, setItemOptions] = useState<ItemSearchRow[]>([]);
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);
  const [itemSearchLoading, setItemSearchLoading] = useState(false);

  const [prodQty, setProdQty] = useState("");
  const [srtDate, setSrtDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [remark, setRemark] = useState("");

  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [busy, setBusy] = useState(false);

  const previewSeqRef = useRef(0);
  const itemSearchSeqRef = useRef(0);
  const ordersSeqRef = useRef(0);

  const showMessage = (message: string, title?: string) => setDialog({ title, message });

  // 사업부 콤보 (최초 1회) — ../virt-work-entry/Client.tsx와 동일 패턴
  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((rows) => {
        if (!cancelled) setFactUnits(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const resetParams = () => {
    setItemSeq(null);
    setItemNo("");
    setItemName("");
    setItemKeyword("");
    setItemOptions([]);
    setItemDropdownOpen(false);
    setProdQty("");
    setSrtDate("");
    setEndDate("");
    setRemark("");
  };

  const reloadOrders = () => {
    setOrdersLoading(true);
    setOrdersError(false);
    // 응답 순서 가드(preview/itemSearch와 동일) — 사업부 빠른 전환 시 늦게 온 이전 응답이 현재 목록 덮어쓰기 방지
    const seq = ++ordersSeqRef.current;
    return planLinkApi
      .orders(factUnit)
      .then((rows) => {
        if (seq !== ordersSeqRef.current) return [] as VirtOrderRow[];
        setOrders(rows ?? []);
        return rows ?? [];
      })
      .catch(() => {
        if (seq !== ordersSeqRef.current) return [] as VirtOrderRow[];
        setOrdersError(true);
        return [] as VirtOrderRow[];
      })
      .finally(() => {
        if (seq !== ordersSeqRef.current) return;
        setOrdersLoading(false);
      });
  };

  useEffect(() => {
    setSelectedOrder(null);
    setPreview(null);
    resetParams();
    void reloadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factUnit]);

  // itemSeq 지정 시(품목 재선택) 그 품목 기준으로 유도값만 재조회(applyDefaults=false)하고
  // 파라미터 입력값(수량/기간/비고)은 건드리지 않는다. 최초 order 선택 시(applyDefaults=true,
  // 기본값)에는 preview.defaults로 전 파라미터를 채운다.
  const loadPreview = (
    virtOrderSeq: number,
    opts?: { itemSeq?: number; applyDefaults?: boolean },
  ) => {
    const applyDefaults = opts?.applyDefaults ?? true;
    setPreviewLoading(true);
    setPreviewError(false);
    const seq = ++previewSeqRef.current;
    return planLinkApi
      .preview(virtOrderSeq, opts?.itemSeq)
      .then((res) => {
        if (seq !== previewSeqRef.current) return;
        setPreview(res);
        if (applyDefaults) {
          const d = res.defaults;
          setItemSeq(d.itemSeq);
          setItemNo(d.itemNo ?? "");
          setItemName(d.itemName ?? "");
          setItemKeyword(d.itemNo ? `${d.itemNo} ${d.itemName ?? ""}`.trim() : "");
          setProdQty(d.prodQty != null ? String(d.prodQty) : "");
          setSrtDate(d.srtDate ?? "");
          setEndDate(d.endDate ?? "");
          setRemark("");
        }
      })
      .catch(() => {
        if (seq !== previewSeqRef.current) return;
        setPreviewError(true);
        setPreview(null);
      })
      .finally(() => {
        if (seq !== previewSeqRef.current) return;
        setPreviewLoading(false);
      });
  };

  const onSelectOrder = (row: VirtOrderRow) => {
    if (busy) return;
    setSelectedOrder(row);
    setPreview(null);
    resetParams();
    void loadPreview(row.VirtOrderSeq);
  };

  const onItemKeywordChange = (v: string) => {
    setItemKeyword(v);
    setItemDropdownOpen(true);
    // 검색어를 직접 편집하면 이전 확정 선택(itemSeq)은 무효 — 표시 품목 ≠ 전송 품목 괴리 방지.
    // 드롭다운에서 다시 선택해야 실행 가능(canExecute=itemSeq!=null).
    setItemSeq(null);
    setItemNo("");
    setItemName("");
    const kw = v.trim();
    if (kw.length < 2) {
      setItemOptions([]);
      return;
    }
    setItemSearchLoading(true);
    const seq = ++itemSearchSeqRef.current;
    planLinkApi
      .itemSearch(kw)
      .then((rows) => {
        if (seq !== itemSearchSeqRef.current) return;
        setItemOptions(rows ?? []);
      })
      .catch(() => {
        if (seq !== itemSearchSeqRef.current) return;
        setItemOptions([]);
      })
      .finally(() => {
        if (seq !== itemSearchSeqRef.current) return;
        setItemSearchLoading(false);
      });
  };

  const onSelectItem = (row: ItemSearchRow) => {
    setItemSeq(row.ItemSeq);
    setItemNo(row.ItemNo);
    setItemName(row.ItemName);
    setItemKeyword(`${row.ItemNo} ${row.ItemName}`);
    setItemDropdownOpen(false);
    setItemOptions([]);
    // MEDIUM 리뷰 후속 — 품목 변경 시 유도값(deptSeq/bomRev/procRev/unitSeq)을 새 품목
    // 기준으로 재산출(파라미터 입력값은 유지, applyDefaults=false).
    if (selectedOrder) {
      void loadPreview(selectedOrder.VirtOrderSeq, {
        itemSeq: row.ItemSeq,
        applyDefaults: false,
      });
    }
  };

  const executeLink = async () => {
    if (!selectedOrder) return;
    const err = validationMessage({ itemSeq, prodQty, srtDate, endDate });
    if (err) {
      showMessage(err);
      return;
    }
    setBusy(true);
    try {
      const res = await planLinkApi.execute({
        virtOrderSeq: selectedOrder.VirtOrderSeq,
        itemSeq: itemSeq as number,
        prodQty: Number(prodQty),
        srtDate: srtDate.trim(),
        endDate: endDate.trim(),
        remark: remark.trim() || undefined,
      });
      showMessage(
        `생산계획이 생성·연결되었습니다.\n계획번호: ${res.prodPlanNo}\n이관 실적: ${res.transferred}건`,
        "계획연결 완료",
      );
      setSelectedOrder(null);
      setPreview(null);
      resetParams();
      void reloadOrders();
    } catch (e) {
      showMessage(e instanceof Error ? e.message : "계획연결 요청에 실패했습니다.", "계획연결 실패");
    } finally {
      setBusy(false);
    }
  };

  const onExecuteClick = () => {
    if (!selectedOrder || busy) return;
    const err = validationMessage({ itemSeq, prodQty, srtDate, endDate });
    if (err) {
      showMessage(err);
      return;
    }
    setDialog({
      title: "가상지시 계획연결",
      message:
        `가상지시 ${selectedOrder.VirtOrderNo} → 품목 ${itemNo} ${itemName}\n` +
        `수량 ${prodQty} / 기간 ${formatYmd(srtDate)} ~ ${formatYmd(endDate)}\n\n` +
        `생산계획 생성과 승인까지 자동 처리됩니다.\n` +
        `작업중(미종료) 실적은 이관 후에도 작업중으로 표시됩니다.\n` +
        `계속하시겠습니까?`,
      confirm: true,
      onYes: () => void executeLink(),
    });
  };

  const canExecute =
    selectedOrder != null && validationMessage({ itemSeq, prodQty, srtDate, endDate }) == null && !busy;

  return (
    <div
      className="flex h-screen flex-col gap-1.5 overflow-hidden bg-[#e6e9ee] p-1.5"
      style={{ fontFamily: "'돋움', Dotum, '굴림', Gulim, 'Malgun Gothic', sans-serif" }}
    >
      <div className="flex shrink-0 items-center gap-3 rounded border border-[#78838f] border-t-2 border-t-[#008D62] bg-white px-3 py-1.5">
        <h1 className="text-[15px] font-bold leading-[1.2] text-[#18202b]">가상지시 계획연결(관리자)</h1>
        {/* 헤더가 밝아졌으므로 on-dark 보조색(#c8d6e8, 흰 배경 대비 1.6)을 SUB 로 바꾼다 */}
        <span className="ml-auto text-[11px] font-semibold text-[#5c6675]">{busy ? "처리 중…" : ""}</span>
      </div>

      {/* 툴바 */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border border-[#b6bcc4] bg-white px-2 py-1.5">
        <span className={LABEL}>사업부</span>
        <select
          className="h-[30px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none"
          value={factUnit}
          disabled={busy}
          onChange={(e) => setFactUnit(Number(e.target.value))}
        >
          {(factUnits.length ? factUnits : [{ FactUnit: DEFAULT_FACT_UNIT, FactUnitName: "ATT" }]).map((f) => (
            <option key={f.FactUnit} value={f.FactUnit}>
              {f.FactUnitName}
            </option>
          ))}
        </select>
      </div>

      {/* 3패널 */}
      <div className="flex min-h-0 flex-1 gap-1.5">
        <GroupBox title="연결 대상 가상지시" className="w-[420px] shrink-0">
          {ordersError ? (
            <p className="p-3 text-[12px] text-[#c22]">가상지시 로딩 실패</p>
          ) : (
            <VirtOrderGrid
              rows={orders}
              selectedSeq={selectedOrder?.VirtOrderSeq ?? null}
              onSelect={onSelectOrder}
              loading={ordersLoading || busy}
            />
          )}
        </GroupBox>

        <GroupBox title="생성 파라미터" className="w-[340px] shrink-0">
          {!selectedOrder ? (
            <p className="p-3 text-[12px] text-[#5c6675]">좌측에서 가상지시를 선택하세요</p>
          ) : previewError ? (
            <p className="p-3 text-[12px] text-[#c22]">미리보기 로딩 실패</p>
          ) : (
            <div className="flex flex-col gap-2.5 p-2.5">
              <div className="relative flex flex-col gap-1">
                <span className={LABEL}>품목</span>
                <input
                  className={`${INPUT} w-full`}
                  placeholder="품번/품명 2자 이상 입력"
                  value={itemKeyword}
                  disabled={busy || previewLoading}
                  onChange={(e) => onItemKeywordChange(e.target.value)}
                  onFocus={() => setItemDropdownOpen(true)}
                />
                {itemDropdownOpen && (itemOptions.length > 0 || itemSearchLoading) ? (
                  <ul className="absolute top-[54px] z-20 max-h-[220px] w-full overflow-auto border border-[#9aa3ae] bg-white shadow-lg">
                    {itemSearchLoading ? (
                      <li className="px-2 py-1.5 text-[12px] text-[#5c6675]">검색 중…</li>
                    ) : (
                      itemOptions.map((o) => (
                        <li
                          key={o.ItemSeq}
                          onClick={() => onSelectItem(o)}
                          className="cursor-pointer px-2 py-1.5 text-[12px] hover:bg-[#eef3fb]"
                        >
                          <span className="font-bold">{o.ItemNo}</span> {o.ItemName}
                        </li>
                      ))
                    )}
                  </ul>
                ) : null}
              </div>

              <div className="flex flex-col gap-1">
                <span className={LABEL}>수량</span>
                <input
                  type="number"
                  min={0}
                  className={`${INPUT} w-full`}
                  value={prodQty}
                  disabled={busy || previewLoading}
                  onChange={(e) => setProdQty(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className={LABEL}>기간</span>
                <div className="flex items-center gap-1.5">
                  <input
                    className={`${INPUT} w-full`}
                    placeholder="YYYYMMDD"
                    maxLength={8}
                    value={srtDate}
                    disabled={busy || previewLoading}
                    onChange={(e) => setSrtDate(e.target.value)}
                  />
                  <span className="text-[13px] text-[#5b6470]">~</span>
                  <input
                    className={`${INPUT} w-full`}
                    placeholder="YYYYMMDD"
                    maxLength={8}
                    value={endDate}
                    disabled={busy || previewLoading}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className={LABEL}>비고</span>
                <input
                  className={`${INPUT} w-full`}
                  value={remark}
                  disabled={busy || previewLoading}
                  onChange={(e) => setRemark(e.target.value)}
                />
              </div>
            </div>
          )}
        </GroupBox>

        <GroupBox title="실행 미리보기" className="min-h-0 min-w-0 flex-1">
          {!selectedOrder ? (
            <p className="p-3 text-[12px] text-[#5c6675]">좌측에서 가상지시를 선택하세요</p>
          ) : previewLoading ? (
            <p className="p-3 text-[12px] text-[#5c6675]">미리보기 조회 중…</p>
          ) : previewError || !preview ? (
            <p className="p-3 text-[12px] text-[#c22]">미리보기 로딩 실패</p>
          ) : (
            <div className="flex flex-col gap-3 p-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="border border-[#b6bcc4] bg-[#f7f9fb] px-3 py-2">
                  <div className="text-[11px] text-[#5b6470]">공정</div>
                  <div className="text-[18px] font-bold text-[#1b2430]">{preview.procCount}건</div>
                </div>
                <div className="border border-[#b6bcc4] bg-[#f7f9fb] px-3 py-2">
                  <div className="text-[11px] text-[#5b6470]">이관 실적</div>
                  <div className="text-[18px] font-bold text-[#1b2430]">{preview.workCount}건</div>
                </div>
              </div>

              <div className="border border-[#d7dbe0] bg-white px-3 py-2 text-[12px]">
                <div className="mb-1 font-bold text-[#333c48]">유도값 (표준 Check/Save SP 계약)</div>
                {preview.defaults.derivable === false ? (
                  <div className="text-[#c22]">
                    ⚠ 이 품목은 기존 생산계획이 없어 BOM/공정 차수를 유도할 수 없습니다 — 실행 시 반려됩니다.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[#1b2430]">
                    <span>부서</span>
                    <span className="text-right">{preview.defaults.deptSeq ?? "없음"}</span>
                    <span>BOM차수</span>
                    <span className="text-right">{preview.defaults.bomRev ?? "없음"}</span>
                    <span>공정차수</span>
                    <span className="text-right">{preview.defaults.procRev ?? "없음"}</span>
                    <span>단위</span>
                    <span className="text-right">{preview.defaults.unitSeq ?? "없음"}</span>
                  </div>
                )}
              </div>

              <div className="border border-[#e8b93a] bg-[#fff7e0] px-3 py-2 text-[12px] leading-relaxed text-[#7a5a00]">
                <div>⚠ 생산계획 생성과 승인까지 자동 처리됩니다.</div>
                <div>⚠ 작업중(미종료) 실적은 이관 후에도 작업중으로 표시됩니다.</div>
              </div>
            </div>
          )}
        </GroupBox>
      </div>

      {/* 하단 실행 */}
      <div className="flex shrink-0 items-center justify-end gap-2 border border-[#b6bcc4] bg-white px-2 py-1.5">
        <button type="button" onClick={onExecuteClick} disabled={!canExecute} className={`${BTN_CLS} w-[220px]`}>
          {busy ? "처리 중…" : "원클릭 생성·매핑 실행"}
        </button>
      </div>

      <MessageDialog state={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}
