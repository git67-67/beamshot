# The interface

The interface is everything the person sees and touches: the seven tabs, the live game view, the editors, the file saving. It is plain JavaScript in `src/ui` and `src/gl`, and it needs a browser. It uses the engine (`BS`, see [ENGINE.md](ENGINE.md)) for all physics and never does physics of its own, except the light meter's mixing of beam and ambient light.

Every function and value is listed in [API.md](API.md). What each control does for the user is in the [manual](MANUAL.md). This document explains how the parts fit together and why.

## 1. Rules of the interface

1. **Plain scripts.** Each file is one function `(function () { ... })();` that adds to four globals: `UI` (the interface, made in `ui_core.js`), `BS` (the engine), `BSGL` (the graphics module) and `BSHW` (the hardware probe). There are no modules and no framework, so the whole program can be pasted into one HTML page (decision 1 in [DECISIONS.md](DECISIONS.md)).
2. **One way to make elements.** `UI.h(tag, attributes, ...children)` builds every element. Text goes in with `textContent`. The only `innerHTML` in the interface is the Help text in `ui_help.js`, which comes from the manual at build time.
3. **Storage is optional.** Everything goes through `UI.store`, which wraps `localStorage` in `try/catch`. If storing fails, the page works but forgets.
4. **Colours come from CSS variables**, in both themes. Canvas drawing reads them with `UI.theme()`.
5. **Anything sent to a worker is cloned first** (`UI.clone`).
6. **A short comment for every name** that starts a line as `UI.name = ...`, on that line or just above it. `tools/gen_api.js` copies it into [API.md](API.md).
7. **No closing script tag in the text** of any file (the build puts them into `<script>` tags).

## 2. The files, in load order

The order is the list `uiFiles` in `build/build.js`. The tabs appear in the order their files register them.

| File | What it does |
|---|---|
| `src/ui/ui_core.js` | Creates `UI`. Element builder and form controls, number formats, `UI.store`, events, saving files and a small ZIP writer, the compute pool `UI.Compute`, the tab bar, the shared state `UI.S`, the part library helpers `UI.lib` |
| `src/ui/ui_slots.js` | The six flashlight slots and their presets, the far-field staging, the light meter `UI.measure`, the polar graph `UI.polar` |
| `src/gl/gl_shaders.js` | The shader sources (`BSGL.VS_*`, `BSGL.FS_*`) |
| `src/gl/gl_view.js` | `BSGL.probe()` and the renderer `BSGL.View` |
| `src/gl/hw_probe.js` | The hardware probe `BSHW` |
| `src/ui/ui_play.js` | The **Play** tab (`UI.aim`) and the camera and eye settings shared with the Beamshot tab |
| `src/ui/ui_lights.js` | The **Lights** tab (`UI.flash`, `UI.lights`) |
| `src/ui/ui_spectra.js` | The **Spectra** tab (`UI.spectra`) |
| `src/ui/ui_render.js` | The **Beamshot** tab (`UI.render`) |
| `src/ui/ui_hw.js` | The **Hardware** tab (`UI.hw`) |
| `src/ui/ui_help.js` | The **Help** tab and the round "?" button (`UI.help`) |
| `src/ui/ui_about.js` | The **About** tab |
| `src/ui/ui_boot.js` | Startup |
| `src/ui/shell.html`, `src/ui/style.css` | The page and its styles (section 13) |

## 3. Startup

`shell.html` holds the page frame (title bar, an empty tab bar `#tabs`, an empty `#panels`, the footer) and one script tag per part: `bs-engine`, `bs-data`, `bs-worker`, `bs-build` (sets `window.BS_BUILD`), `bs-help` (the manual as HTML, type `text/html`, so it is not run) and `bs-ui`. `build/build.js` fills the `{{...}}` places (section 2 of [DEVELOPER.md](DEVELOPER.md)).

`ui_boot.js` then does this, in order:

1. `BS.setData(BS_DATA)`.
2. `UI.initDownloads()`: asks the Claude artifact viewer for its download permission. Nothing happens anywhere else.
3. `UI.initSlots()`: makes the six slots from the saved list or from the presets, and builds their flashlights (without tracing).
4. Removes the "Loading" text, and shows the tab named in the address (`#play`, `#lights`, ...) or `play`.
5. `UI.startAllFarFields()`: starts the beam trace of every slot.
6. Listens to `hashchange`, and makes the "Credits and licences" link open the About tab.
7. Puts `{BS, UI}` in `window.BeamShot`, which is handy in the browser console.

