# The engine

The engine is the part of BeamShot that does the physics. It is plain JavaScript in `src/engine/`, it has no access to the page, and the same text runs in three places: in the browser page, in Web Workers, and in Node for the tests. This document explains how it is organised, what the data looks like, how work is shared with workers, and how to add things.

The physics itself (formulas, constants, what is left out) is in [PHYSICS.md](PHYSICS.md). Every function is listed in [API.md](API.md), which is generated from the code. The interface that uses the engine is in [INTERFACE.md](INTERFACE.md).

## 1. Rules of the engine

1. **One global, `BS`.** `core.js` creates it (`var BS = ...`). Every other file is a function `(function (BS) { ... })(BS);` that adds to it.
2. **No page access.** No `window`, no `document`, no network, no storage. The engine may use `Math`, typed arrays, `performance.now()` and (in the worker only) `setTimeout`. A test loads the engine in a bare Node context, so any use of the page would fail there at once.
3. **Repeatable.** Every random number of the physics comes from `BS.makeRng(seed)`, never from `Math.random`. The only exceptions are the grain of the eye and camera pictures: `BS.eyeMap` (option `rng`) and `BS.cameraMap` (argument `rng`) use `Math.random` when they are not given a generator.
4. **Units.** Millimetres inside the flashlight, metres in the scene, nm for wavelengths, radians in the code and degrees in tables and on the screen.
5. **Spectra are `Float64Array(81)`** on the grid 380 to 780 nm in 5 nm steps. A typed array becomes a plain array when it goes through JSON, so a configuration that crossed a message goes through `BS.reviveCfg` first.
6. **Hot loops do not allocate.** `fl.trace(rng, out)` fills an object that the caller reuses, and `BS.runBatch` keeps its records outside the loop. Keep it so: the tracer runs millions of times.
7. **One short comment for every exported function.** Write it on the line of the export or in the lines just above it. `tools/gen_api.js` copies that comment into [API.md](API.md).
8. **No closing script tag in the text.** The engine is pasted into `<script>` tags by the build, which stops when it finds one.

## 2. The files, in load order

| File | What it does | Main names |
|---|---|---|
| `core.js` | Numbers and colour: the random generator, spectrum helpers, text-file parsing, colour science, generators for spectra, the wavelength sampler, `BS.setData` | `makeRng`, `newSpec`, `specFromPairs`, `parseSpectrumText`, `xyzOf`, `cctDuv`, `cri`, `scotopicRatio`, `blackbody`, `daylightSpd`, `pcLedForCct`, `makeWavelengthSampler`, `setData` |
| `optics.js` | The flashlight: Fresnel and lens materials, metals, reflectance curves, LED electrical model, default LED spectra, the die sampler, `buildFlashlight`, the library import | `fres`, `metalNK`, `makeReflectance`, `ledVf`, `ledLumens`, `ledSpectrumFor`, `buildFlashlight`, `cfgFromLibrary` |
| `scene.js` | Scenes: the material library, shapes, the bounding volume hierarchy, the five preset scenes, ambient presets | `matLib`, `buildScene`, `SCENES`, `SCENE_NAMES`, `makeScene`, `AMBIENTS`, `ambientSpectrum` |
| `render.js` | Light tracing and the far field: camera, light frame, render context, `runBatch`, the first-hit pass, `makeFarField`, `beamMetrics` | `makeCamera`, `lightFrame`, `makeRenderContext`, `runBatch`, `primaryPass`, `makeFarField`, `beamMetrics` |
| `post.js` | From spectral image to picture: channels, glare, the eye, chromatic adaptation, cameras, tone curves, the HDR file | `composeChannels`, `veilField`, `makeEye`, `eyeMap`, `fieldStats`, `cameraMap`, `hdrBytes` |
| `preview.js` | A CPU reference of the real-time view (`BS.makePreview`). **Only `tests/test_preview.js` uses it.** The page does not (about 8 KB of dead weight, see [ROADMAP.md](ROADMAP.md)). | `makePreview` |
| `lightmodel.js` | The beam model: tables for the GPU shaders and the instruments | `makeBeamModel`, `beamTint`, `ambientRow` |
| `worker.js` | The message handler of a worker (section 5). It is its own script text: a worker is made from three texts (engine, data, worker), and the last lines of `worker.js` install the handler only when they run inside a real worker. In the page the same file only defines the handler for the fallback. | `makeWorkerHandler`, `reviveCfg` |

