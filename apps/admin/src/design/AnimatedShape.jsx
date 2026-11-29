import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cx } from './ui';

const FACES = [
  { name: 'front', transform: (half) => `translateZ(${half}px)` },
  { name: 'back', transform: (half) => `rotateY(180deg) translateZ(${half}px)` },
  { name: 'right', transform: (half) => `rotateY(90deg) translateZ(${half}px)` },
  { name: 'left', transform: (half) => `rotateY(-90deg) translateZ(${half}px)` },
  { name: 'top', transform: (half) => `rotateX(90deg) translateZ(${half}px)` },
  { name: 'bottom', transform: (half) => `rotateX(-90deg) translateZ(${half}px)` }
];

const FACE_STYLE = {
  background:
    'linear-gradient(135deg, rgb(99 102 241 / 0.55) 0%, rgb(139 92 246 / 0.35) 55%, rgb(236 72 153 / 0.25) 100%)',
  border: '1px solid rgb(255 255 255 / 0.35)',
  boxShadow: 'inset 0 0 40px rgb(255 255 255 / 0.18), 0 0 30px rgb(99 102 241 / 0.35)',
  backdropFilter: 'blur(2px)'
};

/** Read straight from the browser (framer-motion caches the first answer it gets). */
function systemPrefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}

function Ring({ size, tilt, duration, reverse, reduce, className }) {
  return (
    <motion.div
      aria-hidden="true"
      className={cx('absolute rounded-full border', className)}
      style={{
        width: size,
        height: size,
        left: '50%',
        top: '50%',
        marginLeft: -size / 2,
        marginTop: -size / 2,
        transformStyle: 'preserve-3d'
      }}
      initial={{ rotateX: tilt, rotateZ: 0 }}
      animate={reduce ? { rotateX: tilt, rotateZ: 0 } : { rotateX: tilt, rotateZ: reverse ? -360 : 360 }}
      transition={reduce ? { duration: 0 } : { duration, repeat: Infinity, ease: 'linear' }}
    >
      <span className="absolute -top-1.5 start-1/2 w-3 h-3 rounded-full bg-white shadow-[0_0_16px_4px_rgb(167_139_250/0.8)]" />
    </motion.div>
  );
}

/**
 * Decorative 3D scene for the login page: a glass cube turning in 3D inside two orbit rings,
 * over a soft indigo-violet glow. Pure CSS 3D + framer-motion, no WebGL. When the visitor asks
 * for reduced motion it is drawn still.
 */
export default function AnimatedShape({ size = 220, className = '' }) {
  const framerReduce = useReducedMotion();
  const reduce = Boolean(framerReduce) || systemPrefersReducedMotion();
  const half = size / 2;
  const stage = size * 2.2;

  return (
    <div
      aria-hidden="true"
      data-testid="animated-shape"
      data-animated={reduce ? 'false' : 'true'}
      className={cx('pointer-events-none relative select-none', className)}
      style={{ width: stage, height: stage, perspective: size * 5 }}
    >
      <div className="absolute inset-[18%] rounded-full bg-accent-gradient opacity-40 blur-3xl" />

      <Ring size={size * 1.9} tilt={68} duration={18} reduce={reduce} className="border-primary/40" />
      <Ring size={size * 1.55} tilt={-62} duration={13} reverse reduce={reduce} className="border-accent/40" />

      <motion.div
        className="absolute"
        style={{
          width: size,
          height: size,
          left: '50%',
          top: '50%',
          marginLeft: -half,
          marginTop: -half,
          transformStyle: 'preserve-3d'
        }}
        initial={{ rotateX: -22, rotateY: 35 }}
        animate={reduce ? { rotateX: -22, rotateY: 35 } : { rotateX: [-22, 338], rotateY: [35, 395], y: [0, -14, 0] }}
        transition={
          reduce
            ? { duration: 0 }
            : {
                rotateX: { duration: 26, repeat: Infinity, ease: 'linear' },
                rotateY: { duration: 18, repeat: Infinity, ease: 'linear' },
                y: { duration: 6, repeat: Infinity, ease: 'easeInOut' }
              }
        }
      >
        {FACES.map((face) => (
          <span
            key={face.name}
            data-face={face.name}
            className="absolute inset-0 rounded-[14%]"
            style={{ ...FACE_STYLE, transform: face.transform(half) }}
          />
        ))}
      </motion.div>
    </div>
  );
}
