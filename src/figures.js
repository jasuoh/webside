import runs from './data/codexion.json';

const LABEL = { c: 'compiling', d: 'debugging', r: 'refactoring', x: 'burned out' };
const CAPTION = {
  edf_5_800_200_100_100_3_0: 'A recorded run. A bar only turns orange when that coder holds both dongles, so neighbours never overlap. The gaps are time spent waiting for one.',
  edf_4_310_200_100_100_5_0: 'Also recorded. Two compiles in a row take 400 ms, so 310 ms of patience cannot work. The monitor thread has to notice within 10 ms.',
};

export function gantt() {
  const box = document.getElementById('gantt'), caption = document.getElementById('gantt-caption');
  const buttons = document.querySelectorAll('[data-run]');
  const narrow = matchMedia('(max-width: 560px)');
  let shown = buttons[0].dataset.run;
  const draw = (name) => {
    shown = name;
    const { bars, end } = runs[name], coders = Math.max(...bars.map((b) => b[0]));
    const span = Math.max(...bars.map((b) => b[3]), end), left = 64, w = narrow.matches ? 380 : 760, row = 46; // a narrow drawing keeps the labels readable on phones
    const x = (t) => left + (t / span) * (w - left);
    const step = span > 1000 ? 400 : 100, marks = [];
    for (let t = 0; t <= span; t += step) marks.push(t);
    const rects = bars.map(([c, s, a, b]) => s === 'x'
      ? `<circle class="bar-x" cx="${x(a)}" cy="${(c - 1) * row + 17}" r="11"><title>Coder ${c} burned out at ${a} ms</title></circle>`
      : `<rect class="bar-${s}" x="${x(a) + 1}" y="${(c - 1) * row}" width="${Math.max(1, x(b) - x(a) - 2)}" height="34"><title>Coder ${c} ${LABEL[s]}, ${a} to ${b} ms</title></rect>`);
    box.innerHTML = `<svg viewBox="0 0 ${w} ${coders * row + 22}" role="img" aria-label="Timeline of ${coders} coders over ${span} milliseconds">
      ${Array.from({ length: coders }, (_, i) => `<text x="0" y="${i * row + 22}">Coder ${i + 1}</text>`).join('')}
      ${rects.sort((a, b) => a.includes('circle') - b.includes('circle')).join('')}
      ${marks.map((t) => `<text x="${x(t)}" y="${coders * row + 14}" text-anchor="${x(t) > w - 30 ? 'end' : t ? 'middle' : 'start'}">${t}${t ? '' : ' ms'}</text>`).join('')}
    </svg><div class="gantt-key">${[...new Set(bars.map((b) => b[1]))].map((s) => `<span><i class="key-${s}"></i>${LABEL[s]}</span>`).join('')}</div>`;
    caption.textContent = CAPTION[name];
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.run === name));
  };
  buttons.forEach((b) => b.addEventListener('click', () => draw(b.dataset.run)));
  narrow.addEventListener('change', () => draw(shown));
  draw(shown);
}

const NAMES = ['fn_add_numbers', 'fn_greet', 'fn_reverse_string', 'fn_get_square_root', 'fn_substitute_string_with_regex'];

export function decoder() {
  const typed = document.getElementById('typed'), keys = document.getElementById('keys'), list = document.getElementById('names');
  const figure = keys.closest('figure');
  const again = document.getElementById('again');
  let prefix = 'fn_';
  const press = (letter) => {
    if (!NAMES.some((n) => n.startsWith(prefix + letter))) return;
    const focused = keys.contains(document.activeElement);
    prefix += letter; draw();
    // a disabled button drops the focus, and typing would stop working
    if (focused && document.activeElement?.disabled !== false) (letters.find((b) => !b.disabled) ?? again).focus();
  };
  const letters = [...'abcdefghijklmnopqrstuvwxyz_'].map((letter) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = letter;
    if (letter === '_') b.setAttribute('aria-label', 'underscore');
    b.addEventListener('click', () => press(letter));
    keys.append(b);
    return b;
  });
  function draw() {
    const alive = NAMES.filter((n) => n.startsWith(prefix)), next = new Set(alive.map((n) => n[prefix.length]));
    typed.textContent = prefix;
    typed.classList.toggle('done', NAMES.includes(prefix));
    letters.forEach((b) => { b.disabled = !next.has(b.textContent); });
    list.innerHTML = NAMES.map((n) => alive.includes(n)
      ? `<li><b>${prefix}</b>${n.slice(prefix.length)}</li>` : `<li class="out">${n}</li>`).join('');
  }
  again.addEventListener('click', () => { prefix = 'fn_'; draw(); });
  figure.addEventListener('keydown', (e) => {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && /[a-z_]/.test(e.key)) press(e.key);
  });
  draw();
}
