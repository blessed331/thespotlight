import { createClient } from '@supabase/supabase-js';

export const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// Scoring: 1000 points if answered within FULL_MS of the answers opening,
// then a straight line down to MIN_POINTS when the timer runs out. Wrong = 0.
export const MAX_POINTS = 1000;
export const MIN_POINTS = 100;
export const FULL_MS = 150;
export const LEAD_MS = 3000; // "get ready" pause so every phone has the question before the clock starts
export const GRACE_MS = 700; // network allowance after the timer ends

export function score(elapsedMs, limitMs) {
  if (elapsedMs <= FULL_MS) return MAX_POINTS;
  const t = Math.min(1, (elapsedMs - FULL_MS) / (limitMs - FULL_MS));
  return Math.round(MAX_POINTS - t * (MAX_POINTS - MIN_POINTS));
}
