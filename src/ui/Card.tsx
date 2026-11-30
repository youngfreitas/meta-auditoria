import type { CSSProperties, ReactNode } from 'react';
import { Badge } from './Badge';
import { Icon, type IconLike } from './Icon';
import { MiniBars } from './MiniBars';
import { cx } from './cx';

export interface CardProps {
  title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; glass?: boolean;
  tone?: 'dark' | 'accent';
  children?: ReactNode; className?: string; style?: CSSProperties;
}

/** Contêiner arredondado; `glass` para o card translúcido. */
export function Card({ title, subtitle, actions, glass, tone, children, className, style }: CardProps) {
  const hasHead = title || actions;
  return (
    <section className={cx('ma-card', glass && 'ma-card--glass', tone && `ma-card--${tone}`, className)} style={style}>
      {hasHead ? (
        <header className="ma-card__head">
          <div>
            {title ? <h3 className="ma-card__title">{title}</h3> : null}
            {subtitle ? <p className="ma-card__sub">{subtitle}</p> : null}
          </div>
          {actions ? <div className="ma-card__actions">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export interface StatCardProps {
  label: ReactNode; value: ReactNode; delta?: string; deltaLabel?: ReactNode;
  trend?: 'up' | 'down'; upIsGood?: boolean; icon?: IconLike; glass?: boolean; className?: string;
  /** `hero`: cartão escuro de destaque. */
  tone?: 'hero';
  /** Mini-barras dos períodos. */
  bars?: { values: Array<number | null>; selectedIndex?: number; max?: number };
  /** Torna o cartão inteiro clicável; `actionLabel` descreve o destino. */
  onClick?: () => void; actionLabel?: string;
}

/** Indicador: rótulo, valor, variação e ícone. */
export function StatCard({ label, value, delta, deltaLabel, trend, upIsGood = true, icon, glass, className, tone, bars, onClick, actionLabel }: StatCardProps) {
  const t = trend || (delta && delta.trim()[0] === '-' ? 'down' : 'up');
  const good = upIsGood === false ? t === 'down' : t === 'up';
  return (
    <section className={cx('ma-card ma-stat', glass && 'ma-card--glass', tone === 'hero' && 'ma-stat--hero', onClick && 'ma-stat--link', className)}>
      <div className="ma-stat__top">
        <span className="ma-stat__label">{label}</span>
        {icon ? <span className="ma-stat__icon"><Icon name={icon} size={20} /></span> : null}
      </div>
      <div className="ma-stat__row">
        <span className="ma-stat__value">{value}</span>
        {delta ? (
          <span className="ma-stat__delta">
            <Badge tone={good ? 'success' : 'danger'} icon={t === 'up' ? 'trending-up' : 'trending-down'}>{delta}</Badge>
            {deltaLabel ? <span className="ma-stat__period">{deltaLabel}</span> : null}
          </span>
        ) : null}
        {bars ? <div className="ma-stat__bars"><MiniBars {...bars} /></div> : null}
      </div>
      {onClick ? <button type="button" className="ma-stat__link" aria-label={actionLabel} onClick={onClick} /> : null}
    </section>
  );
}
