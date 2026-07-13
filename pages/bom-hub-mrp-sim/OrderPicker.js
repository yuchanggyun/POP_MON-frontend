// 호기 다중선택 그리드 — 체크박스. 전체선택/해제. rows=queryOrderInfo 출력, checked=Set(OrderInfoSeq)
import styles from './BomHubMrpSim.module.css';

export default function OrderPicker({ rows, checked, onChecked, loading, error }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />호기 목록 조회 중…</div>;
  if (!rows) return <div className={styles.empty}>사업부문/사양구조를 선택하세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>해당 사양구조에 호기가 없습니다</div>;

  const allOn = rows.length > 0 && rows.every((r) => checked.has(r.OrderInfoSeq));
  const toggleAll = () => onChecked(allOn ? new Set() : new Set(rows.map((r) => r.OrderInfoSeq)));
  const toggle = (seq) => { const n = new Set(checked); if (n.has(seq)) n.delete(seq); else n.add(seq); onChecked(n); };

  return (
    <table className={styles.grid}>
      <thead><tr>
        <th><input type="checkbox" checked={allOn} onChange={toggleAll} /></th>
        <th>제작호기</th><th>제품명</th><th>수주정보</th><th className={styles.num}>생산계획수량</th><th>거래처</th><th>출하일</th>
      </tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.OrderInfoSeq} className={checked.has(r.OrderInfoSeq) ? styles.rowSel : ''}
            onClick={() => toggle(r.OrderInfoSeq)} style={{ cursor: 'pointer' }}>
            <td style={{ textAlign: 'center' }}>
              <input type="checkbox" checked={checked.has(r.OrderInfoSeq)}
                onClick={(e) => e.stopPropagation()} onChange={() => toggle(r.OrderInfoSeq)} />
            </td>
            <td>{r.SerialNo}</td><td>{r.ModelName}</td><td>{r.OrderInfo ?? r.SalesArea}</td>
            <td className={styles.num}>{r.Qty}</td><td>{r.CustName}</td><td>{r.DvDate}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
