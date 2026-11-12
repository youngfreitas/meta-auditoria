import { useState, type ReactNode } from 'react';
import { cx } from './cx';

export interface SwitchProps {
  checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean) => void;
  label?: ReactNode; description?: ReactNode; disabled?: boolean; 'aria-label'?: string;
}

export function Switch({ checked, defaultChecked, onChange, label, description, disabled, ...rest }: SwitchProps) {
  const [inner, setInner] = useState(!!defaultChecked);
  const on = checked !== undefined ? checked : inner;
  const toggle = () => { if (disabled) return; setInner(!on); onChange?.(!on); };
  const sw = (
    <button type="button" role="switch" aria-checked={on} disabled={disabled}
      aria-label={label ? undefined : rest['aria-label']} className={cx('ma-switch', on && 'is-on')} onClick={toggle}>
      <span className="ma-switch__knob" />
    </button>
  );
  if (!label) return sw;
  return (
    <label className={cx('ma-switchrow', disabled && 'is-disabled')}>
      <span className="ma-switchrow__text">
        <span className="ma-switchrow__label">{label}</span>
        {description ? <span className="ma-switchrow__desc">{description}</span> : null}
      </span>
      {sw}
    </label>
  );
}
