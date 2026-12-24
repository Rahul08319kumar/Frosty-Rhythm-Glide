import type { BeatFlourishType, BeatNote, CustomRoutineMarker, SkaterPose } from '../types';
import { DEFAULT_TRACK_ID, getTrackById, type TrackDefinition } from './Tracks';

export function getSectionName(beat: number, track: TrackDefinition = getTrackById(DEFAULT_TRACK_ID)): string {
  let name = track.sections[0]?.name ?? 'Crystal Awakening';
  for (const sec of track.sections) {
    if (beat >= sec.startBeat) {
      name = sec.name;
    }
  }
  return name;
}

interface BeatSpec {
  beat: number;
  type: BeatFlourishType;
}

function buildEasyChart(totalBeats: number): BeatSpec[] {
  const specs: BeatSpec[] = [];
  // Intro (0..16): relaxed every 2 beats
  for (let b = 2; b <= 14; b += 2) {
    specs.push({ beat: b, type: b === 14 ? 'spin' : 'glide' });
  }
  // Verse (16..40): spacious 8-beat phrasing
  const versePattern = [0, 2, 4, 5, 6];
  for (let p = 16; p < 40; p += 8) {
    for (const off of versePattern) {
      const b = p + off;
      if (b >= 40) continue;
      specs.push({ beat: b, type: off === 4 ? 'spin' : off === 6 ? 'leap' : 'glide' });
    }
  }
  // Chorus (40..64): gentle steady groove with breathing room
  const chorusPattern = [0, 1, 2, 4, 5, 6];
  for (let p = 40; p < 64; p += 8) {
    for (const off of chorusPattern) {
      const b = p + off;
      if (b >= 64) continue;
      specs.push({ beat: b, type: off === 0 || off === 4 ? 'spin' : off === 6 ? 'leap' : 'glide' });
    }
  }
  // Bridge (64..80): sweeping half-note arcs
  for (const off of [0, 2, 4, 6, 8, 10, 12, 14]) {
    const b = 64 + off;
    specs.push({ beat: b, type: off === 6 || off === 14 ? 'spin' : 'glide' });
  }
  // Finale (80..94)
  for (let b = 80; b <= totalBeats - 2; b++) {
    if (b === 83 || b === 87 || b === 91) continue;
    specs.push({
      beat: b,
      type: b === totalBeats - 2 ? 'spin' : b % 4 === 0 ? 'leap' : 'glide',
    });
  }
  return specs;
}

function buildStandardChart(): BeatSpec[] {
  const specs: BeatSpec[] = [];
  // 1. Intro (Beats 2..14): Warm-up half-note glides every 2 beats
  for (let b = 2; b <= 14; b += 2) {
    specs.push({ beat: b, type: b === 14 ? 'spin' : 'glide' });
  }
  // 2. Verse - Figure Eight (Beats 16..46)
  const versePattern = [0, 1, 2, 3, 4, 6, 7];
  for (let phraseStart = 16; phraseStart < 48; phraseStart += 8) {
    for (const offset of versePattern) {
      const b = phraseStart + offset;
      if (b >= 48) continue;
      const type: BeatFlourishType = offset === 4 ? 'spin' : offset === 7 ? 'leap' : 'glide';
      specs.push({ beat: b, type });
    }
  }
  // 3. Chorus - Starlight Waltz (Beats 48..78)
  const chorusPattern = [0, 1, 2, 3, 4, 5, 6, 6.5, 7];
  for (let phraseStart = 48; phraseStart < 80; phraseStart += 8) {
    for (const offset of chorusPattern) {
      const b = phraseStart + offset;
      if (b >= 79.5) continue;
      const type: BeatFlourishType =
        offset === 0 || offset === 4 ? 'spin' : offset === 7 ? 'leap' : 'glide';
      specs.push({ beat: b, type });
    }
  }
  // 4. Bridge - Aurora Glide (Beats 80..94)
  const bridgeOffsets = [0, 2, 3.5, 5, 6, 8, 10, 11.5, 13, 14];
  for (const offset of bridgeOffsets) {
    const b = 80 + offset;
    const type: BeatFlourishType =
      offset === 6 || offset === 14 ? 'spin' : offset === 3.5 || offset === 11.5 ? 'leap' : 'glide';
    specs.push({ beat: b, type });
  }
  // 5. Grand Finale (Beats 96..110)
  for (let b = 96; b <= 110; b++) {
    if (b === 103) continue;
    const type: BeatFlourishType =
      b === 110 ? 'spin' : b === 100 || b === 108 ? 'leap' : b % 4 === 0 ? 'spin' : 'glide';
    specs.push({ beat: b, type });
  }
  return specs;
}

