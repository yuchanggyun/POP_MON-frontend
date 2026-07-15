// matrix cells + 세션 통계(계획별) + 완료집합 → 작업목록 행(최소필드, 금액 제외). 순수 함수.
const PROC_NAME = { 256: '가공', 257: '열처리', 258: '연삭' };

export function statsToMap(statRows) {
  const m = {};
  for (const s of statRows || []) m[`${s.WanNo}|${s.ProcSeq}|${s.ProdPlanNo}`] = s;
  return m;
}

export function flattenWorklist(cells, statsByKey, scope, completedSet, woByKey) {
  const rows = [];
  const scoped = scope && scope.scoped;
  for (const c of cells || []) {
    for (const bp of c.byPlan || []) {
      if (scoped && Number(bp.custSeq) !== Number(scope.custSeq)) continue;
      const st = statsByKey ? statsByKey[`${c.wanNo}|${c.proc}|${bp.prodPlanNo}`] : null;
      const ppKey = `${bp.prodPlanNo}|${c.proc}`;
      const locked = completedSet ? completedSet.has(ppKey) : false;
      const workOrderNo = woByKey ? (woByKey[ppKey] || '') : '';
      rows.push({
        model: c.model, wanNo: c.wanNo, part: c.part, proc: c.proc,
        procName: PROC_NAME[c.proc] || String(c.proc),
        prodPlanNo: bp.prodPlanNo, itemNo: bp.itemNo, vendorName: bp.vendorName,
        pendingQty: Number(bp.pendingQty || 0),
        custSeq: bp.custSeq == null ? null : Number(bp.custSeq),
        activeCount: st ? Number(st.ActiveCount) : 0, activeQty: st ? Number(st.ActiveQty) : 0,
        pausedCount: st ? Number(st.PausedCount) : 0, pausedQty: st ? Number(st.PausedQty) : 0,
        doneCount: st ? Number(st.DoneCount) : 0, doneQty: st ? Number(st.DoneQty) : 0,
        workOrderNo,
        locked,
      });
    }
  }
  return rows;
}

// start 시 (wanNo,proc,prodPlanNo)의 워크센터 거래처 custSeq를 matrix 원천에서 도출(서버 권위).
export function deriveCustSeq(cells, { wanNo, proc, prodPlanNo }) {
  for (const c of cells || []) {
    if (String(c.wanNo) !== String(wanNo) || Number(c.proc) !== Number(proc)) continue;
    for (const bp of c.byPlan || []) {
      if (String(bp.prodPlanNo) === String(prodPlanNo)) return bp.custSeq == null ? null : Number(bp.custSeq);
    }
  }
  return null;
}
