import { COLORS, SPACING, FONT_SIZE, RADIUS, SHADOW } from '../styles/design-tokens';

/**
 * StatBadge - Displays a statistic with icon and label
 * @param {Object} props
 * @param {string} props.icon - Icon character or emoji
 * @param {string} props.label - Label text
 * @param {string|number} props.value - Display value
 * @param {string} props.color - Custom accent color (optional)
 * @param {'success'|'info'|'warning'|'neutral'} props.variant - Color scheme variant
 */
export default function StatBadge({ icon, label, value, color, variant = 'neutral' }) {
  const colorSchemes = {
    success: {
      background: COLORS.success.bg,
      border: COLORS.success.border,
      iconColor: COLORS.success.main,
      textColor: COLORS.text.primary,
    },
    info: {
      background: COLORS.info.bg,
      border: COLORS.info.border,
      iconColor: COLORS.info.main,
      textColor: COLORS.text.primary,
    },
    warning: {
      background: COLORS.warning.bg,
      border: COLORS.warning.border,
      iconColor: COLORS.warning.main,
      textColor: COLORS.text.primary,
    },
    neutral: {
      background: COLORS.background.card,
      border: COLORS.primary.border,
      iconColor: COLORS.text.secondary,
      textColor: COLORS.text.primary,
    },
  };

  const scheme = colorSchemes[variant] || colorSchemes.neutral;
  const accentColor = color || scheme.iconColor;

  const containerStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.md,
    padding: `${SPACING.md}px ${SPACING.xl}px`,
    backgroundColor: COLORS.background.card,
    border: `2px solid ${accentColor}30`,
    borderRadius: RADIUS.lg,
    boxShadow: SHADOW.sm,
    flex: 1,
    minWidth: 220,
  };

  const iconStyle = {
    fontSize: 32,
    lineHeight: 1,
  };

  const textStyle = {
    fontSize: 28,
    fontWeight: 800,
    color: accentColor,
    letterSpacing: '-0.5px',
    lineHeight: 1,
  };

  const ariaLabel = `${label}: ${value}`;

  return (
    <div style={containerStyle} role="status" aria-label={ariaLabel}>
      {icon && <span style={iconStyle} aria-hidden="true">{icon}</span>}
      <div style={textStyle}>
        {label} {value}
      </div>
    </div>
  );
}
