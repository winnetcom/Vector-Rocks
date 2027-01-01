import { Game } from './game/Game';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #game canvas');
}

const game = new Game(canvas);
game.start();

const params = new URLSearchParams(location.search);
const shotParam = params.get('shot') || '';
const hashShot = location.hash.includes('shot=bounce')
  ? 'bounce'
  : location.hash.includes('shot=gameplay')
    ? 'gameplay'
    : '';
const storedShot = localStorage.getItem('vector-rocks-shot') || '';
const wantShot = hashShot || shotParam || storedShot;

if (wantShot === 'gameplay' || wantShot === 'bounce') {
  localStorage.removeItem('vector-rocks-shot');
  // Allow layout/resize before posing a mid-game scene.
  window.setTimeout(() => {
    if (wantShot === 'bounce') game.prepareScreenshotBounce();
    else game.prepareScreenshotGameplay();
  }, 250);
}
