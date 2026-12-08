// Striker's Cup — the match: clock, score, kickoffs, goals, saves, stamina-aware tackling,
// player switching, possession and the full-time whistle. It owns the players and the ball
// and advances them one fixed step at a time; rendering only reads this state.
import {
  GOAL_CELEBRATION_SECONDS, GOAL_HALF, KICKOFF_TOAST_SECONDS, MATCH_SECONDS,
  PITCH, PITCH_CENTER_X, PITCH_CENTER_Y, PLAYER_RADIUS, TEAMS,
} from './config.js';
import { createRandom } from './random.js';
import { playBounce, playCheer, playGroan, playKick, playPass, playWhistle } from './audio.js';
import { createCrowd } from './pitch.js';
import { createBall, ballSpeed, kickBall, passBall, shootBall, stepBall } from './ball.js';
import { createTeam, movePlayer, playerSpeed } from './players.js';
import {
  aiSpeed, carrierDecision, goalkeeperTarget, nearestOpponent, offBallTarget, pickPassTarget,
} from './ai.js';
import { attackGoal } from './pitch.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_POST = 4;
export const EVENT_FULLTIME = 8;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createMatch(seed) {
  const random = createRandom(seed);
  const state = {
    random,
    players: [...createTeam('home', false), ...createTeam('away', true)],
    ball: createBall(),
    crowd: createCrowd(random),
    score: { home: 0, away: 0 },
    clock: 0,
    phase: 'play',
    goalTimer: 0,
    goalScorer: null,
    kickoffTeam: 'home',
    scorers: [],
    shots: { home: 0, away: 0 },
    saves: { home: 0, away: 0 },
    // Outcome of every shot, by shooting team: goal, save, post, overbar, caught, trapped.
    shotOutcomes: {
      home: { goal: 0, save: 0, post: 0, overbar: 0, caught: 0, trapped: 0 },
      away: { goal: 0, save: 0, post: 0, overbar: 0, caught: 0, trapped: 0 },
    },
    possession: { home: 0, away: 0 },
    controlled: null,
    toast: '',
    toastTimer: 0,
    excitement: 0.25,
    shake: 0,
    time: 0,
    gkHoldTimer: 0,
    kickoffToastTimer: 0,
  };
  resetKickoff(state, 'home');
  state.toast = 'KICK OFF';
  state.kickoffToastTimer = KICKOFF_TOAST_SECONDS;
  return state;
}

/** Line everyone up and give the ball to the kicking team's forward. */
export function resetKickoff(state, kickoffTeam) {
  for (const player of state.players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.facingX = TEAMS[player.team].attacksRight ? 1 : -1;
    player.facingY = 0;
    player.trapCooldown = 0;
    player.tackleTimer = 0;
  }
  const ball = state.ball;
  ball.x = PITCH_CENTER_X;
  ball.y = PITCH_CENTER_Y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.shotBy = null;
  ball.passTarget = null;
  const forward = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  ball.owner = forward;
  ball.lastTouch = forward;
  state.kickoffTeam = kickoffTeam;
  state.controlled = kickoffTeam === 'home' ? forward : nearestHomeOutfielder(state);
  for (const player of state.players) player.controlled = player === state.controlled;
}

function nearestHomeOutfielder(state) {
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== 'home' || player.role === 'GK') continue;
    const d = distance(player, state.ball);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

function setControlled(state, player) {
  if (!player || state.controlled === player) return;
  if (state.controlled) state.controlled.controlled = false;
  state.controlled = player;
  player.controlled = true;
}

/** Cycle control to the next-nearest home outfielder to the ball. */
export function switchPlayer(state) {
  const mates = state.players
    .filter((p) => p.team === 'home' && p.role !== 'GK')
    .sort((a, b) => distance(a, state.ball) - distance(b, state.ball));
  if (mates.length === 0) return;
  const current = mates.indexOf(state.controlled);
  setControlled(state, mates[(current + 1) % mates.length]);
}

