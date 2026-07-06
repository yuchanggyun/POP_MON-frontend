import { COLORS, SPACING, FONT_SIZE, RADIUS, SHADOW, PROC_COLORS, PROC_ACCENT_COLORS } from '../styles/design-tokens';

/**
 * HeaderCell - 공정 헤더 셀 컴포넌트
 * @param {Object} props
 * @param {string} props.title - 공정 제목
 * @param {string} props.icon - 공정 아이콘 (이모지)
 * @param {number} props.index - 색상 인덱스
 * @param {number} props.height - 셀 높이 (기본값: 82)
 */
export default function HeaderCell({
  title,
  icon,
  index = 0,
  height = 82
}) {
  const bgColor = PROC_COLORS[index % PROC_COLORS.length];
  const accentColor = PROC_ACCENT_COLORS[index % PROC_ACCENT_COLORS.length];

  const cellStyle = {
    height: height,
    background: bgColor,
    border: `2px solid ${accentColor}`,
    borderRadius: RADIUS.lg,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    fontWeight: 800,
    fontSize: 'clamp(15px, 1.1vw, 22px)',
    boxShadow: SHADOW.md,
    transition: 'all 0.2s ease',
    cursor: 'default',
  };

  const iconStyle = {
    fontSize: 'clamp(19px, 1.3vw, 26px)',
    color: accentColor,
  };

  const titleStyle = {
    color: COLORS.text.primary,
  };

  return (
    <div
      style={cellStyle}
      role="columnheader"
      aria-label={`${title} 공정`}
      className="headerCell"
    >
      {icon && <span style={iconStyle} aria-hidden="true">{icon}</span>}
      <span style={titleStyle}>{title}</span>
    </div>
  );
}
