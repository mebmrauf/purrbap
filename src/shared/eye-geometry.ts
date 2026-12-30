export interface EyeOffset {
  x: number;
  y: number;
}

export interface GazeResult {
  left: EyeOffset;
  right: EyeOffset;
  head: EyeOffset;
  headRotateDeg: number;
  mouse: EyeOffset;
}

const MAX_EYE_X = 5.4;
const MAX_EYE_Y = 4.4;
const MAX_HEAD_X = 2.8;
const MAX_HEAD_Y = 1.8;
const MAX_HEAD_ROT = 2.4;

/**
 * Computes geometrically accurate, independent left/right pupil offsets
 * bounded strictly within an elliptical travel region inside the round glasses.
 * Uses tanh() for smooth natural falloff and subtle convergence when the cursor is close.
 */
export function computeEyeOffset(
  cursorX: number,
  cursorY: number,
  eyeCenterX: number,
  eyeCenterY: number,
  maxX = MAX_EYE_X,
  maxY = MAX_EYE_Y,
  falloffPx = 115
): EyeOffset {
  const dx = cursorX - eyeCenterX;
  const dy = cursorY - eyeCenterY;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) return { x: 0, y: 0 };

  // Smooth organic saturation in [0, 1)
  const magnitude = Math.tanh(dist / falloffPx);
  const ux = dx / dist;
  const uy = dy / dist;

  // Guarantees (x / maxX)^2 + (y / maxY)^2 <= magnitude^2 < 1
  return {
    x: ux * maxX * magnitude,
    y: uy * maxY * magnitude
  };
}

export function computeGaze(
  cursorX: number,
  cursorY: number,
  leftEyeCenter: { x: number; y: number },
  rightEyeCenter: { x: number; y: number },
  headCenter: { x: number; y: number },
  viewportWidth: number,
  viewportHeight: number
): GazeResult {
  const left = computeEyeOffset(cursorX, cursorY, leftEyeCenter.x, leftEyeCenter.y);
  const right = computeEyeOffset(cursorX, cursorY, rightEyeCenter.x, rightEyeCenter.y);

  const hdx = cursorX - headCenter.x;
  const hdy = cursorY - headCenter.y;
  const hDist = Math.hypot(hdx, hdy);
  const hMag = hDist > 0.5 ? Math.tanh(hDist / 260) : 0;
  const head =
    hDist > 0.5
      ? { x: (hdx / hDist) * MAX_HEAD_X * hMag, y: (hdy / hDist) * MAX_HEAD_Y * hMag }
      : { x: 0, y: 0 };

  const headRotateDeg =
    hDist > 0.5 ? (hdx / Math.max(120, hDist)) * MAX_HEAD_ROT * hMag : 0;

  const vw = Math.max(1, viewportWidth);
  const vh = Math.max(1, viewportHeight);
  const mouse = {
    x: Math.max(-5, Math.min(5, (cursorX / vw - 0.5) * 10)),
    y: Math.max(-3.5, Math.min(3.5, (cursorY / vh - 0.5) * 7))
  };

  return { left, right, head, headRotateDeg, mouse };
}
