import type { Quadrant, Task } from "../types/task";

/**
 * Eisenhower classification.
 *
 * Design rule (from the product spec): the LLM only extracts facts.
 * Classification itself is this explainable scoring function, so the user
 * can see *why* a task landed in a quadrant and correct it by dragging.
 * A drag correction is stored on the task; repeated corrections of the
 * same kind are counted in `preference.ts` (M2) to learn local rules.
 */

export const THRESHOLD = 50;

type ScoreInput = Pick<
  Task,
  | "startAt"
  | "deadlineAt"
  | "hasCommitment"
  | "hasDeliverable"
  | "goalRelated"
  | "replaceable"
> & { now?: Date };

export function scoreUrgency(input: ScoreInput): number {
  const now = input.now ?? new Date();
  const due = input.deadlineAt ?? input.startAt;
  if (!due) return 10; // no time anchor at all: not urgent by default
  const hours = (new Date(due).getTime() - now.getTime()) / 3_600_000;
  let score: number;
  if (hours <= 0) score = 100; // overdue
  else if (hours <= 2) score = 95;
  else if (hours <= 24) score = 85;
  else if (hours <= 72) score = 65;
  else if (hours <= 24 * 7) score = 45;
  else if (hours <= 24 * 30) score = 25;
  else score = 10;
  if (input.startAt) score = Math.min(100, score + 10); // fixed start = harder to move
  return score;
}

export function scoreImportance(input: ScoreInput): number {
  let score = 20; // baseline: the user bothered to record it
  if (input.hasCommitment) score += 30;
  if (input.hasDeliverable) score += 25;
  if (input.goalRelated) score += 20;
  if (input.replaceable) score -= 15;
  return Math.max(0, Math.min(100, score));
}

export function classify(input: ScoreInput): {
  quadrant: Quadrant;
  urgencyScore: number;
  importanceScore: number;
} {
  const urgencyScore = scoreUrgency(input);
  const importanceScore = scoreImportance(input);
  const urgent = urgencyScore >= THRESHOLD;
  const important = importanceScore >= THRESHOLD;
  const quadrant: Quadrant = urgent
    ? important
      ? "Q1"
      : "Q3"
    : important
      ? "Q2"
      : "Q4";
  return { quadrant, urgencyScore, importanceScore };
}
