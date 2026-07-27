// 사업부 셀렉터(DivisionBar) + 좌측 패널(사업부문/차종/생산계획/관리그룹). 조회 전용.
// 원본 bom-hub/FilterPanel.js 복사·확장 — 관리그룹(SpecSerl) 리스트 섹션 추가(Phase 3 STEP 0 확정 드릴).
// 버튼 disabled는 DIVISION_SP[key].pending(=cfg 없음|sp 없음|pending true)에서 파생 — 클램프·일반 모두 _WEB 배포 완료로 자동 활성화됨.
// ⚠ CP 주 SP(EVDM_SPDGroupStructure_CP_PBOMQuery)는 PO필터(구매대상/구매중단제외/누적조회/구매진행상황)를
// 입력으로 받지 않는다(discovery doc·bomHubQueryCodes.mjs 실측) — 원본 bom-hub의 FilterBar는 이식하지 않는다.
import styles from './BomHubQuery.module.css';
import { DIVISIONS, DIVISION_SP } from '../../lib/bomHubQueryCodes.mjs';

export function DivisionBar({ division, onDivision }) {
  return (
    <div className={styles.divisionBar}>
      {DIVISIONS.map((d) => {
        const cfg = DIVISION_SP[d.key];
        const pending = !cfg || !cfg.sp || cfg.pending;
        return (
          <button
            key={d.key}
            type="button"
            className={`${styles.divisionBtn} ${division === d.key ? styles.divisionBtnActive : ''}`}
            disabled={pending}
            title={pending ? '준비중(_WEB 배포 대기)' : d.label}
            onClick={() => !pending && onDivision(d.key)}
          >
            {d.label}{pending ? ' (준비중)' : ''}
          </button>
        );
      })}
    </div>
  );
}

export function LeftPane({
  specs, bizUnit, onBizUnit, selectedSpec, onSpec,
  orders, selectedOrder, onOrder, inOutCheckYN, onInOutCheckYN,
  groups, selectedGroup, onGroup,
}) {
  const bizUnits = [...new Map(specs.map((s) => [s.BizUnit, s.BizUnitName])).entries()];
  const specRows = specs.filter((s) => s.BizUnit === bizUnit);
  return (
    <div className={styles.leftPane}>
      <label>사업부문{' '}
        <select value={bizUnit} onChange={(e) => onBizUnit(Number(e.target.value))}>
          {bizUnits.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        </select>
      </label>
      <label><input type="checkbox" checked={inOutCheckYN} onChange={(e) => onInOutCheckYN(e.target.checked)} /> 출하완료제외</label>
      <div className={styles.specList}>
        <table className={styles.grid}><thead><tr><th>#</th><th>사양구조명</th></tr></thead>
          <tbody>
            {specRows.map((s, i) => (
              <tr key={s.SpecSeq} className={s.SpecSeq === selectedSpec ? styles.rowSelected : ''}
                  onClick={() => onSpec(s.SpecSeq)} style={{ cursor: 'pointer' }}>
                <td className={styles.num}>{i + 1}</td><td>{s.SpecName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.orderList}>
        <table className={styles.grid}><thead><tr><th>생산계획번호</th><th>제품명</th><th>제작번호</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.OrderInfoSeq} className={o.OrderInfoSeq === selectedOrder?.OrderInfoSeq ? styles.rowSelected : ''}
                  onClick={() => onOrder(o)} style={{ cursor: 'pointer' }}>
                <td>{o.ProdPlanNo}</td><td>{o.ModelName}</td><td>{o.SerialNo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* 관리그룹(SpecSerl) — Evdm_TPDSpecD 카탈로그, 사양당 정적 목록(주문과 무관, Phase 3 STEP 0 실측) */}
      <div className={styles.groupList}>
        <table className={styles.grid}><thead><tr><th>#</th><th>관리그룹</th></tr></thead>
          <tbody>
            {groups.map((g, i) => (
              <tr key={g.SpecSerl} className={g.SpecSerl === selectedGroup?.SpecSerl ? styles.rowSelected : ''}
                  onClick={() => onGroup(g)} style={{ cursor: 'pointer' }}>
                <td className={styles.num}>{i + 1}</td><td>{g.GroupName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
