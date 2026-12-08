// Striker's Cup — boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens: title, play, paused
// and full time. The title screen runs a live attract match behind its panel.
//
// ?seed=N fixes the random pattern. ?shot=cover|attack|goal|fulltime (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady.
// ?probe=N runs N seconds of autopilot play and reports the result in the status line,
// so a headless check can confirm the game really plays.
import { STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, clockText, createMatch, stepMatch } from './match.js';
import { autopilotInput } from './ai.js';
import {
  ACTION_CONFIRM, ACTION_PAUSE, ACTION_PASS, ACTION_SHOOT, ACTION_SWITCH, createInput,
} from './input.js';
import { playClick, unlockAudio } from './audio.js';
import {
  createRenderer, SCREEN_FULLTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const probeParam = Number.parseFloat(params.get('probe') ?? '');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

window.addEventListener('error', (event) => {
  status.textContent = `ERROR: ${event.message}`;
});

function runShot(name) {
  const state = createMatch(seed);
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      status.textContent = `SHOT ${name} score=${state.score.home}-${state.score.away} clock=${clockText(state)} phase=${state.phase} ball=(${Math.round(state.ball.x)},${Math.round(state.ball.y)})`;
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runProbe(seconds) {
  const state = createMatch(seed);
  let ballTravel = 0;
  let lastX = state.ball.x;
  let lastY = state.ball.y;
  let goals = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilotInput(state, state.random);
    input.switch = false;
    input.mouse = null;
    const events = stepMatch(state, input, STEP);
    if (events & EVENT_GOAL) goals += 1;
    ballTravel += Math.hypot(state.ball.x - lastX, state.ball.y - lastY);
    lastX = state.ball.x;
    lastY = state.ball.y;
  }
  const outcomes = (team) => {
    const o = state.shotOutcomes[team];
    return `${team}: goal${o.goal} save${o.save} post${o.post} over${o.overbar} caught${o.caught} trapped${o.trapped}`;
  };
  status.textContent = `PROBE seconds=${seconds} score=${state.score.home}-${state.score.away} goals=${goals} shots=${state.shots.home + state.shots.away} (H${state.shots.home}/A${state.shots.away}) saves=${state.saves.home + state.saves.away} (H${state.saves.home}/A${state.saves.away}) [${outcomes('home')} | ${outcomes('away')}] clock=${clockText(state)} phase=${state.phase} ballTravel=${Math.round(ballTravel)} ball=(${Math.round(state.ball.x)},${Math.round(state.ball.y)})`;
  renderer.draw(state, state.phase === 'fulltime' ? SCREEN_FULLTIME : SCREEN_PLAY);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let state = createMatch(seed);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    unlockAudio();
    playClick();
    state = createMatch(Math.floor(Math.random() * 4294967296));
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Azure Coast versus Ember Rovers.');
  }

  function endGame() {
    screen = SCREEN_FULLTIME;
    announce(`Full time. Azure Coast ${state.score.home}, Ember Rovers ${state.score.away}.`);
  }

  // Screen changes from this frame's actions. Returns true when a fresh match just started,
  // so the frame skips stepping and no stale pass or shot leaks into kickoff.
  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME)) {
      startGame();
      return true;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return false;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the match plays itself behind the title panel.
      const auto = autopilotInput(state, state.random);
      auto.switch = false;
      auto.mouse = null;
      stepMatch(state, auto, STEP);
      if (state.phase === 'fulltime') state = createMatch(Math.floor(Math.random() * 4294967296));
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const playInput = {
      move: input.moveDirection(),
      sprint: input.sprinting(),
      pass: (actions & ACTION_PASS) !== 0,
      shoot: (actions & ACTION_SHOOT) !== 0,
      switch: (actions & ACTION_SWITCH) !== 0,
      mouse: input.mouse(),
    };
    const events = stepMatch(state, playInput, STEP);
    if (events & EVENT_FULLTIME) endGame();
    else if (events & EVENT_GOAL) {
      announce(`Goal! Azure Coast ${state.score.home}, Ember Rovers ${state.score.away}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    let started = handleActions(actions);
    if (input.takeClick() && (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME)) {
      unlockAudio();
      startGame();
      started = true;
    }
    if (!started && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce("Striker's Cup. Press Enter or click to kick off.");
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else if (Number.isFinite(probeParam) && probeParam > 0) runProbe(probeParam);
else runGame();
