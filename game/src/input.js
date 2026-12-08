// Striker's Cup — keyboard and mouse input. Keys are read every frame; actions (pass,
// shoot, switch, pause, confirm) are edge-triggered and consumed once by the loop.
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';

export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_SWITCH = 4;
export const ACTION_PAUSE = 8;
export const ACTION_CONFIRM = 16;

const MOVE_KEYS = {
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

export function createInput(canvas) {
  const held = new Set();
  let queuedActions = 0;
  let mouseX = CANVAS_WIDTH / 2;
  let mouseY = CANVAS_HEIGHT / 2;
  let mouseClicked = false;

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyX') queuedActions |= ACTION_PASS;
    if (event.code === 'KeyJ') queuedActions |= ACTION_SHOOT;
    if (event.code === 'KeyQ' || event.code === 'Tab') queuedActions |= ACTION_SWITCH;
    if (event.code === 'KeyP' || event.code === 'Escape') queuedActions |= ACTION_PAUSE;
    if (event.code === 'Enter' || event.code === 'Space') queuedActions |= ACTION_CONFIRM;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    mouseX = point.x;
    mouseY = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(event);
    mouseX = point.x;
    mouseY = point.y;
    mouseClicked = true;
    if (event.button === 0) queuedActions |= ACTION_SHOOT;
  });

  return {
    /** Normalised movement direction from the held keys, {x, y} or {x:0, y:0}. */
    moveDirection() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir.x;
          y += dir.y;
        }
      }
      const length = Math.hypot(x, y);
      if (length === 0) return { x: 0, y: 0 };
      return { x: x / length, y: y / length };
    },
    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** True once per click; consumed by the caller. */
    takeClick() {
      const clicked = mouseClicked;
      mouseClicked = false;
      return clicked;
    },
    /** Queued edge actions since the last call; consumed by the caller. */
    takeActions() {
      const actions = queuedActions;
      queuedActions = 0;
      return actions;
    },
  };
}
