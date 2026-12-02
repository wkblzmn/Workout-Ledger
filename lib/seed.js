export const STANDARD_FLOOR_WARMUP = [
  { id: 'wu-1', text: 'Wrist circles & tabletop wrist rocks' },
  { id: 'wu-2', text: 'Arm circles (forward and backward)' },
  { id: 'wu-3', text: 'Scapular (shoulder blade) push-ups' },
  { id: 'wu-4', text: '1 easy set of knee push-ups to prime the joints' }
];

export const STANDARD_FLOOR_COOLDOWN = [
  { id: 'cd-1', text: 'Floor or doorway chest stretch' },
  { id: 'cd-2', text: "Child's pose" },
  { id: 'cd-3', text: 'Forearm and wrist stretches' },
  { id: 'cd-4', text: 'Slow nasal breathing to bring heart rate down' }
];

export const DEFAULT_BENCHMARKS = [
  {
    id: 'bench_tempo_pushups',
    name: 'Clean Tempo Push-Ups (Max)',
    unit: 'reps',
    placeholder: 'e.g. 10'
  },
  {
    id: 'bench_hollow_hold',
    name: 'Hollow Hold (Sec)',
    unit: 'sec',
    placeholder: 'e.g. 35'
  }
];

export const DEFAULT_PROGRESSION_RULES = [
  'Do not rush to add exercises — first master clean reps with zero hip sag or elbow flare.',
  'Once you complete the top end of a rep range across all sets with full control, add 1–2 reps per set.',
  'Or slow the lowering (eccentric) phase to 4 seconds for deeper control.',
  'Or add a 5th working set on your primary movement before switching variations or adding load.'
];

