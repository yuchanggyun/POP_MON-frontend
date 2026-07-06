// app/(protected)/track/_components/ProcessCard.tsx
"use client";

import type { ProcessNode } from "./types";

function statusStyle(status: ProcessNode["status"]) {
  switch (status) {
    case "DONE":
      return {
        wrap: "border-emerald-300 bg-emerald-100",
        title: "text-[#244a4a]",
        meta: "text-emerald-700",
        badge: "bg-emerald-600 text-white",
        badgeText: "완료",
      };
    case "IN_PROGRESS":
      return {
        wrap: "border-amber-300 bg-amber-100",
        title: "text-[#244a4a]",
        meta: "text-amber-700",
        badge: "bg-amber-600 text-white",
        badgeText: "진행",
      };
    default:
      return {
        wrap: "border-slate-200 bg-white",
        title: "text-slate-800",
        meta: "text-slate-500",
        badge: "bg-slate-200 text-slate-700",
        badgeText: "미진행",
      };
  }
}

export default function ProcessCard({ node }: { node: ProcessNode }) {
  const s = statusStyle(node.status);

  return (
    <div className={["rounded-xl border shadow-sm px-3 py-4 text-center", s.wrap].join(" ")}>
      <div className="flex items-center justify-center gap-2">
        <div className={["rounded-md px-2 py-1 text-xs font-extrabold", s.badge].join(" ")}>
          {s.badgeText}
        </div>
      </div>

      <div className={["mt-2 text-base font-extrabold", s.title].join(" ")}>
        {node.name}
      </div>

      <div className={["mt-2 text-xs font-bold", s.meta].join(" ")}>
        {node.status === "DONE" || node.status === "IN_PROGRESS" ? (
          <>
            {node.durationText ? `${node.durationText}` : "-"}
            {node.finishedAtText ? (
              <>
                {" "}
                <span className="text-slate-600">({node.finishedAtText})</span>
              </>
            ) : null}
          </>
        ) : (
          "미진행"
        )}
      </div>
    </div>
  );
}
