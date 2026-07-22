// app/(protected)/pop/virt-work-entry/_components/IssueDialog.tsx
// 가상지시 발행 다이얼로그: ①기종 검색선택 → ②템플릿 선택(기종 우선정렬) →
// ③공정 전개 미리보기 → ④호기/수량/예정기간/비고(전부 선택) → 발행.
// 모달 프레임/오버레이 관례는 ../../work-entry/_components/dialogs.tsx(DialogFrame)와
// ../_components/EntryGrids.tsx(WorkerStartDialog)를 참고해 이 폴더 전용으로 새로 작성
// (work-entry 파일은 읽기만 하고 수정하지 않음).
// 스펙: docs/superpowers/specs/2026-07-21-pop-virt-work-entry-design.md §3.2

"use client";

import { useEffect, useState } from "react";
import { virtApi } from "../_lib/api";

const LABEL = "shrink-0 text-[13px] font-bold text-[#333c48]";
const INPUT =
  "h-[30px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none disabled:bg-[#e8eaee]";
const BTN =
  "border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-3 py-1.5 text-[13px] font-bold text-[#1b2430] hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
const SEARCH_ROW_CLS =
  "cursor-pointer border border-[#c3c9d1] px-2 py-1 text-[12px] hover:bg-[#eef4fb]";
const TH_CLS =
  "sticky top-0 border border-[#aab4c0] bg-[#dce7f3] px-1.5 py-1 text-[12px] font-bold";
const TD_CLS = "border border-[#c3c9d1] px-1.5 py-1 text-center text-[12px]";

interface ModelOption {
  ModelSeq: number;
  ModelName: string;
}

interface TemplateOption {
  TemplateSeq: number;
  TemplateName: string;
  ModelSeq: number;
  ModelName: string;
}

interface TemplateProcRow {
  TemplatProcNo: string;
  ProcTypeProcNo: string;
  ProcName: string;
  ProcLocSeq: number;
}

function toTemplateOption(row: Record<string, unknown>): TemplateOption {
  return {
    TemplateSeq: Number(row.TemplateSeq ?? 0),
    TemplateName: String(row.TemplateName ?? ""),
    ModelSeq: Number(row.ModelSeq ?? 0),
    ModelName: String(row.ModelName ?? ""),
  };
}

function toProcRow(row: Record<string, unknown>): TemplateProcRow {
  return {
    TemplatProcNo: String(row.TemplatProcNo ?? ""),
    ProcTypeProcNo: String(row.ProcTypeProcNo ?? ""),
    ProcName: String(row.ProcName ?? ""),
    ProcLocSeq: Number(row.ProcLocSeq ?? 0),
  };
}

const YMD_RE = /^\d{8}$/;

