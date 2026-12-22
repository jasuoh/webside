# webside

My personal site: projects on a 3D model of Heilbronn. Scrolling moves the sun through 15 July.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static files in dist/
```

## Editing

| What | Where |
|---|---|
| Texts, projects | `index.html` |
| Colours, layout, print version | `src/style.css` |
| Camera, time of day per chapter | `VIEWS` in `src/main.js` |
| 3D model, drones, Pac-Man, animals | `src/city.js`, `src/drones.js`, `src/pacman.js`, `src/animals.js` |
| Clicks, keys, labels and speech bubbles in the model | `src/play.js` |
| Particles in the air | `src/motes.js` |
| Temperatures by hour | `src/weather.js` |

## Data

`src/data/` is generated: `python3 tools/build_data.py /path/to/test_maps` reads the output of the
[shade-routing pipeline](https://github.com/jasuoh/test_maps) and the recorded program runs and river areas in `tools/input/`.

© OpenStreetMap contributors (ODbL). Data source: LGL, www.lgl-bw.de, and Stadt Heilbronn, dl-de/by-2-0, simplified.

## Skills for Claude Code

`.claude/settings.json` enables [mattpocock/skills](https://github.com/mattpocock/skills), [taste-skill](https://github.com/Leonxlnx/taste-skill) and
[ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) for this project. [stop-slop](https://github.com/hardikpandya/stop-slop) is copied into `.claude/skills/`.

## Deploying

Every push to `main` builds and publishes to GitHub Pages. Once, in the repository settings: Pages → Source → GitHub Actions.
