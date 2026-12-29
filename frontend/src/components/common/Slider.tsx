import type React from 'react';

interface SliderProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  color?: string;
}

export function Slider({ label, value, min, max, onChange, color, className = '', ...rest }: SliderProps) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`slider ${className}`}
      style={{ '--fill': `${fill}%`, ...(color ? { '--slider-color': color } : {}) } as React.CSSProperties}
      {...rest}
    />
  );
}
