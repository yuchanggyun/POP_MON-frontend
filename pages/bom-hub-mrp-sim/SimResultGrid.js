// MRP 시뮬 결과 그리드 — 조회 전용. SIM_COLS 순서 렌더.
import styles from './BomHubMrpSim.module.css';
import { fmtQty } from '../../lib/mrpCodes.mjs';

// SIM_COLS는 원래 ../../lib/mrpSim.mjs에서 import 예정이었으나(브리프 원안),
// mrpSim.mjs가 최상단에서 `import { execQuerySpRows } from './ksXml.mjs'`를 갖고 있어
// (ksXml.mjs → db.mjs → mssql/tedious → Node 내장 'tls') 클라이언트 번들에 서버전용 DB 체인이
// 딸려와 "Module not found: Can't resolve 'tls'"로 컴파일 실패함(실측, next dev 3101 로그).
// 이 저장소의 기존 관례(bomHub.mjs/bomHubCodes.mjs, mrp.mjs/mrpCodes.mjs처럼 순수상수와
// 서버전용 DB 코드를 별도 파일로 분리)를 mrpSim.mjs는 따르지 않아 발생한 문제 — Task 5(프론트,
// 신규 4파일 한정) 범위에서 lib/mrpSim.mjs를 수정할 수 없어 SIM_COLS를 여기 리터럴로 고정.
// ⚠ mrpSim.mjs의 SIM_COLS(14컬럼)와 반드시 동기화 유지. 후속: lib/mrpSimCodes.mjs로 분리 권고.
const SIM_COLS = [
  { key: 'ItemNo', label: '자재번호', kind: 'text' },
  { key: 'ItemName', label: '자재명', kind: 'text' },
  { key: 'Spec', label: '규격', kind: 'text' },
  { key: 'UnitName', label: '단위', kind: 'text' },
  { key: 'OrderQty', label: '총 소요수량', kind: 'num' },
  { key: 'OrderPlanQty', label: '순 소요수량', kind: 'num' },
  { key: 'StkQty', label: '현재고', kind: 'num' },
  { key: 'InQty', label: '입고예정', kind: 'num' },
  { key: 'OutQty', label: '출고예정', kind: 'num' },
  { key: 'AtpQty', label: '가용재고', kind: 'num' },
  { key: 'PoQty', label: '발주권고량', kind: 'num' },
  { key: 'OrderSerl', label: '순번', kind: 'text' },
  { key: 'ItemSeq', label: '자재코드', kind: 'text' },
  { key: 'UnitSeq', label: '단위코드', kind: 'text' },
];

export default function SimResultGrid({ rows, loading, error }) {
  if (error) return <div className={styles.error}>{error}</div>;
  if (loading) return <div className={styles.loading}><span className={styles.spinner} />시뮬레이션 계산 중… (자재 전개·재고 계산, 수 초)</div>;
  if (!rows) return <div className={styles.empty}>호기를 선택하고 [시뮬레이션 실행]을 누르세요</div>;
  if (rows.length === 0) return <div className={styles.empty}>집계할 구매 자재가 없습니다 (선택 호기가 MRP 대상인지 확인)</div>;
  return (
    <table className={styles.grid}>
      <thead><tr>{SIM_COLS.map((c) => <th key={c.key} className={c.kind === 'num' ? styles.num : ''}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={`${r.ItemNo}-${i}`}>
            {SIM_COLS.map((c) => <td key={c.key} className={c.kind === 'num' ? styles.num : ''}>{c.kind === 'num' ? fmtQty(r[c.key]) : r[c.key]}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