/** Game-clock minutes and seconds, shown as 00:00 to 90:00. */
export function clockText(state) {
  const totalSeconds = Math.min(90 * 60, Math.floor((state.clock / MATCH_SECONDS) * 90 * 60));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function doShoot(state, shooter, aimPoint) {
  const team = TEAMS[shooter.team];
  const goal = attackGoal(team);
  const aim = aimPoint ?? { x: goal.x, y: goal.y };
  const power = 0.9 + (shooter.stamina / 100) * 0.2;
  shootBall(state.ball, shooter, goal.x, aim.y, power, state.random);
  state.ball.lastTouch = shooter;
  state.shots[shooter.team] += 1;
  state.excitement = Math.max(state.excitement, 0.6);
  playKick(1);
}

function doPass(state, passer, moveDir) {
  const target = pickPassTarget(state, passer, moveDir) ??
    state.players.find((p) => p.team === passer.team && p !== passer && p.role !== 'GK');
  if (!target) return;
  passBall(state.ball, passer, target);
  state.ball.lastTouch = passer;
  playPass();
  if (passer.team === 'home') setControlled(state, target);
}

/** A carrier is tackled: the ball pops loose and the tackler gets a short breather. */
function attemptTackle(state, carrier, defender, dt) {
  if (defender.tackleTimer > 0 || carrier.trapCooldown > 0) return false;
  if (distance(carrier, defender) > PLAYER_RADIUS + 5) return false;
  if (state.random.next() > dt * 2.0) return false;
  const dx = state.ball.x - carrier.x;
  const dy = state.ball.y - carrier.y;
  const len = Math.hypot(dx, dy) || 1;
  kickBall(state.ball, carrier.x, carrier.y, carrier.x + (dx / len) * 60, carrier.y + (dy / len) * 60, 300, 40, 0);
  state.ball.lastTouch = defender;
  carrier.trapCooldown = 0.5;
  defender.tackleTimer = 0.9;
  playBounce();
  return true;
}

function handleGoal(state, side) {
  const scoringTeam = side === 'goal-home' ? 'home' : 'away';
  const scorer = state.ball.lastTouch;
  state.score[scoringTeam] += 1;
  if (state.ball.shotBy) state.shotOutcomes[state.ball.shotBy].goal += 1;
  state.goalScorer = scorer;
  if (scorer) {
    state.scorers.push({ name: scorer.name, team: scoringTeam, minute: clockText(state) });
  }
  state.phase = 'goal';
  state.goalTimer = GOAL_CELEBRATION_SECONDS;
  state.toast = 'GOAL!';
  state.toastTimer = GOAL_CELEBRATION_SECONDS;
  state.excitement = 1;
  state.shake = 13;
  playCheer();
  // The team that conceded kicks off next.
  state.kickoffTeam = scoringTeam === 'home' ? 'away' : 'home';
}

/** One fixed step of the match. `input` drives the home carrier; the AI drives the rest. */
export function stepMatch(state, input, dt) {
  const ball = state.ball;
  state.time += dt;
  if (state.toastTimer > 0) state.toastTimer -= dt;
  if (state.kickoffToastTimer > 0) state.kickoffToastTimer -= dt;
  if (state.excitement > 0.25) state.excitement = Math.max(0.25, state.excitement - dt * 0.22);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);

  if (state.phase === 'goal') {
    state.goalTimer -= dt;
    // The clock keeps running through a celebration, as in a real match.
    state.clock += dt;
    // The ball settles in the net instead of rolling away through it.
    ball.vx *= 0.86;
    ball.vy *= 0.86;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.x = Math.max(PITCH.x - 20, Math.min(PITCH.x + PITCH.width + 20, ball.x));
    ball.z = Math.max(0, ball.z - 240 * dt);
    if (state.clock >= MATCH_SECONDS) {
      state.phase = 'fulltime';
      state.ball.owner = null;
      playWhistle(3);
      return EVENT_FULLTIME;
    }
    if (state.goalTimer <= 0) {
      resetKickoff(state, state.kickoffTeam);
      state.phase = 'play';
      state.toast = 'KICK OFF';
      state.kickoffToastTimer = KICKOFF_TOAST_SECONDS;
    }
    return 0;
  }
  if (state.phase === 'fulltime') return 0;

  state.clock += dt;
  if (state.clock >= MATCH_SECONDS) {
    state.phase = 'fulltime';
    state.ball.owner = null;
    playWhistle(3);
    return EVENT_FULLTIME;
  }

  let events = 0;

  // Manual player switch.
  if (input.switch) switchPlayer(state);

  // ---- the ball carrier ----
  const carrier = ball.owner;
  if (carrier) {
    state.possession[carrier.team] += dt;
    if (carrier.team === 'home' && carrier === state.controlled) {
      const speed = playerSpeed(carrier, input.sprint, true);
      const target = { x: carrier.x + input.move.x * 30, y: carrier.y + input.move.y * 30 };
      movePlayer(carrier, target, speed, input.sprint, dt);
      if (input.pass) doPass(state, carrier, input.move);
      else if (input.shoot) {
        const team = TEAMS.home;
        const goal = attackGoal(team);
        const aimY = input.mouse
          ? goal.y + Math.max(-70, Math.min(70, (input.mouse.y - goal.y) * 0.5))
          : goal.y;
        doShoot(state, carrier, { x: goal.x, y: aimY });
      }
    } else {
      const decision = carrierDecision(state, carrier, state.random);
      const speed = playerSpeed(carrier, decision.sprint, true);
      const target = { x: carrier.x + decision.move.x * 30, y: carrier.y + decision.move.y * 30 };
      movePlayer(carrier, target, speed, decision.sprint, dt);
      if (decision.pass) doPass(state, carrier, decision.move);
      else if (decision.shoot) doShoot(state, carrier, decision.shootAt);
    }
    // Glue the ball to the carrier's feet.
    if (ball.owner === carrier) {
      ball.x = carrier.x + carrier.facingX * (PLAYER_RADIUS + 4);
      ball.y = carrier.y + carrier.facingY * (PLAYER_RADIUS + 4);
      ball.vx = carrier.vx;
      ball.vy = carrier.vy;
      ball.z = 0;
      ball.vz = 0;
    }
    // Tackles from nearby opponents.
    for (const defender of state.players) {
      if (defender.team === carrier.team) continue;
      if (attemptTackle(state, carrier, defender, dt)) break;
    }
  }

  // ---- everyone else ----
  for (const player of state.players) {
    if (player === ball.owner) continue;
    if (player.role === 'GK') {
      const target = goalkeeperTarget(state, player);
      movePlayer(player, target, aiSpeed(player, target.diving), false, dt);
      continue;
    }
    const target = offBallTarget(state, player);
    const speed = playerSpeed(player, false, false);
    movePlayer(player, target, speed, false, dt);
  }

  // ---- the goalkeeper collects a loose ball ----
  if (!ball.owner) {
    for (const keeper of state.players.filter((p) => p.role === 'GK')) {
      if (distance(keeper, ball) < 18 && ballSpeed(ball) < 480 && ball.z < 30) {
        if (ball.shotBy) state.shotOutcomes[ball.shotBy].caught += 1;
        ball.owner = keeper;
        ball.lastTouch = keeper;
        ball.shotBy = null;
        state.gkHoldTimer = 0;
        break;
      }
    }
  }
  // A keeper with the ball punts it upfield after a beat.
  if (ball.owner && ball.owner.role === 'GK') {
    state.gkHoldTimer += dt;
    if (state.gkHoldTimer > 0.8) {
      const keeper = ball.owner;
      const target = pickPassTarget(state, keeper, null) ??
        state.players.find((p) => p.team === keeper.team && p.role === 'MF');
      if (target) {
        passBall(ball, keeper, target, 0.6);
        ball.lastTouch = keeper;
        playPass();
      }
      state.gkHoldTimer = 0;
    }
  }

  // ---- free ball: physics, goals, saves, traps ----
  if (!ball.owner) {
    const result = stepBall(ball, dt);
    if (result === 'goal-home' || result === 'goal-away') {
      handleGoal(state, result);
      return EVENT_GOAL;
    }
    if (result === 'post') {
      if (ball.shotBy) {
        const inMouth = ball.y > PITCH_CENTER_Y - GOAL_HALF && ball.y < PITCH_CENTER_Y + GOAL_HALF;
        state.shotOutcomes[ball.shotBy][inMouth && ball.z >= 46 ? 'overbar' : 'post'] += 1;
        ball.shotBy = null;
      }
      state.toast = 'OFF THE POST!';
      state.toastTimer = 1.2;
      state.excitement = Math.max(state.excitement, 0.55);
      playGroan();
      events |= EVENT_POST;
    } else if (result === 'bounce') {
      playBounce();
    }
    // A save: the keeper gets a hand to a fast shot on target.
    const shotInFlight = ball.shotBy !== null;
    for (const keeper of state.players.filter((p) => p.role === 'GK')) {
      if (keeper.team === ball.shotBy) continue;
      if (shotInFlight && distance(keeper, ball) < 18 && ball.z < 46 && ballSpeed(ball) > 240) {
        const away = keeper.team === 'home' ? 1 : -1;
        kickBall(ball, ball.x, ball.y, ball.x + away * 90, ball.y + state.random.range(-90, 90), 340, 150, 0);
        state.shotOutcomes[ball.shotBy].save += 1;
        ball.shotBy = null;
        state.saves[keeper.team] += 1;
        state.toast = 'SAVED!';
        state.toastTimer = 1.1;
        playGroan();
        events |= EVENT_SAVE;
        break;
      }
    }
    // Trapping: the intended receiver, a poacher, or an interceptor takes the ball.
    if (!ball.owner && events === 0) {
      const speed = ballSpeed(ball);
      let best = null;
      let bestDist = Infinity;
      for (const player of state.players) {
        if (player.trapCooldown > 0) continue;
        const reach = ball.passTarget === player ? 17 : 13;
        const d = distance(player, ball);
        if (d < reach && d < bestDist && (speed < 520 || (ball.passTarget === player && speed < 640))) {
          best = player;
          bestDist = d;
        }
      }
      if (best) {
        if (ball.shotBy) state.shotOutcomes[ball.shotBy].trapped += 1;
        ball.owner = best;
        ball.lastTouch = best;
        ball.shotBy = null;
        ball.passTarget = null;
        if (best.team === 'home' && best.role !== 'GK') setControlled(state, best);
      }
    }
  }

  // Auto-switch control to the home outfielder nearest the ball while defending.
  if (!ball.owner || ball.owner.team !== 'home') {
    const nearest = nearestHomeOutfielder(state);
    if (nearest && state.controlled && distance(nearest, ball) + 40 < distance(state.controlled, ball)) {
      setControlled(state, nearest);
    }
  } else if (ball.owner.team === 'home' && ball.owner.role !== 'GK') {
    setControlled(state, ball.owner);
  }
  return events;
}

/** Possession split as a percentage for the full-time panel. */
export function possessionSplit(state) {
  const total = state.possession.home + state.possession.away || 1;
  return {
    home: Math.round((state.possession.home / total) * 100),
    away: Math.round((state.possession.away / total) * 100),
  };
}
