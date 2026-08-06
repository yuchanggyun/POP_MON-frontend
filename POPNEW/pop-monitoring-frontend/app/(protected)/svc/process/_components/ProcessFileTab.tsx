"use client";
// app/(protected)/svc/process/_components/ProcessFileTab.tsx
// 서비스처리(2000042) "파일업로드"(FU1, ch2000003) / "접수_파일"(ch2000001) 탭 — P4.
// **업로드 UI 자리만**(백엔드 미배선) — 접수 R4 ReceptionAttachTab 과 동일 정책:
// 공용 파일첨부 채널(ch2000001/2000003)의 업로드 SP/스토리지 계약이 운영 실측으로 확정되기
// 전에는 실제 업로드를 배선하지 않는다(추측 배선 금지). 저장키(ProcSeq)도 P5 채번 이후 존재.
import { useState } from "react";

interface PickedFile {
  name: string;
  size: number;
}

export default function ProcessFileTab({
  title,
  channel,
}: {
  title: string;
  channel: string; // 원화면 첨부 채널(ch2000003=처리 파일업로드 / ch2000001=접수 공용첨부)
}) {
  const [files, setFiles] = useState<PickedFile[]>([]);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).map((f) => ({
      name: f.name,
      size: f.size,
    }));
    setFiles(picked);
    e.target.value = "";
  };

  const removeAt = (idx: number) => setFiles((fs) => fs.filter((_, i) => i !== idx));

  return (
    <div>
      <p className="mb-2 rounded-[3px] border border-[#e0d3a8] bg-[#fdf8e8] px-2.5 py-1.5 text-[11px] text-[#8a6d1f]">
        {title} — 업로드 백엔드 미배선({channel} 공용첨부 계약 운영 실측 확정 후 연결).
        현재 파일 선택 UI만, 실제 업로드/저장 안 됨.
      </p>
      <div className="flex items-center gap-2">
        <label className="inline-flex h-[30px] cursor-pointer items-center rounded-[3px] border border-[#c3cedb] bg-[#eef3f8] px-3 text-[12px] font-bold text-[#1e5fb4] hover:bg-[#e2ebf4]">
          파일 선택
          <input type="file" multiple className="hidden" onChange={onPick} />
        </label>
        <span className="text-[11px] text-[#9aa6b2]">{files.length}개 선택됨</span>
      </div>
      {files.length > 0 && (
        <ul className="mt-3 divide-y divide-[#eef2f6] rounded-[3px] border border-[#e1e7ee]">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center justify-between px-2.5 py-1.5">
              <span className="truncate text-[12px] text-[#1c2b3a]" title={f.name}>
                {f.name}
              </span>
              <span className="flex items-center gap-2">
                <span className="text-[11px] tabular-nums text-[#9aa6b2]">
                  {(f.size / 1024).toFixed(1)} KB
                </span>
                <button
                  type="button"
                  onClick={() => removeAt(i)}
                  aria-label="파일 제거"
                  title="파일 제거"
                  className="rounded-[3px] border border-[#e6b3b3] px-1.5 py-0.5 text-[11px] text-[#b4453e] hover:bg-[#fbeeee]"
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
