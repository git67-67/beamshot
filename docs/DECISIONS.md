# Decisions and history

This document says why BeamShot is built the way it is. Read it before you undo something that looks strange. Each entry has the same four parts:

- **Decision**: what was chosen.
- **Why**: the facts that led to it. These are facts about the code and the problem, so you can check them.
- **Price**: what it costs. Every choice has a price; knowing it tells you when the choice is worth revisiting.
- **Look again when**: the situation in which a different choice would be better.

When you make a choice that has a price, add an entry at the end of section 1 (number it with the next D number). Do not rewrite an old entry; if a decision is replaced, say so in the old entry and in the new one. Ideas that are not decisions go to [ROADMAP.md](ROADMAP.md).

## 1. The decisions

### D1. One self-contained HTML file

**Decision.** The build joins the styles, the engine, the part library, the worker, the manual and the interface into `dist/BeamShot.html`.

**Why.** The person who owns the project wanted something to open and use. One file opens from a disk, from any web server and from GitHub Pages (`pages.yml` copies it to `index.html`), and a release has one attachment. There is no run-time installation.

**Price.** Every change needs a rebuild. The file is large, about 1.2 MB, of which the data (`build/data.js`) is about 0.5 MB. A source file may not contain a closing script tag, because the file is made of script tags.

**Look again when.** The data grows a lot (then load it as a second file) or the page needs a service worker.

### D2. Plain JavaScript, no framework, no bundler

**Decision.** Every source file is one function that runs at once and adds to a global object (`BS`, `UI`, `BSGL`, `BSHW`). The build is a script of about 50 lines that joins texts in a fixed order.

**Why.** The same files must run in the page, in Web Workers and in Node (the tests). Joining text does that without any tool. There is nothing to install to build or to run the engine tests; the only package is Playwright, for the browser tests.

**Price.** The file order is written by hand, in `build/build.js` and in `tests/load.js`. Names are global. Nothing checks types or finds unused code for you.

**Look again when.** The code becomes several times larger, or when a new developer team wants types. Then change to ES modules and a bundler; keep the global names as the public surface so [API.md](API.md) stays valid.

### D3. The engine knows nothing about the page

**Decision.** `src/engine` never uses `window` or `document`.

**Why.** Photon tracing is heavy and must run in workers, which have no page. The tests run the same text in Node. Everything that needs the page (saving a file, the canvas) is in `UI`.

**Price.** Whatever needs the page (saving files, the ZIP writer in `ui_core.js`, the canvas) cannot be tested in Node.

**Look again when.** Never, in practice. This rule is what makes the tests meaningful.

### D4. Two ways to make a picture

**Decision.** The **Play** tab draws a real-time view on the graphics card from a model of the beam. The **Beamshot** tab traces photons on the processor.

**Why.** Tracing a clean picture takes minutes (the measured speed is in [ENGINE.md](ENGINE.md) section 6) and a game needs sixty pictures a second. A person who wants to compare lights, walk around and lose night vision needs the game; a person who wants the exact picture waits for the trace. Both use the same lights, scenes and eye constants.

**Price.** The two can differ. The live view is accurate a few head diameters from the light (within 10 % at 1 m and 25 % at 0.5 m in a check with a flood light, see the README) and approximate closer. The agreement was tested in two ways: `tests/test_preview.js` (the processor version against the tracer) and a comparison of the graphics-card version with the processor version that was run during development and whose numbers are quoted in the README and in [PHYSICS.md](PHYSICS.md) section 15. The program for that comparison is not in the repository. Making it an automatic test is the first item of [ROADMAP.md](ROADMAP.md).

**Look again when.** Graphics cards can trace the flashlight itself in real time. Until then the two-picture design stays.

### D5. The live view uses a far-field beam model

**Decision.** Each light is traced once, alone, into a far field: intensity and colour by angle. [PHYSICS.md](PHYSICS.md) section 9 turns this into tables, with a correction for the size of the head, and the shaders look the tables up for every pixel. The trace comes in three stages (30 000, 250 000 and 1 500 000 photons) so a rough beam is there at once and gets smoother. The light in your hand is traced first.

**Why.** It is the cheapest model that keeps the real optics: the pattern of a light with a particular LED, reflector, lens and gasket, including colour change over the angle. The same tables feed the pictures, the light meter and the polar graph, so what you see and what you read agree.

**Price.** Close to the head the point-source assumption breaks down, and the correction for the head size is an approximation. Light from the scene does not bounce back onto the scene in the live view (the Beamshot has it).

**Look again when.** You want to look at the beam from inside the reflector, or want interreflection in the live view. See [ROADMAP.md](ROADMAP.md).

### D6. WebGL2 directly, no 3D library

**Decision.** The live view is written in WebGL2 with its own shaders (`src/gl`).

