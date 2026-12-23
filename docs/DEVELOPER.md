# Developer guide

This is the first document to read if you want to change BeamShot. It tells you what the program is made of, how to run, build and test it, where everything is, which rules the code follows and which traps to avoid. The other documents go deeper; the index in [README.md](README.md) says which one to open for which question.

## 1. What BeamShot is, in one page

BeamShot simulates a flashlight: an LED, a reflector (or none), a lens and a gasket, with real spectra. It makes pictures of the beam in two ways.

- **The live view** (the **Play** tab). The graphics card draws a test scene in real time (WebGL2). Each flashlight is a point source with a pre-computed beam pattern, corrected for the size of its head. This is fast and accurate a few head diameters away. It feeds a light meter, a polar graph and the eye model.
- **The beamshot** (the **Beamshot** tab). The processor traces photons one by one, through the LED dome, gasket, reflector and lens and across the scene, in 41 wavelength bands. This is slow and physically complete. The result is developed for an eye or a camera.

Both use the same part library, the same flashlight builder, the same scenes and the same eye constants. The program is **one HTML file** with no server and no packages at run time.

It has three layers, and each layer may only use the ones above it in this list.

| Layer | Folder | Runs in | Needs |
| --- | --- | --- | --- |
| The engine: spectra, optics, scenes, tracing, eye and camera | `src/engine` | the page, Web Workers and Node | nothing (no DOM) |
| The graphics and the interface | `src/gl`, `src/ui` | the page only | a browser |
| The build and the tools | `build`, `tools` | Node (and Python for the data) | Node 18 or newer |

## 2. Get started in five minutes

You need Node.js 18 or newer. Nothing has to be installed for the build or for the engine tests.

```
npm run build          # writes dist/BeamShot.html (and dist/beamshot_artifact.html)
npm run test:quick     # the fast tests, a few seconds
npm test               # every engine test and the documentation test, about two minutes
```

Open `dist/BeamShot.html` in a browser. The browser tests need Playwright:

```
npm install
npx playwright install chromium
npm run test:browser   # opens the built page in Chromium and checks it
npm run docs:check     # documentation test, then: does the manual name every control on the screen?
```

`npm run docs:api` rewrites [API.md](API.md) from the code (section 9).

To look at the engine without a browser, load it in Node exactly as the tests do:

```js
const BS = require('./tests/load').load();      // the whole engine with the part library
const cfg = BS.cfgFromLibrary(BS.D.hw, 'Luminus SFT40 6500K', 'Convoy L21A/L21B 11mm', null);   // a light from the library
const fl = BS.buildFlashlight(cfg);             // LED + cavity + lens
const ff = BS.farField(fl, 200000, 7);          // trace 200 000 photons into the far field
console.log(BS.beamMetrics(ff, BS.ledLumens(cfg.led, cfg.drive.current_a)));   // lumens, candela, throw, beam angle, spill
```

## 3. The map of the repository

Every file below is listed on purpose: `tests/test_docs.js` fails when a file is added and not written down here.

### The engine (`src/engine`, runs everywhere)

| File | What it holds |
| --- | --- |
| `src/engine/core.js` | Random numbers, spectra helpers, text parsing, colour science, spectrum generators, the wavelength sampler, `BS.setData` |
| `src/engine/optics.js` | The flashlight: Fresnel and lens materials, metals, reflectance, LED electrics, default LED spectra, die sampler, `buildFlashlight`, the library import |
| `src/engine/scene.js` | The scenes: materials, shapes, the bounding volume hierarchy, the preset scenes and the ambient light presets |
| `src/engine/render.js` | Light tracing, the camera, the far field and the beam numbers |
| `src/engine/post.js` | From spectral image to picture: channels, glare, the eye, cameras, tone curves, the HDR file |
| `src/engine/preview.js` | A processor version of the live view. Only the tests use it (see [ROADMAP.md](ROADMAP.md)) |
| `src/engine/lightmodel.js` | The beam model: the tables that the shaders and the instruments read |
| `src/engine/worker.js` | The message handler of a Web Worker (and of the fallback inside the page) |

### The graphics and the interface (`src/gl`, `src/ui`, browser only)

