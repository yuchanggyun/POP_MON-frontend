// TableWrap — 표 전용 스크롤 래퍼. 가로 넘침을 실측(scrollWidth > clientWidth)해 "가로 스크롤 →" 라벨을
// 띄운다(디자인 리뷰 round2 I-3new: 배경 그라디언트 힌트는 th·짝수행 불투명 배경에 가려 작동하지 않았다).
// 세로 스크롤도 이 래퍼가 받으므로 .grid th 의 position:sticky 기준 조상이 된다(I-2new).
// round3 I-2: 라벨은 셀 위가 아니라 전용 띠(.tableWrapOuterHint)에 — 넘칠 때만 띠를 붙인다.
// round3 M-3/M-4: 스크롤 영역에 키보드 포커스·region 라벨, 관측기는 마운트 1회.
import { useEffect, useRef, useState } from 'react';
import styles from './CpBoomFab.module.css';

export default function TableWrap({ children }) {
  const ref = useRef(null);
  const [overflowX, setOverflowX] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setOverflowX(el.scrollWidth > el.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    // el 과 안의 table 을 관측 — 표 내용 교체(행·열 변화)는 table 크기 변화로 잡힌다.
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const table = el.querySelector('table');
    if (table) ro.observe(table);
    return () => ro.disconnect();
  }, []);

  return (
    <div className={`${styles.tableWrapOuter} ${overflowX ? styles.tableWrapOuterHint : ''}`}>
      {overflowX && <span className={styles.scrollHint} aria-hidden="true">가로 스크롤 →</span>}
      <div ref={ref} className={styles.tableWrap} tabIndex={0} role="region"
        aria-label={overflowX ? '표 (가로 스크롤 가능)' : '표'}>
        {children}
      </div>
    </div>
  );
}
