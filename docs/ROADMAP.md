# Roadmap

This is a list of improvements that were thought of while building BeamShot, with the effort and the risk of each. It is not a promise. Nothing here is half done.

**How to read an entry.** *Size*: **S** is a day or less, **M** is a few days, **L** is weeks. *Risk* says what can go wrong. *Where* says which files change. *Check* says how to see that it works. The limits of the physical model are listed in [PHYSICS.md](PHYSICS.md) section 16, and some entries below come from that table.

**Before you start an item.** Read the decision that it touches in [DECISIONS.md](DECISIONS.md) and the section of [PHYSICS.md](PHYSICS.md) or [ENGINE.md](ENGINE.md) that it changes. Write the test that proves the new behaviour first. When the item is done, remove it from this list and, if it changed a choice, add an entry to the decision log.

## 1. Small jobs (good first tasks)

| # | Idea | Where | Size | Risk | Check |
| --- | --- | --- | --- | --- | --- |
| R1 | **Keep the scene material replacements.** The replacements made in the **Spectra** tab are lost when the page closes (they are not stored, see [INTERFACE.md](INTERFACE.md) section 4). Store them with the scene setting, as plain arrays, and turn them back into typed arrays when loading. | `src/ui/ui_core.js`, `src/ui/ui_spectra.js`, `UI.S.slotSpectra` | S | Low. Old saved data has no such field: read it as empty. | Replace a wall spectrum, reload the page, open the **Beamshot** tab. Add a browser test. |
| R2 | **Find out what two library fields mean, and use or ignore them on purpose.** `op_factor` is on all 49 reflectors and `emitter_size_mm` on all 19 gaskets in `build/data.js`. Nothing in `src` reads them. The meaning must come from the flashlight-sim project. | `build/data.js`, `src/engine/optics.js` | S | Low if the meaning is clear. A wrong guess changes the beams, so ask the project first. | The sweep in `tests/test_optics.js` still passes, and a real light changes as expected. |
| R3 | **A second HDR file with the scotopic luminance.** The `.hdr` file has no scotopic channel, so the eye model cannot be run again from it ([PHYSICS.md](PHYSICS.md) section 14). Put a second file in the zip of **HDR (.hdr in a .zip)**. The **Spectral image (.zip)** already holds everything. | `src/engine/post.js` (`BS.hdrBytes`), `src/ui/ui_render.js` | S | Low. | Read both files back in a test. |
| R4 | **Show the version.** The footer shows the commit when the page is built by Actions. Add the release tag, when there is one. | `build/build.js`, `src/ui/ui_about.js` | S | Low. | `tests/browser/smoke.js` can check the text. |
| R5 | **Decide about `preview.js`.** It is 8 KB of the page that do nothing ([DECISIONS.md](DECISIONS.md) D22). Either use it as a fallback picture for browsers without WebGL2, or take it out of the build and keep it only in the tests. | `build/build.js` (`engineFiles`), `tests/load.js`, `src/engine/preview.js` | S to remove, M to use | Low to remove. To use it, the picture is slow and has no eye model on the graphics card, so decide what it should show. | `npm test`, and look at the page without WebGL2. |
| R6 | **The unused scene fields `haze` and `sky`.** `BS.makeScene` accepts them, but no preset and no control sets them (the haze of a render comes from the render job). Remove them or give them a use. | `src/engine/scene.js` | S | Low. | `tests/test_render.js`. |
| R7 | **Check links to headings.** `tests/test_docs.js` checks that a linked file exists, not that a heading inside it does. | `tests/test_docs.js` | S | Low. Heading names must be made the same way as `build/md.js` makes them. | Break a link on purpose. |
| R8 | **More scenes.** Add a scene such as a tent, a car park or a corridor. The recipe is in [ENGINE.md](ENGINE.md) section 7. The pickers read `BS.SCENE_NAMES`. | `src/engine/scene.js`, a mesh in `BSGL.View.setScene` only for a new kind of shape | S per scene | Low. A new kind of shape needs a mesh on the graphics card and a hit test in the tracer. | A small test that builds the scene and traces a few photons (follow `tests/test_render.js`), and look at it in both views. |
| R9 | **A lint setup.** The code has no linter. Add one with a small config that matches the present style. | a new config file, `package.json` | S | Low, but do not reformat the files in the same change. | A new `lint` script that CI runs. |

## 2. Stronger checks

