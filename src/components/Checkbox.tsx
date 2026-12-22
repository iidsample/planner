import { IconCheck } from './Icons';

interface Props {
  checked: boolean;
  color: string;
  onChange: () => void;
  size?: number;
  label?: string;
}

export function Checkbox({ checked, color, onChange, size = 22, label }: Props) {
  return (
    <button
      type="button"
      className={`check ${checked ? 'is-checked' : ''}`}
      style={{ width: size, height: size, borderColor: color, background: checked ? color : undefined }}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      aria-pressed={checked}
      aria-label={label ?? (checked ? 'Mark as not done' : 'Mark as done')}
    >
      {checked && <IconCheck size={size * 0.62} strokeWidth={3} />}
    </button>
  );
}