function buildFastChart(totalBeats: number): BeatSpec[] {
  const specs: BeatSpec[] = [];
  // Intro (0..16): crisp warm-up accelerating into verse
  for (const b of [2, 4, 6, 8, 10, 11, 12, 13, 14, 15]) {
    specs.push({ beat: b, type: b === 14 ? 'spin' : b === 15 ? 'leap' : 'glide' });
  }
  // Verse (16..56): energetic quarter-note + syncopated flourish
  const versePattern = [0, 1, 2, 3, 4, 5, 6, 6.5, 7];
  for (let p = 16; p < 56; p += 8) {
    for (const off of versePattern) {
      const b = p + off;
      if (b >= 56) continue;
      specs.push({ beat: b, type: off === 4 ? 'spin' : off === 7 ? 'leap' : 'glide' });
    }
  }
  // Chorus (56..92): vibrant double-step phrases
  const chorusPattern = [0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7];
  for (let p = 56; p < 92; p += 8) {
    for (const off of chorusPattern) {
      const b = p + off;
      if (b >= 91.5) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 4 ? 'spin' : off === 3 || off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Bridge (92..108): lyrical syncopated leaps
  const bridgeOffsets = [0, 1.5, 3, 4, 6, 7.5, 9, 10, 12, 13.5, 15];
  for (const off of bridgeOffsets) {
    const b = 92 + off;
    specs.push({
      beat: b,
      type: off === 4 || off === 12 ? 'spin' : off === 1.5 || off === 7.5 || off === 13.5 ? 'leap' : 'glide',
    });
  }
  // Finale (108..126)
  for (let b = 108; b <= totalBeats - 2; b++) {
    if (b === 115) continue;
    specs.push({
      beat: b,
      type: b === totalBeats - 2 ? 'spin' : b % 4 === 0 ? 'spin' : b % 4 === 2 ? 'leap' : 'glide',
    });
    if (b === 118 || b === 122) {
      specs.push({ beat: b + 0.5, type: 'glide' });
    }
  }
  return specs;
}

function buildMasterChart(totalBeats: number): BeatSpec[] {
  const specs: BeatSpec[] = [];
  // Intro (0..16): brisk 1-beat countdown into high-speed routine
  for (let b = 2; b <= 15; b++) {
    if (b === 7) continue;
    specs.push({ beat: b, type: b === 8 || b === 14 ? 'spin' : b === 15 ? 'leap' : 'glide' });
  }
  // Verse (16..60): crisp syncopated runs
  const versePattern = [0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7];
  for (let p = 16; p < 60; p += 8) {
    for (const off of versePattern) {
      const b = p + off;
      if (b >= 60) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 4 ? 'spin' : off === 3 || off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Chorus (60..100): exhilarating gala showcase
  const chorusPattern = [0, 0.5, 1, 2, 3, 3.5, 4, 5, 6, 6.5, 7];
  for (let p = 60; p < 100; p += 8) {
    for (const off of chorusPattern) {
      const b = p + off;
      if (b >= 99.5) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 4 ? 'spin' : off === 3 || off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Bridge (100..120): dramatic rapid leaps & spins
  for (let p = 100; p < 120; p += 8) {
    for (const off of [0, 1.5, 3, 4, 5.5, 6.5, 7]) {
      const b = p + off;
      if (b >= 120) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 4 ? 'spin' : off === 3 || off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Finale (120..142)
  for (let b = 120; b <= totalBeats - 2; b++) {
    if (b === 127) continue;
    specs.push({
      beat: b,
      type: b === totalBeats - 2 ? 'spin' : b % 4 === 0 ? 'spin' : b % 4 === 2 ? 'leap' : 'glide',
    });
    if (b >= 128 && b <= 138 && b % 2 === 0) {
      specs.push({ beat: b + 0.5, type: 'glide' });
    }
  }
  return specs;
}

function buildSyncopatedDoublesChart(totalBeats: number): BeatSpec[] {
  const specs: BeatSpec[] = [];
  // Intro (0..16): signature double-tap call-and-response warm-up
  for (const b of [2, 2.5, 5, 6, 6.5, 9, 10, 10.5, 13, 14, 14.5]) {
    specs.push({
      beat: b,
      type: b === 6.5 || b === 14.5 ? 'spin' : b === 10.5 ? 'leap' : 'glide',
    });
  }
  // Verse (16..52): crisp syncopated pairs across 8-beat phrases
  const verseOffsets = [0, 0.5, 2, 3.5, 4, 5.5, 6, 6.5];
  for (let p = 16; p < 52; p += 8) {
    for (const off of verseOffsets) {
      const b = p + off;
      if (b >= 52) continue;
      specs.push({
        beat: b,
        type: off === 4 ? 'spin' : off === 3.5 || off === 6.5 ? 'leap' : 'glide',
      });
    }
  }
  // Chorus (52..84): dazzling double-tap cascades
  const chorusOffsets = [0, 0.5, 1.5, 2, 3, 3.5, 4, 4.5, 6, 6.5, 7];
  for (let p = 52; p < 84; p += 8) {
    for (const off of chorusOffsets) {
      const b = p + off;
      if (b >= 83.5) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 4 ? 'spin' : off === 3.5 || off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Bridge (84..100): floating aurora off-beats
  for (const off of [0, 1.5, 2, 4, 5.5, 6, 8, 9.5, 10, 12, 13.5, 14, 14.5]) {
    const b = 84 + off;
    specs.push({
      beat: b,
      type: off === 6 || off === 14.5 ? 'spin' : off === 1.5 || off === 9.5 ? 'leap' : 'glide',
    });
  }
  // Finale (100..totalBeats-2): triumphant double-tap crescendo
  for (let b = 100; b <= totalBeats - 2; b += 2) {
    specs.push({ beat: b, type: b % 4 === 0 ? 'spin' : 'glide' });
    if (b + 0.5 <= totalBeats - 2) {
      specs.push({ beat: b + 0.5, type: b === totalBeats - 2 ? 'spin' : 'leap' });
    }
    if (b + 1.5 <= totalBeats - 2 && b >= 108) {
      specs.push({ beat: b + 1.5, type: 'glide' });
    }
  }
  return specs;
}

function buildWaltzTripletsChart(totalBeats: number): BeatSpec[] {
  const specs: BeatSpec[] = [];
  // Intro (0..18): graceful 3-beat waltz sway
  for (let p = 3; p < 18; p += 3) {
    specs.push({ beat: p, type: p === 15 ? 'spin' : 'glide' });
    if (p + 2 < 18) {
      specs.push({ beat: p + 2, type: 'glide' });
    }
  }
  // Verse (18..48): 6-beat waltz phrases with delicate triplet flourishes
  for (let p = 18; p < 48; p += 6) {
    const offsets = [0, 1, 2, 3, 4, 4.5, 5];
    for (const off of offsets) {
      const b = p + off;
      if (b >= 48) continue;
      specs.push({
        beat: b,
        type: off === 0 ? 'spin' : off === 3 ? 'leap' : 'glide',
      });
    }
  }
  // Chorus (48..78): sparkling true 1-2-3 triplet rolls inside 6-beat waltz arcs
  for (let p = 48; p < 78; p += 6) {
    const offsets = [0, 1, 2, 2.33, 2.67, 3, 4, 5, 5.5];
    for (const off of offsets) {
      const b = p + off;
      if (b >= 77.5) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 3 ? 'spin' : off === 2.67 || off === 5.5 ? 'leap' : 'glide',
      });
    }
  }
  // Bridge (78..90): dreamy celestial triplet sweeps
  for (let p = 78; p < 90; p += 6) {
    for (const off of [0, 1.5, 3, 4, 4.33, 4.67, 5]) {
      const b = p + off;
      if (b >= 90) continue;
      specs.push({
        beat: b,
        type: off === 3 ? 'spin' : off === 4.67 ? 'leap' : 'glide',
      });
    }
  }
  // Finale (90..totalBeats-2): grand starlit triplet bow
  for (let p = 90; p <= totalBeats - 3; p += 3) {
    specs.push({ beat: p, type: p % 6 === 0 ? 'spin' : 'glide' });
    if (p + 1 <= totalBeats - 2) specs.push({ beat: p + 1, type: 'glide' });
    if (p + 1.5 <= totalBeats - 2 && p >= 96) specs.push({ beat: p + 1.5, type: 'glide' });
    if (p + 2 <= totalBeats - 2) {
      specs.push({ beat: p + 2, type: p + 2 >= totalBeats - 3 ? 'spin' : 'leap' });
    }
  }
  return specs;
}

function buildFinaleFlurriesChart(totalBeats: number): BeatSpec[] {
  const specs: BeatSpec[] = [];
  // Intro (0..16): echoing crystal strikes
  for (const b of [2, 3, 4, 6, 7, 8, 10, 11, 11.5, 12, 13, 14, 14.5, 15]) {
    specs.push({
      beat: b,
      type: b === 8 || b === 14 ? 'spin' : b === 15 ? 'leap' : 'glide',
    });
  }
  // Verse (16..56): brisk cavern bounce with 3-note crystal bursts
  const verseOffsets = [0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7];
  for (let p = 16; p < 56; p += 8) {
    for (const off of verseOffsets) {
      const b = p + off;
      if (b >= 56) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 4 ? 'spin' : off === 3 || off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Chorus (56..92): cascading prism flurries
  const chorusOffsets = [0, 0.5, 1, 2, 2.5, 3, 4, 5, 5.5, 6, 6.5, 7];
  for (let p = 56; p < 92; p += 8) {
    for (const off of chorusOffsets) {
      const b = p + off;
      if (b >= 91.5) continue;
      specs.push({
        beat: b,
        type: off === 0 || off === 4 ? 'spin' : off === 3 || off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Bridge (92..112): dramatic tension build with alternating flurries
  for (let p = 92; p < 112; p += 8) {
    for (const off of [0, 1.5, 3, 4, 4.5, 5, 6, 6.5, 7]) {
      const b = p + off;
      if (b >= 112) continue;
      specs.push({
        beat: b,
        type: off === 4 ? 'spin' : off === 7 ? 'leap' : 'glide',
      });
    }
  }
  // Finale (112..totalBeats-2): signature rapid-fire half-beat flurries with brief breathers
  for (let b = 112; b <= totalBeats - 2; b++) {
    if (b === 119 || b === 127) continue;
    specs.push({
      beat: b,
      type: b === totalBeats - 2 ? 'spin' : b % 4 === 0 ? 'spin' : b % 4 === 2 ? 'leap' : 'glide',
    });
    if ((b >= 114 && b <= 117) || (b >= 122 && b <= 125) || (b >= 129 && b <= totalBeats - 4)) {
      specs.push({ beat: b + 0.5, type: 'glide' });
    }
  }
  return specs;
}

function buildCustomUploadChart(
  totalBeats: number,
  density: 'easy' | 'standard' | 'fast'
): BeatSpec[] {
  const specs: BeatSpec[] = [];
  const lastBeat = Math.max(8, totalBeats - 2);
  const introEnd = Math.min(12, Math.floor(totalBeats * 0.14));

  // Warm-up intro starting at beat 2 so player can feel the pulse
  for (let b = 2; b < introEnd; b += 2) {
    specs.push({ beat: b, type: b + 2 >= introEnd ? 'spin' : 'glide' });
  }

  const phraseLen = 8;
  const verseOffsets =
    density === 'easy'
      ? [0, 2, 4, 6]
      : density === 'fast'
      ? [0, 1, 2, 2.5, 3, 4, 5, 6, 6.5, 7]
      : [0, 1, 2, 4, 5, 6, 7];
  const chorusOffsets =
    density === 'easy'
      ? [0, 1, 2, 4, 5, 6]
      : density === 'fast'
      ? [0, 0.5, 1, 2, 3, 3.5, 4, 5, 6, 6.5, 7]
      : [0, 1, 2, 3, 4, 5, 6, 6.5, 7];

  let phraseIndex = 0;
  for (let p = Math.max(4, introEnd); p <= lastBeat; p += phraseLen) {
    const isChorus = phraseIndex % 4 === 2 || phraseIndex % 4 === 3;
    const offsets = isChorus ? chorusOffsets : verseOffsets;
    for (const off of offsets) {
      const b = p + off;
      if (b > lastBeat) continue;
      const isLast = b >= lastBeat - 0.5;
      const type: BeatFlourishType = isLast
        ? 'spin'
        : off === 0 || off === 4
        ? 'spin'
        : off === 6 || off === 7
        ? 'leap'
        : 'glide';
      specs.push({ beat: b, type });
    }
    phraseIndex++;
  }

  return specs;
}

function buildCustomSynthChart(
  totalBeats: number,
  pattern: 'waltz' | 'pop' | 'syncopated' | 'double_time'
): BeatSpec[] {
  const specs: BeatSpec[] = [];
  const lastBeat = Math.max(12, totalBeats - 2);

  if (pattern === 'waltz') {
    // 3/4 graceful waltz phrasing
    for (let b = 3; b < Math.min(15, lastBeat); b += 3) {
      specs.push({ beat: b, type: b === 12 ? 'spin' : 'glide' });
      if (b + 2 < Math.min(15, lastBeat)) {
        specs.push({ beat: b + 2, type: 'glide' });
      }
    }
    let phraseIdx = 0;
    for (let p = 15; p <= lastBeat; p += 6) {
      const isChorus = phraseIdx % 3 === 1 || phraseIdx % 3 === 2;
      const offsets = isChorus ? [0, 1, 2, 3, 4, 4.5, 5] : [0, 1, 2, 3, 5];
      for (const off of offsets) {
        const b = p + off;
        if (b > lastBeat) continue;
        const type: BeatFlourishType =
          b >= lastBeat - 0.5 || off === 0 ? 'spin' : off === 3 ? 'leap' : 'glide';
        specs.push({ beat: b, type });
      }
      phraseIdx++;
    }
    return specs;
  }

  // 4/4 patterns: pop, syncopated, double_time
  const introEnd = Math.min(16, Math.floor(totalBeats * 0.16));
  for (let b = 2; b < introEnd; b += pattern === 'double_time' ? 1 : 2) {
    if (pattern === 'double_time' && b === 7) continue;
    specs.push({ beat: b, type: b >= introEnd - 2 ? 'spin' : 'glide' });
  }

  const verseOffsets =
    pattern === 'syncopated'
      ? [0, 0.5, 2, 3.5, 4, 5.5, 6, 6.5]
      : pattern === 'double_time'
      ? [0, 0.5, 1, 2, 2.5, 3, 4, 4.5, 5, 6, 6.5, 7]
      : [0, 1, 2, 3, 4, 6, 7];

  const chorusOffsets =
    pattern === 'syncopated'
      ? [0, 0.5, 1.5, 2, 3, 3.5, 4, 4.5, 6, 6.5, 7]
      : pattern === 'double_time'
      ? [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 6, 6.5, 7]
      : [0, 1, 2, 3, 4, 5, 6, 6.5, 7];

  let phraseIdx = 0;
  for (let p = Math.max(4, introEnd); p <= lastBeat; p += 8) {
    const isChorus = phraseIdx % 4 === 2 || phraseIdx % 4 === 3;
    const offsets = isChorus ? chorusOffsets : verseOffsets;
    for (const off of offsets) {
      const b = p + off;
      if (b > lastBeat) continue;
      const type: BeatFlourishType =
        b >= lastBeat - 0.5 || off === 0 || off === 4
          ? 'spin'
          : off === 3.5 || off === 7
          ? 'leap'
          : 'glide';
      specs.push({ beat: b, type });
    }
    phraseIdx++;
  }
  return specs;
}

function buildTourProgressiveChart(totalBeats: number, tourLevel: number): BeatSpec[] {
  const lv = Math.max(1, Math.min(55, tourLevel));
  const specs: BeatSpec[] = [];
  const lastBeat = Math.max(16, totalBeats - 2);
  const introEnd = Math.min(16, Math.max(8, Math.floor(totalBeats * 0.16)));

  // 1. Intro scales from relaxed 2-beat glides (Lv 1-18) to brisk 1-beat + syncopated lead-ins (Lv 35-55)
  const introStep = lv >= 36 ? 1 : 2;
  for (let b = 2; b < introEnd; b += introStep) {
    if (introStep === 1 && b === 7) continue;
    specs.push({
      beat: b,
      type: b >= introEnd - 2 ? 'spin' : lv >= 24 && b === introEnd - 4 ? 'leap' : 'glide',
    });
    if (lv >= 45 && b === introEnd - 3) {
      specs.push({ beat: b + 0.5, type: 'glide' });
    }
  }

  // 2. Progressive 8-beat phrase patterns escalating smoothly across 55 levels
  let verseOffsets: number[];
  let chorusOffsets: number[];

  if (lv <= 6) {
    // Gentle single beats with spacious breathing room
    verseOffsets = [0, 2, 4, 6];
    chorusOffsets = [0, 2, 3, 4, 6];
  } else if (lv <= 11) {
    // Chapter 1 late: steady quarter grooves
    verseOffsets = [0, 1, 2, 4, 6];
    chorusOffsets = [0, 1, 2, 4, 5, 6];
  } else if (lv <= 17) {
    // Chapter 2 early: full quarter grooves + first syncopated flourish
    verseOffsets = [0, 1, 2, 3, 4, 6, 7];
    chorusOffsets = [0, 1, 2, 3, 4, 5, 6, 6.5, 7];
  } else if (lv <= 22) {
    // Chapter 2 late: Northern Lights syncopated doubles
    verseOffsets = [0, 0.5, 2, 3, 4, 5.5, 6, 7];
    chorusOffsets = [0, 0.5, 2, 2.5, 3, 4, 5, 6, 6.5, 7];
  } else if (lv <= 28) {
    // Chapter 3 early: Starlight Gala waltz-triplet accents
    verseOffsets = [0, 1, 2, 2.5, 3, 4, 5, 6, 7];
    chorusOffsets = [0, 1, 2, 2.33, 2.67, 3, 4, 5, 6, 6.5, 7];
  } else if (lv <= 33) {
    // Chapter 3 late: sweeping syncopation + triplets
    verseOffsets = [0, 0.5, 1.5, 2, 3, 4, 4.5, 6, 6.5, 7];
    chorusOffsets = [0, 0.5, 1, 2, 2.33, 2.67, 3, 4, 4.5, 5, 6, 6.5, 7];
  } else if (lv <= 40) {
    // Chapter 4 early: Royal Ice Palace crisp double-beats
    verseOffsets = [0, 0.5, 1, 2, 2.5, 3, 4, 5, 5.5, 6, 7];
    chorusOffsets = [0, 0.5, 1, 2, 2.5, 3, 4, 4.5, 5, 6, 6.5, 7];
  } else if (lv <= 44) {
    // Chapter 4 late: energetic royal cascades
    verseOffsets = [0, 0.5, 1.5, 2, 2.5, 3, 4, 4.5, 5.5, 6, 6.5, 7];
    chorusOffsets = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 6, 6.5, 7];
  } else if (lv <= 50) {
    // Chapter 5 early: Grand Championship velocity runs
    verseOffsets = [0, 0.5, 1, 2, 2.5, 3, 3.5, 4, 5, 5.5, 6, 6.5, 7];
    chorusOffsets = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 4.5, 5, 5.5, 6, 6.5, 7];
  } else {
    // Chapter 5 apex (Lv 51-55): Virtuoso double-beat championship flurries
    verseOffsets = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 4.5, 5, 5.5, 6, 6.5, 7];
    chorusOffsets = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];
  }

  // Add subtle per-level variation so adjacent levels feel distinct
  const twistMod = lv % 3;
  let phraseIdx = 0;
  for (let p = introEnd; p <= lastBeat; p += 8) {
    const isFinale = p >= totalBeats * 0.82;
    const isChorus = isFinale || phraseIdx % 4 === 1 || phraseIdx % 4 === 2;
    const offsets = isChorus ? chorusOffsets : verseOffsets;

    for (const off of offsets) {
      const b = p + off;
      if (b > lastBeat) continue;
      // Add an extra syncopated accent on odd phrases for twist variation
      const isLast = b >= lastBeat - 0.5;
      let type: BeatFlourishType = 'glide';
      if (isLast || off === 0 || (off === 4 && (phraseIdx + twistMod) % 2 === 0)) {
        type = 'spin';
      } else if (off === 3 || off === 6.5 || off === 7 || off === 2.67) {
        type = 'leap';
      }
      specs.push({ beat: b, type });
    }
    phraseIdx++;
  }

  return specs;
}

function buildChallengeChart(
  totalBeats: number,
  variant: 'vortex' | 'clockwork' | 'hypernova'
): BeatSpec[] {
  const specs: BeatSpec[] = [];
  const lastBeat = Math.max(24, totalBeats - 2);

  // Brisk countdown intro with signature mini-burst lead-in
  for (let b = 2; b < 16; b += variant === 'hypernova' ? 1 : 2) {
    if (b === 7) continue;
    specs.push({ beat: b, type: b === 8 || b === 14 ? 'spin' : b === 15 ? 'leap' : 'glide' });
    if (b === 12 || b === 14) {
      specs.push({ beat: b + 0.5, type: 'glide' });
    }
  }

  const verseOffsets =
    variant === 'vortex'
      ? [0, 0.5, 1, 2, 2.5, 3, 4, 5, 5.5, 6, 6.5, 7]
      : variant === 'clockwork'
      ? [0, 1, 1.5, 2, 2.33, 2.67, 3, 4, 5, 5.5, 6, 6.5, 7]
      : [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 6, 6.5, 7];

  const chorusOffsets =
    variant === 'vortex'
      ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 4.5, 5, 6, 6.5, 7]
      : variant === 'clockwork'
      ? [0, 0.5, 1, 2, 2.33, 2.67, 3, 3.5, 4, 4.5, 5, 6, 6.33, 6.67, 7]
      : [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7];

  let phraseIdx = 0;
  for (let p = 16; p <= lastBeat; p += 8) {
    const isFinale = p >= totalBeats * 0.8;
    const isChorus = isFinale || phraseIdx % 4 === 1 || phraseIdx % 4 === 2;
    const offsets = isChorus ? chorusOffsets : verseOffsets;

    for (const off of offsets) {
      const b = p + off;
      if (b > lastBeat) continue;
      const isLast = b >= lastBeat - 0.5;
      let type: BeatFlourishType = 'glide';
      if (isLast || off === 0 || off === 4) {
        type = 'spin';
      } else if (off === 3 || off === 7 || off === 2.67 || off === 6.67) {
        type = 'leap';
      }
      specs.push({ beat: b, type });
    }
    phraseIdx++;
  }

  return specs;
}

/**
 * Converts a track's auto-generated choreography into editable CustomRoutineMarker entries.
 */
export function convertTrackAutoChartToMarkers(track: TrackDefinition): CustomRoutineMarker[] {
  const autoTrack: TrackDefinition = { ...track, customMarkers: undefined };
  const notes = createRoutineChart(autoTrack);
  return notes.map((n, idx) => {
    const isHold = Boolean(n.durationBeats && n.durationBeats > 0);
    return {
      id: `auto_${idx}_${Math.round(n.beat * 100)}`,
      beat: Math.round(n.beat * 100) / 100,
      kind: isHold ? 'hold' : 'tap',
      flourish: isHold ? 'spin' : n.type,
      durationBeats: isHold ? Math.round((n.durationBeats ?? 1.5) * 100) / 100 : undefined,
    };
  });
}

/**
 * Generates the complete rhythmic beat chart tightly aligned to the selected track's BPM & structure.
 */
export function createRoutineChart(track: TrackDefinition = getTrackById(DEFAULT_TRACK_ID)): BeatNote[] {
  const beatDuration = 60 / track.bpm;
  const offsetSec = track.offsetSec ?? 0;

  if (track.customMarkers && track.customMarkers.length > 0) {
    const sorted = [...track.customMarkers]
      .filter((m) => Number.isFinite(m.beat) && m.beat >= 0.25)
      .sort((a, b) => a.beat - b.beat);

    const customNotes: BeatNote[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const m = sorted[i];
      const time = m.beat * beatDuration + offsetSec;
      if (time < 0.25) continue;
      const isHold = m.kind === 'hold';
      const dur = isHold ? Math.max(0.5, Math.min(6.0, m.durationBeats ?? 1.5)) : undefined;
      const endBeat = isHold && dur ? m.beat + dur : undefined;
      const endTime = isHold && endBeat !== undefined ? endBeat * beatDuration + offsetSec : undefined;
      customNotes.push({
        id: customNotes.length,
        beat: m.beat,
        time,
        type: isHold ? 'spin' : m.flourish ?? 'glide',
        section: getSectionName(m.beat, track),
        judged: false,
        durationBeats: dur,
        endBeat,
        endTime,
        holdState: isHold ? 'pending' : undefined,
        holdProgress: isHold ? 0 : undefined,
      });
    }
    if (customNotes.length > 0) {
      return customNotes;
    }
  }

  let specs: BeatSpec[];

  switch (track.patternType) {
    case 'easy':
      specs = buildEasyChart(track.totalBeats);
      break;
    case 'fast':
      specs = buildFastChart(track.totalBeats);
      break;
    case 'master':
      specs = buildMasterChart(track.totalBeats);
      break;
    case 'syncopated_doubles':
      specs = buildSyncopatedDoublesChart(track.totalBeats);
      break;
    case 'waltz_triplets':
      specs = buildWaltzTripletsChart(track.totalBeats);
      break;
    case 'finale_flurries':
      specs = buildFinaleFlurriesChart(track.totalBeats);
      break;
    case 'challenge_vortex':
      specs = buildChallengeChart(track.totalBeats, 'vortex');
      break;
    case 'challenge_clockwork':
      specs = buildChallengeChart(track.totalBeats, 'clockwork');
      break;
    case 'challenge_hypernova':
      specs = buildChallengeChart(track.totalBeats, 'hypernova');
      break;
    case 'tour_progressive':
      specs = buildTourProgressiveChart(track.totalBeats, track.tourLevel ?? 1);
      break;
    case 'custom_easy':
      specs = buildCustomUploadChart(track.totalBeats, 'easy');
      break;
    case 'custom_standard':
      specs = buildCustomUploadChart(track.totalBeats, 'standard');
      break;
    case 'custom_fast':
      specs = buildCustomUploadChart(track.totalBeats, 'fast');
      break;
    case 'custom_waltz':
      specs = buildCustomSynthChart(track.totalBeats, 'waltz');
      break;
    case 'custom_pop':
      specs = buildCustomSynthChart(track.totalBeats, 'pop');
      break;
    case 'custom_syncopated':
      specs = buildCustomSynthChart(track.totalBeats, 'syncopated');
      break;
    case 'custom_double_time':
      specs = buildCustomSynthChart(track.totalBeats, 'double_time');
      break;
    default:
      specs = buildStandardChart();
      break;
  }

  const rawNotes: BeatNote[] = specs
    .sort((a, b) => a.beat - b.beat)
    .map((spec) => ({
      spec,
      time: spec.beat * beatDuration + offsetSec,
    }))
    .filter((entry) => entry.time >= 0.25)
    .map((entry, idx) => ({
      id: idx,
      beat: entry.spec.beat,
      time: entry.time,
      type: entry.spec.type,
      section: getSectionName(entry.spec.beat, track),
      judged: false,
    }));

  // Promote well-spaced phrase anchor notes into sustained Freestyle Spin hold notes
  // across Classic, Bonus, Tour, and Custom charts without colliding with subsequent tap beats.
  let lastHoldBeat = -999;
  let holdCount = 0;

  for (let i = 0; i < rawNotes.length; i++) {
    const note = rawNotes[i];
    const next = rawNotes[i + 1];
    const isLastNote = i === rawNotes.length - 1;
    const gapBeats = next ? next.beat - note.beat : Math.max(0, track.totalBeats - note.beat);

    // Require at least 8 beats between sustained holds (or allow finale flourish)
    const spacingOk = note.beat - lastHoldBeat >= 8 || isLastNote;
    if (!spacingOk) continue;

    if (isLastNote && gapBeats >= 1.5) {
      const dur = Math.min(2.0, Math.max(1.25, gapBeats - 0.35));
      note.type = 'spin';
      note.durationBeats = dur;
      note.endBeat = note.beat + dur;
      note.endTime = note.endBeat * beatDuration + offsetSec;
      note.holdState = 'pending';
      note.holdProgress = 0;
      lastHoldBeat = note.endBeat;
      holdCount++;
    } else if (note.type === 'spin' && gapBeats >= 1.75) {
      const dur = gapBeats >= 3.0 ? 2.0 : gapBeats >= 2.1 ? 1.35 : 1.05;
      note.durationBeats = dur;
      note.endBeat = note.beat + dur;
      note.endTime = note.endBeat * beatDuration + offsetSec;
      note.holdState = 'pending';
      note.holdProgress = 0;
      lastHoldBeat = note.endBeat;
      holdCount++;
    } else if (gapBeats >= 2.0 && note.beat >= 6) {
      // Also allow well-spaced non-spin phrase anchors (e.g. intro/bridge half-notes)
      const dur = gapBeats >= 3.0 ? 1.85 : 1.25;
      note.type = 'spin';
      note.durationBeats = dur;
      note.endBeat = note.beat + dur;
      note.endTime = note.endBeat * beatDuration + offsetSec;
      note.holdState = 'pending';
      note.holdProgress = 0;
      lastHoldBeat = note.endBeat;
      holdCount++;
    }
  }

  // On denser high-BPM / Master / late-Tour charts where gaps are mostly 0.5–1.0 beat,
  // carve 3–4 clean freestyle hold windows at spin phrase anchors so every track features holds.
  if (holdCount < 3 && rawNotes.length >= 16) {
    const toRemove = new Set<number>();
    let lastCarvedBeat = 6;
    for (let i = 0; i < rawNotes.length - 2; i++) {
      const note = rawNotes[i];
      if (toRemove.has(note.id) || note.durationBeats) continue;
      if (note.type !== 'spin' || note.beat - lastCarvedBeat < 16) continue;

      const dur = 1.4;
      const clearUntil = note.beat + dur + 0.55;
      for (let j = i + 1; j < rawNotes.length; j++) {
        if (rawNotes[j].beat < clearUntil) {
          toRemove.add(rawNotes[j].id);
        } else {
          break;
        }
      }
      note.durationBeats = dur;
      note.endBeat = note.beat + dur;
      note.endTime = note.endBeat * beatDuration + offsetSec;
      note.holdState = 'pending';
      note.holdProgress = 0;
      lastCarvedBeat = note.endBeat;
      holdCount++;
      if (holdCount >= 4) break;
    }

    if (toRemove.size > 0) {
      return rawNotes
        .filter((n) => !toRemove.has(n.id))
        .map((n, idx) => ({ ...n, id: idx }));
    }
  }

  return rawNotes;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function evalOval(beat: number, speedScale = 1.0): { x: number; y: number } {
  const t = (beat / (16 / speedScale)) * Math.PI * 2;
  return {
    x: 0.72 * Math.cos(t),
    y: 0.62 * Math.sin(t),
  };
}

function evalFigureEight(beat: number, speedScale = 1.0): { x: number; y: number } {
  const t = ((beat - 16) / (16 / speedScale)) * Math.PI * 2;
  return {
    x: 0.78 * Math.sin(t),
    y: 0.66 * Math.sin(t) * Math.cos(t) * 1.65,
  };
}

function evalStarlightRosette(beat: number, speedScale = 1.0): { x: number; y: number } {
  const t = ((beat - 48) / (16 / speedScale)) * Math.PI * 2;
  const r = 0.56 + 0.24 * Math.cos(3 * t);
  return {
    x: r * Math.cos(t) * 1.05,
    y: r * Math.sin(t) * 0.92,
  };
}

function evalAuroraSweep(beat: number, speedScale = 1.0): { x: number; y: number } {
  const t = ((beat - 80) / (16 / speedScale)) * Math.PI * 2;
  return {
    x: 0.74 * Math.cos(t),
    y: 0.58 * Math.sin(2 * t) * 0.85,
  };
}

function evalFinaleSpiral(beat: number, speedScale = 1.0): { x: number; y: number } {
  const progress = Math.max(0, Math.min(1, (beat - 96) / 14));
  const t = ((beat - 96) / (10 / speedScale)) * Math.PI * 2;
  const shrink = 1 - smoothstep(0.55, 1.0, progress) * 0.88;
  return {
    x: 0.75 * shrink * Math.cos(t),
    y: 0.62 * shrink * Math.sin(t),
  };
}

function evalRawPosition(beat: number, totalBeats: number, pathSpeedScale = 1.0): { x: number; y: number } {
  // Title / idle preview loops gently on a figure-eight
  if (beat < 0) {
    const t = (-beat / 14) * Math.PI * 2;
    return {
      x: 0.68 * Math.sin(t),
      y: 0.56 * Math.sin(2 * t),
    };
  }

  // For long uploaded tracks (>160 beats), loop choreography smoothly at natural skating speed
  // and enter the center finale spiral during the final 16 beats
  let mappedBeat: number;
  if (totalBeats > 160) {
    const remaining = totalBeats - beat;
    if (remaining <= 16) {
      mappedBeat = 96 + (16 - Math.max(0, remaining));
    } else {
      mappedBeat = beat % 96;
    }
  } else {
    // Scale beat proportionally to the canonical 112-beat choreography so every track ends in the center spiral
    mappedBeat = (beat / Math.max(1, totalBeats)) * 112;
  }

  const pOval = evalOval(mappedBeat, pathSpeedScale);
  const pFig8 = evalFigureEight(mappedBeat, pathSpeedScale);
  const pRosette = evalStarlightRosette(mappedBeat, pathSpeedScale);
  const pAurora = evalAuroraSweep(mappedBeat, pathSpeedScale);
  const pFinale = evalFinaleSpiral(mappedBeat, pathSpeedScale);

  const w1 = smoothstep(14, 17, mappedBeat);
  const w2 = smoothstep(46, 49, mappedBeat);
  const w3 = smoothstep(78, 81, mappedBeat);
  const w4 = smoothstep(94, 97, mappedBeat);

  let x = pOval.x * (1 - w1) + pFig8.x * w1;
  let y = pOval.y * (1 - w1) + pFig8.y * w1;

  x = x * (1 - w2) + pRosette.x * w2;
  y = y * (1 - w2) + pRosette.y * w2;

  x = x * (1 - w3) + pAurora.x * w3;
  y = y * (1 - w3) + pAurora.y * w3;

  x = x * (1 - w4) + pFinale.x * w4;
  y = y * (1 - w4) + pFinale.y * w4;

  return { x, y };
}

/**
 * Deterministic skater position & heading on the rink for any musical beat.
 */
export function getSkaterPose(beat: number, totalBeats = 112, pathSpeedScale = 1.0): SkaterPose {
  const p0 = evalRawPosition(beat, totalBeats, pathSpeedScale);
  const eps = 0.02;
  const p1 = evalRawPosition(beat + eps, totalBeats, pathSpeedScale);
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const speed = Math.hypot(dx, dy) / eps;
  const angle = speed > 0.0001 ? Math.atan2(dy, dx) : 0;
  return {
    x: p0.x,
    y: p0.y,
    angle,
    speed,
  };
}