The order matters in two places: `post.js` reads `BS.NB` and `BS.BW` when it loads (they come from `render.js`), and it builds its sRGB table at load time with `BS.srgbEncode` (from `core.js`). Everything else is used only when a function is called. The same order is written in two places, `build/build.js` and `tests/load.js`. Change both when you add a file.

## 3. Where the engine runs

- **In the page.** The build puts the engine text in `<script id="bs-engine">`, the data in `<script id="bs-data">` (a constant `BS_DATA`) and the worker handler in `<script id="bs-worker">`. The page then calls `BS.setData(BS_DATA)`.
- **In workers.** `UI.Compute` (see [INTERFACE.md](INTERFACE.md)) makes a worker from a Blob that holds the three script texts. If workers are not available, or the first one does not answer in 5 seconds, the same handler runs inside the page (`localHandle` in `src/ui/ui_core.js`), slower, because it shares the thread with the interface.
- **In Node.** `tests/load.js` runs the engine text in a `vm` context with a few globals (`Math`, typed arrays, `performance`, `setTimeout`, ...), runs `build/data.js` and calls `BS.setData`. `require('./load').load()` returns `BS`.

## 4. The data you will meet

### 4.1 The part library

`BS.D.hw` has `emitters` (29 LEDs), `reflectors` (49) and `gaskets` (19: 18 gaskets and "None"). They come from flashlight-sim. A reflector record also holds the lens values of that product. A gasket in the library is always round.

| Record | Fields |
|---|---|
| Emitter (LED) | `die_length_mm`, `die_width_mm`, `shape` (`square`, `round`, `polygon`), `footprint_x_mm`, `footprint_y_mm`, `height_mm`, `max_current_amps`, `vf_turn_on_v`, `vf_scale`, `base_efficacy_lm_w`, `droop_factor`, `dome_size_mm`, `refractive_index`, `output_mode` (`advanced`, `simple`), `max_lumens`, `forward_voltage_v`, `die_layout` (`monolithic`, `array`), `die_rows`, `die_columns`, `die_gap_mm`, `die_gap_output` |
| Reflector | `diameter_mm`, `height_mm`, `thickness_height_mm`, `opening_diameter_mm`, `focus_offset_mm`, `wall_thickness_mm`, `reflectivity_smooth`, `reflectivity_op`, `reflectivity_cylinder`, `surface_finish` (`smooth`, `orange_peel`), `surface_roughness_nm`, `surface_correlation_um`, `op_dimple_pitch_mm`, `op_dimple_depth_um`, `op_factor` (not used), `transmissivity_lens`, `lens_finish` (always `clear`), `lens_refractive_index`, `lens_diffusion_fwhm_deg` |
| Gasket | `outer_diameter_mm`, `inner_diameter_mm`, `emitter_size_mm` (not used by the engine), `wall_shape`, `thickness_mm`, `total_height_mm`, `reflectivity`, `specularity` |

The rest of `BS.D` is `spd` (colour matching functions, illuminants, daylight components, ColorChecker, CRI test colours, camera sensitivities, LED spectra) and `charts` (reflectance sets). They are made by `build/build_data.py` into `build/data.js` (see [DEVELOPER.md](DEVELOPER.md)).

### 4.2 The flashlight configuration

`BS.cfgFromLibrary(hw, ledName, reflName, gasketName)` builds the configuration, a plain object `{led, reflector, lens, gasket, drive}`. `BS.buildFlashlight(cfg)` turns it into a traceable flashlight. A missing number gets the default in the last column. The meaning of each field is in [PHYSICS.md](PHYSICS.md), sections 4 to 6.

