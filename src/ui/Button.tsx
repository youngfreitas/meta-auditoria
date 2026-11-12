import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconLike } from './Icon';
import { cx } from './cx';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  icon?: IconLike;
  iconRight?: IconLike;
}

/** Botão em pílula. Um `primary` por vista. */
export function Button({ variant = 'primary', size = 'md', icon, iconRight, className, children, type = 'button', ...rest }: ButtonProps) {
  const s = size === 'sm' ? 16 : 18;
  return (
    <button type={type} {...rest} className={cx('ma-btn', `ma-btn--${variant}`, `ma-btn--${size}`, className)}>
      {icon ? <Icon name={icon} size={s} /> : null}
      {children != null ? <span>{children}</span> : null}
      {iconRight ? <Icon name={iconRight} size={s} /> : null}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconLike;
  /** Obrigatório: vira aria-label e dica. */
  label: string;
  variant?: 'ghost' | 'secondary' | 'primary';
  size?: 'sm' | 'md';
}

export function IconButton({ icon, label, variant = 'ghost', size = 'md', className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} {...rest} className={cx('ma-iconbtn', `ma-iconbtn--${variant}`, `ma-iconbtn--${size}`, className)}>
      <Icon name={icon} size={size === 'sm' ? 16 : 20} />
    </button>
  );
}