**Why.** What the live view does is not what a general scene library is made for. The picture is kept in a floating-point target with X, Y, Z and the scotopic luminance, because the eye model needs real luminance in cd/m². A statistics pass reads the average luminance back without stopping the frame. Every pixel looks up the beam tables. The last pass is the eye, the camera or the light meter. The scene itself is a few boxes, planes, cylinders and spheres, so a scene library would add size and no help. The page also stays one file with no run-time package.

**Price.** More code to own: the shaders, the handling of lost contexts, and the cases where a device cannot render to floating-point targets (the view then stores values at a smaller scale). This is why a hardware probe exists (D15).

**Look again when.** The scenes get models, textures or animation; then a library for loading and managing them can pay for itself, and the shaders can stay.

### D7. The tracer starts at the light and connects every photon to the camera

**Decision.** Light tracing with a connection to the camera at every scattering event.

**Why.** [PHYSICS.md](PHYSICS.md) section 8.1 gives the argument: a flashlight is a tiny, bright, very directional source, and a tracer that starts at the camera rarely finds it. Starting at the source uses the traced emission as it is.

**Price.** Depth of field is not possible and the picture is a pinhole picture. Every pixel needs photons to reach it, so noise falls only with the square root of the number of photons.

**Look again when.** You need depth of field or a very different camera. A bidirectional method would be the next step.

### D8. 41 bands of 10 nm in the picture, 81 values of 5 nm in the data

**Decision.** The data and all spectra use 380 to 780 nm in steps of 5 nm. The Beamshot picture keeps 41 bands of 10 nm, and a photon adds its light to the two nearest bands with linear weights.

**Why.** The data of the two source projects is on the 5 nm grid, and keeping it avoids resampling at load. The picture buffer is the biggest memory: each pixel holds one number per band, so at 800 × 450 pixels one buffer is about 59 MB, and a render holds one for every worker, the latest snapshot of each, and the merged sum. The Beamshot tab keeps this under a memory budget (700 MB, or 350 MB on a phone or tablet). Keeping all 81 values would double the buffers. The sensitivities of the eye and of the cameras are smooth curves, so bands of 10 nm carry the colour well.

**Price.** A very narrow line (a laser line, a gas lamp) is smeared over two bands.

**Look again when.** Narrow lines matter. The number of bands is set by `NB`, `BW` and `B0` in `src/engine/render.js`; `PX_BYTES` in `src/ui/ui_render.js` and the camera sensitivities (`BS.cameraSens`) depend on it, and several texts say 41.

### D9. Six lights

**Decision.** There are six slots: six lights in the hand, on the hotbar, in the Lights tab, in the comparison table and under the keys 1 to 6.

**Why.** The aim of the game is to compare lights quickly. Six lights are enough to compare several types, and they fit the number keys 1 to 6.

**Price.** The number is not a limit of the engine, but the interface assumes it in several places: the start lights, the saved list (which is used only when it has as many entries as there are start lights), the cards and the keys.

**Look again when.** Someone needs more lights. Check every place in [INTERFACE.md](INTERFACE.md) section 5 before you change it.

### D10. The eye is a typical model, not a person

**Decision.** The eye has rods and cones that adapt separately, a pupil, veiling glare, and a slow recovery. Its constants are typical magnitudes from the literature (listed in [PHYSICS.md](PHYSICS.md) section 17), not fitted to any person.

**Why.** The aim is to show the effect that matters when you choose a light: strong light close to you costs night vision, and the far field disappears. A typical model shows it. A personal model needs measurements that nobody has provided.

**Price.** The absolute times and thresholds are typical, not exact. There is no afterimage, no difference between the centre and the edge of the field, and the pupil does not move smoothly.

**Look again when.** You have data for a person, or a user needs a different age. See [ROADMAP.md](ROADMAP.md).

### D11. Every LED has an explicit, labelled spectrum

**Decision.** The flashlight-sim library has no LED spectra. BeamShot gives every LED one and shows its kind on a badge (**measured**, **blend**, **typical**, **modelled**, **assumed** when the name has no colour temperature, or **custom** when you replaced it). One LED is a real measurement, three are blends of measured ones, most are a CIE LED illuminant of the colour temperature in the part name, and the amber one is modelled. `tests/test_leds.js` fails if an LED has none, or if a spectrum labelled with a colour temperature does not have that colour temperature.

**Why.** A beam without a spectrum has no colour, and the colour of a light is one of the things people compare. Hiding the fallback would make a typical spectrum look like a measurement.

**Price.** Most spectra are typical. A real LED of the same colour temperature can differ in colour rendering and in the blue peak.

**Look again when.** A measured spectrum is available for an LED. The **Spectra** tab already lets a person replace one; adding it to the library means a change in `build/build_data.py` or in the data files and a note in [NOTICE.md](../NOTICE.md).