| Group | Field | Default | Notes |
|---|---|---|---|
| `led` | `name`, `spd`, `spdName`, `spdKind`, `spdNote` | `spd`: illuminant `LED-B4` | `spd` is 81 values; the other three describe where it came from |
| | `shape`, `die_length_mm`, `die_width_mm`, `die_outline` | `square`, 1, = length | `die_outline` is a list of `[x, y]` or a JSON string |
| | `die_layout`, `die_rows`, `die_columns`, `die_gap_mm`, `die_gap_output` | one die, 1, 1, 0, 0.5 | the array fields count only for `die_layout` = `array` |
| | `footprint_x_mm`, `footprint_y_mm`, `height_mm` | 3.5, 3.5, 0.8 | package size and the height of the emitting plane |
| | `dome_size_mm`, `refractive_index` | 0, 1.41 | the dome diameter; 0 means no dome |
| | `offset_x_mm`, `offset_y_mm` | 0, 0 | |
| | `emission_exponent`, `color_tau`, `color_split_nm` | 1, 0, 490 | angular emission and the phosphor path model |
| | `output_mode`, `max_current_amps`, `vf_turn_on_v`, `vf_scale`, `base_efficacy_lm_w`, `droop_factor`, `forward_voltage_v`, `max_lumens` | from the library | used by `BS.ledVf` and `BS.ledLumens`, not by the tracer |
| `reflector` | `diameter_mm`, `wall_thickness_mm`, `height_mm`, `focus_offset_mm`, `thickness_height_mm` | 30, 1, 20, 0, 0.5 | the geometry |
| | `opening_diameter_mm`, `use_opening` | 0 (use the LED diagonal), true | `use_opening: false` makes the bore the larger of the two |
| | `finish`, `reflectivity_smooth`, `reflectivity_op`, `reflectivity_cylinder` | `smooth`, 0.85, 0.8, 0.8 | |
| | `surface_roughness_nm`, `surface_correlation_um` | 0, 25 | smooth finish |
| | `op_dimple_pitch_mm`, `op_dimple_depth_um` | 1, 20 | orange peel; `op_dimple_depth_lib` keeps the library value for display |
| | `coating` | `{kind: 'metal', metal: 'aluminium', scaleToLibrary: true}` | or `{kind: 'neutral'}` or `{kind: 'spectrum', spectrum: [81 values]}` |
| `lens` | `kind` | no lens when the whole group is missing; `window` from the library | `none` means no lens; any other value means a lens |
| | `thickness_mm`, `n_d`, `abbe`, `ar`, `net_T`, `spectrum` | 2, 1.52, 60, 0.12, 0.98, none | `spectrum` (81 values) replaces `net_T` |
| | `finish`, `diffusion_fwhm_deg` | `clear`, 10 | any `finish` other than `clear` diffuses; `diffusion_fwhm_deg` counts only then |
| | `front_radius_mm`, `conic` | 0, 0 | 0 means a flat front |
| `gasket` | `name`, `outer_diameter_mm`, `inner_diameter_mm`, `wall_shape`, `thickness_mm`, `total_height_mm`, `reflectivity`, `specularity` | 0 for the sizes and the two reflection numbers; `outer_diameter_mm` defaults to 1 mm more than the (circumscribed) hole | the whole group may be `null` (no gasket). The hole is square when `inner_diameter_mm` is 0 (the LED footprint) or `wall_shape` is `square` (a square whose side is the inner diameter); otherwise it is round. The gasket takes part only if it rises above the reflector floor (`total_height_mm` larger than `thickness_mm`) and its wall fits between the hole and the bore. |
| `drive` | `current_a` | the LED's maximum | used with `BS.ledLumens`, not by the tracer |

`BS.buildFlashlight` returns `{cfg, warnings, ler, spd, geo, trace, propagate}`. `warnings` is a list of sentences for the user, `ler` is the luminous efficacy of radiation of the LED spectrum (lm per optical watt), `spd` is the normalised LED spectrum, and `geo` holds the geometry in mm: `f`, `Rmax`, `H`, `zBottom`, `zMin`, `zTop`, `zHoleTop`, `rHole`, `rStart`, `ledge`, `ez`, `domeR`, `nMed`, `zGTop`, `rG`, `rGo`, `gOn`, `finish`, `lensOn`, `lThick`, `diag` and `fOverD`.

