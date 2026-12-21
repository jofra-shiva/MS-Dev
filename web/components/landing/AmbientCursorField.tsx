'use client';

import { useEffect, useRef } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

/**
 * Subtle mouse-following ambient backdrop with smooth spring interpolation
 * and layered depth parallax. Automatically static on touch devices and
 * when prefers-reduced-motion is enabled. Zero React re-renders on mousemove.
 */
export default function AmbientCursorField() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();

  // Normalized coordinates inside the host section (-0.5 to 0.5)
  const targetX = useMotionValue(0);
  const targetY = useMotionValue(-0.15);

  // Primary cursor-following emerald glow
  const smoothX = useSpring(targetX, { stiffness: 65, damping: 24, mass: 0.9 });
  const smoothY = useSpring(targetY, { stiffness: 65, damping: 24, mass: 0.9 });

  // Secondary slower-lag sky halo for subtle depth
  const lagX = useSpring(targetX, { stiffness: 32, damping: 28, mass: 1.4 });
  const lagY = useSpring(targetY, { stiffness: 32, damping: 28, mass: 1.4 });

  const orb1X = useTransform(smoothX, [-0.5, 0.5], ['-22%', '22%']);
  const orb1Y = useTransform(smoothY, [-0.5, 0.5], ['-18%', '24%']);
  const orb2X = useTransform(lagX, [-0.5, 0.5], ['16%', '-18%']);
  const orb2Y = useTransform(lagY, [-0.5, 0.5], ['14%', '-14%']);
  const gridX = useTransform(smoothX, [-0.5, 0.5], [14, -14]);
  const gridY = useTransform(smoothY, [-0.5, 0.5], [10, -10]);

  useEffect(() => {
    if (prefersReduced || typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(pointer: fine)');
    if (!finePointer.matches) return;

    const host = rootRef.current?.parentElement;
    if (!host) return;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = host.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      targetX.set(Math.max(-0.5, Math.min(0.5, nx)));
      targetY.set(Math.max(-0.5, Math.min(0.5, ny)));
    };

    const onPointerLeave = () => {
      targetX.set(0);
      targetY.set(-0.15);
    };

    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave, { passive: true });

    return () => {
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [prefersReduced, targetX, targetY]);

  if (prefersReduced) {
    return (
      <div className="lp-ambient-bg" aria-hidden="true">
        <div className="lp-ambient-orb lp-ambient-orb-1 static" />
        <div className="lp-ambient-orb lp-ambient-orb-2 static" />
        <div className="lp-hero-grid-bg" />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="lp-ambient-bg" aria-hidden="true">
      <motion.div
        className="lp-ambient-orb lp-ambient-orb-1 cursor-driven"
        style={{ x: orb1X, y: orb1Y }}
      />
      <motion.div
        className="lp-ambient-orb lp-ambient-orb-2 cursor-driven"
        style={{ x: orb2X, y: orb2Y }}
      />
      <motion.div
        className="lp-hero-grid-bg"
        style={{ x: gridX, y: gridY }}
      />
    </div>
  );
}
