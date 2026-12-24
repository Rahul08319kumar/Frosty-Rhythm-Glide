import type { BeatNote, JudgementCounts, JudgementType, RoutineStats } from '../types';

export const WINDOW_PERFECT = 0.090; // ±90 ms
export const WINDOW_GREAT = 0.170;   // ±170 ms
export const WINDOW_GOOD = 0.255;    // ±255 ms
export const WINDOW_CAPTURE = 0.295; // ±295 ms max capture distance for a tap

export function computeMultiplier(combo: number): number {
  if (combo >= 40) return 5;
  if (combo >= 24) return 4;
  if (combo >= 12) return 3;
  if (combo >= 5) return 2;
  return 1;
}

export function computeGrade(accuracy: number, missCount: number, judgedNotes: number): 'S' | 'A' | 'B' | 'C' {
  if (judgedNotes === 0) return 'C';
  if (accuracy >= 92 && missCount <= 2) return 'S';
  if (accuracy >= 80) return 'A';
  if (accuracy >= 65) return 'B';
  return 'C';
}

export function computeSpeedMultiplier(speedStreak: number, maxSpeedMult: number): number {
  if (maxSpeedMult <= 1) return 1;
  if (speedStreak >= 24 && maxSpeedMult >= 4) return 4;
  if (speedStreak >= 14 && maxSpeedMult >= 3) return 3;
  if (speedStreak >= 6 && maxSpeedMult >= 2) return 2;
  return 1;
}

export class JudgementSystem {
  public notes: BeatNote[] = [];
  public score = 0;
  public combo = 0;
  public maxCombo = 0;
  public speedStreak = 0;
  public speedMultiplier = 1;
  public challengeMaxSpeedMult = 1;
  public energy = 0.15;
  public timingScale = 1.0;
  public counts: JudgementCounts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };

  public reset(notes: BeatNote[], timingScale = 1.0, challengeMaxSpeedMult = 1): void {
    this.notes = notes;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.speedStreak = 0;
    this.speedMultiplier = 1;
    this.challengeMaxSpeedMult = Math.max(1, Math.min(4, Math.floor(challengeMaxSpeedMult)));
    this.energy = 0.15;
    this.timingScale = Math.max(0.65, Math.min(1.25, timingScale));
    this.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
  }

  public getPerfectWindow(): number {
    return WINDOW_PERFECT * this.timingScale;
  }

  public getGoodWindow(): number {
    return WINDOW_GOOD * this.timingScale;
  }

  /**
   * Evaluates a player tap at `songTime` against the closest unjudged beat note.
   * Returns the judged note & judgement, or null if no note is within the capture window.
   */
  public evaluateTap(songTime: number): { note: BeatNote; judgement: JudgementType; delta: number } | null {
    const winPerfect = WINDOW_PERFECT * this.timingScale;
    const winGreat = WINDOW_GREAT * this.timingScale;
    const winGood = WINDOW_GOOD * this.timingScale;
    const winCapture = WINDOW_CAPTURE * this.timingScale;

    let bestNote: BeatNote | null = null;
    let bestAbs = Number.POSITIVE_INFINITY;
    let bestDelta = 0;

    for (const note of this.notes) {
      if (note.judged) continue;
      const delta = songTime - note.time;
      const absDelta = Math.abs(delta);
      if (absDelta < bestAbs) {
        bestAbs = absDelta;
        bestDelta = delta;
        bestNote = note;
      }
      // Notes are sorted chronologically; once we're past the capture window in the future, stop
      if (note.time - songTime > winCapture) break;
    }

    if (!bestNote || bestAbs > winCapture) {
      return null;
    }

    let judgement: JudgementType;
    if (bestAbs <= winPerfect) {
      judgement = 'PERFECT';
    } else if (bestAbs <= winGreat) {
      judgement = 'GREAT';
    } else if (bestAbs <= winGood) {
      judgement = 'GOOD';
    } else {
      judgement = 'MISS';
    }

    this.applyJudgement(bestNote, judgement, bestDelta);
    return { note: bestNote, judgement, delta: bestDelta };
  }

  /**
   * Checks for any unjudged notes that have passed beyond the GOOD window and marks them MISS.
   */
  public collectMissedNotes(songTime: number): BeatNote[] {
    const winGood = WINDOW_GOOD * this.timingScale;
    const missed: BeatNote[] = [];
    for (const note of this.notes) {
      if (note.judged) continue;
      if (songTime - note.time > winGood) {
        this.applyJudgement(note, 'MISS', songTime - note.time);
        missed.push(note);
      } else {
        break;
      }
    }
    return missed;
  }

  private applyJudgement(note: BeatNote, judgement: JudgementType, delta: number): void {
    note.judged = true;
    note.judgement = judgement;
    note.hitDelta = delta;
    this.counts[judgement]++;

    if (judgement === 'MISS') {
      this.combo = 0;
      this.speedStreak = 0;
      this.speedMultiplier = 1;
      this.energy = Math.max(0.08, this.energy - 0.16);
      return;
    }

    this.combo++;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }

    if (this.challengeMaxSpeedMult > 1 && (judgement === 'PERFECT' || judgement === 'GREAT')) {
      this.speedStreak += judgement === 'PERFECT' ? 2 : 1;
      this.speedMultiplier = computeSpeedMultiplier(this.speedStreak, this.challengeMaxSpeedMult);
    }

    const mult = computeMultiplier(this.combo) * this.speedMultiplier;
    const basePoints = judgement === 'PERFECT' ? 300 : judgement === 'GREAT' ? 200 : 100;
    const flourishBonus = note.type === 'glide' ? 1 : 1.15;
    this.score += Math.round(basePoints * mult * flourishBonus);

    const energyGain = judgement === 'PERFECT' ? 0.12 : judgement === 'GREAT' ? 0.08 : 0.04;
    this.energy = Math.min(1, this.energy + energyGain);
  }

  /**
   * Awards bonus points and energy during freestyle spin ticks and aerial jump completions.
   */
  public addFreestyleBonus(basePoints: number, energyGain = 0.025, incrementCombo = false): number {
    if (incrementCombo) {
      this.combo++;
      if (this.combo > this.maxCombo) {
        this.maxCombo = this.combo;
      }
      if (this.challengeMaxSpeedMult > 1) {
        this.speedStreak += 2;
        this.speedMultiplier = computeSpeedMultiplier(this.speedStreak, this.challengeMaxSpeedMult);
      }
    }
    const mult = computeMultiplier(this.combo) * this.speedMultiplier;
    const awarded = Math.round(basePoints * mult);
    this.score += awarded;
    this.energy = Math.min(1, this.energy + energyGain);
    return awarded;
  }

  public getStats(): RoutineStats {
    const judgedNotes =
      this.counts.PERFECT + this.counts.GREAT + this.counts.GOOD + this.counts.MISS;
    const weightedSum =
      this.counts.PERFECT * 1.0 +
      this.counts.GREAT * 0.75 +
      this.counts.GOOD * 0.45;
    const accuracy = judgedNotes > 0 ? Math.round((weightedSum / judgedNotes) * 1000) / 10 : 100;
    const multiplier = computeMultiplier(this.combo) * this.speedMultiplier;
    const grade = computeGrade(accuracy, this.counts.MISS, judgedNotes);

    return {
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      multiplier,
      speedMultiplier: this.speedMultiplier,
      speedStreak: this.speedStreak,
      energy: this.energy,
      accuracy,
      counts: { ...this.counts },
      totalNotes: this.notes.length,
      judgedNotes,
      grade,
    };
  }
}