`fl.trace(rng, out, path)` follows one photon from the die. It returns `false` when the photon is lost and `true` when it leaves the head. Then `out` holds `{x, y, z, dx, dy, dz, lam}`: the exit point on the front of the lens in mm, measured from the centre of the front plane (z is 0 for a flat front), the unit direction, and the wavelength in nm. If you pass an array as `path`, the trace pushes the x, y and z (mm) of every point it visits into it. `fl.propagate(px, py, pz, dx, dy, dz, lam, rng, out, path)` does the same for a photon that starts anywhere inside the cavity, with at most 60 bounces.

### 4.3 A render job

A job is a plain object. `BS.makeRenderContext(job)` makes everything one tracer needs.

| Field | Meaning |
|---|---|
| `flashlight` | the configuration of 4.2 |
| `scene` | `{key, slots}`: a key of `BS.SCENES` and an optional `{slotKey: reflectance[81]}` that replaces the materials of named slots |
| `camera` | `{pos: [x, y, z], yaw, pitch, roll, vfov, W, H}`; `vfov` in degrees |
| `light` | `{O: [x, y, z], fwd: [x, y, z], up: [x, y, z]}` |
| `haze` | `{sigma, exp, g, albedo}` or none; `sigma` in 1/m |
| `maxDepth` | steps per photon, default 4 |
| `seed` | random seed, default 1 |

`BS.makeRenderContext(job)` returns the context `ctx = {job, fl, scene, cam, frame, haze, maxDepth, W, H, accum, rng, stats}`. It also turns plain arrays inside `job.flashlight` back into typed arrays (in place, so it changes `job`). `ctx.haze` is `null` when `sigma` is 0 or missing. `BS.runBatch(ctx, n)` traces `n` more photons and adds them to `ctx.accum`.

### 4.4 The spectral image

`ctx.accum` is a `Float32Array(W · H · 41)`. The value of band `b` in pixel `(x, y)` is at `(y · W + x) · 41 + b`. It is the sum of the contributions of all photons per unit emitted flux. With `N` photons emitted and a radiant flux `flux` (W), the band radiance in W m⁻² sr⁻¹ is `accum · flux / N` (divide by 10 nm for the per-nm value). Each contribution is spread over the four nearest pixels and the two nearest bands with linear weights; band `b` is centred on 380 + 10 · `b` nm (`BS.bandCenter`). `ctx.stats` holds `{emitted, exited, hits, connected}`: photons started, photons that left the head, surface hits, and contributions that reached the camera.

### 4.5 The composed image