Any error in these steps is shown in the page ("BeamShot could not start: ...").

A tab is built when it is first shown: `UI.addTab(name, label, {init, show, hide})` registers it, `UI.showTab(name)` calls `init` once, `show` every time it opens, and `hide` when another tab opens. The tab name is written to the address bar with `history.replaceState`.

## 4. Shared pieces

### 4.1 Helpers

`UI.h` (builder), `UI.clear`, number formats (`UI.fmt`, `UI.si`, `UI.lum`, `UI.dur`), `UI.clamp`, `UI.toast`, `UI.fit(canvas, aspect)` (canvas at the device pixel ratio, returns a 2D context in CSS pixels), `UI.theme()`, `UI.specRGB(nm)`, `UI.clone` and `UI.plain` (deep copy, and a copy that can go into JSON), `UI.saveFile`, `UI.saveText`, `UI.zip`, `UI.canvasBlob`, `UI.readFile`. The form controls bind to an object: `UI.num(label, obj, key, {min, max, step, unit, title, wide, onChange, after})`, `UI.sel`, `UI.chk`, `UI.range`, `UI.seg` (a row of toggle buttons) and `UI.panel` (a titled box, optionally collapsible). A control that has been bound to a value has `refresh()`, which reads the value again.

Saving a file uses the viewer's download permission when the page is inside the Claude artifact viewer, and a normal download link everywhere else (`UI.saveFile`).

### 4.2 State

