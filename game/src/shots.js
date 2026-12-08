// Striker's Cup — staged screenshot scenes. Each one plays the real rules forward from a
// fresh match for a fixed time, steered by the same autopilot that drives the AI, so every
// frame is what a short real game looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_GOAL, stepMatch } from './match.js';
import { autopilotInput } from './ai.js';
import { ballSpeed, kickBall } from './ball.js';
import { SCREEN_FULLTIME, SCREEN_PLAY } from './render.js';

const COVER_SECONDS = 24;
const ATTACK_LIMIT_SECONDS = 60;
const GOAL_LIMIT_SECONDS = 150;

/** Advance the match with the autopilot driving the home carrier. */
function simulate(state, seconds, until) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(state, state.random);
    input.switch = false;
    input.mouse = null;
    const events = stepMatch(state, input, STEP);
    if (until && until(state, events)) return true;
  }
  return false;
}

/** A shot in flight: the home forward strikes from the edge of the box, ball rising. */
function forceAttackSetup(state) {
  const forward = state.players.find((p) => p.team === 'home' && p.role === 'FW');
  const ball = state.ball;
  forward.x = 880;
  forward.y = 388 + 60;
  forward.vx = 0;
  forward.vy = 0;
  ball.owner = null;
  ball.x = forward.x + 16;
  ball.y = forward.y;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouch = forward;
  kickBall(ball, ball.x, ball.y, 1180, 388 - 40, 780, 210, 70);
  ball.shotBy = 'home';
  simulate(state, 0.15);
}

/** Force a goal: roll the ball over the away goal line from close range. */
function forceGoal(state) {
  const forward = state.players.find((p) => p.team === 'home' && p.role === 'FW');
  const ball = state.ball;
  ball.owner = null;
  ball.x = 1140;
  ball.y = 388;
  ball.z = 0;
  ball.vz = 0;
  ball.lastTouch = forward;
  kickBall(ball, ball.x, ball.y, 1200, 388, 520, 0, 0);
  ball.shotBy = 'home';
  simulate(state, 0.2);
}

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * Scenes: cover (mid-match), attack (a shot in flight), goal (celebration), fulltime.
 */
export function stageShot(name, state) {
  if (name === 'attack') {
    const shotInFlight = (s) => !s.ball.owner && s.ball.shotBy && ballSpeed(s.ball) > 500;
    const found = simulate(state, ATTACK_LIMIT_SECONDS, shotInFlight);
    if (found) simulate(state, 0.12);
    else forceAttackSetup(state);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    const scored = simulate(state, GOAL_LIMIT_SECONDS, (s, events) => (events & EVENT_GOAL) !== 0);
    if (!scored) forceGoal(state);
    // Hold the celebration mid-banner: the flash has passed, GOAL! is up, the crowd is jumping.
    if (state.phase === 'goal') state.goalTimer = 1.6;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'fulltime') {
    simulate(state, 400, (s) => s.phase === 'fulltime');
    return { screen: SCREEN_FULLTIME };
  }
  simulate(state, COVER_SECONDS);
  // A clean cover: no toast overlapping the action.
  state.toastTimer = 0;
  return { screen: SCREEN_PLAY };
}
