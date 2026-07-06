import { COLORS, SPACING, RADIUS, SHADOW, PROC_COLORS, PROC_ACCENT_COLORS } from '../styles/design-tokens';

/**
 * ProcCard - 공정 카드 컴포넌트
 * @param {Object} props
 * @param {Object} props.parsed - 파싱된 카드 데이터 { model, workers, hours }
 * @param {number} props.colorIndex - 색상 인덱스
 * @param {string[]} props.workerNames - 작업자 이름 배열 (선택)
 * @param {number} props.minHeight - 최소 높이 (기본값: 178)
 */
export default function ProcCard({
  parsed,
  colorIndex = 0,
  workerNames = [],
  minHeight = 178
}) {
  const bgColor = PROC_COLORS[colorIndex % PROC_COLORS.length];
  const accentColor = PROC_ACCENT_COLORS[colorIndex % PROC_ACCENT_COLORS.length];

  if (!parsed) {
    return (
      <div
        style={{
          background: 'transparent',
          borderColor: 'transparent',
          boxShadow: 'none',
          minHeight: minHeight,
          border: '2px solid transparent',
          borderRadius: RADIUS.lg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        aria-hidden="true"
      />
    );
  }

  const cardStyle = {
    background: bgColor,
    border: `2px solid ${accentColor}`,
    borderRadius: RADIUS.lg,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md + 2,
    minHeight: minHeight,
    boxShadow: SHADOW.sm,
    transition: 'all 0.2s ease',
    cursor: 'pointer',
  };

  const bodyStyle = {
    width: '100%',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: SPACING.sm + 2,
  };

  const modelStyle = {
    fontWeight: 800,
    letterSpacing: '-0.3px',
    lineHeight: 1.2,
    fontSize: 'clamp(19px, 1.25vw, 24px)',
    color: COLORS.text.primary,
    whiteSpace: 'pre-line',
  };

  const hrStyle = {
    width: '75%',
    height: 2,
    background: `${accentColor}40`,
    borderRadius: 1,
  };

  const statsStyle = {
    display: 'flex',
    gap: SPACING.md + 2,
    flexWrap: 'wrap',
    justifyContent: 'center',
  };

  const statItemStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.xs + 1,
    fontWeight: 700,
    fontSize: 'clamp(15px, 1.05vw, 19px)',
    color: COLORS.text.primary,
  };

  const statIconStyle = {
    fontSize: 'clamp(17px, 1.15vw, 21px)',
    color: accentColor,
  };

  const statUnitStyle = {
    fontWeight: 600,
    fontSize: '0.85em',
    color: COLORS.text.secondary,
  };

  const workersContainerStyle = {
    display: 'flex',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
    justifyContent: 'center',
    marginTop: SPACING.xs + 2,
  };

  const workerNameStyle = {
    padding: `${SPACING.xs}px ${SPACING.sm + 2}px`,
    borderRadius: RADIUS.xl + 2,
    background: `${accentColor}15`,
    border: `1.5px solid ${accentColor}40`,
    fontSize: 'clamp(11px, 0.9vw, 12px)',
    fontWeight: 600,
    color: COLORS.text.primary,
    transition: 'transform 0.2s ease',
  };

  return (
    <div style={cardStyle} className="procCard" role="article" aria-label={`${parsed.model} 작업`}>
      <div style={bodyStyle}>
        <div style={modelStyle}>{parsed.model}</div>
        <div style={hrStyle} />
        <div style={statsStyle}>
          <div style={statItemStyle}>
            <span style={statIconStyle} aria-hidden="true">👷</span>
            <span style={{ fontWeight: 800 }}>{parsed.workers}</span>
            <span style={statUnitStyle}>명</span>
          </div>
          <div style={statItemStyle}>
            <span style={statIconStyle} aria-hidden="true">⏱</span>
            <span style={{ fontWeight: 800 }}>{parsed.hours}</span>
            <span style={statUnitStyle}>h</span>
          </div>
        </div>
        {workerNames.length > 0 && (
          <div style={workersContainerStyle}>
            {workerNames.map((name, idx) => (
              <span key={idx} style={workerNameStyle} className="workerName">
                {name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
