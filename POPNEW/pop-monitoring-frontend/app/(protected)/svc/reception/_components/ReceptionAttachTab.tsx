"use client";
// app/(protected)/svc/reception/_components/ReceptionAttachTab.tsx
// 서비스접수(2000040) 하단 "첨부파일관리" 탭 — R4. **업로드 UI 자리만**(백엔드 미배선).
//
// ⚠ 업로드 백엔드 계약 미확정 — UI 만 구현하고 배선하지 않는다(concern).
//   원화면 첨부는 ch2000001(공용 파일첨부) 채널을 쓴다(설계 §1.2 탭2). 웹 백엔드에 파일
//   업로드/조회 엔드포인트가 없고(실측: svc 모듈 파일 업로드 라우트 0건), 저장키(RecvSeq)도
//   R5 저장 이후에 채번된다. 업로드 SP/스토리지 계약을 운영 실측으로 확정하기 전에는
//   실제 업로드를 배선하지 않는다(추측 배선 금지).
import { useState } from "react";

interface PickedFile {
  name: string;
  size: number;
}

export default function ReceptionAttachTab() {
  // 선택 파일 목록(로컬 상태만) — 실제 업로드는 미배선.
  const [files, setFiles] = useState<PickedFile[]>([]);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).map((f) => ({
      name: f.name,
      size: f.size,
    }));
    setFiles(picked);
    // 실제 업로드는 하지 않는다(백엔드 계약 미확정). input 값만 초기화.
    e.target.value = "";
  };

  const removeAt = (idx: number) => setFiles((fs) => fs.filter((_, i) => i !== idx));

  return (
    <div>
      <p className="mb-2 rounded-[3px] border border-[#e0d3a8] bg-[#fdf8e8] px-2.5 py-1.5 text-[11px] text-[#8a6d1f]">
        업로드 백엔드 미배선 — ch2000001 파일첨부 업로드/스토리지 계약을 운영 실측 확정 후
        연결합니다(현재 파일 선택 UI만, 실제 업로드/저장 안 됨).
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
