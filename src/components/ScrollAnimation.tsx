import React, { useEffect, useRef, useState } from 'react';

/**
 * Small stand-in for react-animate-on-scroll (2019), which is no longer maintained.
 * Keeps the same props Mendo used, so the original animate.css effects play the same way:
 * hidden until it scrolls into view, then `animated <animateIn>` after an optional delay.
 */
interface Props {
  animateIn: string;
  animateOut?: string;
  animateOnce?: boolean;
  delay?: number;
  className?: string;
  children?: React.ReactNode;
}

export default function ScrollAnimation({
  animateIn,
  animateOut,
  animateOnce = false,
  delay = 0,
  className = '',
  children,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'hidden' | 'in' | 'out'>('hidden');

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let timer: number | undefined;

    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.isIntersecting) {
        timer = window.setTimeout(() => setState('in'), delay);
        if (animateOnce) observer.disconnect();
      } else {
        setState((prev) => (prev === 'in' && animateOut ? 'out' : prev));
      }
    });

    observer.observe(node);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [delay, animateOnce, animateOut]);

  const animation = state === 'in' ? `animated ${animateIn}` : state === 'out' ? `animated ${animateOut}` : '';

  return (
    <div
      ref={ref}
      className={`${className} ${animation}`.trim()}
      style={state === 'hidden' ? { opacity: 0 } : undefined}
    >
      {children}
    </div>
  );
}
