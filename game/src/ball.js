// Striker's Cup — the ball: physics with friction, height (shots rise), curve from spin,
// bounces off the pitch edges and posts, and drawing with its shadow.
import {
  BALL_BOUNCE, BALL_FRICTION, BALL_RADIUS, GOAL_HALF, GRAVITY, PITCH,
  PITCH_CENTER_Y, SHOT_BASE_SPEED, SHOT_MAX_SPEED,
} from './config.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH_CENTER_Y,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    spin: 0,
    owner: null,
    lastTouch: null,
    passTarget: null,
    passTeam: null,
    shotBy: null,
    shotId: 0,
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/** Kick the ball from a player toward a point, with height and curve. */
export function kickBall(ball, fromX, fromY, toX, toY, speed, height, curve) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.z = 0;
  ball.vz = height;
  ball.spin = curve;
  ball.owner = null;
  ball.passTarget = null;
  ball.passTeam = null;
}

/** A shot at the goal a team attacks: fast, rising, with a bend toward the far post. */
export function shootBall(ball, shooter, goalX, goalY, power, random) {
  const aimY = goalY;
  const dist = Math.hypot(goalX - shooter.x, aimY - shooter.y);
  const speed = Math.min(SHOT_MAX_SPEED, SHOT_BASE_SPEED + dist * 0.35) * power;
  const curve = random.range(-90, 90);
  kickBall(ball, shooter.x, shooter.y, goalX, aimY, speed, 90 + random.range(0, 80), curve);
  ball.shotBy = shooter.team;
  ball.shotId += 1;
}

export function passBall(ball, passer, receiver, leadSeconds = 0.35) {
  const toX = receiver.x + receiver.vx * leadSeconds;
  const toY = receiver.y + receiver.vy * leadSeconds;
  const dist = Math.hypot(toX - passer.x, toY - passer.y);
  const speed = Math.max(430, Math.min(640, 380 + dist * 0.55));
  kickBall(ball, passer.x, passer.y, toX, toY, speed, 26, 0);
  ball.passTarget = receiver;
  ball.passTeam = passer.team;
}

/**
 * Advance the ball one step. Returns 'goal-home' | 'goal-away' | 'post' | 'bounce' | null.
 * A goal counts only while the ball is low enough to be under the crossbar.
 */
export function stepBall(ball, dt) {
  // Curve: spin bends the velocity sideways, stronger while the ball is in the air.
  if (ball.spin !== 0) {
    const bend = ball.spin * dt * (ball.z > 2 ? 1 : 0.35);
    const speed = ballSpeed(ball);
    if (speed > 40) {
      const px = -ball.vy / speed;
      const py = ball.vx / speed;
      ball.vx += px * bend;
      ball.vy += py * bend;
    }
    ball.spin *= 1 - 0.6 * dt;
  }
  const friction = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= friction;
  ball.vy *= friction;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * 0.32 : 0;
    }
  }
  let event = null;
  const inMouth = ball.y > PITCH_CENTER_Y - GOAL_HALF && ball.y < PITCH_CENTER_Y + GOAL_HALF;
  // Goal lines: inside the mouth and under the bar is a goal; the posts bounce it back.
  if (ball.x < PITCH.x) {
    if (inMouth && ball.z < 46) return 'goal-away';
    if (inMouth && ball.z >= 46) {
      ball.x = PITCH.x;
      ball.vx = Math.abs(ball.vx) * BALL_BOUNCE;
      return 'post';
    }
    if (Math.abs(ball.y - (PITCH_CENTER_Y - GOAL_HALF)) < 12 || Math.abs(ball.y - (PITCH_CENTER_Y + GOAL_HALF)) < 12) {
      ball.x = PITCH.x;
      ball.vx = Math.abs(ball.vx) * BALL_BOUNCE;
      return 'post';
    }
    ball.x = PITCH.x;
    ball.vx = Math.abs(ball.vx) * BALL_BOUNCE;
    event = 'bounce';
  } else if (ball.x > PITCH.x + PITCH.width) {
    if (inMouth && ball.z < 46) return 'goal-home';
    if (inMouth && ball.z >= 46) {
      ball.x = PITCH.x + PITCH.width;
      ball.vx = -Math.abs(ball.vx) * BALL_BOUNCE;
      return 'post';
    }
    if (Math.abs(ball.y - (PITCH_CENTER_Y - GOAL_HALF)) < 12 || Math.abs(ball.y - (PITCH_CENTER_Y + GOAL_HALF)) < 12) {
      ball.x = PITCH.x + PITCH.width;
      ball.vx = -Math.abs(ball.vx) * BALL_BOUNCE;
      return 'post';
    }
    ball.x = PITCH.x + PITCH.width;
    ball.vx = -Math.abs(ball.vx) * BALL_BOUNCE;
    event = 'bounce';
  }
  if (ball.y < PITCH.y) {
    ball.y = PITCH.y;
    ball.vy = Math.abs(ball.vy) * BALL_BOUNCE;
    event = 'bounce';
  } else if (ball.y > PITCH.y + PITCH.height) {
    ball.y = PITCH.y + PITCH.height;
    ball.vy = -Math.abs(ball.vy) * BALL_BOUNCE;
    event = 'bounce';
  }
  return event;
}

export function drawBall(ctx, ball) {
  // Shadow grows fainter and smaller as the ball rises.
  const shadowScale = Math.max(0.4, 1 - ball.z / 220);
  ctx.fillStyle = `rgba(0,0,0,${0.3 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + 3, ball.y + BALL_RADIUS - 1, BALL_RADIUS * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const scale = 1 + ball.z / 260;
  const x = ball.x;
  const y = ball.y - ball.z * 0.55;
  const r = BALL_RADIUS * scale;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Pentagon patches so the ball reads while it moves.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  const patches = 5;
  for (let i = 0; i < patches; i += 1) {
    const angle = (i / patches) * Math.PI * 2 + ball.x * 0.01;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * r * 0.72, y + Math.sin(angle) * r * 0.72, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}