`BS.composeChannels({W, H, N, flux, accum, ambient, sens})` returns a `Float32Array(W · H · 7)`. The channels per pixel are X, Y, Z (cd/m²), the scotopic luminance (cd/m²), and camera R, G, B (relative to the camera's own sensitivities; `BS.CH` = 7). `sens` is `BS.cameraSens(key)` and may be left out. `ambient` is optional and holds `{Eb, rho, mat, vis}`: the band irradiances and reflectances from `BS.ambientTables`, and the material index and sky visibility per pixel from `BS.primaryPass`. The eye and camera code (`BS.eyeMap`, `BS.cameraMap`) work only on this array, so changing the exposure, the eye state or the camera never needs a new trace. `BS.primaryPass(scene, cam)` returns `{mat, vis, depth}`: per pixel the material index of the first hit (`Int16Array`, −1 for sky), a sky visibility estimate `0.5 + 0.5 · ny` where `ny` is the vertical part of the surface normal (`Float32Array`), and the distance in m (`Float32Array`, 1e9 for sky).

### 4.6 The far field

`BS.makeFarField(fl, seed)` returns an accumulator; `result()` returns an object with these fields.

| Field | Meaning |
|---|---|
| `G`, `NBF`, `map` | 160, 8, and a `Float32Array(160 · 160 · 8)`: intensity in 1/sr per unit emitted flux on a grid of the direction cosines `dx` and `dy` (each from −1 to 1; x to the right and y up in the flashlight's frame). Index `(iy · 160 + ix) · 8 + band`; band `b` covers 380 + 50 · `b` to 430 + 50 · `b` nm. Cells near the horizon (`dz` below 0.03) stay 0. |
| `N`, `exited`, `efficiency` | photons emitted, photons that left the front, and their ratio |
| `Ith`, `dth` | intensity in 1/sr per unit emitted flux in 720 bins of `dth` = 0.125°, from 0° to 90° off the axis |
| `peak`, `peakTheta`, `center` | `center` is the mean of the first six bins (0° to 0.75°). `peak` is the larger of `center` and the peak of the profile smoothed over nine bins, and `peakTheta` is the angle of that smoothed peak in degrees |
| `fwhm`, `w10` | full beam angles in degrees: twice the angle off the axis at which the smoothed profile, searched outward from its peak, falls below 50 % and 10 % of the smoothed peak (180 if it never does) |
| `hotFrac`, `coreFrac`, `spillFrac` | shares of the emitted flux that leave inside half angle `fwhm/2`, inside half angle `fwhm`, and outside half angle `fwhm` (photons lost inside the head are in none of them) |
| `spdAll`, `spdHot`, `spdSpill` | photon counts on the 81-point wavelength grid for all photons that left, those inside half angle `fwhm/2` and those outside half angle `fwhm`. They come from at most 300 000 kept photons: when that list is full the accumulator drops every second entry and doubles its stride |
| `spdCell` | counts on 80 cells of 5 nm from 380 to 780 nm for all photons that left; the beam model uses them as in-band weights |
| `meanExitRadius`, `meanExitZ` | mean radius and mean z of the exit points on the lens front, in mm |

The accumulator also has an `emitted` count and `run(n)`, which traces `n` more photons; `result()` can be called at any time. `BS.farField(fl, N, seed)` does both in one call. `BS.beamMetrics(ff, lumens)` turns the per-unit-flux numbers into `{lumensOut, efficiency, peakCd, throwM, fwhm, w10, hotLm, spillLm, hotFrac, spillFrac, lm10, lm30}` for an LED flux in lumens: `peakCd` is `peak · lumens`, `throwM` is 2 · √`peakCd` (the distance with 0.25 lx on the axis), and `lm10` and `lm30` are the lumens inside 10° and 30° off the axis.

### 4.7 The beam model

`BS.makeBeamModel(ff, fl, opt)` turns a far-field result `ff` and its flashlight `fl` into a compact model. The optional `opt.apertureK` (default 1) scales the aperture radius. The model holds these numbers: `nth` (512), `na` (28), `aMin` (0.15) and `aMax` (75), which are also in `BS.LM`; `peakPerLm` (candela per lumen of LED flux); `peakTheta`, `fwhm`, `w10`, `efficiency` and `N`; the aperture numbers `apertureR`, `apertureRmax` and `apertureZ` in metres; `alphas` (the 28 near-field angles); `cells` (the 80 cell counts); and the spectra `spdAll`, `spdHot` and `spdSpill`. Its functions take angles in degrees and distances in metres:

| Function | Result |
|---|---|
| `relIntensity(θ, d)` | intensity relative to the peak at angle `θ` for a surface at distance `d`, with the near-field correction |
| `colourAt(θ)` | the three colour ratios X/Y, Z/Y and scotopic/Y at that angle |
| `candela(θ, d, lumens)` and `lux(θ, d, lumens)` | luminous intensity towards, and illuminance on, a surface at that distance, for an LED flux in lumens |
| `spectrumAt(θ)` | a normalised 81-value spectrum: the hotspot spectrum up to half angle `fwhm/2`, the spill spectrum beyond `fwhm`, the whole-beam spectrum in between |

`tex` is a `Float32Array((28 + 1) · 512 · 4)`: four floats per texel, and the GPU reads it as a texture. Row 0 holds, for each angle, the intensity relative to the peak and the colour ratios X/Y, Z/Y and scotopic/Y (averaged over 40 rings of the beam). Rows 1 to 28 hold, in the first float, the intensity averaged over a disc of angular radius `alphas[j]` (0.15° to 75° in logarithmic steps); this is how the near field is approximated (PHYSICS.md, section 9). `BS.beamTint(model, rho)` gives `[X, Y, Z, scotopic]` of a surface with reflectance `rho` relative to a white one under the beam's own spectrum, and `BS.ambientRow(key, lux, rho)` gives `[X, Y, Z, scotopic]` in cd/m² of a surface lit by an ambient preset.

### 4.8 The scene

`BS.makeScene(key, slots)` returns an object with `name`, `info`, `mats` (list of `{name, rho, gloss, rough}`: `rho` is the 81-value reflectance, `gloss` the reflectance of the specular layer at normal incidence, 0 for a matte surface, and `rough` the GGX roughness of its highlight), `prims`, `slots` (`{key, label, mat}`: the materials the user may replace), `start` (`{pos, yaw, pitch}`: where the player begins), `ambient` (a key of `BS.AMBIENTS`), `rho` (the `rho` of every material, in the order of `mats`), `key`, `ambientKey`, and two functions. `hit(ox, oy, oz, dx, dy, dz, tmax, rec)` finds the closest hit, fills `rec = {t, nx, ny, nz, mat}` and returns true. `occluded(ox, oy, oz, dx, dy, dz, tmax)` returns true when anything blocks the segment. Everything is in metres. `buildScene` also passes through the optional fields `haze` and `sky` (null by default); no preset sets them and nothing reads them, because the haze comes from the Play and Beamshot tabs.

The shapes in `prims` all have `t` (the kind) and `mat` (an index into `mats`):

| `t` | Fields |
|---|---|
| `plane` | `n` (normal) and `d`: the plane `n · x = d` |
| `sphere` | `c` (centre) and `r` |
| `cyl` | `c` (centre of the base), `r` and `h`: a vertical cylinder with caps that stands on `c` and is `h` high |
| `box` | `c` (centre), `h` (half sizes along x, y and z) and `ry` (turn around the vertical axis, radians) |
| `quad` | `o` (a corner) and the edge vectors `u` and `v`; optionally `cols`, `rows`, `mats`, `gap` and `frame` to make a grid of patches (the ColorChecker and the Munsell board) |

The planes are tested one by one; every other shape goes into a bounding volume hierarchy. The Play view builds its meshes from the same list (`src/gl/gl_view.js`).

## 5. The worker protocol

`BS.makeWorkerHandler(post)` returns the function that handles one message. A Web Worker calls it with `self.postMessage`; the in-page fallback calls it with a function of its own.

| Message in | Fields | What happens |
|---|---|---|
| `ff` | `id`, `cfg`, `steps: [n1, n2, ...]`, `seed` | Builds the flashlight and traces a far field. After each step count it sends the result. The loop works in slices of at most 60 ms so that a newer request can interrupt it. |
| `render` | `id`, `job`, `limit`, `snapMs` | Starts a new light-tracing render (fresh image) up to `limit` photons. Snapshots are sent every `snapMs` (default 1500 ms). |
| `go` | `id`, `limit` | Continues the render with a new photon limit. |
| `stop` | `id` | Pauses and sends a final snapshot. |
| `cancel` | | Drops everything that runs. |

| Message out | Fields |
|---|---|
| `ready` | sent once when a real worker starts |
| `ff` | `id`, `stage` (index in `steps`), `final`, `ff` (the far-field result; its `map` is transferred) |
| `started` | `id`, `warnings` of the flashlight |
| `snap` | `id`, `accum` (a copy of the image, transferred), `emitted`, `exited`, `hits`, `connected`, `elapsed` (seconds of tracing), `running` |
| `error` | `id`, `message` |

An older far-field request is dropped as soon as a newer `ff` id arrives (the loop checks `cur.ff !== id`). A render slice aims at about 120 ms: the batch size adapts between 2000 and 400 000 photons. A `stop` or a new `render` changes a run counter so that a loop that is already scheduled ends.

## 6. Speed

Measured in the sandbox where this was written (Node, one thread, a Luminus SFT40 3000K in a Convoy L21A/L21B 11mm reflector): a far field runs at about 250 000 photons per second (1 million photons in 4.0 s), and light tracing a 320 × 180 picture runs at about 114 000 photons per second in the Test wall scene and 75 000 in the Forest path scene (4 bounces, no haze). Your machine will differ. The page uses one to three workers: `max(1, min(3, cores − 1))` (`poolMax` in `src/ui/ui_core.js`). The three stages of the far field in the interface (30 000, 250 000 and 1 500 000 photons) are therefore about 0.1 s, 1 s and 6 s of work at this speed.

The tracer has not been profiled in detail. The first places to look when you make it faster are `propagate` in `optics.js` (the cavity loop), `hit` and `occluded` in `scene.js`, and `splat` inside `runBatch`.

## 7. How to add things

**An engine function.** Put it in the right file (the table in section 2). Write a one-line comment above it. Run `node tools/gen_api.js` to refresh [API.md](API.md) (`node tools/gen_api.js --check` fails when it is out of date). Add a test.

**A physics change.** Change the code, update the text in [PHYSICS.md](PHYSICS.md), and add or adjust a test that checks the physical invariant (not a snapshot of the old output).

**A scene.** Add a function to `BS.SCENES` in `scene.js`. Inside it, use the builder that `scene.js` keeps for itself: `b.mat(name, rho81, {gloss, rough})` returns a material index (the defaults are gloss 0 and rough 0.3), `b.slot(key, label, index)` marks a material the user may replace, and `b.plane`, `b.sphere`, `b.cyl`, `b.box` and `b.quad` add shapes (section 4.8). Return `{name, info, mats: b.mats, prims: b.prims, slots: b.slots, start, ambient}`. Add `[key, name]` to `BS.SCENE_NAMES`. Both scene pickers of the interface read that list. Check it in `tests/test_render.js` (the BVH test is a good model) and add it to the scene list of the manual. A **new kind of shape** needs intersection code in `scene.js` and a mesh in `gl_view.js`.

**An ambient preset.** Add an entry to `AMB` in `scene.js`: `{name, lux, ill}`, where `ill` is a key of `BS.D.spd.illuminants`. Both ambient pickers read `BS.AMBIENTS`.

**A metal.** Add an entry to `METALS` in `optics.js` with the Lorentz-Drude numbers (`name`, `wp`, `osc`). The coating lists in the Lights and Spectra tabs read `BS.METALS`. Add a reflectance check like the ones for aluminium and gold in `tests/test_optics.js`.

**A lens material.** Add `{id, name, nd, abbe}` to `BS.LENS_MATERIALS`.

**A default LED spectrum rule.** Change `BS.ledSpectrumFor` and keep the label honest (`measured`, `blend`, `typical`, `modelled`, `assumed`). `tests/test_leds.js` checks that every library LED has a label.

**A camera.** The sensitivities come from the colorchecker data. Add the camera there, run `build/build_data.py` and the Play tab lists it by itself (`BS.D.spd.cameras`).

**A part for the library.** Parts of the library come from flashlight-sim. For your own parts, use the editor in the Lights tab; they are kept in the browser (`UI.user`).

## 8. Gotchas

- **Typed arrays and JSON.** A `Float64Array` becomes a plain array when it is stored or sent as JSON. `BS.reviveCfg(cfg)` turns the three spectra of a configuration (`led.spd`, `lens.spectrum`, `reflector.coating.spectrum`) back into typed arrays, in place. The worker handler calls it for a far-field request, and `BS.makeRenderContext` does the same for a render job. Call it yourself before `BS.buildFlashlight` when the configuration came out of JSON.
- **`BS.D` must exist.** Call `BS.setData(BS_DATA)` before anything that needs the colour matching functions or the library. A worker does it for itself.
- **mm and m.** `fl.trace` returns positions in millimetres in the light's own frame; `runBatch` multiplies by 10⁻³ when it moves them into the scene.
- **The flashlight frame.** Local x is right, y is up, z is forward (`BS.lightFrame`). The exit point from `fl.trace` is measured from the centre of the lens front plane, and the job's `light.O` is where that point sits in the scene. The camera looks along +z at yaw 0 and pitch 0; a positive yaw turns it towards +x and a positive pitch looks up.
- **Per unit flux.** The image and the far field are per unit emitted flux. Forgetting to multiply by `flux / N` (image) or by the lumens (far field) gives numbers that look plausible and are wrong.
- **Band positions.** An image band is centred on every second grid point (`BS.bandSample`). The far field has 8 bands of 50 nm that start at 380 nm.
- **Seeds.** Two workers that use the same seed trace the same photons. When a render is split over several workers, `UI.Compute` gives worker number `i` the seed `seed · 7919 + i · 104729 + 13`. A far-field job always uses seed 7.
- **Library lens finish.** All library lenses are `clear`. A diffusing lens only exists when the user makes one.
