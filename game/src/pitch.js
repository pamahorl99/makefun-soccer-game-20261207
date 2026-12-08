// Striker's Cup — the stadium: pitch markings, goals with nets, ad boards and the crowd.
// The crowd is a field of dots in the stands whose bounce follows the match excitement.
import {
  AREA_DEPTH, AREA_HEIGHT, BOX_DEPTH, BOX_HEIGHT, CANVAS_HEIGHT, CANVAS_WIDTH,
  CENTRE_CIRCLE_R, CORNER_ARC_R, GOAL_HALF, PITCH, PITCH_CENTER_X, PITCH_CENTER_Y,
  SPOT_DISTANCE,
} from './config.js';

const STRIPES = 12;
const LINE = '#f4f7f2';
const CROWD_COLORS = ['#f2ede4', '#dfe8f2', '#f6d9a0', '#cfe3c8', '#e8c8c8', '#c9c2e8', '#f2f2f2'];

/** Build the crowd: dots packed into the side stands and the bottom strip. */
export function createCrowd(random) {
  const dots = [];
  const bands = [
    { x0: 6, x1: 92, y0: 70, y1: 706 },
    { x0: 1188, x1: 1274, y0: 70, y1: 706 },
    { x0: 100, x1: 1180, y0: 713, y1: 717 },
  ];
  for (const band of bands) {
    for (let y = band.y0 + 4; y < band.y1; y += 9) {
      for (let x = band.x0 + 4; x < band.x1; x += 9) {
        if (random.next() < 0.18) continue;
        dots.push({
          x: x + random.range(-2, 2),
          y: y + random.range(-2, 2),
          r: random.range(1.6, 2.8),
          color: random.pick(CROWD_COLORS),
          phase: random.range(0, Math.PI * 2),
          speed: random.range(7, 11),
        });
      }
    }
  }
  return dots;
}

export function drawStadium(ctx, crowd, excitement, time) {
  ctx.fillStyle = '#1d2b1f';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Stands: dark green terraces behind the crowd dots.
  ctx.fillStyle = '#243826';
  ctx.fillRect(0, 56, 100, CANVAS_HEIGHT - 56);
  ctx.fillRect(1180, 56, 100, CANVAS_HEIGHT - 56);
  // Crowd dots, bouncing harder the more excited the stadium is.
  for (const dot of crowd) {
    const lift = Math.max(0, Math.sin(time * dot.speed + dot.phase)) * 7 * excitement;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - lift, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The green pitch: mow stripes plus every white marking. */
export function drawPitch(ctx) {
  const stripeW = PITCH.width / STRIPES;
  for (let i = 0; i < STRIPES; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9e4d' : '#359245';
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
  }
  ctx.strokeStyle = LINE;
  ctx.fillStyle = LINE;
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CENTER_X, PITCH.y);
  ctx.lineTo(PITCH_CENTER_X, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, CENTRE_CIRCLE_R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CENTER_X, PITCH_CENTER_Y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, goal areas and penalty spots, both ends.
  for (const side of [-1, 1]) {
    const edge = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
    const boxX = side < 0 ? PITCH.x : PITCH.x + PITCH.width - BOX_DEPTH;
    const areaX = side < 0 ? PITCH.x : PITCH.x + PITCH.width - AREA_DEPTH;
    ctx.strokeRect(boxX, PITCH_CENTER_Y - BOX_HEIGHT / 2, BOX_DEPTH, BOX_HEIGHT);
    ctx.strokeRect(areaX, PITCH_CENTER_Y - AREA_HEIGHT / 2, AREA_DEPTH, AREA_HEIGHT);
    ctx.beginPath();
    ctx.arc(edge + side * SPOT_DISTANCE, PITCH_CENTER_Y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(edge + side * SPOT_DISTANCE, PITCH_CENTER_Y, 62, side < 0 ? -0.9 : Math.PI - 0.9, side < 0 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
      ctx.beginPath();
      ctx.arc(edge, cy, CORNER_ARC_R, side < 0 ? 0 : Math.PI / 2, side < 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
    }
  }
}

/** A goal frame with a net, on the left (-1) or right (1) edge of the pitch. */
export function drawGoal(ctx, side, shakeX, shakeY) {
  const edge = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
  const depth = 26;
  const top = PITCH_CENTER_Y - GOAL_HALF;
  const bottom = PITCH_CENTER_Y + GOAL_HALF;
  const outer = side < 0 ? edge - depth : edge + depth;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  // Net: pale mesh behind the mouth.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(edge, outer), top, depth, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let y = top + 8; y < bottom; y += 12) {
    ctx.beginPath();
    ctx.moveTo(Math.min(edge, outer), y);
    ctx.lineTo(Math.max(edge, outer), y);
    ctx.stroke();
  }
  for (let x = Math.min(edge, outer) + 8; x < Math.max(edge, outer); x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(edge, top);
  ctx.lineTo(outer, top);
  ctx.lineTo(outer, bottom);
  ctx.lineTo(edge, bottom);
  ctx.stroke();
  ctx.restore();
}

/** The goal a team attacks: its centre point on the pitch edge. */
export function attackGoal(team) {
  const x = team.attacksRight ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: PITCH_CENTER_Y };
}

/** The goal a team defends. */
export function defendGoal(team) {
  const x = team.attacksRight ? PITCH.x : PITCH.x + PITCH.width;
  return { x, y: PITCH_CENTER_Y };
}