| File | What it holds |
| --- | --- |
| `src/gl/gl_shaders.js` | The shader sources |
| `src/gl/gl_view.js` | The WebGL2 renderer of the live view |
| `src/gl/hw_probe.js` | The hardware probe: what the browser and the device can do, tested by using it |
| `src/ui/shell.html` | The page with the placeholders that the build fills |
| `src/ui/style.css` | All styles: colour tokens, dark mode, layout, the Help tab |
| `src/ui/ui_core.js` | `UI`: element builder, form controls, storage, events, saving files, the compute pool, the tab bar, shared state |
| `src/ui/ui_slots.js` | The six flashlight slots, their presets and far-field staging, the light meter, the polar graph |
| `src/ui/ui_play.js` | The **Play** tab |
| `src/ui/ui_lights.js` | The **Lights** tab |
| `src/ui/ui_spectra.js` | The **Spectra** tab |
| `src/ui/ui_render.js` | The **Beamshot** tab |
| `src/ui/ui_hw.js` | The **Hardware** tab |
| `src/ui/ui_help.js` | The **Help** tab and the round "?" button |
| `src/ui/ui_about.js` | The **About** tab |
| `src/ui/ui_boot.js` | Startup |

### The build, the tools and the tests

| File | What it holds |
| --- | --- |
| `build/build.js` | Joins everything into `dist/BeamShot.html` |
| `build/build_data.py` | Makes `build/data.js` from the two source projects (section 5) |
| `build/data.js` | The part library and the spectral tables, as one JavaScript value. Generated, but committed |
| `build/md.js` | A small Markdown converter, used to put the manual into the Help tab |
| `tools/gen_api.js` | Writes and checks [API.md](API.md) |
| `tests/load.js` | Loads the engine in Node the way the page does. Every engine test starts here |
| `tests/run_all.js` | Runs the engine tests one after another (`--quick`, `--verbose`) |
| `tests/test_core.js` | Colour science: white points, colour temperature, colour rendering, 683 lm/W, scotopic ratio, spectrum generator, wavelength sampler |
| `tests/test_leds.js` | Every LED has an explicit, labelled spectrum, and a spectrum labelled with a colour temperature has that colour temperature |
| `tests/test_optics.js` | Metals, a perfect parabola, lens transmission, the gasket opening, the dome, frosted lens, orange peel, colour over angle, and a sweep of every LED with several reflectors |
| `tests/test_render.js` | The tracer on simple cases: the direct cone, inverse-square and cos⁴ on a wall, the first-hit pass against brute force, haze, the beam numbers of real lights |
| `tests/test_post.js` | Channels, glare, eye adaptation, camera exposure, the HDR file |
| `tests/test_lightmodel.js` | The beam model: profile, colour, the near-field table against a direct photon count, tints, ambient rows |
| `tests/test_preview.js` | The processor version of the live view against the tracer, where the point-source assumption holds |
| `tests/test_worker.js` | The worker messages, through the same handler the page uses |
| `tests/test_md.js` | The Markdown converter, and the real manual |
| `tests/test_docs.js` | The documents against the code (section 9) |
| `tests/browser/smoke.js` | The built page in Chromium: it starts, every tab opens, no errors, no sideways scrolling on a phone, the Help tab works |
| `tests/browser/inventory.js` | Lists every control of every tab (used by the next one) |
| `tests/browser/doc_check.js` | The manual against the screen (section 9) |
| `.github/workflows/ci.yml` | Tests on every push and pull request |
| `.github/workflows/pages.yml` | Builds the page and publishes it on GitHub Pages |
| `.github/workflows/release.yml` | Makes a release with the page attached when a version tag is pushed |

### The rest

`package.json` (scripts; the only dependency is Playwright, for the browser tests), `README.md`, `CONTRIBUTING.md`, `NOTICE.md` and `LICENSE` with `LICENSES/GPL-3.0.txt` (the licences, section 8), `.github/dependabot.yml` (a monthly pull request for new versions of the actions and of Playwright), `.gitignore` (`dist` is never committed), `assets` (the pictures of the README) and `docs` (this folder).

## 4. How the pieces fit together

```
build/data.js  (LEDs, reflectors, gaskets, spectral tables)
      |  BS.setData
      v
library record --BS.cfgFromLibrary--> cfg (one plain object per light) --BS.buildFlashlight--> fl (LED, cavity, lens)
                                                                                                  |
        far field: BS.makeFarField in a worker, in three stages (30 000, 250 000, 1 500 000 photons)
                                                                                                  v
                          ff (intensity and colour by angle) --BS.makeBeamModel--> tables (textures)
                                  |                                                       |
                                  v                                                       v
         light meter, polar graph, comparison table              BSGL.View draws the scene on the graphics card
                                                                  then the eye, camera or meter pass --> canvas (Play tab)

"Take a beamshot" (key B):
   BS.makeRenderContext + BS.runBatch in several workers --> spectral image (41 bands)
   --> BS.composeChannels --> BS.eyeMap or BS.cameraMap --> canvas, and the files you can save (Beamshot tab)
```

