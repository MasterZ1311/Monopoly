/**
 * Shared ease-in-out step timing for coin/token hopping across Classic & Mega boards.
 * Starts deliberate, accelerates smoothly through the middle spaces, and eases into landing.
 */
export function computeHopStepMs(
  stepIdx: number,
  totalSteps: number,
  prefersReduced: boolean,
): number {
  if (prefersReduced) return 40;
  if (totalSteps <= 1) return 260;

  const u = (stepIdx - 0.5) / totalSteps; // 0..1 across the path
  // Smooth bell curve (ease-in-out): 0 at ends, 1 in middle
  const midSpeed = Math.sin(u * Math.PI);
  return Math.round(300 - 185 * midSpeed); // ~295ms -> ~115ms -> ~295ms
}

/**
 * Converts a step interval (ms) into the 3D hop arc duration (seconds).
 */
export function computeHopDurationSec(stepMs: number): number {
  return Math.max(0.085, (stepMs * 0.88) / 1000);
}
