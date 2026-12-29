import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { useEffect } from 'react';
import { formatInr } from '../utils/money';

type CountProps = { value: number; currency?: boolean };

// Whole-rupee totals should stay whole throughout the animation.
export function countFrame(value: number, progress: number, currency: boolean) {
  const step = currency && value % 100 === 0 ? 100 : 1;
  return Math.round((value / step) * progress) * step;
}

export function CountUp({ value, currency = true }: CountProps) {
  const reduce = useReducedMotion();
  const finalValue = currency ? formatInr(value) : String(value);

  return (
    <span className="counter">
      <span className="sr-only">{finalValue}</span>
      {reduce || !value ? (
        <span aria-hidden="true">{finalValue}</span>
      ) : (
        <AnimatedValue key={value} value={value} currency={currency} />
      )}
    </span>
  );
}

// Each new total starts at zero before its first paint, even after a refresh.
function AnimatedValue({ value, currency }: Required<CountProps>) {
  const progress = useMotionValue(0);
  const format = currency ? formatInr : String;
  const display = useTransform(progress, (p) => format(countFrame(value, p, currency)));

  useEffect(() => {
    const animation = animate(progress, 1, { duration: 2.5, ease: 'easeOut' });
    return () => animation.stop();
  }, [progress]);

  return <motion.span aria-hidden="true">{display}</motion.span>;
}
