// Striker's Cup — everything the eye sees: stadium, pitch, players, ball, the scoreboard
// with the clock, and the title / goal / paused / full-time screens.
import {
  CANVAS_HEIGHT, CANVAS_WIDTH, STAMINA_MAX, TEAMS,
} from './config.js';
import { clockText, possessionSplit } from './match.js';
import { drawGoal, drawPitch, drawStadium } from './pitch.js';
import { drawBall } from './ball.js';
import { drawPlayer } from './players.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

function drawScoreboard(ctx, state) {
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, CANVAS_WIDTH, 56);
  ctx.fillStyle = '#1d2f47';
  ctx.fillRect(0, 54, CANVAS_WIDTH, 2);
  // Team blocks.
  ctx.textBaseline = 'middle';
  drawTeamBlock(ctx, TEAMS.home, state.score.home, 24, 'left');
  drawTeamBlock(ctx, TEAMS.away, state.score.away, CANVAS_WIDTH - 24, 'right');
  // Clock in the middle, half label beside it, stamina bar underneath.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(clockText(state), CANVAS_WIDTH / 2, 20);
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.fillStyle = state.phase === 'fulltime' ? '#ffd23e' : '#9fc3e8';
  ctx.textAlign = 'left';
  ctx.fillText(state.phase === 'fulltime' ? 'FULL TIME' : '1ST HALF', CANVAS_WIDTH / 2 + 62, 20);
  // Stamina bar for the controlled player, under the clock.
  if (state.controlled) {
    const w = 130;
    const x = CANVAS_WIDTH / 2 - w / 2;
    const y = 42;
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = state.controlled.stamina < 25 ? '#ff5a3c' : '#8dff6a';
    ctx.fillRect(x, y, (w * state.controlled.stamina) / STAMINA_MAX, 5);
  }
}

function drawTeamBlock(ctx, team, score, x, align) {
  const sign = align === 'left' ? 1 : -1;
  ctx.textAlign = align;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = team.color;
  ctx.fillText(team.name.toUpperCase(), x, 20);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  const scoreX = align === 'left' ? x + 218 : x - 218;
  ctx.textAlign = align === 'left' ? 'left' : 'right';
  ctx.fillText(String(score), scoreX, 22);
  // Kit swatch next to the name.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(x + sign * 8, 44, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.fillStyle = '#9fc3e8';
  ctx.textAlign = align;
  ctx.fillText(team.short, x + sign * 20, 44);
}

function drawHint(ctx, state) {
  if (state.clock > 7 || state.phase !== 'play') return;
  const alpha = state.clock < 5 ? 1 : (7 - state.clock) / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(16,28,46,0.85)';
  const w = 640;
  ctx.fillRect((CANVAS_WIDTH - w) / 2, CANVAS_HEIGHT - 34, w, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move   ·   SPACE pass   ·   CLICK or J shoot   ·   SHIFT sprint   ·   Q switch player', CANVAS_WIDTH / 2, CANVAS_HEIGHT - 21);
  ctx.restore();
}

function drawToast(ctx, state) {
  if (state.toastTimer <= 0 || !state.toast) return;
  // The goal phase has its own big banner; the small toast would double it.
  if (state.phase === 'goal') return;
  const alpha = Math.min(1, state.toastTimer / 0.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(16,28,46,0.8)';
  ctx.font = 'bold 22px Arial, sans-serif';
  const w = ctx.measureText(state.toast).width + 44;
  ctx.fillRect((CANVAS_WIDTH - w) / 2, 120, w, 40);
  ctx.fillStyle = '#ffd23e';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.toast, CANVAS_WIDTH / 2, 141);
  ctx.restore();
}

function drawGoalBanner(ctx, state) {
  const progress = 1 - state.goalTimer / 2.6;
  const pop = progress < 0.15 ? progress / 0.15 : 1;
  ctx.save();
  // Flash at the moment the ball crosses the line.
  if (progress < 0.25) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 * (1 - progress / 0.25)})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }
  ctx.translate(CANVAS_WIDTH / 2, 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(16,28,46,0.92)';
  ctx.fillRect(-260, -64, 520, 128);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.strokeRect(-260, -64, 520, 128);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -14);
  if (state.goalScorer) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Arial, sans-serif';
    const team = TEAMS[state.goalScorer.team];
    ctx.fillText(`${state.goalScorer.name} scores for ${team.name}`, 0, 34);
  }
  ctx.restore();
}

