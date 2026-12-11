import { neon } from '@neondatabase/serverless';

export const sql = neon(process.env.DATABASE_URL);

// ---------------------------------------------------------------------------
// SCORING (provisional)
// Agreed: 1,000 is the maximum, and a correct answer inside FULL_MS earns all
// of it. Wrong or unanswered = 0.
// NOT YET APPROVED: how points fall between FULL_MS and the deadline. The
// straight line down to MIN_POINTS below is a placeholder for the product
// owner to confirm or replace. Change `score()` only; nothing else depends on it.
// ---------------------------------------------------------------------------
export const MAX_POINTS = 1000;
export const MIN_POINTS = 100; // placeholder
export const FULL_MS = 150;

export function score(elapsedMs, limitMs) {
  if (elapsedMs <= FULL_MS) return MAX_POINTS;
  const t = Math.min(1, (elapsedMs - FULL_MS) / (limitMs - FULL_MS));
  return Math.round(MAX_POINTS - t * (MAX_POINTS - MIN_POINTS)); // placeholder curve
}

export const LEAD_MS = 3000; // "get ready" pause so every phone has the question before the clock starts
export const GRACE_MS = 700; // network allowance after the timer ends
