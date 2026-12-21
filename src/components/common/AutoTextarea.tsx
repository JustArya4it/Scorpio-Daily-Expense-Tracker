import React, { useEffect, useRef } from 'react';

interface AutoTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
}

/**
 * Auto-expanding multiline textarea that grows with content up to max-h-32 (128px)
 * and scrolls internally beyond that.
 */
export const AutoTextarea: React.FC<AutoTextareaProps> = ({ value, className = '', onChange, ...props }) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={onChange}
      className={`resize-none overflow-y-auto max-h-32 ${className}`}
      {...props}
    />
  );
};
