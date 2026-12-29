import '@fortawesome/fontawesome-free/css/fontawesome.min.css';
import '@fortawesome/fontawesome-free/css/solid.min.css';
import './styles/main.css';
import { Game } from './core/Game.js';

const canvas = document.getElementById('game-canvas');
const uiRoot = document.getElementById('ui-layer');

const game = new Game(canvas, uiRoot);

game.init().catch((err) => {
  console.error('Failed to initialize GTA Auraiya:', err);
  const status = document.getElementById('loading-status');
  if (status) {
    status.textContent = `Initialization error: ${err.message || err}`;
    status.style.color = '#f87171';
  }
});
