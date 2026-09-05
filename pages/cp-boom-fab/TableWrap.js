// TableWrap — 표 전용 스크롤 래퍼. 가로 넘침을 실측(scrollWidth > clientWidth)해 "가로 스크롤 →" 라벨을
// 띄운다(디자인 리뷰 round2 I-3new: 배경 그라디언트 힌트는 th·짝수행 불투명 배경에 가려 작동하지 않았다).
// 세로 스크롤도 이 래퍼가 받으므로 .grid th 의 position:sticky 기준 조상이 된다(I-2new).
// round3 I-2: 라벨은 셀 위가 아니라 전용 띠에 — round4 M-4: 띠는 항상 확보(점프·진동 방지, CSS .tableWrapOuter).
// round4 M-3: region 이름은 호출측이 준다(같은 컴포넌트 3개가 전부 '표'였다). 탭 정지는 실제로 넘칠 때만.
import { useEffect, useRef, useState } from 'react';
import styles from './CpBoomFab.module.css';

export default function TableWrap({ children, label = '표' }) {
  const ref = useRef(null);
  const [overflowX, setOverflowX] = useState(false);
  const [overflowY, setOverflowY] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // round5 I-2: 세로만 넘치는 표(63행 ③)에도 키보드 경로가 있어야 한다 — 두 축을 잰다.
    const measure = () => {
      setOverflowX(el.scrollWidth > el.clientWidth + 1);
      setOverflowY(el.scrollHeight > el.clientHeight + 1);
    };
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
    <div className={styles.tableWrapOuter}>
      {overflowX && <span className={styles.scrollHint} aria-hidden="true">가로 스크롤 →</span>}
      <div ref={ref} className={`${styles.tableWrap} ${overflowY ? styles.tableWrapScrollY : ''}`} role="region" tabIndex={overflowX || overflowY ? 0 : -1}
        aria-label={overflowX && overflowY ? `${label} (가로·세로 스크롤 가능)` : (overflowX ? `${label} (가로 스크롤 가능)` : (overflowY ? `${label} (세로 스크롤 가능)` : label))}>
        {children}
      </div>
    </div>
  );
}
