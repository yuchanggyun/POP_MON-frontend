"use client";
// app/(protected)/svc/reception/_components/NewPartsReplaceTab.tsx
// 서비스접수(2000040) 하단 "신품교체" 탭 — R2. 메모 4종(연구소/QC/지점/결재사유).
//
// ReceptionMemoTabs 를 그대로 재사용(탭 라벨/필드만 파라미터화). 값은 상위 폼 상태로 controlled.
// 컬럼(DataBlock1): ResearchComment / QCComment / BranchComment / ConfComment.
import ReceptionMemoTabs, { type MemoTab } from "./ReceptionMemoTabs";

const NEW_PARTS_TABS: MemoTab[] = [
  { key: "researchComment", label: "연구소" },
  { key: "qcComment", label: "QC" },
  { key: "branchComment", label: "지점" },
  { key: "confComment", label: "결재사유" },
];

interface Props {
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
}

export default function NewPartsReplaceTab({ values, onChange }: Props) {
  return (
    <ReceptionMemoTabs
      tabs={NEW_PARTS_TABS}
      values={values}
      onChange={onChange}
      ariaLabel="신품교체 메모"
    />
  );
}
