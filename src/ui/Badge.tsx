import type { ReactNode } from 'react';
import { Icon, type IconLike, type IconName } from './Icon';
import { cx } from './cx';

const TONE_ICON: Partial<Record<string, IconName>> = { success: 'circle-check', warning: 'triangle-alert', danger: 'triangle-alert' };

export interface BadgeProps {
  tone?: 'neutral' | 'brand' | 'success' | 'warning' | 'danger';
  icon?: IconLike | false;
  children?: ReactNode;
  className?: string;
}

/** Etiqueta de status. Tons de status já trazem ícone (nunca só cor). */
export function Badge({ tone = 'neutral', icon, children, className }: BadgeProps) {
  const ic = icon === false ? null : icon || TONE_ICON[tone];
  return (
    <span className={cx('ma-badge', `ma-badge--${tone}`, className)}>
      {ic ? <Icon name={ic} size={14} strokeWidth={2} /> : null}
      {children}
    </span>
  );
}
