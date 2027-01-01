import { Game } from './game/Game';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #game canvas');
}

const game = new Game(canvas);
game.start();

const params = new URLSearchParams(location.search);
const wantShot =
  location.hash.includes('shot=gameplay') ||
  params.get('shot') === 'gameplay' ||
  localStorage.getItem('vector-rocks-shot') === 'gameplay';

if (wantShot) {
  localStorage.removeItem('vector-rocks-shot');
  // Allow layout/resize before posing a mid-game scene.
  window.setTimeout(() => game.prepareScreenshotGameplay(), 250);
}
