import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig, motion, useReducedMotion } from 'framer-motion';

/** Shared motion settings: every animation follows the visitor's "reduce motion" choice. */
export function MotionRoot({ children }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

const PAGE_VARIANTS = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.22, ease: 'easeOut' } }
};

/** Fades and lifts a page in when it is shown. Give it a `motionKey` that changes per page. */
export function PageTransition({ motionKey, children, className = '' }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={motionKey}
      initial={reduce ? false : 'initial'}
      animate="animate"
      variants={PAGE_VARIANTS}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** A table row or list item that slides in when it is added. */
export function MotionItem({ as = 'div', children, index = 0, ...rest }) {
  const reduce = useReducedMotion();
  const Component = motion[as] ?? motion.div;
  return (
    <Component
      initial={reduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: reduce ? 0 : Math.min(index, 10) * 0.02 }}
      {...rest}
    >
      {children}
    </Component>
  );
}

export const MAX_TILT_DEGREES = 6;

/** Rotation (degrees) that leans a card toward the pointer; 0,0 at the centre. */
export function tiltFor(rect, clientX, clientY, maxDegrees = MAX_TILT_DEGREES) {
  if (!rect || !rect.width || !rect.height) return { rotateX: 0, rotateY: 0 };
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return { rotateX: 0, rotateY: 0 };
  const x = (clientX - rect.left) / rect.width - 0.5;
  const y = (clientY - rect.top) / rect.height - 0.5;
  const clamp = (value) => Math.max(-0.5, Math.min(0.5, value));
  return {
    rotateX: Number((-clamp(y) * 2 * maxDegrees).toFixed(2)),
    rotateY: Number((clamp(x) * 2 * maxDegrees).toFixed(2))
  };
}

/** A card that tilts slightly in 3D toward the pointer and settles back when it leaves. */
export function TiltCard({ children, className = '', maxDegrees = MAX_TILT_DEGREES, ...rest }) {
  const reduce = useReducedMotion();
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });

  const handleMove = useCallback(
    (event) => {
      if (reduce) return;
      const rect = event.currentTarget.getBoundingClientRect();
      setTilt(tiltFor(rect, event.clientX, event.clientY, maxDegrees));
    },
    [reduce, maxDegrees]
  );
  const handleLeave = useCallback(() => setTilt({ rotateX: 0, rotateY: 0 }), []);

  return (
    <div style={{ perspective: 900 }} className="h-full">
      <motion.div
        data-tilt-x={tilt.rotateX}
        data-tilt-y={tilt.rotateY}
        onPointerMove={handleMove}
        onMouseMove={handleMove}
        onPointerLeave={handleLeave}
        onMouseLeave={handleLeave}
        animate={tilt}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        style={{ transformStyle: 'preserve-3d' }}
        className={`h-full ${className}`}
        {...rest}
      >
        {children}
      </motion.div>
    </div>
  );
}

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * A number that counts up to `value`. The final value is always in the accessible label,
 * and shown at once when motion is reduced or animation frames are unavailable.
 */
export function CountUp({ value, duration = 900, format = (n) => String(Math.round(n)), className = '', label }) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [shown, setShown] = useState(target);
  const fromRef = useRef(0);

  useEffect(() => {
    const canAnimate = typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';
    if (!canAnimate || prefersReducedMotion() || duration <= 0) {
      setShown(target);
      fromRef.current = target;
      return undefined;
    }
    const from = fromRef.current;
    let frame = 0;
    let start = null;
    const step = (time) => {
      if (start === null) start = time;
      const progress = Math.min(1, (time - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setShown(from + (target - from) * eased);
      if (progress < 1) {
        frame = window.requestAnimationFrame(step);
      } else {
        fromRef.current = target;
      }
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame?.(frame);
  }, [target, duration]);

  return (
    <span className={className} aria-label={label ?? format(target)} data-value={target}>
      <span aria-hidden="true">{format(shown)}</span>
    </span>
  );
}