What to read for each arrow: the physics in [PHYSICS.md](PHYSICS.md) (the chain in section 1), the data structures and functions in [ENGINE.md](ENGINE.md), the tabs, the six slots and the compute pool in [INTERFACE.md](INTERFACE.md).

Two facts explain most of the design. **First**, the tracer starts at the LED, not at the camera, because the interesting light travels LED, reflector, scene, camera through a very small source; a path that starts at the camera would almost never find it. Every photon is connected to the camera at every bounce. **Second**, tracing a beam takes minutes and a game needs sixty pictures a second, so the live view does not trace anything. It traces the flashlight alone once (the far field), keeps the result as tables and lets the graphics card look the tables up for every pixel.

## 5. The build

`node build/build.js` (or `npm run build`) reads the source files and writes two files in `dist`:

- `dist/BeamShot.html`: a complete document, with the styles, all scripts, the data and the manual inside. Open it, host it, attach it to a release.
- `dist/beamshot_artifact.html`: the same page without the `<html>`, `<head>` and `<body>` tags, for tools that wrap the page themselves (the Artifact tool of the assistant that made this project is one).

The page text is `src/ui/shell.html` with seven placeholders filled in. The build stops with an error if a source file contains a closing script or style tag, or if a placeholder is left.

| Placeholder | Filled with |
| --- | --- |
| `{{CSS}}` | `src/ui/style.css` |
| `{{ENGINE}}` | the engine files joined in this order: `core`, `optics`, `scene`, `render`, `post`, `preview`, `lightmodel` (`engineFiles` in `build/build.js`) |
| `{{DATA}}` | `build/data.js` |
| `{{WORKER}}` | `src/engine/worker.js` |
| `{{BUILD}}` | a small JSON text with the address of the source repository and the commit, or empty text |
| `{{HELP}}` | `docs/MANUAL.md` converted to HTML by `build/md.js` |
| `{{UI}}` | the interface files joined in the order of `uiFiles` in `build/build.js` |

Things to know:

- **The order of the files is written twice**: in `build/build.js` and in `tests/load.js` (the engine only). Change both. For the interface the order of `uiFiles` also decides the order of the tabs.
- **A worker is made from three texts of the page**: the engine, the data and the worker file (script ids `bs-engine`, `bs-data`, `bs-worker`). That is why `worker.js` is not part of `{{ENGINE}}`.
- **The source link.** The AGPL asks that people who use a hosted copy can get its source. When the build runs in GitHub Actions it reads `GITHUB_REPOSITORY` (and `GITHUB_SERVER_URL`, `GITHUB_SHA`) and the page shows a link to the repository in the footer and in the credits of the **About** tab (with the short name of the commit). On your own machine set `BEAMSHOT_REPO=owner/name` to get the same.
- **The data file.** `build/data.js` is generated from two other projects and committed, so nobody needs them to build. To refresh it: `python3 build/build_data.py --flashlight-sim PATH --colorchecker PATH` (two checkouts of the projects named in [NOTICE.md](../NOTICE.md); `--out FILE` writes somewhere else). The data has three groups: `hw` (the LEDs, reflectors and gaskets of flashlight-sim), `spd` (the spectral tables of colorchecker) and `charts` (reflectance sets and colour gels). All spectra stay on the grid of the sources, 380 to 780 nm in steps of 5 nm (81 values). Run `npm test` afterwards: `tests/test_leds.js` checks the LED spectra.

## 6. The rules of the code

The long versions are in [ENGINE.md](ENGINE.md) section 1 and [INTERFACE.md](INTERFACE.md) section 1. In short:

