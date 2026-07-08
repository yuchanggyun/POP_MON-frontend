"use client";
import { useState } from "react";
import { CategoryBody, CategoryRow, createCategory, deleteCategory, updateCategory } from "../_lib/api";

const TH = "border border-[#c9d6e4] bg-[#fff3d6] px-2 py-1 text-[12px] font-bold text-[#1b2430]";
const TD = "border border-[#c9d6e4] px-2 py-1 text-[12px]";
const IN = "w-full border border-[#9db6cf] bg-[#eef6fd] px-1 text-[12px] outline-none";
const EMPTY: CategoryBody = { categoryCode: "", stockPolicy: "", riskLevel: "", lifeCycle: "",
  exampleAT: "", exampleDR: "", exampleCP: "", remark: "", sortSeq: 0, isUse: "1" };

export function MasterTab({ categories, onChanged }: { categories: CategoryRow[]; onChanged: () => void }) {
  const [editSeq, setEditSeq] = useState<number | null>(null); // null=편집 없음, 0=신규
  const [draft, setDraft] = useState<CategoryBody>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const startEdit = (c?: CategoryRow) => {
    setMsg(null);
    if (c) { setEditSeq(c.categorySeq); setDraft({ ...c }); }
    else { setEditSeq(0); setDraft(EMPTY); }
  };
  const save = async () => {
    if (!draft.categoryCode.trim()) { setMsg("카테고리 코드는 필수입니다"); return; }
    setBusy(true);
    try {
      if (editSeq === 0) await createCategory(draft);
      else if (editSeq != null) await updateCategory(editSeq, draft);
      setEditSeq(null); onChanged();
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const remove = async (c: CategoryRow) => {
    if (!window.confirm(`카테고리 ${c.categoryCode} 삭제? (매핑 ${c.itemCount}건 존재 시 차단됩니다)`)) return;
    setBusy(true);
    try { await deleteCategory(c.categorySeq); onChanged(); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const bind = (k: keyof CategoryBody) => ({
    value: String(draft[k] ?? ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setDraft((d) => ({ ...d, [k]: k === "sortSeq" ? Number(e.target.value) || 0 : e.target.value })),
  });
  const cells: [keyof CategoryBody, string][] = [
    ["categoryCode", "Category"], ["stockPolicy", "Stock 기준"], ["riskLevel", "고장위험성"],
    ["lifeCycle", "수명주기"], ["exampleAT", "AT"], ["exampleDR", "DR"], ["exampleCP", "CP"], ["remark", "비고"],
  ];

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <button className="h-[26px] border border-[#9db6cf] bg-white px-3 text-[12px] font-bold"
          onClick={() => startEdit()} disabled={busy}>행 추가</button>
        {msg && <span className="text-[12px] text-red-600">{msg}</span>}
      </div>
      <table className="w-full border-collapse">
        <thead><tr>
          {cells.map(([, label]) => <th key={label} className={TH}>{label}</th>)}
          <th className={TH}>매핑수</th><th className={TH}>사용</th><th className={TH}>작업</th>
        </tr></thead>
        <tbody>
          {categories.map((c) => editSeq === c.categorySeq ? (
            <tr key={c.categorySeq}>
              {cells.map(([k]) => <td key={k} className={TD}><input className={IN} {...bind(k)} /></td>)}
              <td className={TD}>{c.itemCount}</td>
              <td className={TD}>
                <input type="checkbox" checked={draft.isUse !== "0"}
                  onChange={(e) => setDraft((d) => ({ ...d, isUse: e.target.checked ? "1" : "0" }))} />
              </td>
              <td className={TD}>
                <button className="mr-1 text-[12px] font-bold text-[#1e6ad4]" onClick={save} disabled={busy}>저장</button>
                <button className="text-[12px]" onClick={() => setEditSeq(null)}>취소</button>
              </td>
            </tr>
          ) : (
            <tr key={c.categorySeq} className={c.isUse === "0" ? "text-[#9aa4b0]" : ""}>
              {cells.map(([k]) => <td key={k} className={TD}>{String(c[k as keyof CategoryRow] ?? "")}</td>)}
              <td className={`${TD} text-right`}>{c.itemCount.toLocaleString()}</td>
              <td className={`${TD} text-center`}>{c.isUse === "0" ? "미사용" : "사용"}</td>
              <td className={TD}>
                <button className="mr-1 text-[12px] text-[#1e6ad4]" onClick={() => startEdit(c)} disabled={busy}>수정</button>
                <button className="text-[12px] text-red-600" onClick={() => remove(c)} disabled={busy}>삭제</button>
              </td>
            </tr>
          ))}
          {editSeq === 0 && (
            <tr>
              {cells.map(([k]) => <td key={k} className={TD}><input className={IN} {...bind(k)} /></td>)}
              <td className={TD}>-</td><td className={TD}>사용</td>
              <td className={TD}>
                <button className="mr-1 text-[12px] font-bold text-[#1e6ad4]" onClick={save} disabled={busy}>저장</button>
                <button className="text-[12px]" onClick={() => setEditSeq(null)}>취소</button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
