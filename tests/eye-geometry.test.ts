import { describe, expect, it } from 'vitest';
import { computeEyeOffset, computeGaze } from '../src/shared/eye-geometry';

describe('PurrBap eye tracking geometry', () => {
  it('keeps pupil strictly inside elliptical travel region for all directions', () => {
    const angles = [0, Math.PI / 6, Math.PI / 3, Math.PI / 2, Math.PI, -Math.PI / 4];
    for (const a of angles) {
      const o = computeEyeOffset(500 + Math.cos(a) * 1000, 400 + Math.sin(a) * 1000, 500, 400);
      const norm = (o.x / 5.4) ** 2 + (o.y / 4.4) ** 2;
      expect(norm).toBeLessThanOrEqual(1);
      expect(norm).toBeGreaterThan(0.9);
    }
  });

  it('converges naturally when cursor is centered between the two eyes', () => {
    const gaze = computeGaze(
      109,
      76,
      { x: 94, y: 76 },
      { x: 124, y: 76 },
      { x: 109, y: 76 },
      1280,
      800
    );
    expect(gaze.left.x).toBeGreaterThan(0);
    expect(gaze.right.x).toBeLessThan(0);
    expect(gaze.left.y).toBeCloseTo(0, 4);
    expect(gaze.right.y).toBeCloseTo(0, 4);
  });

  it('returns zero offset when cursor is directly on the eye center', () => {
    const o = computeEyeOffset(100, 100, 100, 100);
    expect(o.x).toBe(0);
    expect(o.y).toBe(0);
  });
});