`UI.S` is the shared state: `scene` (`'field'` first), `ambient` (`'moon'`), `ambientLux` (null means the preset's own), `slotSpectra` (scene material replacements, keyed `"scene:slot"`), `camera`, `eyeSet`, and the fields of the flashlight in your hand. Those fields (`cfg`, `fl`, `ff`, `model`, `lumens`, `fluxW`, `ledName`, `reflName`, `gasketName`, `lensTouched`, `dirty`, `ffBusy`, `ffStage`, `flError`) are defined in `ui_slots.js` as getters and setters that read and write the **active slot**. So `UI.S.cfg` always means "the configuration of the light in your hand", and the older panels never had to learn about slots.

Defaults for the camera are `{camKey: 'nikon5100', iso: 1600, shutter: 1/15, fnum: 2.8, wbKind: 'led', wbK: 5500, tone: 'filmic', noise: true, vignette: 0.25, glare: 0.6, ev: 0, auto: false}` and for the eye `{speed: 10, glare: true, noise: true, ev: 0, freeze: false}` (`ui_play.js`).

`UI.user` holds the user's own parts: `{leds, reflectors, gaskets, spectra}`. Save it with `UI.saveUser()`.

`UI.lib` selects library parts into the active configuration without losing the other edits: `UI.lib.led(name)`, `UI.lib.reflector(name)`, `UI.lib.gasket(name)`, `UI.lib.initial(led, reflector)` and the name lists `ledNames()`, `reflNames()`, `gasketNames()`. A name in `UI.user` wins over the library.

### 4.3 What is stored in the browser

`UI.store.get(key, default)` and `UI.store.set(key, value)` keep JSON under `localStorage` with the prefix `beamshot.`.

| Key | Written by | Content |
|---|---|---|
| `slots` | `UI.saveSlots` | `{active, list: [{label, key, led, refl, gasket, level, amps}]}` for the six lights. The list is used only when it has as many entries as `UI.PRESETS`. |
| `user` | `UI.saveUser` | the user's own LEDs, reflectors, gaskets and spectra |
| `playprefs` | `UI.savePrefs` | `{view, vfov, hud, haze, res, camera, eyeSet}`. An older key `aimprefs` is read when `playprefs` is missing. |
| `renderprefs` | Beamshot tab | `{width, shape, target, workers, depth, haze, view, eyeStart, eyeLum, eyeTime, glare, noise, ev}` |
| `scene` | Play tab | the key of the last scene |
| `hw` | Hardware tab | `{v: 1, sig, when, tests, points, cpu, refresh, input, rec}`: the last hardware check of this device |

Not stored: the scene material replacements made in the Spectra tab (`UI.S.slotSpectra`), the Spectra scratch pad, and the Beamshot picture. They last until the page is closed.

### 4.4 Events

`UI.on(name, fn)` subscribes and `UI.emit(name, arg)` calls every subscriber at once (synchronously).

| Event | Argument | Meaning |
|---|---|---|
| `dirty` | | a configuration edit is waiting (`UI.cfgChanged` sends it, and rebuilds after 140 ms) |
| `fl` | | the flashlight of the light in your hand was rebuilt |
| `ff` | | the far field or beam model of the light in your hand changed |
| `ffbusy` | slot | a far-field trace of that slot started |
| `slot` | slot | something about that slot changed: a trace stage, its parts, its level |
| `slots` | | the scene material replacements changed (sent by the Spectra tab; the name does not mean the six lights) |
| `active` | slot | another light is now in your hand |
| `drive` | | the LED current changed, or the active light changed |
| `level` | slot | the output level of that slot changed |
| `res` | | the Picture setting of the Play view changed |
| `hw` | | the hardware check changed state or progress |

## 5. The six lights (slots)

`UI.PRESETS` has the six start lights: Thrower (Nichia 719A 5000K in a Wildtrail WT90), Flood (Nichia 719A 5000K in a Convoy L6/L7 11mm), All-round (Luminus SFT40 6500K in a Convoy M1/M21B 10mm), Pocket EDC (Nichia 219F 5700K in a Skilhunt M200 V4), Warm high-CRI (Nichia 519A 4000K in a Convoy S2+/S3/T4) and Amber (Lumen Pioneer LHP531 1800K in a Convoy M1/M21B 9mm). The interface is built for exactly six.

A slot is `{id, label, preset, color, cfg, fl, ff, model, lumens, fluxW, ledName, reflName, gasketName, lensTouched, dirty, ffBusy, ffStage, flError, level, mver, sig, ffGen}`:

- `cfg` is the engine configuration ([ENGINE.md](ENGINE.md), 4.2) and `fl` the flashlight built from it by `UI.buildSlot`, which also sets `lumens` (from `BS.ledLumens` at the drive current) and `fluxW = lumens / fl.ler`.
- `ff` is the latest far-field result and `model` the beam model made from it. `mver` counts how often `model` was rebuilt, and `ffGen` guards against late answers of an older trace.
- `level` is the output step, from 0.0005 to 1. `UI.LEVELS` gives the five buttons: Turbo 1, High 0.4, Medium 0.1, Low 0.02, Moon 0.003. The luminous flux in use is `UI.slotLumens(s)`, which is `lumens · level`.
- `sig` is the text form of `cfg` (without the drive current) at the time of the last trace. `UI.applyCfg` traces again only when it differs. That is why changing the LED current or the output level never needs a new trace: the far field is per unit flux.

**Far field in stages.** `UI.requestFarField(s)` sends two jobs to the compute pool: a first rough look with 30 000 photons (so every light can be used at once, whatever the order) and then the stages 30 000, 250 000 and 1 500 000 photons. After each stage that matters (the last one, any stage of the light in your hand, or the first one when there is no model yet) it builds `BS.makeBeamModel`. The light in your hand has priority 10; the others 5 minus 0.1 per position; the rough first look gets 20 plus that.

**Switching.** `UI.selectSlot(i)` makes slot `i` the active one, remembers the previous one (`UI.swapSlot` goes back), raises the priority of its trace and sends `fl`, `ff`, `drive` and `active`.

**Numbers for the screen.** `UI.slotSummary(s)` gives lumens, candela, throw, beam angles and spill share. `UI.slotProfile(s)` gives the intensity on a 0.25° grid in candela at the current level. `UI.ledInfo(name)` and `UI.spdInfo(v, key)` give spectrum facts (CCT, Duv, Ra, S/P, peak, efficacy). `UI.kindBadge(kind)` makes the small badge for a spectrum kind.

**The light meter.** `UI.measure(slot, geo, amb, withCri)` returns what a lux meter with a spectrometer would show at a spot. `geo` is `{th, d, cosI, lit, ny}`: the angle off the beam axis in degrees, the distance in metres, the cosine of the angle of incidence, whether the spot is out of shadow, and the height component of the surface normal. `amb` is `{key, lux}`. The beam part is `model.lux(th, d, lumens) · cosI`. The ambient part is the preset's lux times `0.5 + 0.5 · ny`, a simple sky-visibility estimate. The two are mixed in X, Y, Z and scotopic terms (the beam's colour from `model.colourAt(th)`, the ambient's from its spectrum), which gives the CCT, Duv and S/P. With `withCri` it also mixes the 81-point spectra (`model.spectrumAt(th)` and the ambient spectrum) and computes Ra with `BS.cri`.

**The polar graph.** `UI.polar(canvas, series, options)` draws one or more beams. A series is `{label, color, prof, bold}` where `prof` comes from `UI.slotProfile`. The options are `{mode: 'linear' | 'log', norm, marker, mini, aspect}`: `norm` scales each light to its own peak, `marker` draws the angle you aim at, `mini` is the small version on the light cards.

## 6. The compute pool

`UI.Compute` runs the engine in Web Workers. It makes each worker from a Blob that holds the three script texts (`bs-engine`, `bs-data`, `bs-worker`). If no worker answers with `ready` within 5 seconds, or workers are not allowed, it switches for good to the in-page fallback (`localHandle`): the same handler runs in the page, in timer slices, one job at a time.

| Call | What it does |
|---|---|
| `ffJob(key, cfg, steps, cb, prio, onError)` | Queues a far-field job and returns its id. A newer job with the same `key` replaces the older one. `cb(ff, stage, final)` is called after every step. Waiting jobs run highest `prio` first. The pool has `poolSize()` workers: `max(1, min(3, cores − 1))`, or 1 without workers. Far-field jobs use seed 7. |
| `ffCancel(key)`, `ffPriority(key, prio)`, `ffPending()` | cancel the jobs of a key, change the priority of a waiting job, count queued and running jobs |
| `render(job, n, limit, onSnap, onInfo, {snapMs})` | Starts a light-tracing render on `n` new workers and resolves to a controller. Every worker gets a different seed (`seed · 7919 + i · 104729 + 13`) and the photon limit divided by `n`. `onSnap(ctl)` is called for every snapshot, `onInfo(m)` for `started` and `error` messages. |
| `spawn()` | A fresh worker handle `{postMessage, onmessage, terminate, local}`. The hardware check uses it for its speed test. |
| `usingWorkers` | false once the fallback is in use |

The render controller has `stop()`, `go(limit)`, `terminate()` and `totals(buffer)`. `totals` adds up the latest snapshots of all workers into one image (it can reuse an old array as `buffer`) and returns `{accum, emitted, exited, hits, connected, elapsed, running, minAt}`.

## 7. The Play tab (`UI.aim`)

The Play tab is the game. Its state object is `UI.aim` (called `A` inside the file).

**State.** `pos` (metres), `eyeH`, `yaw`, `pitch` (radians), `vfov` (degrees), `mode` (`hand`, `head` or `fixed`), `on`, `fixed` (the placed light, `{O, fwd}`), `view` (`eye`, `camera` or `meter`), `haze` (a key of `UI.HAZES`), `res` (`auto`, `fast` or `sharp`), `hud`, `eye` (a `BS.makeEye()` object), `gl` (the `BSGL.View`), `sc` (the scene object), `scale` (the picture scale), `ft` (smoothed frame time in ms), `pr` (what the cross-hair touches: `{t, P, n, mat, name}`), `geo` (the meter geometry).

**One frame** (`frame` in `ui_play.js`, called from `requestAnimationFrame`):

1. `applyInput(dt)` moves and turns you (`dt` is at most 0.1 s). `aimRay()` finds what the cross-hair touches with the scene's `hit`. `lightPose()` computes where the light is and where it points: hand-held (it sits low at your right and aims at the cross-hair target, at 1.5 to 400 m), headlamp (8 cm in front of the eyes) or on a stand (the placed pose).
2. The canvas size and the ambient light are updated when they changed.
3. `drawGL` hands the frame description to `BSGL.View.render` (section 8). If the active slot has a new beam model it first calls `gl.setBeam(model)`.
4. The eye gets the measured scene luminance: `A.eye.update(dt, S.eyeSet.speed, Lp, Ls, white)`, unless "freeze" is on. The numbers come from the statistics that the GPU wrote a frame earlier (`gl.stats`).
5. `adaptScale` keeps the frame time near the display's by changing how many pixels the heavy passes draw. In Auto mode, after 40 frames and every 0.6 s: slower than 23 ms means scale × 0.87 (down to `minScale`); faster than 18.8 ms for five checks in a row means scale × 1.1 (up to 1).
6. Every 100 ms `hudTick` updates the instruments: the light meter (`UI.measure`; Ra is recomputed at most every 600 ms or when the light changes), the eye numbers (`A.eye.status()`), the beam readouts, the warnings.

**Starting.** `init` builds the screen, the scene and the GL view once. `show` rebuilds the scene if it changed, and the first time on a device (`UI.hw.needsTune()`) it runs the quick hardware check before the loop starts (`runTune`, which calls `UI.hw.autoTune`). `hide` stops the loop, releases the keys, leaves pointer lock and saves the settings. The loop only runs while the tab is open.

**Quality.** The start values come from `UI.hw.rec(probe)`: `{scale, minScale, maxPixels, shadowSize, tier, basis}`. Without a check, a software renderer gets scale 0.4 and 500 000 pixels, a real one 0.7 and 1.3 million. **Sharp** raises the pixel cap to at least 2.4 million on a real graphics card.

**Keys** are handled in `onKeyDown`: `KEYS` maps W, A, S, D, Q, E, the arrows, Shift and C to movement; digits 1 to 9 pick a slot; F toggles the light, X swaps with the previous light, R resets the position, V cycles the view, G cycles the air, H toggles the HUD, B starts a Beamshot of this view and M toggles mouse look. The table for users is in the [manual](MANUAL.md).

**To the Beamshot tab.** `UI.aim.pose()` collects everything needed to repeat the view: scene, ambient light, haze, camera, light, view and the eye state. `UI.aim.snapshot()` returns the picture as a 2D canvas. The Beamshot tab takes both through `UI.render.setFromAim(pose, auto)`.

**Self test.** `UI.aim.selfTest()` (used by the Hardware tab) checks that the shaders build, a frame draws without a graphics error, the eye model receives statistics, and the picture is not black.

## 8. The graphics module (`BSGL`)

`BSGL.probe()` tests for WebGL2 and floating-point render targets and returns `{ok, reason, f32, f16, maxTex, renderer, software}`. `software` is true when the renderer name looks like SwiftShader, llvmpipe or "software".

`new BSGL.View(canvas, {maxPixels, shadowSize, preserve})` makes the renderer. `maxPixels` defaults to 1.1 million and `shadowSize` to 2048. It uses RGBA32F render targets when `EXT_color_buffer_float` exists and otherwise RGBA16F with every stored value scaled by `HDR_K = 1/32` (`view.hdrK`; the shaders are compiled with that constant). It throws when neither exists.

| Method | What it does |
|---|---|
| `setScene(sc)` | builds meshes from `sc.prims` (planes and quads get special geometry; spheres, cylinders and boxes use shared unit meshes) |
| `setBeam(model)` | uploads `model.tex` as an RGBA32F texture of 512 × 29 texels, and works out the cut angles for the shadow map and the haze march |
| `setAmbient(key, lux)` | sets the ambient light; the per-material tables are rebuilt on the next frame (`uploadMaterials`) |
| `resize(w, h)`, `setScale(s)` | canvas size in device pixels (the HDR buffers never exceed `maxPixels`) and the scale of the heavy passes (0.25 to 1) |
| `setPalette(bytes)` | the 256-colour table of the light-meter view |
| `render(f)` | draws one frame; returns false when the context is lost or no scene is set |
| `readHdr(x, y, w, h)` | scene luminance in real units (X, Y, Z, scotopic) of pixels of the last frame |
| `snapshot()` | a 2D canvas copy of the picture (call right after `render`) |
| `dispose()` | releases the context |

`render(f)` takes `{cam: {pos, yaw, pitch, vfov}, light: {O, fwd, up, on, lumens, lamp, stand}, haze: {sigma, g, albedo, range} | null, view: 'eye' | 'camera' | 'meter', eye, glare, noise, exposure, camera: {iso, shutter, fnum, ev, tone, vignette, noise, glare, white}, meter: {lo, hi}, time, stats}`.

**One frame in the GPU:** a shadow map of the light (redrawn only when the light or the scene changed), the scene pass into a floating-point HDR target (X, Y, Z in cd/m² and the scotopic luminance in alpha), an optional haze march that adds single scattering inside the beam cone, a field-statistics pass, a glare pyramid (up to 8 levels), and a final pass that shows the HDR picture through the eye model, a camera or a light meter. The light comes from the beam model tables, the same ones the instruments read, so picture and instruments agree.

**Statistics.** The statistics pass writes a small texture of cell averages, 68 × 18 pixels, made of two halves of 34 × 18. In each half, 32 × 18 cells cover the picture (each cell is sampled with at most 12 × 12 taps), one more pixel holds a centre patch (a square of about 2.4 % of the picture height), and the last column is unused. The first half holds the log average and the plain average of the photopic and of the scotopic luminance. The second half holds the averages of X·Y, Y·Y and Z·Y, which give the average colour of the field, weighted by luminance. The view copies the texture into a buffer and reads it a frame later (a fence tells when it is ready), so the frame never waits. `digestStats` turns it into `view.stats = {Lp, Ls, white, centre: {Y, S, white}, mean: {Y, S}, fg: {Y}, at}`: the photopic and scotopic field luminance (centre-weighted; the geometric mean of the log average and the plain average), the white of the field, the centre patch, and the foreground (the lower part of the picture, where the spill of a light at your side lands). The eye model works from these.

**Losing the context.** The view listens for `webglcontextlost` and `webglcontextrestored`. It calls `onlost`, `onrestored` or `onerror` (the Play tab shows a message and re-sends the scene and the palette).

## 9. The Beamshot tab (`UI.render`)

The Beamshot tab traces the Play view photon by photon and "develops" the growing spectral image. Its state object is `UI.render` (called `R` in the file).

**Settings** (`R.set`, saved as `renderprefs`): `width` (320, 480, 640 or 800 pixels; default 480), `shape` (aspect ratio; default 16:9), `target` (photons: 2 M, 20 M, 200 M, 2 G or until stopped; default 20 M), `workers` (default `max(2, min(8, cores − 1))`, range 2 to 16), `depth` (bounces, default 4, range 1 to 12), `haze`, `seed`, `view` (`eye`, `camera` or `meter`), the eye start (`eyeStart`: `dark`, `bright`, `aim` or `lum`, with `eyeLum` and `eyeTime` seconds), `glare`, `noise` and `ev`. The editable view is `R.F`: camera position and angles, field of view, light position and angles (angles in degrees).

**Run.** `start()` builds the job (`buildJob`: `UI.clone` of the active configuration, the scene key with the material replacements, camera, light, haze, depth, seed), runs `BS.makeScene` and `BS.primaryPass` in the page (the ambient light needs the first hit of every pixel), and calls `UI.Compute.render` with the number of workers that fit the memory budget. Each pixel costs 41 floats per worker image, a worker keeps one image plus its last snapshot, and the budget is 700 MB (350 MB on touch devices). Snapshots arrive every `clamp(1500 + W · H / 64, 1500, 6000)` ms.

**Developing.** Each snapshot is added up (`ctl.totals`), then `compose()` calls `BS.composeChannels` with the flux of the light and the ambient tables, and `map()` calls `BS.eyeMap` or `BS.cameraMap` (or the false-colour meter) to make the picture. Heavy steps are scheduled (`schedule(level, delay)`) so that sliders stay responsive: changing the exposure, eye start, camera, output level or ambient light only repeats the cheap steps.

**When is a render out of date?** `sigNow()` is a text of the scene, light on/off, the view `R.F`, width, shape, depth, haze, seed, the flashlight configuration and the scene material replacements. If it differs from the signature of the running render, `R.stale` is set and the tab says that the picture is out of date. The LED current, output level, ambient light, exposure, eye and camera settings are not in it, because they are applied afterwards.

**Saving.** PNG of the picture, a ZIP with the HDR file (`BS.hdrBytes`) and a README, a settings JSON (scene, camera, light, tracing, development, the whole flashlight configuration), a CSV with the spectrum of the pixel under the inspector (5 × 5 mean), and a ZIP with the full spectral cube (`.f32` of W × H × 41 values in W m⁻² sr⁻¹ nm⁻¹, with a `meta.json`).

The tab also shows how the eye would recover after looking at the view (`recoveryCurve`, `plotRecovery`) and a pixel inspector.

## 10. The Lights tab (`UI.flash`, `UI.lights`)

The left column edits the light in your hand: part pickers (library parts and "My parts"), then the editors for LED, reflector, lens, gasket and drive under **Advanced**, the head cross-section with traced rays (`drawSection`, `traceRays`), and the beam plots (intensity, direction map, spectrum). The right column has the six light cards (`buildCard`) and the compare panel (one polar graph and a table).

Every editor edit does two things: `UI.S.dirty[kind] = true` (so a later library pick does not silently throw the edit away) and `UI.cfgChanged()`. After 140 ms `UI.applyCfg` rebuilds the flashlight (`UI.buildSlot`) and traces again if the configuration changed. Editors are rebuilt with `UI.flash.rebuildEditors()` when the active light changes. A change of the theme redraws all plots (the tab watches `prefers-color-scheme` and the attributes of the root element).

## 11. The Spectra tab (`UI.spectra`)

One curve is edited at a time: `E.data` (81 values, 380 to 780 nm in 5 nm steps) with an undo and redo list of 80 steps. The **target** says what the curve is for:

| Target | Kind | Apply does |
|---|---|---|
| `led` | emission | `cfg.led.spd` = the normalised curve, kind `custom` |
| `coat` | fraction | `cfg.reflector.coating` = `{kind: 'spectrum', spectrum, scaleToLibrary, name}` |
| `lens` | fraction | `cfg.lens.kind` = `window`, `cfg.lens.spectrum` (limited to 0.0001 to 0.9999); marks the lens as touched |
| `slot:<key>` | fraction | `UI.S.slotSpectra["scene:key"]` (limited to 0 to 0.99), then the `slots` event |
| `scratch-e`, `scratch-f` | | kept on the scratch pad in memory |

**Import** reads JSON or text. JSON can be an array of 81 numbers (read as 380 to 780 nm; another length is spread evenly over that range), an array of pairs, an array of objects with a wavelength key (`nm`, `wavelength`, `wavelength_nm`, `lambda`, `wl`, `x`) and a value key, an object with parallel arrays, an object whose keys are wavelengths, or such data nested under `spd`, `spectrum`, `data` or `curve`. Anything else goes to `BS.parseSpectrumText` (two numeric columns). For fractions, values between 1.5 and 100.5 are taken as percent. The data is resampled onto the 5 nm grid with `BS.specFromPairs`; outside the data range a fraction keeps its end value and an emission is zero. **Export** writes a CSV (with `#` header lines) or a JSON. **Revert** goes back to the library value (`BS.defaultLedSpectrum`, the aluminium coating, no lens spectrum, or no replacement).

## 12. The Hardware tab (`UI.hw`, `BSHW`)

`BSHW` (in `hw_probe.js`) reads what the browser reports and tests each capability by using it: a floating-point target is written and read back, the picture is timed at several sizes (`benchScales`), background workers trace photons (`benchCPU`), the refresh rate is sampled (`measureRefresh`), and pointer lock, full screen and controllers are tried from a click. `UI.hw` (in `ui_hw.js`) runs the checks, keeps the result under `hw` for this device only (`BSHW.signature` is a short name made from screen, graphics and processor), and gives the Play tab its start values through `UI.hw.rec`.

The **quick** check (graphics tests and the speed test, `UI.hw.autoTune`) runs by itself the first time the Play tab opens on a device. The **full** check adds the refresh rate and the processor test; the processor test waits until the background beam tracing is idle (`scheduleCpu`). The tests that need the real game view come from `UI.aim.selfTest()`, so the Hardware tab first makes sure the Play tab has been built.

## 13. Help and About

The **Help** tab shows the manual. `build/md.js` turns `docs/MANUAL.md` into HTML at build time; `build/build.js` puts it into `<script type="text/html" id="bs-help">`. `ui_help.js` reads it into the page, lists the chapters, searches (only the sections that contain every word typed stay visible, with the words marked), and jumps to a chapter. A chapter is `section.help-ch` and a section `section.help-sec`; the ids come from the titles of the `##` headings. The table `CHAPTER` in `ui_help.js` maps a tab to its chapter, which is how the round "?" button in the top bar opens the right chapter: if you rename a `##` title in the manual, change `CHAPTER` too. `npm run test:browser` tries the button on the Lights tab, the search and every link of the manual.

The **About** tab is plain text written in `ui_about.js`: what the program does, how the simulation works, what was checked and what is left out, credits and licences, keys, saved files and privacy. When the physics changes, check that text against [PHYSICS.md](PHYSICS.md).

## 14. Styles

`src/ui/style.css` is one file. Every colour is a variable on `:root`: `--bg`, `--panel`, `--panel2`, `--fg`, `--muted`, `--line`, `--accent`, `--accent-fg`, `--accent-soft`, `--good`, `--warn`, `--bad`, `--screen`, `--screen-fg`, `--plot-bg`, `--plot-grid`, `--plot-ink`, `--shadow`, plus `--font`, `--mono` and `--r`. The dark values are set twice, under `@media (prefers-color-scheme: dark)` for `:root:not([data-theme="light"])` and under `:root[data-theme="dark"]`. The page has no theme switch of its own; it follows the system setting or the `data-theme` attribute that a host page sets. The body has an explicit background, and `[hidden]` always hides.

The layout idea, from the first lines of the file: a game screen with instruments, with a slim top rail for the work areas, the live view as a wide dark window with the hotbar under it, and the meter, eye and beam readouts beside it. The layout changes at 1060, 960, 820, 640 and 480 px, and for touch screens (`pointer: coarse`). Animations stop under `prefers-reduced-motion`.

## 15. How to add things

**A control to an editor.** Add it in the editor function of `ui_lights.js` with `UI.num(label, obj, key, {onChange: mark('led'), ...})`, where `mark(kind)` sets the dirty flag and calls `UI.cfgChanged()`. If the engine does not read the field yet, add it to `buildFlashlight` first ([ENGINE.md](ENGINE.md), section 7) and add it to the manual's table for that editor.

**A tab.** Create a new file in `src/ui/` (called `ui_` plus the name of the tab) with a function `init` (builds the panel from `UI.tabs.name.panel`), optional `show` and `hide`, and end the file with `UI.addTab('name', 'Label', {init, show, hide})`. Add the file to `uiFiles` in `build/build.js` (its place decides the place of the tab). Write a chapter `## The Label tab` in the manual and add the tab to `CHAPTER` in `ui_help.js`.

**A start flashlight.** Change `UI.PRESETS` (keep six, and use names that exist in the part library; the saved list in a user's browser keeps the old lights until they pick the preset again (**Start from a preset…** on the **Lights** tab) or clear the site data).

**An output step.** Change `UI.LEVELS`; the Play view, the Lights tab and the Beamshot tab all read it.

**An air preset.** Add a row to `UI.HAZES`: `[key, label, {sigma, g, exp, albedo}]` (the values mean what [PHYSICS.md](PHYSICS.md), section 8, says). The three pickers read the list.

**A scene.** Add it to the engine ([ENGINE.md](ENGINE.md), section 7). The pickers read `BS.SCENE_NAMES`. A new kind of shape also needs a mesh in `BSGL.View.setScene`.

**A saved setting.** Use `UI.store.get` and `UI.store.set` with a new key, and add the key to the table in section 4.3.

## 16. Things to know

- **`UI.S.cfg` is the active slot's.** Code that must change a different light uses `UI.changePart(i, kind, name)` or works on `UI.slots[i].cfg` and calls `UI.buildSlot` and `UI.requestFarField`.
- **A graphics canvas is only readable right after drawing.** That is why `UI.aim.snapshot()` draws the frame again before it copies it.
- **A trace result is for one configuration.** Late answers are dropped by comparing `ffGen`. Keep doing that in new code.
- **Stored data can be old or damaged.** Everything read from `UI.store` is checked (`oneOf`, `clamp`, `Array.isArray`) before use. Do the same for new keys.
- **Typed arrays and JSON.** A spectrum inside a stored or exported configuration becomes a plain array. Use `BS.reviveCfg` after loading ([ENGINE.md](ENGINE.md), section 8).
- **The Play loop only runs while its tab is open.** Anything that needs the GL view while another tab is open (the hardware check does) first makes sure the Play tab exists.
- **The footer link to the source** is hidden unless the page was built in GitHub Actions or with `BEAMSHOT_REPO` set ([DEVELOPER.md](DEVELOPER.md)).
