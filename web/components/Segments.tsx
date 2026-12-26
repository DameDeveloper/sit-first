'use client';

import { motion, MotionConfig } from 'framer-motion';
import { Check, type LucideIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';

interface SegmentsProps {
  label: string;
  className: string;
  /** 아이콘이 없으면 고른 것에 체크를 붙인다. 고른 것을 색만으로 알리지 않는다. */
  options: { key: string; name: string; icon?: LucideIcon }[];
  value: string;
  onChange: (key: string) => void;
  children?: ReactNode;
}

/** 여럿 가운데 하나를 고르는 띠. 고른 자리가 옮겨 간다. */
export function Segments({ label, className, options, value, onChange, children }: SegmentsProps) {
  const id = useId();
  return (
    <MotionConfig reducedMotion="user">
      <div className={`segments ${className}`} role="group" aria-label={label}>
        {children}
        {options.map(({ key, name, icon }) => {
          const on = key === value;
          const Icon = icon ?? (on ? Check : null);
          return (
            <button key={key} type="button" aria-pressed={on} onClick={() => onChange(key)}>
              {on && (
                <motion.i
                  layoutId={id}
                  layoutDependency={value}
                  style={{ borderRadius: 5 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                />
              )}
              {Icon && <Icon size={16} aria-hidden="true" />}
              {name}
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}
