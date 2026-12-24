import type { BeatNote, DuelOutcome, DuelSummary, JudgementCounts, JudgementType, SkaterFlourishState } from '../types';
import { computeGrade, computeMultiplier } from './JudgementSystem';
import type { TrackDefinition } from './Tracks';

export interface GhostRivalEvent {
  kind: 'hit' | 'spin_start' | 'spin_release' | 'miss';
  judgement?: JudgementType;
  fullCompletion?: boolean;
  beat: number;
}

interface ScheduledRivalNote {
  note: BeatNote;
  triggerTime: number;
  judgement: JudgementType;
  isHold: boolean;
  holdCompleteRatio: number; // 0..1 when rival releases hold
  processed: boolean;
}

const RIVAL_NAMES = [
  'PHANTOM AURORA',
  'SILVER MIRAGE',
  'FROST SPECTER',
  'CRYSTAL ECHO',
  'VELVET COMET',
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}

function makeRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class GhostRivalEngine {
  public rivalName = RIVAL_NAMES[0];
  public score = 0;
  public combo = 0;
  public maxCombo = 0;
  public energy = 0.22;
  public counts: JudgementCounts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };

  public activeFlourish: SkaterFlourishState = 'none';
  public flourishTimer = 0;
  public flourishDuration = 0.4;
  public isHoldingSpin = false;
  public holdProgress = 0;
  public freestyleSpinAngle = 0;
  public freestyleSpinSpeed = 0;

  private schedule: ScheduledRivalNote[] = [];
  private activeHold: ScheduledRivalNote | null = null;
  private holdTickAccum = 0;
  private totalNotes = 0;

  public reset(chart: BeatNote[], track: TrackDefinition): void {
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.energy = 0.22;
    this.counts = { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 };
    this.activeFlourish = 'none';
    this.flourishTimer = 0;
    this.flourishDuration = 0.4;
    this.isHoldingSpin = false;
    this.holdProgress = 0;
    this.freestyleSpinAngle = 0;
    this.freestyleSpinSpeed = 0;
    this.activeHold = null;
    this.holdTickAccum = 0;
    this.totalNotes = chart.length;

    const seed = hashString(`${track.id}:${track.bpm}:${chart.length}`);
    const rand = makeRng(seed);
    this.rivalName = RIVAL_NAMES[seed % RIVAL_NAMES.length];

    // Competitive AI accuracy profile tuned to track difficulty / tour progression
    // Challenging enough to keep duels exciting, yet very beatable with clean streaks!
    let perfectProb = 0.66;
    let greatProb = 0.23;
    let goodProb = 0.08;
    const diff = track.difficulty.toLowerCase();
    if (diff.includes('master') || diff.includes('grand') || (track.tourLevel ?? 0) >= 40) {
      perfectProb = 0.76;
      greatProb = 0.17;
      goodProb = 0.05;
    } else if (diff.includes('hard') || (track.tourLevel ?? 0) >= 22) {
      perfectProb = 0.72;
      greatProb = 0.20;
      goodProb = 0.06;
    } else if (diff.includes('easy') || (track.tourLevel ?? 0) <= 8) {
      perfectProb = 0.58;
      greatProb = 0.26;
      goodProb = 0.11;
    }

    this.schedule = chart.map((note) => {
      const r = rand();
      let judgement: JudgementType;
      let offsetSec: number;
      if (r < perfectProb) {
        judgement = 'PERFECT';
        offsetSec = (rand() - 0.5) * 0.06;
      } else if (r < perfectProb + greatProb) {
        judgement = 'GREAT';
        offsetSec = (rand() < 0.5 ? -1 : 1) * (0.095 + rand() * 0.05);
      } else if (r < perfectProb + greatProb + goodProb) {
        judgement = 'GOOD';
        offsetSec = (rand() < 0.5 ? -1 : 1) * (0.175 + rand() * 0.055);
      } else {
        judgement = 'MISS';
        offsetSec = 0.24;
      }

      const isHold = Boolean(note.durationBeats && note.durationBeats > 0 && note.endTime);
      const holdCompleteRatio = judgement === 'MISS' ? 0 : rand() < 0.84 ? 1.0 : 0.74;

      return {
        note,
        triggerTime: Math.max(0.05, note.time + offsetSec),
        judgement,
        isHold,
        holdCompleteRatio,
        processed: false,
      };
    });
  }

  public update(dt: number, songTime: number): GhostRivalEvent[] {
    const events: GhostRivalEvent[] = [];

    // Advance active freestyle hold spin for the rival
    if (this.activeHold && this.activeHold.note.endTime) {
      const startT = this.activeHold.note.time;
      const endT = this.activeHold.note.endTime;
      const span = Math.max(0.15, endT - startT);
      const progress = Math.max(0, Math.min(1, (songTime - startT) / span));
      this.holdProgress = progress;

      const smoothCharge = progress * progress * (3 - 2 * progress);
      const targetSpeed = 4.2 + smoothCharge * 20.4;
      this.freestyleSpinSpeed += (targetSpeed - this.freestyleSpinSpeed) * (1 - Math.exp(-dt * 6.5));
      this.freestyleSpinAngle += this.freestyleSpinSpeed * dt;

      this.holdTickAccum += dt;
      if (this.holdTickAccum >= 0.14) {
        this.holdTickAccum -= 0.14;
        const mult = computeMultiplier(this.combo);
        this.score += Math.round(35 * mult);
        this.energy = Math.min(1, this.energy + 0.02);
      }

      if (progress >= this.activeHold.holdCompleteRatio || songTime >= endT) {
        const fullCompletion = this.activeHold.holdCompleteRatio >= 0.85;
        if (fullCompletion) {
          this.combo++;
          if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        }
        const mult = computeMultiplier(this.combo);
        this.score += Math.round((fullCompletion ? 420 : 180) * mult);
        this.energy = Math.min(1, this.energy + (fullCompletion ? 0.14 : 0.06));
        events.push({
          kind: 'spin_release',
          fullCompletion,
          beat: this.activeHold.note.endBeat ?? this.activeHold.note.beat,
        });
        this.activeHold = null;
        this.isHoldingSpin = false;
        this.holdProgress = 0;
        this.freestyleSpinSpeed = 0;
        this.triggerFlourish(fullCompletion ? 'aerial_jump' : 'leap');
      }
    }

    // Process scheduled rival beat hits
    for (const item of this.schedule) {
      if (item.processed) continue;
      if (songTime < item.triggerTime) break;
      item.processed = true;

      const j = item.judgement;
      this.counts[j]++;

      if (j === 'MISS') {
        this.combo = 0;
        this.energy = Math.max(0.1, this.energy - 0.14);
        this.triggerFlourish('stumble');
        events.push({ kind: 'miss', judgement: j, beat: item.note.beat });
        continue;
      }

      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const mult = computeMultiplier(this.combo);
      const basePoints = j === 'PERFECT' ? 300 : j === 'GREAT' ? 200 : 100;
      const flourishBonus = item.note.type === 'glide' ? 1 : 1.15;
      this.score += Math.round(basePoints * mult * flourishBonus);
      this.energy = Math.min(1, this.energy + (j === 'PERFECT' ? 0.12 : j === 'GREAT' ? 0.08 : 0.04));

      if (item.isHold) {
        this.activeHold = item;
        this.isHoldingSpin = true;
        this.holdProgress = 0;
        this.holdTickAccum = 0;
        this.freestyleSpinAngle = 0;
        this.freestyleSpinSpeed = 2.6;
        this.triggerFlourish('freestyle_spin');
        events.push({ kind: 'spin_start', judgement: j, beat: item.note.beat });
      } else {
        if (j === 'PERFECT' || j === 'GREAT') {
          this.triggerFlourish(item.note.type === 'glide' && j === 'PERFECT' ? 'spin' : item.note.type);
        }
        events.push({ kind: 'hit', judgement: j, beat: item.note.beat });
      }
    }

    // Advance flourish timer
    if (this.activeFlourish !== 'freestyle_spin' && this.flourishTimer > 0) {
      this.flourishTimer = Math.max(0, this.flourishTimer - dt);
      if (this.flourishTimer <= 0) {
        this.activeFlourish = 'none';
      }
    }

    return events;
  }

  private triggerFlourish(type: SkaterFlourishState): void {
    this.activeFlourish = type;
    if (type === 'freestyle_spin') {
      this.flourishDuration = 10.0;
    } else if (type === 'aerial_jump') {
      this.flourishDuration = 1.04;
    } else if (type === 'spin') {
      this.flourishDuration = 0.72;
    } else if (type === 'leap') {
      this.flourishDuration = 0.62;
    } else if (type === 'glide') {
      this.flourishDuration = 0.32;
    } else {
      this.flourishDuration = 0.34;
    }
    this.flourishTimer = this.flourishDuration;
  }

  public getFlourishProgress(): number {
    if (this.activeFlourish === 'freestyle_spin') return this.holdProgress;
    if (this.flourishDuration <= 0.01) return 0;
    return Math.max(0, Math.min(1, 1 - this.flourishTimer / this.flourishDuration));
  }

  public getAccuracy(): number {
    const judged = this.counts.PERFECT + this.counts.GREAT + this.counts.GOOD + this.counts.MISS;
    if (judged === 0) return 100;
    const weighted =
      this.counts.PERFECT * 1.0 + this.counts.GREAT * 0.75 + this.counts.GOOD * 0.45;
    return Math.round((weighted / judged) * 1000) / 10;
  }

  public getComboTier(): number {
    if (this.combo >= 50) return 3;
    if (this.combo >= 25) return 2;
    if (this.combo >= 10) return 1;
    return 0;
  }

  public buildSummary(playerScore: number): DuelSummary {
    const judged = this.counts.PERFECT + this.counts.GREAT + this.counts.GOOD + this.counts.MISS;
    const rivalAccuracy = this.getAccuracy();
    const rivalGrade = computeGrade(rivalAccuracy, this.counts.MISS, judged || this.totalNotes);
    const margin = playerScore - this.score;
    const outcome: DuelOutcome = margin > 0 ? 'WIN' : margin < 0 ? 'LOSE' : 'TIE';
    return {
      rivalName: this.rivalName,
      playerScore,
      rivalScore: this.score,
      rivalAccuracy,
      rivalMaxCombo: this.maxCombo,
      rivalGrade,
      outcome,
      margin,
    };
  }
}