- **Plain JavaScript, no framework, no bundler, no modules.** Each file is one function that runs at once (an IIFE) and adds names to a global object: `BS` (engine), `UI` (interface), `BSGL` (graphics), `BSHW` (hardware probe). The data is `BS_DATA`. There is no `import`, so the build and the tests join the files in a fixed order.
- **The engine never touches the page.** No `window`, no `document`. That lets the same file run in the page, in a worker and in the tests.
- **The engine is repeatable.** It draws random numbers only from the generator `BS.makeRng`, so the same seed gives the same result. The one exception is the grain of the eye and camera pictures (`BS.eyeMap`, `BS.cameraMap`).
- **Units.** Spectra are `Float64Array(81)` on 380 to 780 nm. The tracing sums 41 bands of 10 nm. Lengths of the flashlight are in millimetres, scenes are in metres. The exact conventions are in [ENGINE.md](ENGINE.md).
- **Do not allocate in hot loops.** The tracer runs millions of photons.
- **One short comment for every exported name.** [API.md](API.md) is made from those comments. The comment is on the same line, or in the lines just above.
- **The interface is built with the element builder `UI.h`** (it makes elements and sets text, never HTML). The only `innerHTML` is in `ui_help.js`, which shows the manual that the build made from `docs/MANUAL.md`. Keep it that way.
- **No network at run time.** The only request is for two web fonts, and the page works without them.
- **Words on the screen are short, plain English.** The manual repeats every label exactly, in bold. When you rename a control, rename it in the manual (section 9).
- **Styles use tokens.** Colours are variables on `:root` (`--bg`, `--panel`, `--fg`, `--accent` and the others in `src/ui/style.css`); dark mode comes from `prefers-color-scheme` and from `[data-theme]`. Do not write colours into components.
- **The page must not scroll sideways on a phone.** `tests/browser/smoke.js` checks it.

## 7. The tests

| Command | What it does | Time |
| --- | --- | --- |
| `npm run test:quick` | `test_core`, `test_leds`, `test_post`, `test_optics` | a few seconds |
| `npm test` | every `tests/test_*.js`, each in its own process, one line each | about two minutes (135 s on two processors) |
| `npm run test:browser` | `tests/browser/smoke.js` on the built page | about 20 seconds |
| `npm run docs:check` | `tests/test_docs.js`, then `tests/browser/doc_check.js` | about 10 seconds |

**What the tests are.** They are checks of physical and logical facts, not copies of old output. A test says that a perfect paraboloid sends the fraction cos²θ of the light into its beam, that a wall follows the inverse-square law, that a coated window transmits what Fresnel says, that the live-view model and a full trace agree. When such a test fails, either the code is wrong or you have found something that the documentation should say. Do not change the expected number to make a test pass without understanding why it moved.

**Add a test.** Create a new file in `tests` whose name starts with `test_` and ends with `.js`. The runner finds every `test_*.js`, runs it in its own process and counts a non-zero exit code as a failure. Start with `const BS = require('./load').load();`. Add the file name to `QUICK` in `tests/run_all.js` only if it runs in a few seconds, because the Pages and release workflows run the quick set before they publish.

**The browser tests.** They need the built page. `smoke.js` opens it in Chromium with software graphics (`--enable-unsafe-swiftshader`) and blocks the web fonts, so it works offline. Set `SMOKE_SHOTS=folder` to also save a picture of every tab. Software graphics are slow, so the page switches to a low picture quality, which is also a good test of that path.

## 8. Continuous integration and publishing

| Workflow | When | What |
| --- | --- | --- |
| `.github/workflows/ci.yml` | every push to `main` or `master`, every pull request | job **Engine tests**: `npm test`. Job **Page in a browser**: install Playwright and Chromium, build, `npm run test:browser`, `npm run docs:check` |
| `.github/workflows/pages.yml` | every push to `main` or `master`, or by hand | quick tests, build, copy `dist/BeamShot.html` to `index.html`, publish on GitHub Pages |
| `.github/workflows/release.yml` | a pushed tag that starts with `v` | quick tests, build, make a release with `BeamShot-<tag>.html` attached |

[PUBLISHING.md](PUBLISHING.md) explains the one-time setup (a public repository, then **Settings**, **Pages**, **Source: GitHub Actions**). To make a release: `git tag v1.1.0` and `git push origin v1.1.0`. Dependabot opens a pull request once a month for new versions of the actions and of Playwright.

**Licence.** The page contains data of flashlight-sim (GPL-3.0) and colorchecker (AGPL-3.0), so the whole work is distributed under the AGPL-3.0 ([NOTICE.md](../NOTICE.md) has the reasons). The Cornell-box-path-tracer project has no licence file, so nothing was taken from it. If you add data or code from somewhere else, check its licence first and record it in `NOTICE.md`.

## 9. Keeping the documents true

The documents are checked by two tests. Both are part of `npm run docs:check`; the first one also runs in `npm test`.

