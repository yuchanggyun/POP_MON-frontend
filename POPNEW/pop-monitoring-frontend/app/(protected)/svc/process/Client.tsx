"use client";
// app/(protected)/svc/process/Client.tsx
// 서비스처리 (PgmSeq 2000042, FrmSIASCustProc_evdm) 입력화면 — P1(마스터폼+메모탭5).
// 운영 컨트롤 실측(ERP-DB-MAIN/EVDMCommon · 2026-08-06 · READ-ONLY) 기반 재현.
// 조회(기존 처리 로드)·그리드 탭(P2~P4)·저장 다단 체인(P5)은 후속 태스크.

import ProcessMasterForm from "./_components/ProcessMasterForm";

export default function ProcessClient({ userSeq }: { userSeq: number }) {
  return (
    <div className="min-h-screen bg-[#f4f6fa] p-4">
      <div className="mx-auto max-w-[1400px] space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-[17px] font-extrabold text-[#26324a]">서비스처리</h1>
          <span className="text-[12px] text-[#7c8b9c]">
            입력 화면 (저장 다단 체인은 P5에서 배선)
          </span>
        </div>
        <ProcessMasterForm userSeq={userSeq} />
      </div>
    </div>
  );
}