function dimScreen(ctx, alpha) {
  ctx.fillStyle = `rgba(10,18,30,${alpha})`;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

function drawTitle(ctx, state) {
  dimScreen(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 72px Arial, sans-serif';
  ctx.fillText("STRIKER'S CUP", CANVAS_WIDTH / 2, 170);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('Azure Coast  vs  Ember Rovers', CANVAS_WIDTH / 2, 232);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = '#cfe0f2';
  ctx.fillText('A full match in 2 minutes 30 seconds — first to the final whistle wins.', CANVAS_WIDTH / 2, 268);
  const lines = [
    'WASD or ARROWS — move your player (white ring)',
    'SPACE — pass to a teammate  ·  CLICK or J — shoot at goal (aim with the mouse)',
    'SHIFT — sprint (uses stamina)  ·  Q — switch player  ·  P — pause',
    'Pass, press and pick your moment — chasing the ball all game will tire you out.',
  ];
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_WIDTH / 2, 330 + i * 30));
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 24px Arial, sans-serif';
  const blink = Math.sin(state.time * 4) > -0.2;
  if (blink) ctx.fillText('Press ENTER or click to kick off', CANVAS_WIDTH / 2, 480);
}

function drawPaused(ctx) {
  dimScreen(ctx, 0.6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 330);
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#cfe0f2';
  ctx.fillText('Press P or ESC to resume', CANVAS_WIDTH / 2, 386);
}

function drawFulltime(ctx, state) {
  dimScreen(ctx, 0.62);
  const panel = { x: 340, y: 96, w: 600, h: 528 };
  ctx.fillStyle = 'rgba(16,28,46,0.96)';
  ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.strokeRect(panel.x, panel.y, panel.w, panel.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 44px Arial, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, panel.y + 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText(`${TEAMS.home.short}  ${state.score.home} — ${state.score.away}  ${TEAMS.away.short}`, CANVAS_WIDTH / 2, panel.y + 106);
  const shownScorers = state.scorers.slice(0, 5);
  let y = panel.y + 158;
  ctx.font = 'bold 16px Arial, sans-serif';
  if (state.scorers.length === 0) {
    ctx.fillStyle = '#cfe0f2';
    ctx.fillText('No goals — a goalless draw.', CANVAS_WIDTH / 2, y);
  } else {
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('GOALS', CANVAS_WIDTH / 2, y);
    y += 26;
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px Arial, sans-serif';
    for (const goal of shownScorers) {
      ctx.fillText(`${goal.name} (${TEAMS[goal.team].short})  ${goal.minute}`, CANVAS_WIDTH / 2, y);
      y += 24;
    }
    if (state.scorers.length > shownScorers.length) {
      ctx.fillStyle = '#cfe0f2';
      ctx.fillText(`+ ${state.scorers.length - shownScorers.length} more`, CANVAS_WIDTH / 2, y);
      y += 24;
    }
  }
  const split = possessionSplit(state);
  const statsY = panel.y + 340;
  ctx.fillStyle = '#ffffff';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText(`Shots   ${state.shots.home} — ${state.shots.away}      Saves   ${state.saves.home} — ${state.saves.away}`, CANVAS_WIDTH / 2, statsY);
  // Possession bar.
  const barY = statsY + 26;
  ctx.fillStyle = TEAMS.home.color;
  ctx.fillRect(CANVAS_WIDTH / 2 - 150, barY, 300 * (split.home / 100), 16);
  ctx.fillStyle = TEAMS.away.color;
  ctx.fillRect(CANVAS_WIDTH / 2 - 150 + 300 * (split.home / 100), barY, 300 * (split.away / 100), 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText(`Possession  ${split.home}% — ${split.away}%`, CANVAS_WIDTH / 2, barY + 32);
  const result =
    state.score.home > state.score.away ? 'Azure Coast take the cup!' :
    state.score.away > state.score.home ? 'Ember Rovers take the cup!' : 'Honours even.';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(result, CANVAS_WIDTH / 2, panel.y + panel.h - 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px Arial, sans-serif';
  const blink = Math.sin(state.time * 4) > -0.2;
  if (blink) ctx.fillText('Press ENTER or click to play again', CANVAS_WIDTH / 2, panel.y + panel.h - 32);
}

export function createRenderer(canvas) {
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');

  function draw(state, screen) {
    ctx.save();
    if (state.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawStadium(ctx, state.crowd, state.excitement, state.time);
    drawPitch(ctx);
    drawGoal(ctx, -1, 0, 0);
    drawGoal(ctx, 1, 0, 0);
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of sorted) drawPlayer(ctx, player, state.time);
    drawBall(ctx, state.ball);
    ctx.restore();

    drawScoreboard(ctx, state);
    drawHint(ctx, state);
    drawToast(ctx, state);
    if (state.phase === 'goal') drawGoalBanner(ctx, state);
    if (screen === SCREEN_TITLE) drawTitle(ctx, state);
    else if (screen === SCREEN_PAUSED) drawPaused(ctx);
    else if (screen === SCREEN_FULLTIME) drawFulltime(ctx, state);
  }

  return { draw };
}
