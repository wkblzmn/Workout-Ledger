export const QUICK_SET_TAGS = [
  'Clean',
  'Knees',
  '4s Tempo',
  'RPE 7',
  'RPE 8',
  'RPE 9',
  'PR',
  'Warmup',
  'Drop'
];

export const EXERCISE_LIBRARY = [
  // Floor / Bodyweight
  { name: 'Tempo Push-Ups', trackingType: 'reps', perSide: false, muscleGroup: 'Chest', restSeconds: 120, targetSets: 4, targetReps: '6–8', formCues: 'Tight high plank, elbows at 45°, 3-sec lower, 1-sec pause at bottom.' },
  { name: 'Wide Push-Ups', trackingType: 'reps', perSide: false, muscleGroup: 'Chest', restSeconds: 90, targetSets: 4, targetReps: '6–10', formCues: 'Hands wider than shoulders, fingers slightly turned out, squeeze chest at top.' },
  { name: 'Archer Shift Push-Ups', trackingType: 'reps', perSide: true, muscleGroup: 'Chest', restSeconds: 90, targetSets: 3, targetReps: '6–8 / side', formCues: 'Wide stance, shift weight onto one arm while keeping the other nearly straight.' },
  { name: 'Diamond Push-Ups', trackingType: 'reps', perSide: false, muscleGroup: 'Triceps', restSeconds: 120, targetSets: 4, targetReps: '5–8', formCues: 'Hands close under chest forming a diamond, elbows tucked to ribs.' },
  { name: 'Floor Tricep Extensions', trackingType: 'reps', perSide: false, muscleGroup: 'Triceps', restSeconds: 90, targetSets: 4, targetReps: '8–12', formCues: 'Forearm plank from knees, press palms down to straighten elbows, lower slowly.' },
  { name: 'Floor Isometric Leg Curls', trackingType: 'reps', perSide: true, muscleGroup: 'Biceps', restSeconds: 90, targetSets: 4, targetReps: '8–10 / arm', formCues: 'Hook hand behind bent thigh/shin, resist with leg for 3 sec up and 3 sec down.' },
  { name: 'Prone Floor Y-W Pulls', trackingType: 'reps', perSide: false, muscleGroup: 'Back', restSeconds: 60, targetSets: 3, targetReps: '12', formCues: 'Lie face-down, lift chest slightly, pull elbows back toward ribs.' },
  { name: 'Hollow Body Hold', trackingType: 'time', perSide: false, muscleGroup: 'Core', restSeconds: 60, targetSets: 4, targetReps: '20–40 sec', formCues: 'Press lower back flat into the floor, lift shoulder blades, arms overhead, legs low.' },
  { name: 'Lying Leg Raises', trackingType: 'reps', perSide: false, muscleGroup: 'Core', restSeconds: 60, targetSets: 4, targetReps: '10–15', formCues: 'Hands slightly under glutes, raise to 90°, lower over 3 sec before back arches.' },
  { name: 'Slow Bicycle Crunches', trackingType: 'reps', perSide: false, muscleGroup: 'Core', restSeconds: 60, targetSets: 3, targetReps: '16–20 total', formCues: 'Fingertips lightly behind ears, hold a 1-sec squeeze per twist at half speed.' },
  { name: 'Pike Push-Ups', trackingType: 'reps', perSide: false, muscleGroup: 'Shoulders', restSeconds: 90, targetSets: 4, targetReps: '6–10', formCues: 'Hips high in an inverted V, lower head forward between hands.' },
  { name: 'Plank', trackingType: 'time', perSide: false, muscleGroup: 'Core', restSeconds: 60, targetSets: 3, targetReps: '45–60 sec', formCues: 'Squeeze glutes and quads, ribs tucked down, straight line head to heels.' },
  { name: 'Bodyweight Squats', trackingType: 'reps', perSide: false, muscleGroup: 'Legs', restSeconds: 60, targetSets: 3, targetReps: '15–20', formCues: 'Chest tall, knees track over toes, controlled descent.' },
  { name: 'Bulgarian Split Squats', trackingType: 'reps', perSide: true, muscleGroup: 'Legs', restSeconds: 90, targetSets: 3, targetReps: '8–12 / side', formCues: 'Rear foot elevated, torso slightly forward, drive through front midfoot.' },
  { name: 'Pull-Ups', trackingType: 'reps', perSide: false, muscleGroup: 'Back', restSeconds: 120, targetSets: 4, targetReps: '5–10', formCues: 'Dead hang start, drive elbows down toward hips, chin clear over bar.' },
  { name: 'Dips', trackingType: 'reps', perSide: false, muscleGroup: 'Chest', restSeconds: 120, targetSets: 3, targetReps: '6–12', formCues: 'Slight forward lean for chest, upright for triceps, full control at bottom.' },
  { name: 'Low-Impact Conditioning', trackingType: 'time', perSide: false, muscleGroup: 'Conditioning', restSeconds: 60, targetSets: 1, targetReps: '15–20 min', formCues: 'Rotate steady rounds of mountain climbers, plank shoulder taps, and squats/lunges.' },
  { name: 'Active Movement & Mobility', trackingType: 'time', perSide: false, muscleGroup: 'Mobility', restSeconds: 60, targetSets: 1, targetReps: '30–45 min', formCues: 'Light restorative walk, joint circles, thoracic & hip openers.' },

  // Gym / Weighted
  { name: 'Barbell Bench Press', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Chest', restSeconds: 150, targetSets: 4, targetReps: '6–8', formCues: 'Retract shoulder blades, arch lightly, lower bar to mid-chest, drive feet.' },
  { name: 'Incline Dumbbell Press', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Chest', restSeconds: 120, targetSets: 3, targetReps: '8–12', formCues: '30° bench incline, elbows ~45°, full stretch at bottom.' },
  { name: 'Cable Chest Fly', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Chest', restSeconds: 90, targetSets: 3, targetReps: '12–15', formCues: 'Soft elbow bend, bring hands together in a hugging arc, squeeze.' },
  { name: 'Overhead Press', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Shoulders', restSeconds: 120, targetSets: 3, targetReps: '6–10', formCues: 'Brace core and glutes, press straight overhead without lower back hyperextension.' },
  { name: 'Dumbbell Lateral Raises', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Shoulders', restSeconds: 60, targetSets: 3, targetReps: '12–15', formCues: 'Lead slightly with elbows in the scapular plane, control the negative.' },
  { name: 'Lat Pulldown', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Back', restSeconds: 90, targetSets: 4, targetReps: '8–12', formCues: 'Pull elbows down toward pockets, pause at upper chest, full overhead stretch.' },
  { name: 'Seated Cable Row', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Back', restSeconds: 90, targetSets: 4, targetReps: '8–12', formCues: 'Keep torso steady, pull handle to lower ribs, squeeze shoulder blades.' },
  { name: 'Dumbbell Row', trackingType: 'weight_reps', perSide: true, muscleGroup: 'Back', restSeconds: 90, targetSets: 3, targetReps: '8–12 / arm', formCues: 'Brace on bench, pull dumbbell toward hip rather than straight up.' },
  { name: 'Face Pulls', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Shoulders', restSeconds: 60, targetSets: 3, targetReps: '15–20', formCues: 'Pull rope toward forehead with external rotation, thumbs pointing back.' },
  { name: 'Barbell Squat', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Legs', restSeconds: 180, targetSets: 4, targetReps: '5–8', formCues: 'Brace hard, break at hips and knees together, drive evenly through midfoot.' },
  { name: 'Romanian Deadlift', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Legs', restSeconds: 150, targetSets: 3, targetReps: '8–10', formCues: 'Soft knee bend, push hips straight back keeping bar close to thighs, feel hamstrings.' },
  { name: 'Leg Press', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Legs', restSeconds: 120, targetSets: 3, targetReps: '10–12', formCues: 'Keep lower back glued to pad, control depth without locking knees harshly.' },
  { name: 'Leg Curls', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Legs', restSeconds: 90, targetSets: 3, targetReps: '10–15', formCues: 'Hips pressed into pad, full squeeze at peak contraction, slow lower.' },
  { name: 'Standing Calf Raises', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Legs', restSeconds: 60, targetSets: 3, targetReps: '12–15', formCues: '2-sec pause in the bottom stretch, full push onto big toes.' },
  { name: 'Cable Tricep Pushdowns', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Triceps', restSeconds: 60, targetSets: 3, targetReps: '10–15', formCues: 'Pin elbows to sides, extend cleanly without rocking shoulders.' },
  { name: 'Dumbbell Bicep Curls', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Biceps', restSeconds: 60, targetSets: 3, targetReps: '10–12', formCues: 'Supinate wrists as you curl, keep elbows stationary, 3-sec lowering.' },
  { name: 'Hammer Curls', trackingType: 'weight_reps', perSide: false, muscleGroup: 'Biceps', restSeconds: 60, targetSets: 3, targetReps: '10–12', formCues: 'Neutral grip, controlled reps without swinging torso.' },
  { name: 'Treadmill Walk / Run', trackingType: 'distance_time', perSide: false, muscleGroup: 'Cardio', restSeconds: 60, targetSets: 1, targetReps: '20–30 min', formCues: 'Maintain steady Zone 2 nasal breathing pace or planned intervals.' },
  { name: 'Outdoor Run', trackingType: 'distance_time', perSide: false, muscleGroup: 'Cardio', restSeconds: 60, targetSets: 1, targetReps: '5 km', formCues: 'Relaxed shoulders, light cadence.' }
];

export const ROUTINE_PRESETS = [
  {
    id: 'preset-gym-push',
    badge: 'Gym',
    name: 'Gym — Push (Chest, Shoulders, Triceps)',
    shortCode: 'Push',
    category: 'Gym',
    description: 'Classic gym push workout ready for weighted progressive overload.',
    targetDurationMin: 65,
    warmup: [
      { id: 'gp-w1', text: '5 min incline walk or light rowing' },
      { id: 'gp-w2', text: 'Band pull-aparts & shoulder dislocates' },
      { id: 'gp-w3', text: '2 light warm-up sets on first compound press' }
    ],
    exercises: [
      { name: 'Barbell Bench Press', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 4, targetReps: '6–8', restSeconds: 150, muscleGroup: 'Chest', formCues: 'Retract shoulder blades, controlled touch to chest, explosive drive.' },
      { name: 'Incline Dumbbell Press', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '8–12', restSeconds: 120, muscleGroup: 'Chest', formCues: '30° incline, full stretch at bottom.' },
      { name: 'Overhead Press', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '8–10', restSeconds: 120, muscleGroup: 'Shoulders', formCues: 'Tight core & glutes, press straight overhead.' },
      { name: 'Dumbbell Lateral Raises', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '12–15', restSeconds: 60, muscleGroup: 'Shoulders', formCues: 'Raise slightly forward in scapular plane, control descent.' },
      { name: 'Cable Tricep Pushdowns', section: 'finisher', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '10–15', restSeconds: 60, muscleGroup: 'Triceps', formCues: 'Keep elbows pinned, full extension.' }
    ],
    cooldown: [
      { id: 'gp-c1', text: 'Doorway chest & anterior shoulder stretch' },
      { id: 'gp-c2', text: 'Overhead tricep stretch' }
    ]
  },
  {
    id: 'preset-gym-pull',
    badge: 'Gym',
    name: 'Gym — Pull (Back, Rear Delts, Biceps)',
    shortCode: 'Pull',
    category: 'Gym',
    description: 'Vertical & horizontal pulling with rear delt and arm work.',
    targetDurationMin: 65,
    warmup: [
      { id: 'gpl-w1', text: '5 min easy cardio' },
      { id: 'gpl-w2', text: 'Scapular hangs & light band rows' }
    ],
    exercises: [
      { name: 'Lat Pulldown', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 4, targetReps: '8–12', restSeconds: 120, muscleGroup: 'Back', formCues: 'Drive elbows down toward pockets, brief pause at upper chest.' },
      { name: 'Seated Cable Row', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 4, targetReps: '8–12', restSeconds: 90, muscleGroup: 'Back', formCues: 'Pull to lower ribs, avoid excessive torso swing.' },
      { name: 'Face Pulls', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '15–20', restSeconds: 60, muscleGroup: 'Shoulders', formCues: 'External rotation at forehead height.' },
      { name: 'Dumbbell Bicep Curls', section: 'finisher', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '10–12', restSeconds: 60, muscleGroup: 'Biceps', formCues: 'Controlled eccentric, elbows steady.' },
      { name: 'Hammer Curls', section: 'finisher', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '10–12', restSeconds: 60, muscleGroup: 'Biceps', formCues: 'Neutral grip, squeeze forearms & brachialis.' }
    ],
    cooldown: [
      { id: 'gpl-c1', text: 'Dead hang lat stretch (30 sec)' },
      { id: 'gpl-c2', text: "Child's pose with side reach" }
    ]
  },
  {
    id: 'preset-gym-legs',
    badge: 'Gym',
    name: 'Gym — Legs & Core',
    shortCode: 'Legs',
    category: 'Gym',
    description: 'Lower body strength session with squat, hinge, and core stability.',
    targetDurationMin: 70,
    warmup: [
      { id: 'gl-w1', text: '5 min cycling or brisk incline walk' },
      { id: 'gl-w2', text: 'Leg swings, hip openers, bodyweight squats' }
    ],
    exercises: [
      { name: 'Barbell Squat', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 4, targetReps: '5–8', restSeconds: 180, muscleGroup: 'Legs', formCues: 'Brace core, smooth depth, drive evenly through midfoot.' },
      { name: 'Romanian Deadlift', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '8–10', restSeconds: 150, muscleGroup: 'Legs', formCues: 'Hinge at hips keeping bar close to legs.' },
      { name: 'Leg Press', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '10–12', restSeconds: 120, muscleGroup: 'Legs', formCues: 'Lower back stays flat on pad.' },
      { name: 'Leg Curls', section: 'main', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '10–15', restSeconds: 90, muscleGroup: 'Legs', formCues: 'Controlled lower, full hamstring squeeze.' },
      { name: 'Standing Calf Raises', section: 'finisher', trackingType: 'weight_reps', perSide: false, targetSets: 3, targetReps: '12–15', restSeconds: 60, muscleGroup: 'Legs', formCues: 'Pause 2 sec at bottom stretch.' },
      { name: 'Hollow Body Hold', section: 'finisher', trackingType: 'time', perSide: false, targetSets: 3, targetReps: '30–45 sec', restSeconds: 60, muscleGroup: 'Core', formCues: 'Lower back glued to floor.' }
    ],
    cooldown: [
      { id: 'gl-c1', text: 'Quad & hip flexor couch stretch' },
      { id: 'gl-c2', text: 'Hamstring & glute pigeon stretch' }
    ]
  },
  {
    id: 'preset-cardio',
    badge: 'Cardio',
    name: 'Cardio & Conditioning',
    shortCode: 'Cardio',
    category: 'Cardio',
    description: 'Flexible Zone 2 cardio, intervals, or bodyweight conditioning.',
    targetDurationMin: 35,
    warmup: [
      { id: 'gc-w1', text: '5 min easy warm-up pace & ankle mobility' }
    ],
    exercises: [
      { name: 'Treadmill Walk / Run', section: 'main', trackingType: 'distance_time', perSide: false, targetSets: 1, targetReps: '25–30 min', restSeconds: 60, muscleGroup: 'Cardio', formCues: 'Steady breathing rhythm.' },
      { name: 'Plank', section: 'finisher', trackingType: 'time', perSide: false, targetSets: 3, targetReps: '45–60 sec', restSeconds: 45, muscleGroup: 'Core', formCues: 'Tight glutes, neutral neck.' }
    ],
    cooldown: [
      { id: 'gc-c1', text: 'Slow nasal breathing & calf stretch' }
    ]
  }
];