- `tests/test_docs.js` checks that [API.md](API.md) is up to date; that every `BS.` name, `UI.`, `BSGL.` and `BSHW.` name, file path, field name and link in a document exists; that no `[CHECK ...]` marker is left; that every file of `src`, `build`, `tools`, `tests` and `.github/workflows` is on the map in section 3; that every document is in the index [README.md](README.md); that every npm script is explained here; and that every tab has its chapter in the manual.
- `tests/browser/doc_check.js` opens the built page, reads every control on every tab and checks that the manual names it. It also lists bold terms of the manual that exist nowhere on the screen or in the interface code, which is how a renamed control shows up. That second list is for you to read; only a missing name fails the check.

**If you change X, change Y.**

| You change | Then change |
| --- | --- |
| a function or value on `BS`, `UI`, `BSGL` or `BSHW` | its one-line comment, then run `npm run docs:api` and commit [API.md](API.md) |
| the label, unit, range or default of a control, or add or remove a control | [MANUAL.md](MANUAL.md): the exact label in bold and the row in the table of that panel |
| a physical model, a formula or a constant | the section in [PHYSICS.md](PHYSICS.md), the text of the **About** tab in `src/ui/ui_about.js`, and the manual if the person can see the effect |
| a data structure of the engine (the light settings, a render job, the far field, a scene) | section 4 of [ENGINE.md](ENGINE.md) |
| the state, the events, a storage key or the way a tab works | [INTERFACE.md](INTERFACE.md) |
| add, rename or remove a file | the map in section 3 of this document, and the index [README.md](README.md) for a document |
| make a choice that has a price (a trade-off) | add an entry at the end of [DECISIONS.md](DECISIONS.md) |
| find a limit or think of an improvement | [ROADMAP.md](ROADMAP.md) |
| add a tab | a chapter `## The ... tab` in the manual, the table `CHAPTER` in `src/ui/ui_help.js`, a line in the README |

**How to write.** Plain, short sentences. Give exact on-screen labels in bold. Copy numbers from the code or from a measurement, never from memory. When you cannot find out a fact, write `[CHECK: what is unknown]` while you draft; the test does not let a marker stay.

## 10. Finding your way when something is wrong

- **The console.** In the page, `BeamShot.BS` is the engine and `BeamShot.UI` is the interface. For example `BeamShot.UI.S.cfg` is the setting of the light in your hand and `BeamShot.UI.slots` are the six lights.
- **Open a tab by address.** Add `#play`, `#lights`, `#spectra`, `#render`, `#hardware`, `#help` or `#about` to the address.
- **Saved data.** Everything the page keeps is in the browser's local storage under names that start with `beamshot.` (the lights, your parts, the settings of the Play and Beamshot tabs, the scene and the hardware result). To start fresh, clear the site data in the browser or delete those keys. The list is in [INTERFACE.md](INTERFACE.md) section 4.
- **Workers.** The page makes its workers from a text blob. If no worker answers within five seconds, the page runs the work inside the page itself, so a browser that blocks workers is slow but not broken.
- **No WebGL2.** The Play tab says so, and the other tabs still work. In a test machine without a graphics card, start Chromium with `--enable-unsafe-swiftshader`.
- **A number is wrong.** Reproduce it in Node with the snippet in section 2. Every quantity of the engine has its unit in [ENGINE.md](ENGINE.md), and every formula is in [PHYSICS.md](PHYSICS.md).

## 11. Traps

The full lists are in [ENGINE.md](ENGINE.md) section 8 and [INTERFACE.md](INTERFACE.md) section 16. The ones that bite first:

- The file order is written in two places (section 5).
- A closing script tag in a source file breaks the page. The build refuses it; do not write that text, not even in a comment.
- Typed arrays do not survive a message to a worker as typed arrays. `BS.reviveCfg` and `BS.makeRenderContext` turn the plain arrays back. Use them when you add a spectrum to the settings.
- The random seeds of workers and of the far field are fixed on purpose. A picture can be repeated exactly; keep it so.
- The titles of the `##` headings in the manual become the chapter names. If you rename one, change the table `CHAPTER` in `src/ui/ui_help.js` (the test tells you).
- `dist` is not in the repository. A change in the source is not in the page until you build.

## 12. Where to start

Read [ROADMAP.md](ROADMAP.md): every idea has the place in the code, the size of the job and how to check it. Read [DECISIONS.md](DECISIONS.md) before you undo something that looks strange; it says why it is that way. Good first jobs are the small ones at the top of the roadmap.
