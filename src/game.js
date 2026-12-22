const KEYS = { arrowup: [0, 1], w: [0, 1], arrowdown: [0, -1], s: [0, -1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
const SAY = {
  caught: 'Caught! Pick a direction to go on.',
  cleared: 'Old town cleared. The ghosts get faster now.',
};

/** Lets the visitor take over Pac-Man. `azimuth` turns "up on the screen" into a way on the map. */
export function startGame(pacman, azimuth) {
  const box = document.getElementById('game'), play = document.getElementById('play'), pad = document.getElementById('pad');
  const score = document.getElementById('score'), status = document.getElementById('status');
  const panel = box.closest('.words'), chapter = box.closest('.chapter');
  const touch = matchMedia('(hover: none), (max-width: 860px)');
  const sin = Math.sin(azimuth * Math.PI / 180), cos = Math.cos(azimuth * Math.PI / 180);
  const game = { playing: false, stop: () => { if (game.playing) end(''); } };
  let best = 0;

  function end(text) {
    game.playing = false;
    pacman.stop();
    panel.classList.remove('playing');
    play.textContent = 'Play it yourself';
    score.textContent = ''; status.textContent = text;
  }

  function hear({ event, score: points, lives }) {
    if (event === 'over') {
      const record = best && points > best;
      best = Math.max(best, points);
      end(`Game over with ${points} points. ${record ? 'Your best so far!' : `Your best: ${best}.`}`);
      play.textContent = 'Play again';
      return;
    }
    score.textContent = `${points} points, ${lives} ${lives === 1 ? 'life' : 'lives'}`;
    if (event !== 'score') {
      status.textContent = SAY[event] ?? (touch.matches ? 'Pick a direction to start.' : 'Steer with the arrow keys or WASD. Esc ends the game.');
    }
  }

  const steer = ([right, up]) => {
    if (status.textContent) status.textContent = '';
    pacman.steer([right * cos - up * sin, -right * sin - up * cos]);
  };

  play.addEventListener('click', () => {
    if (game.playing) { end(''); return; }
    game.playing = true;
    panel.classList.add('playing');
    play.textContent = 'Stop';
    chapter.scrollIntoView();
    pacman.play(hear);
  });
  for (const b of pad.children) {
    const way = b.dataset.way.split(',').map(Number);
    b.addEventListener('pointerdown', () => steer(way));
    b.addEventListener('click', (e) => { if (!e.detail) steer(way); }); // from the keyboard
  }
  addEventListener('keydown', (e) => {
    if (!game.playing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { end(''); return; }
    const way = KEYS[e.key.toLowerCase()];
    if (!way) return;
    e.preventDefault(); // the arrows steer now, they do not scroll
    if (!e.repeat) steer(way);
  });
  box.hidden = false;
  return game;
}
