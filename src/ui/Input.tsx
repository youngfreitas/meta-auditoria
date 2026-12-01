import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { IconButton } from './Button';
import { Icon, type IconLike } from './Icon';
import { cx } from './cx';

interface FieldExtras { label?: ReactNode; hint?: ReactNode; error?: ReactNode }

function Field({ id, label, hint, error, className, children }: FieldExtras & { id: string; className?: string; children: ReactNode }) {
  return (
    <div className={cx('ma-field', !!error && "is-error", className)}>
      {label ? <label className="ma-field__label" htmlFor={id}>{label}</label> : null}
      {children}
      {error || hint ? (
        <span className="ma-field__hint">
          {error ? <Icon name="triangle-alert" size={14} strokeWidth={2} /> : null}
          {error || hint}
        </span>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement>, FieldExtras { icon?: IconLike; fieldClassName?: string; inputRef?: Ref<HTMLInputElement> }

/** Campo de texto com rótulo, ícone, dica e erro. */
export function Input({ label, hint, error, icon, className, fieldClassName, id, inputRef, type, ...rest }: InputProps) {
  const auto = useId();
  const [visivel, setVisivel] = useState(false);
  const senha = type === 'password';
  const fid = id || auto;
  return (
    <Field id={fid} label={label} hint={hint} error={error} className={fieldClassName}>
      <div className={cx('ma-input', className)}>
        {icon ? <Icon name={icon} size={18} /> : null}
        <input ref={inputRef} id={fid} aria-invalid={!!error} {...rest} type={senha && visivel ? 'text' : type} />
        {senha ? (
          <IconButton size="sm" className="ma-input__olho" icon={visivel ? EyeOff : Eye} label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
            aria-controls={fid} disabled={rest.disabled} onClick={() => setVisivel((v) => !v)} />
        ) : null}
      </div>
    </Field>
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement>, FieldExtras { fieldClassName?: string }

export function Select({ label, hint, error, className, fieldClassName, id, children, ...rest }: SelectProps) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field id={fid} label={label} hint={hint} error={error} className={fieldClassName}>
      <div className={cx('ma-input ma-select', className)}>
        <select id={fid} aria-invalid={!!error} {...rest}>{children}</select>
        <Icon name="chevron-down" size={16} />
      </div>
    </Field>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldExtras { fieldClassName?: string }

export function Textarea({ label, hint, error, className, fieldClassName, id, ...rest }: TextareaProps) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field id={fid} label={label} hint={hint} error={error} className={fieldClassName}>
      <div className={cx('ma-input ma-textarea', className)}>
        <textarea id={fid} aria-invalid={!!error} {...rest} />
      </div>
    </Field>
  );
}
