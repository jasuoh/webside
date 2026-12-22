// BM25 as in 42-RAG-against-the-machine, over the text of this page:
// every passage is indexed together with its heading, and a score of 0 is no result.
const K1 = 1.5, B = 0.75;
const STOP = new Set(('a about an and are as at be but by can did do does each for from has have he how i if in into is it its me my no not of on or other '
  + 'so such tell that the their then there these they this to use used uses was were what when where which who why will with work works you your').split(' '));
const EXAMPLES = ['How do the drones avoid each other?', 'Does he know Python threads?', 'What runs on a laptop?'];

const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu)?.filter((w) => !STOP.has(w)) ?? [];

function passages() {
  const found = [];
  const add = (title, text, el) => found.push({ title, text, el, tokens: words(`${title} ${text}`) });
  for (const p of document.querySelectorAll('.chapter .words > p:not(.links), .project .text > p:not(.links)')) {
    const heading = p.parentElement.querySelector('h2');
    if (heading) add(heading.textContent, p.textContent, heading);
  }
  for (const li of document.querySelectorAll('.more li')) add(li.querySelector('a').textContent, li.querySelector('p').textContent, li);
  return found;
}

export function rank(docs, question) {
  const mean = docs.reduce((s, d) => s + d.tokens.length, 0) / docs.length;
  const terms = words(question).map((t) => {
    const df = docs.filter((d) => d.tokens.includes(t)).length;
    return [t, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))];
  });
  return docs.map((doc) => ({
    doc,
    score: terms.reduce((sum, [t, idf]) => {
      const tf = doc.tokens.filter((w) => w === t).length;
      return sum + idf * tf / (tf + K1 * (1 - B + B * doc.tokens.length / mean));
    }, 0),
  })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}

/** The text with the words of the question marked. */
function marked(text, terms) {
  const p = document.createElement('p');
  for (const piece of text.split(/([\p{L}\p{N}_]{2,})/u)) {
    if (!terms.has(piece.toLowerCase())) { p.append(piece); continue; }
    const m = document.createElement('mark');
    m.textContent = piece;
    p.append(m);
  }
  return p;
}

export function search() {
  const docs = passages();
  const form = document.getElementById('ask'), input = document.getElementById('question');
  const count = document.getElementById('count'), list = document.getElementById('hits');

  function run() {
    const terms = new Set(words(input.value)), results = rank(docs, input.value);
    count.textContent = results.length
      ? `${results.length} of ${docs.length} passages share a word with the question. The best three:`
      : 'No passage shares a word with that, so a language model would not be asked at all.';
    list.replaceChildren(...results.slice(0, 3).map(({ doc, score }) => {
      const li = document.createElement('li'), a = document.createElement('a'), points = document.createElement('span');
      doc.el.id ||= `passage-${docs.indexOf(doc)}`;
      a.href = `#${doc.el.id}`; a.textContent = doc.title;
      points.textContent = score.toFixed(2);
      points.title = 'BM25 score';
      li.append(points, a, marked(doc.text, terms));
      return li;
    }));
  }

  document.getElementById('examples').append(...EXAMPLES.map((q) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = q;
    b.addEventListener('click', () => { input.value = q; run(); });
    return b;
  }));
  form.addEventListener('submit', (e) => { e.preventDefault(); if (input.value.trim()) run(); });
  input.value = EXAMPLES[0];
  run();
}