### D12. Orange peel depth is 20 µm until you change it

**Decision.** The library lists about 140 µm of dimple depth for every reflector. BeamShot uses 20 µm.

**Why.** A value that is the same for every reflector reads like a default, not like a measurement. The depth changes the beam strongly (orange peel widens the beam without losing light, which `tests/test_optics.js` checks), so it matters which value is the start.

**Price.** 20 µm is a judgement, not a measurement. The value from the library stays in the settings of the part, and the button **Use library value** puts it back.

**Look again when.** Someone measures the surface of a real reflector.

### D13. Lens values are assumed

**Decision.** The library has no lenses. A lens added to a light has a thickness of 2 mm, a refractive index of 1.52, an Abbe number of 60 and a small anti-reflection residual (the exact defaults are in the table in [ENGINE.md](ENGINE.md) section 4.2).

**Why.** A lens is part of what people want to try (frosted, clear, coated). Typical values are better than none, and all of them can be edited in the Lights tab.

**Price.** The numbers are typical, not from a catalogue.

**Look again when.** A lens catalogue is added to the library.

### D14. Simple first, advanced hidden

**Decision.** The first screens show only what a person who wants to compare lights needs. Every parameter exists, in sections called **Advanced** that are closed at the start.

**Why.** The first version showed all the settings at once, and the feedback was that it was not intuitive and too complicated. The parameters are needed for editing, not for looking.

**Price.** A parameter can be hard to find. The manual lists every one, and the Help tab has a search.

**Look again when.** Test users still get lost; then look at the order of the panels, not at the number of parameters.

### D15. The hardware probe is part of the web page

**Decision.** The page tests the device itself (graphics, processor, screen, controllers) and sets the picture quality of the Play tab from the result. There is no separate native program.

**Why.** The person who owns the project first asked for a native tool that probes all hardware, then decided to stay with the web page. What a browser reports about a device is partial, so the probe measures instead of trusting names: it writes and reads a floating-point target, times the picture at several sizes, runs photon tracing in workers, samples the refresh rate and tries pointer lock, full screen and controllers. The result is remembered for this device only.

**Price.** It can only learn what the browser lets a page do.

**Look again when.** A feature needs something that a web page cannot reach.

### D16. Heavy work runs in workers, with a fallback in the page

**Decision.** The far field and the beamshot run in Web Workers made from a text blob of the page. If no worker answers within five seconds, the page does the work itself.

**Why.** The page must stay responsive. A host can forbid workers that are made from a blob (a strict content security policy does); the page should be slow there, not dead.

**Price.** The fallback blocks the page while it works.

**Look again when.** Never needed a change so far.

### D17. Everything stays in the browser

**Decision.** Settings, your parts and your spectra are kept in the browser's local storage. Nothing is sent anywhere. The page has no account and makes no request except for two web fonts.

**Why.** A simulator needs no server, and a person who tests a light design may not want it uploaded.

**Price.** Nothing follows the person to another device. The scene material overrides from the Spectra tab, the pad of scratch spectra and the beamshot picture are not kept at all.

**Look again when.** People ask for sharing. Export and import of settings is the first step; see [ROADMAP.md](ROADMAP.md).

### D18. One manual for the Help tab and for GitHub

**Decision.** `docs/MANUAL.md` is the only copy. The build converts it to HTML with its own converter (`build/md.js`, about 200 lines) and the **Help** tab shows it; GitHub shows the same file.

**Why.** Two copies of a manual drift apart. A library for Markdown would be the largest dependency of the build. The converter supports what the manual uses, and `tests/test_md.js` converts the real manual and checks its structure.

**Price.** If you use a Markdown feature that the converter does not know, it will not look right in the Help tab. Look at the Help tab after you edit the manual.

**Look again when.** The manual needs features such as footnotes or images.

### D19. The API reference is generated and the documents are tested

**Decision.** [API.md](API.md) is written by `tools/gen_api.js` from the code and its comments. `tests/test_docs.js` and `tests/browser/doc_check.js` check the documents against the code and the screen.

**Why.** A reference that is written by hand is wrong after the next change. A script cannot write the explanations, but it can tell when they point at things that no longer exist, and when a control has no description.

**Price.** Every exported name needs a one-line comment, and the checks have to be kept up to date with the layout of the documents.

**Look again when.** The checks produce more noise than help; then relax the rule that is noisy, do not drop the checks.

### D20. Tests check facts

**Decision.** The tests state physical and logical facts (a perfect parabola, the inverse-square law, Fresnel, the colour of a CIE illuminant, a worker message), not stored outputs.

**Why.** A stored output says that nothing changed. A fact says that the program is right. When a stored number moves, nobody knows which is wrong.

