// Striker's Cup — shared constants: canvas, pitch geometry, teams, timing and physics.
// One clear job: every number the rest of the game agrees on lives here.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const STEP = 1 / 60;

/** The pitch rectangle, in canvas pixels. Goals sit on its left and right edges. */
export const PITCH = { x: 100, y: 64, width: 1080, height: 648 };
export const PITCH_CENTER_X = PITCH.x + PITCH.width / 2;
export const PITCH_CENTER_Y = PITCH.y + PITCH.height / 2;

/** Goal-mouth half height, penalty-box depth/height, goal-area depth/height. */
export const GOAL_HALF = 78;
export const BOX_DEPTH = 132;
export const BOX_HEIGHT = 360;
export const AREA_DEPTH = 56;
export const AREA_HEIGHT = 210;
export const SPOT_DISTANCE = 96;
export const CENTRE_CIRCLE_R = 82;
export const CORNER_ARC_R = 14;

/** Real seconds of play in a match; the clock shows a full 90 minutes over this span. */
export const MATCH_SECONDS = 150;
export const GAME_MINUTES = 90;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Azure Coast',
    short: 'AZR',
    color: '#2f8fe8',
    dark: '#1b5ea6',
    trim: '#ffffff',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'Ember Rovers',
    short: 'EMB',
    color: '#e8492f',
    dark: '#a92e1c',
    trim: '#ffd23e',
    attacksRight: false,
  },
};

/** Player numbers and first names, in formation order: GK, DF, DF, MF, MF, MF, FW. */
export const SQUADS = {
  home: [
    { number: 1, name: 'Ash', role: 'GK' },
    { number: 4, name: 'Bram', role: 'DF' },
    { number: 5, name: 'Cole', role: 'DF' },
    { number: 8, name: 'Dane', role: 'MF' },
    { number: 10, name: 'Ezra', role: 'MF' },
    { number: 7, name: 'Finn', role: 'MF' },
    { number: 9, name: 'Gus', role: 'FW' },
  ],
  away: [
    { number: 1, name: 'Hugo', role: 'GK' },
    { number: 3, name: 'Ivo', role: 'DF' },
    { number: 6, name: 'Jude', role: 'DF' },
    { number: 8, name: 'Kai', role: 'MF' },
    { number: 11, name: 'Leo', role: 'MF' },
    { number: 7, name: 'Milo', role: 'MF' },
    { number: 9, name: 'Nico', role: 'FW' },
  ],
};

/** Formation spots as fractions of the pitch, measured from the team's own goal. */
export const FORMATION = [
  { x: 0.05, y: 0.5 },
  { x: 0.2, y: 0.28 },
  { x: 0.2, y: 0.72 },
  { x: 0.42, y: 0.22 },
  { x: 0.45, y: 0.5 },
  { x: 0.42, y: 0.78 },
  { x: 0.64, y: 0.5 },
];

export const PLAYER_RADIUS = 11;
export const BALL_RADIUS = 7;
export const BASE_SPEED = 168;
export const SPRINT_MULTIPLIER = 1.38;
export const DRIBBLE_MULTIPLIER = 0.92;
export const STAMINA_MAX = 100;
export const SPRINT_DRAIN = 22;
export const STAMINA_REGEN = 11;
export const TIRED_BELOW = 25;

export const PASS_SPEED = 560;
export const SHOT_BASE_SPEED = 720;
export const SHOT_MAX_SPEED = 940;
export const BALL_FRICTION = 0.4;
export const BALL_BOUNCE = 0.55;
export const GRAVITY = 520;

export const GOAL_CELEBRATION_SECONDS = 2.6;
export const KICKOFF_TOAST_SECONDS = 1.4;