export function IssueDialog({
  open,
  factUnit,
  userSeq,
  onClose,
  onIssued,
}: {
  open: boolean;
  factUnit: number;
  userSeq: number;
  onClose: () => void;
  onIssued: (virtOrderNo: string) => void;
}) {
  const [modelKeyword, setModelKeyword] = useState("");
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<ModelOption | null>(null);

  const [templateKeyword, setTemplateKeyword] = useState("");
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateOption | null>(null);

  const [procs, setProcs] = useState<TemplateProcRow[]>([]);
  const [procsLoading, setProcsLoading] = useState(false);

  const [serialNo, setSerialNo] = useState("");
  const [plannedQty, setPlannedQty] = useState("");
  const [srtDate, setSrtDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [remark, setRemark] = useState("");

  const [issuing, setIssuing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 열릴 때마다 폼 초기화 (재오픈 시 이전 입력 잔존 방지)
  useEffect(() => {
    if (!open) return;
    setModelKeyword("");
    setSelectedModel(null);
    setTemplateKeyword("");
    setTemplates([]);
    setSelectedTemplate(null);
    setProcs([]);
    setSerialNo("");
    setPlannedQty("");
    setSrtDate("");
    setEndDate("");
    setRemark("");
    setErrorMsg(null);
    setIssuing(false);
  }, [open]);

  // ① 기종 검색 (디바운스)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setModelsLoading(true);
      virtApi
        .models({ keyword: modelKeyword })
        .then((rows) => {
          if (!cancelled) setModels(rows ?? []);
        })
        .catch(() => {
          if (!cancelled) setModels([]);
        })
        .finally(() => {
          if (!cancelled) setModelsLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, modelKeyword]);

  // ② 템플릿 검색 — 브리프 원안대로 서버에는 keyword만 전달, 선택 기종 우선 정렬은 클라이언트에서 처리
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setTemplatesLoading(true);
      virtApi
        .templates({ keyword: templateKeyword })
        .then((rows) => {
          if (!cancelled) setTemplates((rows ?? []).map(toTemplateOption));
        })
        .catch(() => {
          if (!cancelled) setTemplates([]);
        })
        .finally(() => {
          if (!cancelled) setTemplatesLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, templateKeyword]);

  // ③ 공정 전개 미리보기
  useEffect(() => {
    if (!open || selectedTemplate == null) {
      setProcs([]);
      return;
    }
    let cancelled = false;
    setProcsLoading(true);
    virtApi
      .templateProcs(selectedTemplate.TemplateSeq)
      .then((rows) => {
        if (!cancelled) setProcs((rows ?? []).map(toProcRow));
      })
      .catch(() => {
        if (!cancelled) setProcs([]);
      })
      .finally(() => {
        if (!cancelled) setProcsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedTemplate]);

  if (!open) return null;

  // ModelSeq 일치 템플릿 우선 정렬 — 기종 무관 템플릿도 목록에서 배제하지 않는다
  const sortedTemplates = selectedModel
    ? [...templates].sort((a, b) => {
        const aMatch = a.ModelSeq === selectedModel.ModelSeq ? 0 : 1;
        const bMatch = b.ModelSeq === selectedModel.ModelSeq ? 0 : 1;
        return aMatch - bMatch;
      })
    : templates;

  const onSelectModel = (m: ModelOption) => {
    setSelectedModel(m);
    setSelectedTemplate(null);
    setProcs([]);
  };

  const canIssue = selectedModel != null && selectedTemplate != null && !issuing;

  const onIssueClick = () => {
    if (!selectedModel || !selectedTemplate || issuing) return;
    if (srtDate.trim() && !YMD_RE.test(srtDate.trim())) {
      setErrorMsg("예정 시작일은 YYYYMMDD 8자리로 입력하세요.");
      return;
    }
    if (endDate.trim() && !YMD_RE.test(endDate.trim())) {
      setErrorMsg("예정 종료일은 YYYYMMDD 8자리로 입력하세요.");
      return;
    }
    const qtyText = plannedQty.trim();
    let qty: number | undefined;
    if (qtyText) {
      const n = Number(qtyText);
      if (!Number.isFinite(n)) {
        setErrorMsg("수량은 숫자로 입력하세요.");
        return;
      }
      qty = n;
    }

    const payload: Record<string, unknown> = {
      factUnit,
      modelSeq: selectedModel.ModelSeq,
      templateSeq: selectedTemplate.TemplateSeq,
      userSeq,
    };
    if (serialNo.trim()) payload.serialNo = serialNo.trim();
    if (qty != null) payload.plannedQty = qty;
    if (srtDate.trim()) payload.srtDate = srtDate.trim();
    if (endDate.trim()) payload.endDate = endDate.trim();
    if (remark.trim()) payload.remark = remark.trim();

    setErrorMsg(null);
    setIssuing(true);
    void virtApi
      .issue(payload)
      .then((res) => {
        onIssued(res.virtOrderNo);
      })
      .catch((err: unknown) => {
        setErrorMsg(err instanceof Error ? err.message : "발행에 실패했습니다.");
      })
      .finally(() => setIssuing(false));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="flex max-h-[88vh] w-[760px] flex-col border border-[#8d949e] bg-[#f5f5f7] shadow-2xl">
        <div className="flex shrink-0 items-center border-b border-[#c9ced5] bg-[#2e4a6b] px-3 py-1.5">
          <h3 className="text-[14px] font-bold text-white">가상지시 발행</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="ml-auto h-[24px] w-[30px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] text-[12px] font-bold hover:to-[#cfd6de]"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-3">
          <div className="flex flex-col gap-3">
            {/* ① 기종 */}
            <section>
              <p className="mb-1 text-[13px] font-bold text-[#333c48]">① 기종 선택</p>
              <input
                className={`${INPUT} w-full`}
                placeholder="기종명 검색"
                value={modelKeyword}
                onChange={(e) => setModelKeyword(e.target.value)}
              />
              <div className="mt-1 max-h-[110px] overflow-auto border border-[#b6bcc4] bg-white">
                {modelsLoading ? (
                  <p className="p-2 text-[12px] text-[#8a93a0]">검색 중…</p>
                ) : models.length === 0 ? (
                  <p className="p-2 text-[12px] text-[#8a93a0]">검색 결과 없음</p>
                ) : (
                  models.map((m) => (
                    <div
                      key={m.ModelSeq}
                      onClick={() => onSelectModel(m)}
                      className={`${SEARCH_ROW_CLS} ${
                        selectedModel?.ModelSeq === m.ModelSeq ? "bg-[#ffc4a5] font-bold" : "bg-white"
                      }`}
                    >
                      {m.ModelName}
                    </div>
                  ))
                )}
              </div>
              {selectedModel ? (
                <p className="mt-1 text-[12px] text-[#1e6ad4]">선택됨: {selectedModel.ModelName}</p>
              ) : null}
            </section>

            {/* ② 템플릿 */}
            <section>
              <p className="mb-1 text-[13px] font-bold text-[#333c48]">② 템플릿 선택</p>
              <input
                className={`${INPUT} w-full`}
                placeholder="템플릿명 검색"
                value={templateKeyword}
                onChange={(e) => setTemplateKeyword(e.target.value)}
              />
              <div className="mt-1 max-h-[130px] overflow-auto border border-[#b6bcc4] bg-white">
                {templatesLoading ? (
                  <p className="p-2 text-[12px] text-[#8a93a0]">검색 중…</p>
                ) : sortedTemplates.length === 0 ? (
                  <p className="p-2 text-[12px] text-[#8a93a0]">검색 결과 없음</p>
                ) : (
                  sortedTemplates.map((t) => {
                    const matched = selectedModel != null && t.ModelSeq === selectedModel.ModelSeq;
                    return (
                      <div
                        key={t.TemplateSeq}
                        onClick={() => setSelectedTemplate(t)}
                        className={`${SEARCH_ROW_CLS} flex justify-between ${
                          selectedTemplate?.TemplateSeq === t.TemplateSeq
                            ? "bg-[#ffc4a5] font-bold"
                            : "bg-white"
                        }`}
                      >
                        <span>{t.TemplateName}</span>
                        <span className={`text-[11px] ${matched ? "text-[#1e6ad4]" : "text-[#8a93a0]"}`}>
                          {t.ModelName}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* ③ 공정 전개 미리보기 */}
            <section>
              <p className="mb-1 text-[13px] font-bold text-[#333c48]">③ 공정 전개 미리보기</p>
              <div className="max-h-[180px] overflow-auto border border-[#b6bcc4] bg-white">
                <table className="w-full border-collapse whitespace-nowrap">
                  <thead>
                    <tr>
                      <th className={TH_CLS}>순번</th>
                      <th className={TH_CLS}>공정흐름</th>
                      <th className={TH_CLS}>공정명</th>
                      <th className={TH_CLS}>작업구역</th>
                    </tr>
                  </thead>
                  <tbody>
                    {procsLoading ? (
                      <tr>
                        <td colSpan={4} className="p-3 text-center text-[12px] text-[#8a93a0]">
                          로딩 중…
                        </td>
                      </tr>
                    ) : procs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-3 text-center text-[12px] text-[#8a93a0]">
                          {selectedTemplate ? "공정 없음" : "템플릿을 선택하세요"}
                        </td>
                      </tr>
                    ) : (
                      procs.map((p, i) => (
                        <tr key={`${p.TemplatProcNo}-${i}`}>
                          <td className={TD_CLS}>{p.TemplatProcNo}</td>
                          <td className={TD_CLS}>{p.ProcTypeProcNo}</td>
                          <td className={`${TD_CLS} text-left`}>{p.ProcName}</td>
                          <td className={TD_CLS}>{p.ProcLocSeq}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* ④ 호기/수량/기간/비고 (전부 선택 입력) */}
            <section className="flex flex-col gap-2">
              <p className="mb-0.5 text-[13px] font-bold text-[#333c48]">
                ④ 호기·수량·예정기간·비고 (선택)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`${LABEL} w-[60px]`}>호기</span>
                <input
                  className={`${INPUT} w-[140px]`}
                  value={serialNo}
                  onChange={(e) => setSerialNo(e.target.value)}
                />
                <span className={`${LABEL} ml-2 w-[50px]`}>수량</span>
                <input
                  type="number"
                  min={0}
                  className={`${INPUT} w-[100px]`}
                  value={plannedQty}
                  onChange={(e) => setPlannedQty(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`${LABEL} w-[60px]`}>시작일</span>
                <input
                  className={`${INPUT} w-[110px]`}
                  placeholder="YYYYMMDD"
                  maxLength={8}
                  value={srtDate}
                  onChange={(e) => setSrtDate(e.target.value)}
                />
                <span className={`${LABEL} ml-2 w-[50px]`}>종료일</span>
                <input
                  className={`${INPUT} w-[110px]`}
                  placeholder="YYYYMMDD"
                  maxLength={8}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className={`${LABEL} w-[60px]`}>비고</span>
                <input
                  className={`${INPUT} flex-1`}
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                />
              </div>
            </section>

            {errorMsg ? (
              <p className="whitespace-pre-line border border-[#f0c0c9] bg-[#fdf1f3] p-2 text-[13px] font-bold text-[#c0264b]">
                {errorMsg}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 justify-center gap-2 border-t border-[#d7dbe0] px-3 py-2.5">
          <button type="button" className={`${BTN} min-w-[100px]`} disabled={!canIssue} onClick={onIssueClick}>
            {issuing ? "발행 중…" : "발행"}
          </button>
          <button type="button" className={`${BTN} min-w-[84px]`} onClick={onClose}>
            취소
          </button>
        </div>
      </div>
    </div>
  );
}