**Price.** Some behaviour is not covered (the look of the live view, for example, is only checked indirectly).

**Look again when.** A bug appears that no fact would have caught; add a fact for it.

### D21. AGPL-3.0, and a source link in hosted builds

**Decision.** BeamShot is under the GNU Affero General Public License, version 3. A build made in GitHub Actions links to its repository.

**Why.** The page contains the data of flashlight-sim (GPL-3.0) and colorchecker (AGPL-3.0), and their licences allow combining them into a work under the AGPL-3.0 ([NOTICE.md](../NOTICE.md); this is a summary and not legal advice). The AGPL asks that people who use a hosted copy can get its source. Cornell-box-path-tracer has no licence file, so nothing was taken from it.

**Price.** Anyone who hosts a modified copy must offer their source too.

**Look again when.** The data of the two projects is replaced, or the projects change their licences.

### D22. `preview.js` stays in the engine although the page does not use it

**Decision.** `src/engine/preview.js` is a processor version of the live view. The page does not use it; only `tests/test_preview.js` does.

**Why.** It is the reference that the point-source model is tested against, in Node, without a graphics card.

**Price.** About 8 KB of the page do nothing.

**Look again when.** You use it as a fallback for browsers without WebGL2, or you move the test and remove it from the build. See [ROADMAP.md](ROADMAP.md).

### D23. Tabs register themselves

**Decision.** Each tab is one file that ends with a call to add itself. The tab bar shows the tabs in the order of the files in `uiFiles` in `build/build.js`.

**Why.** There is no central table to edit, and a tab can be added or removed by adding or removing one file and one line.

**Price.** The order of the tabs is the order of the files, which is easy to forget.

**Look again when.** Tabs need to be switched on and off by settings.

### D24. The scenes are a few simple shapes

**Decision.** A scene is a list of planes, spheres, cylinders, boxes and quads with materials. The tracer and the live view read the same description.

**Why.** The aim is to compare beams, not to make a landscape. A scene of simple shapes can be traced exactly, drawn simply, and described by a few numbers.

**Price.** No imported models and no photographic textures.

**Look again when.** People want their own scenes. See [ROADMAP.md](ROADMAP.md).

## 2. History

The project was built in six steps, all in December 2026. Each step started from a request of the person who owns the project.

1. **The engine and a first interface.** The request: a spectrally and physically accurate simulation of an LED, reflector and lens, a game-like way to aim the light at simple scenes, a realistic picture that includes the adaptation of an eye or a camera, a choice of parts from the flashlight-sim library with an editor, and editable spectra. Result: the spectral engine, the part editors, the spectrum editor, a traced picture and the first tests.
2. **A game.** The feedback was that the first interface was not intuitive, too complicated, slow and not good-looking, and that it should feel like a game, with a lux meter, colour temperature and Duv, a polar graph, easy switching between lights, spectra for every LED and an eye that really adapts. Result: the real-time WebGL2 view, the six lights on the hotbar, the instruments, the live eye model, the simple defaults with **Advanced** sections closed, and the beam model that connects the engine to the graphics card (D4, D5, D6, D11, D14).
3. **The hardware check.** The request was a native tool that probes the hardware and tries it out; the decision was to keep everything in the web page. Result: the hardware probe and the **Hardware** tab (D15).
4. **A page to open.** The single-file build made it possible to publish the page as an artifact in the assistant's viewer (D1).
5. **GitHub.** The request: put it on GitHub with a GitHub Page, maybe with Actions. Result: the repository layout, the three workflows, the licence work and [PUBLISHING.md](PUBLISHING.md) (D21).
6. **Documentation.** The request: documentation, help, a manual that explains every function and parameter and a workflow, and how everything was made and why and how to improve it for later developers. Result: this folder and the **Help** tab.

**What the documentation work found.** Writing the documents against the code showed three places where the program and its own texts disagreed. All three were fixed and are covered by checks:

- The gasket control **Opening shape** did nothing. It now makes a round or a square hole (`src/engine/optics.js`; three checks in `tests/test_optics.js`).
- The output buttons of the **Beamshot** tab used percentages (100, 50, 15, 3 and 0.3) that differed from the Play view and the manual (100, 40, 10, 2 and 0.3). They now read the same table, `UI.LEVELS`.
- The inventory script that lists every control cut the unit out of a label in the wrong place (for example "Vf turn-on" became "f turn-onV"). It now removes the unit only at the end.

**How the documents were checked.** Each statement was compared with the code by reading it, by searching it and, for numbers, by running it. Scripts check names, paths, links and the repository map (`tests/test_docs.js`) and compare the manual with every control on the screen (`tests/browser/doc_check.js`). They were written and checked by the AI assistant that built the project, and no other person has read them yet, so expect to find unclear passages, and fix them.
