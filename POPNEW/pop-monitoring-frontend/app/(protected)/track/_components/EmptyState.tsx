// app/(protected)/track/_components/EmptyState.tsx
"use client";

export default function EmptyState() {
  return (
    <div className="h-full flex items-center justify-center">
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm text-center">
        <div className="text-xl font-extrabold text-slate-900">호기를 선택하세요</div>
        <div className="mt-2 text-sm text-slate-600">
          좌측 목록에서 항목을 클릭하면 공정 진행 현황이 표시됩니다.
        </div>
      </div>
    </div>
  );
}