| # | Idea | Where | Size | Risk | Check |
| --- | --- | --- | --- | --- | --- |
| R10 | **An automatic test of the live view against the processor reference.** During development the picture of the graphics card was compared with the CPU reference and the numbers are quoted in [PHYSICS.md](PHYSICS.md) section 15 (median ratio between 0.996 and 1.000; in the large throw field 59 % of the pixels within 10 % and 97 % within 25 %). The program that did this is not in the repository. Write it again as a new test in `tests/browser`: open the built page, set a scene and a light, read the luminance with `BSGL.View.readHdr`, compute the same with `BS.makePreview`, compare. | a new file in `tests/browser`, `package.json`, `.github/workflows/ci.yml` | M | Medium. Software graphics in a test machine can differ a little from a real card; use the limits of section 15 and not tighter ones. | It fails when you break a shader on purpose. |
| R11 | **Browser tests of the controls and of the saved data.** The smoke test opens every tab, presses the keys 3 and 1, reads the light meter and checks the Help tab. It does not change a setting, reload the page to see that the lights and settings come back, press the other keys of the Play tab, edit a part in the **Lights** tab, import a spectrum or save a file. | `tests/browser/smoke.js` or a new file | M | Medium. Timing in a test machine; wait for states, not for times. | The tests pass twice in a row in CI. |
| R12 | **Record the default, the range and the unit of every control and compare them with the manual.** `tests/browser/inventory.js` lists the names; the manual tables give the defaults and ranges, and nothing compares them. | `tests/browser/inventory.js`, `tests/browser/doc_check.js` | M | Medium. The manual writes some values in words. Start with the numeric fields. | Change a default in the code and see the check fail. |
| R13 | **Types without a compiler step.** Turn the one-line comments into JSDoc and run `tsc --checkJs` in CI, with no change in the code that runs. | all of `src`, `package.json` | M | Low for the page. It can show many old problems at once; allow them file by file. | CI. |

## 3. A more exact model

Each of these is a limit that [PHYSICS.md](PHYSICS.md) section 16 already lists.

| # | Idea | Where | Size | Risk | Check |
| --- | --- | --- | --- | --- | --- |
| R14 | **Measured spectra for more LEDs.** Most spectra are typical ([DECISIONS.md](DECISIONS.md) D11). A measured one needs the data and its licence. | `build/build_data.py`, `build/data.js`, `NOTICE.md` | S per LED | Low for the code; the licence of the data must allow it. | `tests/test_leds.js`. |
| R15 | **A better near field for the live view.** At 1 m the edge of a narrow hotspot can be wrong by up to a factor of two, and the interface warns below 0.8 m. Trace the real emitter into the scene, or store a table of the light field near the head. | `src/engine/lightmodel.js`, `src/gl/gl_shaders.js`, `src/ui/ui_slots.js` | L | High. Memory and speed on weak graphics cards, and the tables must stay small. | Extend the near-field table test in `tests/test_lightmodel.js`, and R10. |
| R16 | **Light that bounces in the live view.** Today the live view has direct light and a flat ambient light. Use a few bounces from light probes. | `src/gl/gl_view.js`, `src/gl/gl_shaders.js` | L | High. It costs picture quality on weak devices, so it needs a switch and a place in the hardware tiers. | R10, and compare with the **Beamshot**. |
| R17 | **Soft shadows from the size of the head.** The live view has one shadow map from a point. | `src/gl/gl_view.js`, `src/gl/gl_shaders.js` | M | Medium. | Look at a close object in front of a wide head. |
| R18 | **Trace the ambient light in the Beamshot.** Moonlight and sky light have no shadows and no bounces today, so moonlit scenes look flat. | `src/engine/render.js` | M | Medium. More photons are needed for the same noise. | A shadowed wall in the moon is darker than a lit wall. |
| R19 | **Depth of field.** The tracer has a pinhole camera ([DECISIONS.md](DECISIONS.md) D7). A thin-lens camera connects each scattering point to a random point of the lens. | `src/engine/render.js`, `src/engine/post.js` | M | Medium. The weights of the connection are easy to get wrong. | A point at the focus distance stays sharp, others blur by the formula. |
| R20 | **Optics other than a paraboloid and a flat window.** TIR collimators, aspheres, multi-lens optics. This needs a general description of a surface. | `src/engine/optics.js` | L | High. The library has no data for these parts, so the editors and the manual change too. | A TIR lens collimates a point source into the expected cone. |
| R21 | **Thin-film coatings and polarisation.** Today the anti-reflection coating is a factor. | `src/engine/optics.js` | M | Low. It is local to the optics. | Compare with the textbook curve of a quarter-wave layer. |
| R22 | **LED that changes with current and temperature**, and light that returns to the die. | `src/engine/optics.js` | M | Low. | `tests/test_optics.js`. |
| R23 | **Fit the orange peel model to measured beams.** The 20 µm default is a judgement ([DECISIONS.md](DECISIONS.md) D12). | `src/engine/optics.js` | M | Medium. It needs measurements that are not in the repository. | The fitted light matches a measured beamshot. |
| R24 | **A better eye.** Presets for a person (age, a lens that has yellowed), an afterimage, the difference between the centre and the edge of the field, a pupil that moves smoothly. | `src/engine/post.js`, `src/gl/gl_shaders.js`, `src/ui/ui_play.js` | M to L | Medium. Every new constant needs a source in [PHYSICS.md](PHYSICS.md) section 17. | New tests in `tests/test_post.js`. |
| R25 | **A better camera.** A Bayer pattern with demosaicing and a noise model that was calibrated. | `src/engine/post.js` | M | Low. | Compare the noise with a real sensor's published numbers. |