export const STARTER_TEMPLATES = [
  {
    key: 'dayA',
    name: 'Day A — Chest Push',
    shortCode: 'Day A',
    category: 'Bodyweight',
    description: 'Floor-only chest push + 2 sets Hollow Body Hold finisher.',
    targetDurationMin: 75,
    sortOrder: 0,
    warmup: STANDARD_FLOOR_WARMUP,
    exercises: [
      {
        id: 'ex-tempo-pushups',
        name: 'Tempo Push-Ups',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 4,
        targetReps: '6–8',
        restSeconds: 120,
        tempo: '3-1-1',
        muscleGroup: 'Chest',
        formCues:
          'Tight high plank, elbows at 45°, 3-sec lower, 1-sec pause at bottom. Drop to knees if hips sag before rep 6.'
      },
      {
        id: 'ex-wide-pushups',
        name: 'Wide Push-Ups',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 4,
        targetReps: '6–10',
        restSeconds: 90,
        tempo: '3-0-1',
        muscleGroup: 'Chest',
        formCues:
          'Hands wider than shoulders, fingers slightly turned out, squeeze chest at top. Use knees + 3-sec lower if fatigued.'
      },
      {
        id: 'ex-archer-shift',
        name: 'Archer Shift Push-Ups',
        section: 'main',
        trackingType: 'reps',
        perSide: true,
        targetSets: 3,
        targetReps: '6–8 / side',
        restSeconds: 90,
        tempo: '2-1-1',
        muscleGroup: 'Chest',
        formCues:
          'Start on knees in a wide stance, shift weight onto one arm while keeping the other nearly straight. Progress to toes once solid.'
      },
      {
        id: 'ex-finisher-hollow',
        name: 'Hollow Body Hold',
        section: 'finisher',
        trackingType: 'time',
        perSide: false,
        targetSets: 2,
        targetReps: '20–40 sec',
        restSeconds: 60,
        tempo: '',
        muscleGroup: 'Core',
        formCues:
          'Press lower back flat into the floor, lift shoulder blades, extend arms overhead and legs low. Bend knees if lower back lifts.'
      }
    ],
    cooldown: STANDARD_FLOOR_COOLDOWN
  },
  {
    key: 'dayB',
    name: 'Day B — Arms & Pull',
    shortCode: 'Day B',
    category: 'Bodyweight',
    description: 'Triceps, biceps & upper-back balance + 2 sets Slow Bicycle Crunches.',
    targetDurationMin: 75,
    sortOrder: 1,
    warmup: STANDARD_FLOOR_WARMUP,
    exercises: [
      {
        id: 'ex-diamond-pushups',
        name: 'Diamond Push-Ups',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 4,
        targetReps: '5–8',
        restSeconds: 120,
        tempo: '3-1-1',
        muscleGroup: 'Triceps',
        formCues:
          'Hands close under chest (thumbs & index fingers forming a diamond), elbows tucked to ribs. Widen 2–3 inches or drop to knees if needed.'
      },
      {
        id: 'ex-floor-tricep-ext',
        name: 'Floor Tricep Extensions',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 4,
        targetReps: '8–12',
        restSeconds: 90,
        tempo: '3-0-1',
        muscleGroup: 'Triceps',
        formCues:
          'Forearm plank from knees, press palms down to straighten elbows, lower slowly. Fold a towel under elbows; walk knees back to make it harder.'
      },
      {
        id: 'ex-iso-leg-curls',
        name: 'Floor Isometric Leg Curls',
        section: 'main',
        trackingType: 'reps',
        perSide: true,
        targetSets: 4,
        targetReps: '8–10 / arm',
        restSeconds: 90,
        tempo: '3-0-3',
        muscleGroup: 'Biceps',
        formCues:
          'Sit or lie back, hook working hand behind bent thigh/shin, and resist with your leg for 3 sec up and 3 sec down.'
      },
      {
        id: 'ex-prone-yw',
        name: 'Prone Floor Y-W Pulls',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 3,
        targetReps: '12',
        restSeconds: 60,
        tempo: '2-1-2',
        muscleGroup: 'Back',
        formCues:
          'Lie face-down, lift chest slightly, and pull elbows back toward ribs to balance all the pushing work and protect shoulders.'
      },
      {
        id: 'ex-finisher-bicycle',
        name: 'Slow Bicycle Crunches',
        section: 'finisher',
        trackingType: 'reps',
        perSide: false,
        targetSets: 2,
        targetReps: '16–20 total',
        restSeconds: 60,
        tempo: '1s squeeze',
        muscleGroup: 'Core',
        formCues:
          'Fingertips lightly behind ears (no neck pulling). Hold a 1-sec squeeze per twist at half normal speed.'
      }
    ],
    cooldown: STANDARD_FLOOR_COOLDOWN
  },
  {
    key: 'dayC',
    name: 'Day C — Core & Abs',
    shortCode: 'Day C',
    category: 'Core',
    description: 'Deep core & abs block + 15–20 min Low-Impact Conditioning.',
    targetDurationMin: 70,
    sortOrder: 2,
    warmup: STANDARD_FLOOR_WARMUP,
    exercises: [
      {
        id: 'ex-hollow-main',
        name: 'Hollow Body Hold',
        section: 'main',
        trackingType: 'time',
        perSide: false,
        targetSets: 4,
        targetReps: '20–40 sec',
        restSeconds: 60,
        tempo: '',
        muscleGroup: 'Core',
        formCues:
          'Press lower back flat into the floor, lift shoulder blades, extend arms overhead and legs low. Bend knees if lower back lifts.'
      },
      {
        id: 'ex-leg-raises',
        name: 'Lying Leg Raises',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 4,
        targetReps: '10–15',
        restSeconds: 60,
        tempo: '3-0-1',
        muscleGroup: 'Core',
        formCues:
          'Hands slightly under glutes, raise legs to 90°, lower over 3 sec stopping before back arches. Keep a slight knee bend if hip flexors take over.'
      },
      {
        id: 'ex-bicycle-main',
        name: 'Slow Bicycle Crunches',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 3,
        targetReps: '16–20 total',
        restSeconds: 60,
        tempo: '1s squeeze',
        muscleGroup: 'Core',
        formCues:
          'Fingertips lightly behind ears (no neck pulling). Hold a 1-sec squeeze per twist at half normal speed.'
      },
      {
        id: 'ex-low-impact-cond',
        name: 'Low-Impact Conditioning',
        section: 'finisher',
        trackingType: 'time',
        perSide: false,
        targetSets: 1,
        targetReps: '15–20 min',
        restSeconds: 60,
        tempo: 'steady',
        muscleGroup: 'Conditioning',
        formCues:
          'Rotate steady rounds of mountain climbers, plank shoulder taps, and bodyweight squats or lunges.'
      }
    ],
    cooldown: STANDARD_FLOOR_COOLDOWN
  },
  {
    key: 'dayD',
    name: 'Active Movement & Mobility',
    shortCode: 'Recovery',
    category: 'Recovery',
    description: 'Friday active recovery (30–45 min) + 2–3 easy sub-maximal push-up sets.',
    targetDurationMin: 40,
    sortOrder: 3,
    warmup: [
      { id: 'rwu-1', text: 'Gentle neck, shoulder & thoracic rotations' },
      { id: 'rwu-2', text: 'Wrist circles & cat-cow spine mobility' }
    ],
    exercises: [
      {
        id: 'ex-active-mobility',
        name: 'Active Movement & Mobility',
        section: 'main',
        trackingType: 'time',
        perSide: false,
        targetSets: 1,
        targetReps: '30–45 min',
        restSeconds: 60,
        tempo: 'easy',
        muscleGroup: 'Mobility',
        formCues:
          'Brisk walk, easy mobility flows, hip & thoracic openers, light stretching. Keep effort restorative.'
      },
      {
        id: 'ex-submax-pushups',
        name: 'Easy Sub-Maximal Push-Ups',
        section: 'finisher',
        trackingType: 'reps',
        perSide: false,
        targetSets: 3,
        targetReps: '4–6',
        restSeconds: 90,
        tempo: 'clean',
        muscleGroup: 'Chest',
        formCues:
          '2–3 crisp, easy sub-maximal sets stopping far from failure to groove strict push-up mechanics.'
      }
    ],
    cooldown: STANDARD_FLOOR_COOLDOWN
  }
];
