// Entrypoint module bootstrapping audio, game controller, and input bindings.

import { createAudioEngine } from './audio.js';
import { createGameController } from './game.js';
import { bindInputController } from './input.js';

function boot() {
  const rootEl = document.getElementById('app');
  if (!rootEl) return;

  const audio = createAudioEngine();
  const controller = createGameController({ rootEl, audio });
  bindInputController(rootEl, controller);
  controller.startNewRun();

  const params = new URLSearchParams(window.location.search);
  if (params.get('boss') === '1') {
    controller.jumpToBossForDemo();
  } else if (params.get('shot') === 'combat') {
    controller.setupCombatShowcase();
  }

  window.__ASHEN_ARCHIVE__ = controller;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
