import { COLORS, SPACING, RADIUS, FONT_SIZE } from '../styles/design-tokens';

/**
 * WorkerBadge - 작업자 이름 배지 컴포넌트
 * @param {Object} props
 * @param {string} props.name - 작업자 이름
 * @param {number} props.hours - 투입 시간 (선택)
 * @param {string} props.accentColor - 강조 색상 (선택)
 */
export default function WorkerBadge({ name, hours, accentColor }) {
  const accent = accentColor || COLORS.info.main;

  const badgeStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    padding: `${SPACING.xs + 2}px ${SPACING.md}px`,
    background: hours ? '#F8FAFB' : `${accent}15`,
    border: `1.5px solid ${hours ? '#D5DDE5' : `${accent}40`}`,
    borderRadius: RADIUS.md,
    fontSize: hours ? FONT_SIZE.sm - 1 : FONT_SIZE.xs - 1,
    fontWeight: 600,
    transition: 'transform 0.2s ease',
  };

  const nameStyle = {
    color: COLORS.text.primary,
  };

  const dividerStyle = {
    color: COLORS.text.muted,
    fontSize: FONT_SIZE.xs,
    fontWeight: 500,
  };

  const hoursStyle = {
    color: '#5B8C9F',
    fontWeight: 700,
    fontFamily: 'monospace',
  };

  return (
    <span style={badgeStyle} className="workerBadge">
      <span style={nameStyle}>{name}</span>
      {hours !== undefined && (
        <>
          <span style={dividerStyle}>|</span>
          <span style={hoursStyle}>{hours.toFixed(1)}h</span>
        </>
      )}
    </span>
  );
}
