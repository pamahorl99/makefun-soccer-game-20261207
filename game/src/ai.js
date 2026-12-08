// Striker's Cup — the brains: how a team shapes up with and without the ball, how its
// carrier dribbles, passes and shoots, and how the goalkeeper reads a shot. The same
// decisions drive the away team, the home team's off-ball players, and the autopilot
// that stages screenshot scenes.
import { GOAL_HALF, PITCH, PITCH_CENTER_Y, TEAMS } from './config.js';
import { attackGoal, defendGoal } from './pitch.js';
import { playerSpeed, supportSpot } from './players.js';

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The opponent nearest to `player`, and how far away they are. */
export function nearestOpponent(state, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    const d = distance(player, other);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

/** The teammate nearest to `player`, excluding `player`. */
function nearestTeammate(state, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of state.players) {
    if (other.team !== player.team || other === player) continue;
    const d = distance(player, other);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

/**
 * Pick a pass target for `passer`: the open teammate furthest up the pitch, weighted toward
 * the direction the passer is already moving. Returns null when nobody is worth it.
 */
export function pickPassTarget(state, passer, moveDir) {
  const goal = attackGoal(TEAMS[passer.team]);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    const d = distance(passer, mate);
    if (d < 26) continue;
    const forward = TEAMS[passer.team].attacksRight ? mate.x : -mate.x;
    const open = nearestOpponent(state, mate).dist;
    let align = 0;
    if (moveDir && (moveDir.x !== 0 || moveDir.y !== 0)) {
      align = ((mate.x - passer.x) * moveDir.x + (mate.y - passer.y) * moveDir.y) / (d || 1);
    }
    const score = forward * 0.55 + Math.min(open, 220) * 0.9 + align * 120 - d * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * What an AI carrier does this step: dribble toward goal, pass when pressed, shoot when the
 * goal is in range. Returns {move, pass, shoot, shootAt}.
 */
export function carrierDecision(state, player, random) {
  const team = TEAMS[player.team];
  const goal = attackGoal(team);
  const goalDist = distance(player, goal);
  const press = nearestOpponent(state, player);
  const decision = { move: { x: 0, y: 0 }, pass: false, shoot: false, shootAt: null, sprint: false };
  // Shoot: close enough, roughly in front of goal, and not too tired.
  if (goalDist < 290 && Math.abs(player.y - PITCH_CENTER_Y) < 210 && player.stamina > 18) {
    const angle = Math.atan2(goal.y - player.y, goal.x - player.x);
    const attackAngle = team.attacksRight ? 0 : Math.PI;
    let diff = angle - attackAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 1.1 && random.next() < 0.07) {
      decision.shoot = true;
      const side = random.next() < 0.5 ? -1 : 1;
      decision.shootAt = { x: goal.x, y: goal.y + side * random.range(30, 65) };
      return decision;
    }
  }
  // Pass: a defender is closing in and a teammate is open.
  if (press.dist < 46 && random.next() < 0.5) {
    const target = pickPassTarget(state, player, null);
    if (target) {
      decision.pass = true;
      return decision;
    }
  }
  // Dribble: toward goal, steering around the nearest defender.
  let mx = goal.x - player.x;
  let my = goal.y - player.y;
  const len = Math.hypot(mx, my) || 1;
  mx /= len;
  my /= len;
  if (press.player && press.dist < 70) {
    const awayX = player.x - press.player.x;
    const awayY = player.y - press.player.y;
    const awayLen = Math.hypot(awayX, awayY) || 1;
    mx += (awayX / awayLen) * 0.7;
    my += (awayY / awayLen) * 0.7;
  }
  // Stay inside the pitch.
  if (player.x < PITCH.x + 30) mx = Math.abs(mx);
  if (player.x > PITCH.x + PITCH.width - 30) mx = -Math.abs(mx);
  if (player.y < PITCH.y + 30) my = Math.abs(my);
  if (player.y > PITCH.y + PITCH.height - 30) my = -Math.abs(my);
  const moveLen = Math.hypot(mx, my) || 1;
  decision.move = { x: mx / moveLen, y: my / moveLen };
  // Sprint in space while the legs are fresh; tired dribbling only slows the attack down.
  decision.sprint = press.dist > 80 && player.stamina > 40;
  return decision;
}

/** Where an off-ball outfield player should stand, attacking or defending. */
export function offBallTarget(state, player) {
  const ball = state.ball;
  const teamHasBall = ball.owner && ball.owner.team === player.team;
  const spot = supportSpot(player, ball.x, ball.y);
  if (!teamHasBall && ball.owner) {
    // Defend: the two nearest outfielders press the carrier, the rest drop goal-side.
    const mates = state.players.filter((p) => p.team === player.team && p.role !== 'GK');
    const sorted = [...mates].sort((a, b) => distance(a, ball.owner) - distance(b, ball.owner));
    const pressRank = sorted.indexOf(player);
    if (pressRank === 0 || pressRank === 1) {
      const carrier = ball.owner;
      return { x: carrier.x, y: carrier.y };
    }
    const goal = defendGoal(TEAMS[player.team]);
    const gx = goal.x + (spot.x - goal.x) * 0.55;
    const gy = goal.y + (spot.y - goal.y) * 0.55;
    return { x: gx, y: gy };
  }
  if (teamHasBall) {
    // Attack: push up, and the furthest forward player makes a run in behind.
    const goal = attackGoal(TEAMS[player.team]);
    const push = (goal.x - spot.x) * 0.22;
    if (player.role === 'FW') {
      const runY = PITCH_CENTER_Y + (player.homeY - PITCH_CENTER_Y) * 0.6;
      return { x: spot.x + push * 1.6, y: runY };
    }
    return { x: spot.x + push, y: spot.y };
  }
  // Loose ball: the nearest player chases it, the rest hold shape.
  const mates = state.players.filter((p) => p.team === player.team && p.role !== 'GK');
  const sorted = [...mates].sort((a, b) => distance(a, ball) - distance(b, ball));
  if (sorted[0] === player) return { x: ball.x, y: ball.y };
  return spot;
}

/**
 * Where the goalkeeper stands: on the line between the ball and the centre of their goal,
 * a step out when the ball is close. Returns the target plus a dive target when a shot is
 * flying at the goal.
 */
export function goalkeeperTarget(state, keeper) {
  const ball = state.ball;
  const goal = defendGoal(TEAMS[keeper.team]);
  const lineX = goal.x + (keeper.team === 'home' ? 14 : -14);
  // A shot is coming: dive for where the ball will cross the line. The keeper misjudges
  // each shot by a fixed amount, so well-placed shots beat them.
  if (!ball.owner && ball.shotBy && ball.shotBy !== keeper.team) {
    const movingAtGoal = keeper.team === 'home' ? ball.vx < -120 : ball.vx > 120;
    const nearLine = keeper.team === 'home' ? ball.x < PITCH.x + 320 : ball.x > PITCH.x + PITCH.width - 320;
    if (movingAtGoal && nearLine) {
      if (keeper.diveShotId !== ball.shotId) {
        keeper.diveShotId = ball.shotId;
        keeper.diveError = state.random.range(-17, 17);
      }
      const t = (lineX - ball.x) / (ball.vx || 1);
      const crossY = ball.y + ball.vy * t;
      const clamped = Math.max(PITCH_CENTER_Y - GOAL_HALF + 6, Math.min(PITCH_CENTER_Y + GOAL_HALF - 6, crossY + keeper.diveError));
      return { x: lineX, y: clamped, diving: true };
    }
  }
  // Loose ball near the box: come and collect it.
  if (!ball.owner && distance(ball, goal) < 170) {
    return { x: ball.x, y: ball.y, diving: false };
  }
  const t = 0.22;
  const x = lineX;
  const y = goal.y + (ball.y - goal.y) * t;
  return { x, y: Math.max(PITCH_CENTER_Y - GOAL_HALF + 10, Math.min(PITCH_CENTER_Y + GOAL_HALF - 10, y)), diving: false };
}

/**
 * Autopilot input for the home team's carrier, used by screenshot scenes: the same
 * carrier decisions a human would make, returned in the input's shape.
 */
export function autopilotInput(state, random) {
  const carrier = state.ball.owner && state.ball.owner.team === 'home' ? state.ball.owner : null;
  if (!carrier) return { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, shootAt: null };
  const decision = carrierDecision(state, carrier, random);
  return {
    move: decision.move,
    sprint: decision.sprint,
    pass: decision.pass,
    shoot: decision.shoot,
    shootAt: decision.shootAt,
  };
}

/** Speed a player should run at for their current job. */
export function aiSpeed(player, diving) {
  return playerSpeed(player, false, false) * (diving ? 1.5 : 1);
}
