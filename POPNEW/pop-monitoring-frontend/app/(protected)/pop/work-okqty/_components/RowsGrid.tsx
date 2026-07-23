// app/(protected)/pop/work-okqty/_components/RowsGrid.tsx
// 원화면 그리드(SSNew) 재현 — 브리프 C표 59컬럼(§6b 매칭분)만 표시.
// §6b에 캡션이 없는 6개(TemplatProcNo/WorkTimeGroup/IDX_NO/FactUnitOld/DeptSeqOld/
// WorkDateOld)와, SP가 채우지 않는 사용자 입력 셀 5개(OKQty/ProdQty/StdUnitProdQty/
// StdUnitOKQty/FromSTDQty)는 조회 스코프 밖이라 컬럼 목록에서 제외했다.
// 컬럼 수가 많아 컨테이너는 가로 스크롤(overflow-auto) 유지.
import type { Row } from "../_lib/api";

const COLUMNS: { key: keyof Row & string; caption: string; align: "left" | "right" }[] = [
  { key: "prodPlanNo", caption: "생산계획번호", align: "left" },
  { key: "workOrderNo", caption: "작업지시번호", align: "left" },
  { key: "workOrderSeq", caption: "작업지시번호 내부코드", align: "right" },
  { key: "workOrderSerl", caption: "작업지시번호 내부순번", align: "right" },
  { key: "workingDate", caption: "작업일자", align: "left" },
  { key: "modelName", caption: "기종", align: "left" },
  { key: "serialNo", caption: "호기", align: "left" },
  { key: "procTypeName", caption: "공정흐름유형", align: "left" },
  { key: "toTalWorkTime", caption: "월 작업시간", align: "right" },
  { key: "allToTalWorkTime", caption: "총 작업시간", align: "right" },
  { key: "monthlyOKQty", caption: "월 양품수량", align: "right" },
  { key: "allOKQty", caption: "총 양품수량", align: "right" },
  { key: "procHour", caption: "작업공수", align: "right" },
  { key: "workCenterSeq", caption: "WorkCenterSeq", align: "right" },
  { key: "goodItemSeq", caption: "GoodItemSeq", align: "right" },
  { key: "procRev", caption: "ProcRev", align: "left" },
  { key: "itemBomRevName", caption: "ItemBomRevName", align: "left" },
  { key: "procSeq", caption: "ProcSeq", align: "right" },
  { key: "pjtSeq", caption: "PJTSeq", align: "right" },
  { key: "wbsSeq", caption: "WBSSeq", align: "right" },
  { key: "assyItemSeq", caption: "AssyItemSeq", align: "right" },
  { key: "prodUnitSeq", caption: "ProdUnitSeq", align: "right" },
  { key: "orderQty", caption: "OrderQty", align: "right" },
  { key: "progressQty", caption: "ProgressQty", align: "right" },
  { key: "workStartTime", caption: "WorkStartTime", align: "left" },
  { key: "workEndTime", caption: "WorkEndTime", align: "left" },
  { key: "workHour", caption: "WorkHour", align: "right" },
  { key: "empSeq", caption: "EmpSeq", align: "right" },
  { key: "workerQty", caption: "WorkerQty", align: "right" },
  { key: "realLotNo", caption: "RealLotNo", align: "left" },
  { key: "workType", caption: "WorkType", align: "right" },
  { key: "remark", caption: "Remark", align: "left" },
  { key: "chainGoodsSeq", caption: "ChainGoodsSeq", align: "right" },
  { key: "isProcQC", caption: "IsProcQC", align: "right" },
  { key: "isLastProc", caption: "IsLastProc", align: "right" },
  { key: "isPjt", caption: "IsPjt", align: "right" },
  { key: "factUnit", caption: "FactUnit", align: "right" },
  { key: "deptSeq", caption: "DeptSeq", align: "right" },
  { key: "custSeq", caption: "CustSeq", align: "right" },
  { key: "workDate", caption: "실적 생성일", align: "left" },
  { key: "badQty", caption: "BadQty", align: "right" },
  { key: "stdUnitBadQty", caption: "StdUnitBadQty", align: "right" },
  { key: "serialNoFrom", caption: "SerialNoFrom", align: "left" },
  { key: "workCondition1", caption: "WorkCondition1", align: "left" },
  { key: "workCondition2", caption: "WorkCondition2", align: "left" },
  { key: "workCondition3", caption: "WorkCondition3", align: "left" },
  { key: "workCondition4", caption: "WorkCondition4", align: "right" },
  { key: "workCondition5", caption: "WorkCondition5", align: "right" },
  { key: "workCondition6", caption: "WorkCondition6", align: "right" },
  { key: "subEtcInSeq", caption: "SubEtcInSeq", align: "right" },
  { key: "fromSeq", caption: "FromSeq", align: "right" },
  { key: "fromSerl", caption: "FromSerl", align: "right" },
  { key: "fromQty", caption: "FromQty", align: "right" },
  { key: "fromTableSeq", caption: "FromTableSeq", align: "right" },
  { key: "toTableSeq", caption: "ToTableSeq", align: "right" },
  { key: "fromPgmSeq", caption: "FromPgmSeq", align: "right" },
  { key: "toPgmSeq", caption: "ToPgmSeq", align: "right" },
  { key: "prevFromTableSeq", caption: "PrevFromTableSeq", align: "right" },
  { key: "flag", caption: "Flag", align: "left" },
];

function cellText(row: Row, key: keyof Row & string): string {
  const v = row[key];
  return v === null || v === undefined ? "" : String(v);
}

export default function RowsGrid({ rows }: { rows: Row[] }) {
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-zinc-100">
          <tr>
            {COLUMNS.map((c) => (
              <th
                key={c.key}
                className="whitespace-nowrap border-b border-zinc-200 px-2 py-1.5 text-left font-semibold"
              >
                {c.caption}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            // Flag(A/B)는 브리프 스펙대로 텍스트 값만 표시 — 색상 구분 없음(스펙 범위 제외).
            <tr key={`${row.workOrderSeq}-${row.workOrderSerl}-${i}`} className="odd:bg-white even:bg-zinc-50">
              {COLUMNS.map((c) => (
                <td
                  key={c.key}
                  className={`whitespace-nowrap border-b border-zinc-100 px-2 py-1 ${
                    c.align === "right" ? "text-right tabular-nums" : ""
                  }`}
                >
                  {cellText(row, c.key)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
