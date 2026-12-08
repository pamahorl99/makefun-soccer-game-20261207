// Striker's Cup — the players: squads, formation spots, movement with stamina, and drawing.
// A player is a circle in their team's kit with a number; the controlled one gets a ring.
import {
  BASE_SPEED, DRIBBLE_MULTIPLIER, FORMATION, PITCH, PITCH_CENTER_X, PITCH_CENTER_Y,
  PLAYER_RADIUS, SPRINT_DRAIN, SPRINT_MULTIPLIER, SQUADS, STAMINA_MAX, STAMINA_REGEN,
  TEAMS, TIRED_BELOW,
} from './config.js';

export function createTeam(teamKey, mirror) {
  return SQUADS[teamKey].map((member, index) => {
    const spot = FORMATION[index];
    const fx = mirror ? 1 - spot.x : spot.x;
    return {
      id: `${teamKey}-${index}`,
      team: teamKey,
      role: member.role,
      number: member.number,
      name: member.name,
      homeX: PITCH.x + fx * PITCH.width,
      homeY: PITCH.y + spot.y * PITCH.height,
      x: PITCH.x + fx * PITCH.width,
      y: PITCH.y + spot.y * PITCH.height,
      vx: 0,
      vy: 0,
      facingX: TEAMS[teamKey].attacksRight ? 1 : -1,
      facingY: 0,
      stamina: STAMINA_MAX,
      sprinting: false,
      trapCooldown: 0,
      tackleTimer: 0,
      diveError: 0,
      diveShotId: -1,
      controlled: false,
    };
  });
}

/** How fast this player can run right now: sprinting costs stamina, tired legs are slower. */
export function playerSpeed(player, sprinting, hasBall) {
  let speed = BASE_SPEED;
  if (hasBall) speed *= DRIBBLE_MULTIPLIER;
  if (sprinting && player.stamina > 0) speed *= SPRINT_MULTIPLIER;
  if (player.stamina < TIRED_BELOW) speed *= 0.85;
  return speed;
}

/**
 * Steer a player toward `target` at up to `speed`, with simple acceleration, and spend or
 * recover stamina. Returns nothing; the player is moved in place.
 */
export function movePlayer(player, target, speed, sprinting, dt) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  let vx = 0;
  let vy = 0;
  if (dist > 4) {
    vx = (dx / dist) * speed;
    vy = (dy / dist) * speed;
  }
  const accel = 14;
  player.vx += (vx - player.vx) * Math.min(1, accel * dt);
  player.vy += (vy - player.vy) * Math.min(1, accel * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.max(PITCH.x - 26, Math.min(PITCH.x + PITCH.width + 26, player.x));
  player.y = Math.max(PITCH.y - 26, Math.min(PITCH.y + PITCH.height + 26, player.y));
  const moving = Math.hypot(player.vx, player.vy);
  if (moving > 12) {
    player.facingX = player.vx / moving;
    player.facingY = player.vy / moving;
  }
  player.sprinting = sprinting && moving > 60 && player.stamina > 0;
  if (player.sprinting) player.stamina = Math.max(0, player.stamina - SPRINT_DRAIN * dt);
  else player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN * dt);
  if (player.trapCooldown > 0) player.trapCooldown -= dt;
  if (player.tackleTimer > 0) player.tackleTimer -= dt;
}

/** Formation spot for a player, shifted toward the ball so the shape stays compact. */
export function supportSpot(player, ballX, ballY) {
  const shiftX = (ballX - PITCH_CENTER_X) * 0.28;
  const shiftY = (ballY - PITCH_CENTER_Y) * 0.3;
  const team = TEAMS[player.team];
  const homeShift = team.attacksRight ? shiftX : -shiftX;
  return {
    x: player.homeX + homeShift,
    y: player.homeY + shiftY,
  };
}

export function drawPlayer(ctx, player, time) {
  const team = TEAMS[player.team];
  const bob = player.sprinting ? Math.sin(time * 18 + player.x) * 1.5 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (player.controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, PLAYER_RADIUS + 5, 0, Math.PI * 2);
    ctx.stroke();
    // Stamina arc under the ring.
    ctx.strokeStyle = player.stamina < TIRED_BELOW ? '#ff5a3c' : '#8dff6a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, PLAYER_RADIUS + 9, -Math.PI / 2, -Math.PI / 2 + (player.stamina / STAMINA_MAX) * Math.PI * 2);
    ctx.stroke();
  }
  // Kit: body circle, darker band, trim ring, number.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(player.x, player.y + bob, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.dark;
  ctx.fillRect(player.x - PLAYER_RADIUS, player.y + bob - 2, PLAYER_RADIUS * 2, 4);
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(player.x, player.y + bob, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.x, player.y + bob);
  ctx.lineTo(player.x + player.facingX * (PLAYER_RADIUS + 4), player.y + bob + player.facingY * (PLAYER_RADIUS + 4));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + bob + 0.5);
}