## 4. Features

| # | Idea | Where | Size | Risk | Check |
| --- | --- | --- | --- | --- | --- |
| R26 | **Export and import of everything a person made**: the six lights, **My parts**, the settings of the tabs, in one `.json` file. Today the **Spectra** tab saves a spectrum, the **Beamshot** tab its files and the **Hardware** tab its report; the lights, **My parts** and the settings of the tabs cannot be saved as a file. | `src/ui/ui_core.js` (`UI.store`, `UI.saveText`), `src/ui/ui_slots.js` (`UI.saveSlots`) | M | Medium. The file needs a version number, so that later versions can read old files. Never trust the content of an imported file: check every field. | Export, clear the site data, import, compare. |
| R27 | **A choice of language.** Every text is an English string inside the interface files. A table of texts and a function that reads it is the first step; the manual would need one file per language. | all files of `src/ui`, `build/build.js` | L | Medium. Labels in the manual and `tests/browser/doc_check.js` rely on the English text. | Switch the language and open every tab. |
| R28 | **An accessibility audit.** The controls have names, but no one has tested the page with a screen reader or used only the keyboard, and the colours in both themes have not been measured for contrast. | `src/ui`, `src/ui/style.css` | M | Low. | An audit tool and a manual pass. |
| R29 | **Share a light by address.** Put the settings of one light in the address, so that a link opens the page with that light. | `src/ui/ui_boot.js`, `src/ui/ui_slots.js` | M | Medium. The address is user input; validate it like an imported file (R26). | Open a link in a fresh browser. |

## 5. Speed and code health

| # | Idea | Where | Size | Risk | Check |
| --- | --- | --- | --- | --- | --- |
| R30 | **Profile the tracer first.** The measured speed is about 75 000 to 114 000 photons per second per thread ([ENGINE.md](ENGINE.md) section 6). Profile a render of the forest scene before you change anything; if the profile shows them, ideas to test are fewer allocations and a cheaper hit test for planes (planes are tested one by one, see [ENGINE.md](ENGINE.md) section 4.8). | `src/engine/render.js`, `src/engine/scene.js` | S to find, M to fix | Low if the tests stay green. The random numbers must stay in the same order, or the pictures of a fixed seed change. | `tests/test_render.js` and the speed script of [ENGINE.md](ENGINE.md) section 6. |
| R31 | **The Beamshot on the graphics card.** A compute pass with WebGPU, or a transform-feedback pass in WebGL2, could be much faster (nobody has measured this). | a new file in `src/gl`, `src/engine/render.js` as the reference | L | High. The physics must stay the same; the CPU tracer becomes the test reference. Support in browsers differs. | The same invariants as `tests/test_render.js`, against the new path. |
| R32 | **Modules and a bundler.** Only when the code has grown several times ([DECISIONS.md](DECISIONS.md) D2). Keep the names on `BS`, `UI`, `BSGL` and `BSHW` as the public surface. | `build`, all of `src` | L | Medium. | `tests/test_docs.js` still passes with an unchanged [API.md](API.md). |

## 6. Known weak points of the documents

- The documents were written and checked by the AI assistant that built the project. A person who reads them for the first time will find passages that need more words. Fix them where you find them.
- The numbers in [PHYSICS.md](PHYSICS.md) section 15 were taken when the tests were written and are not updated by a script. When a test changes, update the table.
- The manual is the most checked document (every control on the screen is compared with it), but a number inside a table (a default, a range) is not. R12 would change that.
