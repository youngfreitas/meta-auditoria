import type { ReactNode } from 'react';

/** Balão escuro de valor. */
export function ValuePill({ value, caption }: { value: ReactNode; caption?: ReactNode }) {
  return (
    <span className="ma-pill-value">
      <b>{value}</b>
      {caption ? <small>{caption}</small> : null}
    </span>
  );
}
