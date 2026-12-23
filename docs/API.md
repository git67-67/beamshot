# API reference

_This file is generated from the source code by `node tools/gen_api.js`. Do not edit it by hand: write a good one-line comment next to the code and run the script again. `npm test` fails when this file is out of date._

Where to find the explanations: [ENGINE.md](ENGINE.md) says what each engine file does and why, [INTERFACE.md](INTERFACE.md) does the same for the screen code, and [PHYSICS.md](PHYSICS.md) gives the formulas. This file is the complete list of names.

| Group | Entries |
|---|---|
| Engine `BS` | 98 functions, 29 values |
| Interface `UI` | 125 |
| Graphics `BSGL` and hardware probe `BSHW` | 28 |

## Engine: `BS`

The engine is plain JavaScript in `src/engine`. One global object, `BS`, holds everything. The same text runs in the page, in the Web Workers and in Node (the tests). It never touches the page (no `document`, no `window`). It has 98 functions and 29 values.

### core.js

BeamShot engine, part 1: spectra, colorimetry, random numbers.

| Name | What it is | Source |
|---|---|---|
| `BS.NW` | 81 | [core.js:9](../src/engine/core.js#L9) |
| `BS.WL0` | 380 | [core.js:9](../src/engine/core.js#L9) |
| `BS.WL1` | 780 | [core.js:9](../src/engine/core.js#L9) |
| `BS.WLS` | 5 | [core.js:9](../src/engine/core.js#L9) |
| `BS.wlAt(i)` | wavelength in nm of grid point i (380 + 5 i) | [core.js:11](../src/engine/core.js#L11) |
| `BS.makeRng(seed)` | seeded random number generator: returns a function that gives numbers in [0, 1) | [core.js:23](../src/engine/core.js#L23) |
| `BS.newSpec(fill)` | a new 81-value spectrum with every value set to fill (default 0) | [core.js:39](../src/engine/core.js#L39) |
| `BS.cloneSpec(a)` | copy of a spectrum | [core.js:41](../src/engine/core.js#L41) |
| `BS.sampleSpec(a, nm)` | value of a spectrum at a wavelength in nm, by linear interpolation | [core.js:43](../src/engine/core.js#L43) |
| `BS.specFromPairs(nm, v, edge)` | Resample (nm[], v[]) pairs onto the grid. Denser data is box-averaged over the 5 nm cell, sparser data is interpolated linearly. edge: 'zero' outside the data range, or 'clamp'. | [core.js:52](../src/engine/core.js#L52) |
| `BS.parseSpectrumText(text)` | Parse pasted or loaded text: any mix of comma, semicolon, tab or space separated numbers, wavelength first. Headers and comments are skipped. Returns {nm, v, note}. | [core.js:77](../src/engine/core.js#L77) |
| `BS.setData(D)` | bind the data set (BS_DATA): CIE tables, scotopic V-prime, daylight components, spectral locus. Call it once before anything else | [core.js:96](../src/engine/core.js#L96) |
| `BS.D` | object, 3 keys | [core.js:97](../src/engine/core.js#L97) |
| `BS.xbar` | Float64Array (81 values) | [core.js:99](../src/engine/core.js#L99) |
| `BS.ybar` | Float64Array (81 values) | [core.js:99](../src/engine/core.js#L99) |
| `BS.zbar` | Float64Array (81 values) | [core.js:99](../src/engine/core.js#L99) |
| `BS.vprime` | Float64Array (81 values) | [core.js:105](../src/engine/core.js#L105) |
| `BS.dayS` | object, 3 keys | [core.js:107](../src/engine/core.js#L107) |
| `BS.KM` | lm per W at 555 nm (683.002) | [core.js:110](../src/engine/core.js#L110) |
| `BS.KMP` | scotopic lm per W at 507 nm (1700.06) | [core.js:111](../src/engine/core.js#L111) |
| `BS.xyzOf(S)` | integral of S * cmf, per nm (no K) | [core.js:114](../src/engine/core.js#L114) |
| `BS.xyOf(S)` | CIE 1931 chromaticity [x, y] of a spectrum | [core.js:120](../src/engine/core.js#L120) |
| `BS.uvOfXYZ(X, Y, Z)` | CIE 1960 chromaticity [u, v] of a colour given as X, Y, Z | [core.js:122](../src/engine/core.js#L122) |
| `BS.integrate(S)` | integral of a spectrum over wavelength (the 81 values added up, times 5 nm) | [core.js:124](../src/engine/core.js#L124) |
| `BS.photopicFraction(S)` | Y per unit energy | [core.js:125](../src/engine/core.js#L125) |
| `BS.luminousEfficacyOfRadiation(S)` | BS.photopicFraction = function (S) { const t = BS.xyzOf(S), e = BS.integrate(S); return e > 0 ? t[1] / e : 0; }; Y per unit energy | [core.js:126](../src/engine/core.js#L126) |
| `BS.scotopicRatio(S)` | S/P ratio of the spectrum | [core.js:127](../src/engine/core.js#L127) |
| `BS.planck(nm, T)` | Planck law: spectral exitance of a black body (W per m3) at a wavelength in nm and a temperature in K | [core.js:133](../src/engine/core.js#L133) |
| `BS.blackbody(T)` | black-body spectrum at temperature T (K) on the 81-point grid | [core.js:138](../src/engine/core.js#L138) |
| `BS.daylightSpd(T)` | CIE daylight (D series) spectrum for a correlated colour temperature, built from the S0, S1 and S2 components | [core.js:140](../src/engine/core.js#L140) |
| `BS.buildLocus()` | tabulate the Planckian locus in (u, v), 420 points from 900 K to 30 000 K, for the colour temperature search | [core.js:151](../src/engine/core.js#L151) |
| `BS.locus` | object, 3 keys | [core.js:158](../src/engine/core.js#L158) |
| `BS.planckUV(T)` | (u, v) of the black body at temperature T | [core.js:161](../src/engine/core.js#L161) |
| `BS.cctDuv(S)` | correlated colour temperature and Duv (signed, positive above the Planckian locus) | [core.js:163](../src/engine/core.js#L163) |
| `BS.cctDuvXYZ(X, Y, Z)` | correlated colour temperature and Duv of a colour given as X, Y, Z (the same search as cctDuv) | [core.js:165](../src/engine/core.js#L165) |
| `BS.cri(S)` | CIE 13.3-1995 colour rendering index Ra (first eight samples) | [core.js:179](../src/engine/core.js#L179) |
| `BS.xyz2rgb(X, Y, Z)` | XYZ -> linear sRGB (D65) and back | [core.js:213](../src/engine/core.js#L213) |
| `BS.rgb2xyz(r, g, b)` | linear sRGB (D65) to XYZ | [core.js:217](../src/engine/core.js#L217) |
| `BS.srgbEncode(c)` | linear value from 0 to 1 to the sRGB transfer curve | [core.js:221](../src/engine/core.js#L221) |
| `BS.srgbDecode(c)` | the sRGB transfer curve back to a linear value | [core.js:223](../src/engine/core.js#L223) |
| `BS.swatchEmission(S)` | display colour (CSS string) of a spectrum viewed as a light of unit luminance, or of a reflectance under D65 | [core.js:225](../src/engine/core.js#L225) |
| `BS.swatchReflectance(R, illum)` | CSS colour of a surface with reflectance R lit by an illuminant (default D65) | [core.js:231](../src/engine/core.js#L231) |
| `BS.css(rgb)` | CSS colour string from linear RGB (scaled down when brighter than 1) | [core.js:237](../src/engine/core.js#L237) |
| `BS.gaussianSpec(center, fwhm, peak)` | emission curve with a Gaussian shape: centre and full width at half maximum in nm, peak value | [core.js:245](../src/engine/core.js#L245) |
| `BS.skewGaussianSpec(center, fwhm, asym)` | split Gaussian: wider on the long side when asym > 1 | [core.js:250](../src/engine/core.js#L250) |
| `BS.pcLedSpec(o)` | phosphor-converted LED: blue pump line + broad phosphor, ratio = phosphor / pump radiant power | [core.js:256](../src/engine/core.js#L256) |
| `BS.pcLedForCct(cct, o)` | generated phosphor-converted white LED spectrum (blue pump plus phosphor) for a correlated colour temperature | [core.js:264](../src/engine/core.js#L264) |
| `BS.normalizeEmission(S)` | unit radiant power | [core.js:270](../src/engine/core.js#L270) |
| `BS.mixSpec(A, B, t)` | weighted mix of two spectra: (1 - t) A + t B | [core.js:276](../src/engine/core.js#L276) |
| `BS.scaleSpec(A, k)` | spectrum A multiplied by k | [core.js:278](../src/engine/core.js#L278) |
| `BS.mulSpec(A, B)` | two spectra multiplied value by value (a light times a reflectance, for example) | [core.js:280](../src/engine/core.js#L280) |
| `BS.specStats(S)` | facts about an emission spectrum: chromaticity, CCT, Duv, Ra, S/P ratio, peak wavelength, luminous efficacy of radiation | [core.js:282](../src/engine/core.js#L282) |
| `BS.makeWavelengthSampler(S)` | Discrete wavelength sampler over the grid: piecewise-constant 5 nm cells, uniform inside a cell. | [core.js:290](../src/engine/core.js#L290) |
| `BS.clamp(x, a, b)` | limit x to the range a to b | [core.js:304](../src/engine/core.js#L304) |
| `BS.lerp(a, b, t)` | linear interpolation from a to b | [core.js:306](../src/engine/core.js#L306) |
| `BS.deg` | 0.017453292519943295 | [core.js:307](../src/engine/core.js#L307) |

### optics.js

BeamShot engine, part 2: flashlight optics.

| Name | What it is | Source |
|---|---|---|
| `BS.fres(ci, ct, n1, n2)` | unpolarised Fresnel reflectance from the cosines of the angle of incidence (ci) and of transmission (ct) and the two refractive indices | [optics.js:14](../src/engine/optics.js#L14) |
| `BS.fresnelDielectric(ci, n1, n2)` | reflectance at a boundary between two clear media, from the cosine of incidence; 1 for total internal reflection | [optics.js:19](../src/engine/optics.js#L19) |
| `BS.indexFn(nd, Vd)` | two-term dispersion from the d-line index and Abbe number | [optics.js:25](../src/engine/optics.js#L25) |
| `BS.LENS_MATERIALS` | list of 6 | [optics.js:29](../src/engine/optics.js#L29) |
| `BS.METALS` | object, 5 keys | [optics.js:46](../src/engine/optics.js#L46) |
| `BS.metalNK(id, nm)` | complex refractive index [n, k] of a metal at a wavelength in nm (Lorentz-Drude fit) | [optics.js:48](../src/engine/optics.js#L48) |
| `BS.metalTable(id)` | table of the unpolarised reflectance of a metal: 81 wavelengths by 65 cosines of the angle of incidence (cached) | [optics.js:70](../src/engine/optics.js#L70) |
| `BS.makeReflectance(coat, target)` | reflectance function R(lambda, cos incidence) of a coating, scaled to the catalogue reflectivity | [optics.js:86](../src/engine/optics.js#L86) |
| `BS.coatingSpectrum(coat, target)` | normal-incidence curve for the editor | [optics.js:102](../src/engine/optics.js#L102) |
| `BS.ledVf(led, I)` | forward voltage in V of an LED at a current in A | [optics.js:110](../src/engine/optics.js#L110) |
| `BS.ledLumens(led, I)` | luminous flux in lm of an LED at a current in A (efficacy droop included) | [optics.js:115](../src/engine/optics.js#L115) |
| `BS.amberSpectrum(cct)` | phosphor-converted amber: one broad orange phosphor and about 2 % blue pump leakage | [optics.js:134](../src/engine/optics.js#L134) |
| `BS.highCriSpectrum(cct)` | high colour-quality spectrum for a colour temperature, mixed from two measured LEDs; null when the data are missing | [optics.js:141](../src/engine/optics.js#L141) |
| `BS.typicalLedSpectrum(cct)` | CIE LED-B1..B5 blended in mired | [optics.js:149](../src/engine/optics.js#L149) |
| `BS.ledSpectrumFor(name)` | choose the default spectrum for a library LED name: {name, v, kind, note} where kind says where it came from | [optics.js:162](../src/engine/optics.js#L162) |
| `BS.defaultLedSpectrum(name)` | the default spectrum of an LED name, with a label that says whether it is measured, a blend, typical, modelled or assumed | [optics.js:175](../src/engine/optics.js#L175) |
| `BS.buildFlashlight(cfg)` | build the traceable flashlight (LED, dome, gasket, reflector, lens) from a configuration; returns {trace, propagate, geo, warnings, ler, spd} | [optics.js:219](../src/engine/optics.js#L219) |
| `BS.cfgFromLibrary(hw, ledName, reflName, gasketName)` | configuration object {led, reflector, lens, gasket, drive} for named entries of the part library | [optics.js:573](../src/engine/optics.js#L573) |

### scene.js

BeamShot engine, part 3: test scenes and ray queries.

| Name | What it is | Source |
|---|---|---|
| `BS.flatSpec(rho)` | a constant reflectance spectrum (the same as newSpec) | [scene.js:10](../src/engine/scene.js#L10) |
| `BS.materialLibrary()` | list of all material spectra {group, name, rho}: neutral greys, ColorChecker, skin, leaves, paint, Munsell, clothes, food | [scene.js:12](../src/engine/scene.js#L12) |
| `BS.matLib()` | the material library, built once and then reused | [scene.js:24](../src/engine/scene.js#L24) |
| `BS.matByName(name)` | a material of the library by its name | [scene.js:26](../src/engine/scene.js#L26) |
| `BS.tint(r, k)` | reflectance spectrum multiplied by k, capped at 1 | [scene.js:28](../src/engine/scene.js#L28) |
| `BS.buildScene(def)` | build a scene (BVH, planes, material tables) from a scene definition; returns an object with hit, occluded, mats and rho | [scene.js:143](../src/engine/scene.js#L143) |
| `BS.AMBIENTS` | object, 6 keys | [scene.js:230](../src/engine/scene.js#L230) |
| `BS.ambientSpectrum(key)` | unit-power spectrum of an ambient light preset (starlight, moon, twilight, sodium glow, dim room); all zero for none | [scene.js:232](../src/engine/scene.js#L232) |
| `BS.SCENES` | object, 5 keys | [scene.js:237](../src/engine/scene.js#L237) |
| `BS.SCENE_NAMES` | list of 5 | [scene.js:310](../src/engine/scene.js#L310) |
| `BS.makeScene(key, slotOverrides)` | build a preset scene by key, optionally replacing the reflectance of its named material slots | [scene.js:312](../src/engine/scene.js#L312) |

### render.js

BeamShot engine, part 4: light tracing with deterministic camera connection.

| Name | What it is | Source |
|---|---|---|
| `BS.B0` | 380 | [render.js:9](../src/engine/render.js#L9) |
| `BS.BW` | 10 | [render.js:9](../src/engine/render.js#L9) |
| `BS.NB` | 41 | [render.js:9](../src/engine/render.js#L9) |
| `BS.bandCenter(b)` | centre wavelength in nm of band b of the 41-band spectral image | [render.js:11](../src/engine/render.js#L11) |
| `BS.makeCamera(o)` | pinhole camera from {pos, yaw, pitch, roll, vfov, W, H} | [render.js:15](../src/engine/render.js#L15) |
| `BS.camRay(cam, sx, sy, out)` | sx, sy in pixels (0..W, 0..H) | [render.js:26](../src/engine/render.js#L26) |
| `BS.lightFrame(L)` | local x -> right, y -> up, z -> forward | [render.js:31](../src/engine/render.js#L31) |
| `BS.makeRenderContext(job)` | everything one tracer needs: flashlight, scene, camera, accumulation image, random numbers and counters | [render.js:43](../src/engine/render.js#L43) |
| `BS.runBatch(ctx, nPhotons)` | trace nPhotons photons from the flashlight; every scattering event is connected to the camera and added to ctx.accum | [render.js:71](../src/engine/render.js#L71) |
| `BS.primaryPass(scene, cam)` | first hit of every camera ray: material, sky visibility and depth per pixel (used for ambient light and the sky) | [render.js:194](../src/engine/render.js#L194) |
| `BS.FF_BANDS` | 8 | [render.js:208](../src/engine/render.js#L208) |
| `BS.FF_G` | 160 | [render.js:208](../src/engine/render.js#L208) |
| `BS.makeFarField(fl, seed)` | Incremental far-field accumulator: run(n) traces more photons, result() builds the maps and metrics from everything so far. | [render.js:210](../src/engine/render.js#L210) |
| `BS.farField(fl, N, seed)` | far field of a flashlight from N photons in one go (makeFarField, run and result together) | [render.js:269](../src/engine/render.js#L269) |
| `BS.beamMetrics(ff, lumens)` | turn per-unit-flux numbers into candela/lumens for a given LED luminous flux (lm) | [render.js:271](../src/engine/render.js#L271) |

### post.js

BeamShot engine, part 5: from spectral radiance to what an eye or a camera records.

| Name | What it is | Source |
|---|---|---|
| `BS.CH` | 7 | [post.js:8](../src/engine/post.js#L8) |
| `BS.bandSample(arr81)` | band centres sit on every second grid point | [post.js:11](../src/engine/post.js#L11) |
| `BS.composeChannels(o)` | BS.bandSample = function (arr81) { const o = new Float64Array(NB); for (let b = 0; b < NB; b++) o[b] = arr81[2 * b]; return o; }; band centres sit on every second grid point | [post.js:12](../src/engine/post.js#L12) |
| `BS.ambientTables(scene, key, luxOverride)` | ambient light for composing an image: per-band irradiance and the per-band reflectance of every scene material | [post.js:54](../src/engine/post.js#L54) |
| `BS.veilField(src, W, H, wOct)` | Pyramid of blurred, 2x2-averaged copies of the image; octave k holds the light scattered over about 2^k pixels. The octaves are summed from the coarsest to the finest with a bilinear 2x upsample at each step, so the whole sum … | [post.js:71](../src/engine/post.js#L71) |
| `BS.srgb8(v)` | linear value (0 to 1) to an 8-bit sRGB value, through a table | [post.js:103](../src/engine/post.js#L103) |
| `BS.EYE_VEIL` | weight per octave for a 10/theta^2 kernel (see derivation in the docs panel) (0.01327) | [post.js:104](../src/engine/post.js#L104) |
| `BS.EYE_DEFAULTS` | noise: how strong the rod noise looks on a screen. The retina pools many receptors, so what is seen is weaker than the per receptor shot noise. (object, 21 keys) | [post.js:112](../src/engine/post.js#L112) |
| `BS.pupilDiameter(L)` | Stanley & Davies (1995), 10^4 deg2 field | [post.js:117](../src/engine/post.js#L117) |
| `BS.makeEye(opt)` | the eye: adaptation state with reset, update, sigmaC, sigmaR, thresholdRod, thresholdCone, mesopicWeight and status | [post.js:121](../src/engine/post.js#L121) |
| `BS.catMatrix(whiteSrc, whiteDst, D)` | von Kries chromatic adaptation matrix in CAT02 space from one white to another, with degree of adaptation D | [post.js:162](../src/engine/post.js#L162) |
| `BS.eyeMap(ch, W, H, eye, opt)` | map composed channels to display sRGB (Uint8ClampedArray RGBA) for the current eye state | [post.js:171](../src/engine/post.js#L171) |
| `BS.fieldStats(ch, W, H)` | field statistics used to drive adaptation: centre-weighted mean luminance, taken as the geometric mean of the log-average (what a wide dim surround does) and the arithmetic average (what a bright patch around the fovea does), and … | [post.js:221](../src/engine/post.js#L221) |
| `BS.cameraSens(key)` | sensitivities sampled at the 41 band centres, normalised so G responds like Y to equal-energy light | [post.js:235](../src/engine/post.js#L235) |
| `BS.whiteBalance(sens, spd81)` | white balance multipliers for a light of given spectrum (81 values) so that it records as neutral | [post.js:241](../src/engine/post.js#L241) |
| `BS.cameraMatrix(sens, wb, spd81)` | 3x3 matrix WB'd camera RGB -> XYZ (D65-adapted), fitted by least squares on the 24 ColorChecker patches lit by the white-balance light. Both sides are normalised so that a perfect white diffuser under that light is (1,1,1) in … | [post.js:247](../src/engine/post.js#L247) |
| `BS.TONE` | tone curves act on linear display-referred values (white = 1) before the sRGB transfer function (object, 3 keys) | [post.js:269](../src/engine/post.js#L269) |
| `BS.wbSpectrum(p)` | White-balance light spectrum (81 values) for a camera setting | [post.js:276](../src/engine/post.js#L276) |
| `BS.cameraMap(ch, W, H, p, rng)` | sensor and processing. p: {iso, shutter (s), fnum, wbKind, wbK, ledSpd, camKey, tone, noise (0/1), vignette (0..1), glare (0..1), exposureComp (EV)} Exposure follows the reflected-light meter equation: a pixel whose luminance L … | [post.js:286](../src/engine/post.js#L286) |
| `BS.hdrBytes(ch, W, H, scale)` | the bytes of a Radiance .hdr picture (RGBE) made from composed channels | [post.js:326](../src/engine/post.js#L326) |

### preview.js

BeamShot engine, part 6: real-time preview.

| Name | What it is | Source |
|---|---|---|
| `BS.makePreview(sceneKey, slotOverrides)` | CPU reference preview: a scene lit by the far field of a flashlight treated as a point source. The page does not use it; tests/test_preview.js does | [preview.js:16](../src/engine/preview.js#L16) |

### lightmodel.js

BeamShot engine, part 7: the light model used by the real-time game view and by the instruments.

| Name | What it is | Source |
|---|---|---|
| `BS.LM` | object, 4 keys | [lightmodel.js:11](../src/engine/lightmodel.js#L11) |
| `BS.makeBeamModel(ff, fl, opt)` | ff: result of BS.makeFarField().result(); fl: the built flashlight (for the aperture size). Returns the model. | [lightmodel.js:31](../src/engine/lightmodel.js#L31) |
| `BS.beamTint(model, rho)` | X, Y, Z and scotopic luminance of a surface (reflectance rho, 81 values) relative to a white one, under the beam's own spectrum | [lightmodel.js:117](../src/engine/lightmodel.js#L117) |
| `BS.ambientRow(key, lux, rho)` | radiance of a surface (cd/m2, X Y Z and scotopic) lit by the sky of an ambient preset with full visibility of the sky; rho = 81 values or null for white | [lightmodel.js:126](../src/engine/lightmodel.js#L126) |

### worker.js

BeamShot engine, part 7: the message handler that runs in a Web Worker (or, when workers are unavailable, in the page itself).

| Name | What it is | Source |
|---|---|---|
| `BS.reviveCfg(cfg)` | typed arrays survive structured cloning but not JSON; accept plain arrays as well | [worker.js:12](../src/engine/worker.js#L12) |
| `BS.makeWorkerHandler(post)` | the message handler of a worker (and of the in-page fallback); post sends the answers back | [worker.js:21](../src/engine/worker.js#L21) |

## Interface: `UI`

The interface is plain JavaScript in `src/ui` (it needs a browser). One global object, `UI`, holds the shared state and the helpers; `UI.aim` is the state of the Play view, `UI.render` the state of the Beamshot tab, `UI.hw` the hardware check, `UI.lights` and `UI.flash` the Lights tab. Only things declared at the start of a line are listed.

### ui_core.js

BeamShot interface, part 1: helpers, state, workers, saving files, tabs.

| Name | What it is | Source |
|---|---|---|
| `UI.$` | value | [ui_core.js:6](../src/ui/ui_core.js#L6) |
| `UI.$$` | same as $$ | [ui_core.js:6](../src/ui/ui_core.js#L6) |
| `UI.h` | same as h | [ui_core.js:23](../src/ui/ui_core.js#L23) |
| `UI.clear(el)` | remove all child nodes of an element and return it | [ui_core.js:25](../src/ui/ui_core.js#L25) |
| `UI.fmt(v, d)` | number with d decimals; very large or very small values in exponent form; a dash when it is not finite | [ui_core.js:29](../src/ui/ui_core.js#L29) |
| `UI.si(v, unit, d)` | number with a k or M prefix and a unit, for example 12.3 klm | [ui_core.js:37](../src/ui/ui_core.js#L37) |
| `UI.lum(v)` | a luminance or illuminance with a sensible number of decimals | [ui_core.js:44](../src/ui/ui_core.js#L44) |
| `UI.deg(r)` | radians to degrees | [ui_core.js:46](../src/ui/ui_core.js#L46) |
| `UI.clamp(v, a, b)` | limit v to the range a to b | [ui_core.js:48](../src/ui/ui_core.js#L48) |
| `UI.dur(s)` | seconds as readable time, for example 2 min 5 s | [ui_core.js:50](../src/ui/ui_core.js#L50) |
| `UI.store` | object | [ui_core.js:53](../src/ui/ui_core.js#L53) |
| `UI.on(n, f)` | subscribe function f to the named event | [ui_core.js:61](../src/ui/ui_core.js#L61) |
| `UI.emit(n, a)` | send the named event with argument a to every subscriber | [ui_core.js:63](../src/ui/ui_core.js#L63) |
| `UI.toast(msg, ms)` | show a short message at the bottom of the screen for ms milliseconds (default 3200) | [ui_core.js:68](../src/ui/ui_core.js#L68) |
| `UI.theme()` | the colours of the current theme (read from the CSS variables), for drawing on canvases | [ui_core.js:75](../src/ui/ui_core.js#L75) |
| `UI.specRGB(nm)` | screen colour of a single wavelength in nm | [ui_core.js:80](../src/ui/ui_core.js#L80) |
| `UI.fit(canvas, aspect)` | canvas sized to its CSS box at the device pixel ratio; returns the 2D context in CSS pixel units | [ui_core.js:88](../src/ui/ui_core.js#L88) |
| `UI.clone(o)` | deep copy of an object or array; typed arrays are copied too | [ui_core.js:97](../src/ui/ui_core.js#L97) |
| `UI.plain(o)` | JSON friendly copy (typed arrays become arrays) | [ui_core.js:103](../src/ui/ui_core.js#L103) |
| `UI.dl` | same as null | [ui_core.js:108](../src/ui/ui_core.js#L108) |
| `UI.initDownloads()` | ask the Claude artifact viewer for its downloads capability (does nothing anywhere else) | [ui_core.js:110](../src/ui/ui_core.js#L110) |
| `UI.saveFile(filename, blob)` | save a Blob as a file: through the viewer downloads capability when embedded, otherwise through a download link | [ui_core.js:114](../src/ui/ui_core.js#L114) |
| `UI.saveText(name, text, type)` | save text as a file | [ui_core.js:127](../src/ui/ui_core.js#L127) |
| `UI.zip(files)` | minimal ZIP writer (stored, no compression): files is a list of {name, data}; returns a Blob | [ui_core.js:132](../src/ui/ui_core.js#L132) |
| `UI.canvasBlob(c)` | a promise of the PNG Blob of a canvas | [ui_core.js:149](../src/ui/ui_core.js#L149) |
| `UI.readFile(f)` | a promise of the text of a File chosen by the user | [ui_core.js:151](../src/ui/ui_core.js#L151) |
| `UI.num(label, obj, key, o)` | number field bound to obj[key]; o = {min, max, step, unit, title, wide, onChange, after}; the element has refresh() | [ui_core.js:156](../src/ui/ui_core.js#L156) |
| `UI.sel(label, obj, key, options, o)` | drop-down list bound to obj[key]; options are values or [value, label] pairs | [ui_core.js:168](../src/ui/ui_core.js#L168) |
| `UI.chk(label, obj, key, o)` | check box bound to obj[key] | [ui_core.js:176](../src/ui/ui_core.js#L176) |
| `UI.range(label, o)` | o: {min,max,step,value,onInput,fmt} | [ui_core.js:182](../src/ui/ui_core.js#L182) |
| `UI.seg(options, value, onPick)` | row of toggle buttons: options are [value, label] pairs; onPick(value) runs on a click | [ui_core.js:190](../src/ui/ui_core.js#L190) |
| `UI.panel(title, body, o)` | a titled panel; o.collapsible makes it a details box (o.open, o.hint); o.actions adds header content | [ui_core.js:196](../src/ui/ui_core.js#L196) |
| `UI.Compute` | object | [ui_core.js:206](../src/ui/ui_core.js#L206) |
| `UI.tabs` | object | [ui_core.js:313](../src/ui/ui_core.js#L313) |
| `UI.showTab(name)` | show a tab: builds it on first use (its init), calls show and hide, and puts the name in the address | [ui_core.js:315](../src/ui/ui_core.js#L315) |
| `UI.addTab(name, label, o)` | register a tab: creates its panel and button; o = {init, show, hide}; returns the panel element | [ui_core.js:327](../src/ui/ui_core.js#L327) |
| `UI.S` | object | [ui_core.js:335](../src/ui/ui_core.js#L335) |
| `UI.user` | value | [ui_core.js:336](../src/ui/ui_core.js#L336) |
| `UI.saveUser()` | store the user parts (UI.user: LEDs, reflectors, gaskets, spectra) in this browser | [ui_core.js:338](../src/ui/ui_core.js#L338) |
| `UI.sigOf(cfg)` | the flashlight fields of UI.S (cfg, fl, ff, lumens, ...) are redirected to the active flashlight slot by ui_slots.js | [ui_core.js:341](../src/ui/ui_core.js#L341) |
| `UI.cfgChanged()` | tell the interface that the configuration of the active light changed; it is rebuilt and traced again after a short pause (140 ms) | [ui_core.js:344](../src/ui/ui_core.js#L344) |
| `UI.lib` | object | [ui_core.js:348](../src/ui/ui_core.js#L348) |

### ui_slots.js

BeamShot interface, part 2: the flashlight slots (the hotbar), what a light meter reads, and the polar graph.

| Name | What it is | Source |
|---|---|---|
| `UI.PRESETS` | list | [ui_slots.js:7](../src/ui/ui_slots.js#L7) |
| `UI.SLOT_COLORS` | list | [ui_slots.js:15](../src/ui/ui_slots.js#L15) |
| `UI.LEVELS` | list | [ui_slots.js:16](../src/ui/ui_slots.js#L16) |
| `UI.slots` | list | [ui_slots.js:17](../src/ui/ui_slots.js#L17) |
| `UI.active` | 0 | [ui_slots.js:17](../src/ui/ui_slots.js#L17) |
| `UI.prevActive` | 1 | [ui_slots.js:17](../src/ui/ui_slots.js#L17) |
| `UI.slot()` | the active slot: the flashlight in your hand | [ui_slots.js:19](../src/ui/ui_slots.js#L19) |
| `UI.slotLumens(s)` | luminous flux of a slot now: the LED lumens times its output level | [ui_slots.js:21](../src/ui/ui_slots.js#L21) |
| `UI.buildSlot(s)` | build the traceable flashlight of a slot from its configuration and set its lumens and radiant flux; false on error | [ui_slots.js:46](../src/ui/ui_slots.js#L46) |
| `UI.initSlots()` | create the six slots from the saved list or from the six presets, and build them | [ui_slots.js:51](../src/ui/ui_slots.js#L51) |
| `UI.saveSlots()` | store the six slots (labels, parts, current, output level) in this browser | [ui_slots.js:62](../src/ui/ui_slots.js#L62) |
| `UI.loadPreset(i, key)` | put a preset flashlight into slot i and trace it | [ui_slots.js:66](../src/ui/ui_slots.js#L66) |
| `UI.ffCancelSlot(s)` | cancel the far-field jobs of a slot | [ui_slots.js:73](../src/ui/ui_slots.js#L73) |
| `UI.changePart(i, kind, name)` | change the LED or the reflector of one light, whether or not it is the one in your hand | [ui_slots.js:75](../src/ui/ui_slots.js#L75) |
| `UI.requestFarField(s)` | trace the far field of a slot in stages (30 000, 250 000 and 1 500 000 photons) and build its beam model after each stage; the active light goes first | [ui_slots.js:87](../src/ui/ui_slots.js#L87) |
| `UI.applyCfg(force)` | rebuild the active light after an edit and trace it again when the configuration really changed | [ui_slots.js:104](../src/ui/ui_slots.js#L104) |
| `UI.setDrive(amps)` | set the LED current of the active light; the lumens change at once and no new trace is needed | [ui_slots.js:112](../src/ui/ui_slots.js#L112) |
| `UI.setLevel(s, level)` | set the output level of a slot (1 is Turbo, 0.003 is Moon) | [ui_slots.js:117](../src/ui/ui_slots.js#L117) |
| `UI.startAllFarFields()` | start the far-field trace of every slot that has none | [ui_slots.js:119](../src/ui/ui_slots.js#L119) |
| `UI.afterSwitch()` | refresh the editors and tell everything that the active light changed | [ui_slots.js:121](../src/ui/ui_slots.js#L121) |
| `UI.selectSlot(i)` | make slot i the active light and remember the previous one | [ui_slots.js:126](../src/ui/ui_slots.js#L126) |
| `UI.swapSlot()` | switch back to the light that was active before | [ui_slots.js:135](../src/ui/ui_slots.js#L135) |
| `UI.KINDS` | object | [ui_slots.js:138](../src/ui/ui_slots.js#L138) |
| `UI.spdInfo(v, key)` | facts about a spectrum (CCT, Duv, Ra, S/P, peak, efficacy), cached under key | [ui_slots.js:148](../src/ui/ui_slots.js#L148) |
| `UI.ledInfo(name)` | spectrum facts of a library or user LED: kind, note, CCT, Duv, Ra, S/P, peak and efficacy | [ui_slots.js:153](../src/ui/ui_slots.js#L153) |
| `UI.kindBadge(kind)` | small badge element for a spectrum kind (measured, blend, typical, modelled, assumed, custom) | [ui_slots.js:160](../src/ui/ui_slots.js#L160) |
| `UI.slotSummary(s)` | beam numbers of a slot (lumens, candela, throw, beam angles, spill share) from its far field; null while it has none | [ui_slots.js:167](../src/ui/ui_slots.js#L167) |
| `UI.slotProfile(s)` | intensity profile on a 0.25 degree grid, in candela at the slot's current output | [ui_slots.js:176](../src/ui/ui_slots.js#L176) |
| `UI.measure(s, geo, amb, withCri)` | what a lux meter with a spectrometer reads at a spot: lux from the beam and from the ambient light, CCT, Duv, Ra and S/P (geo and amb as described above) | [ui_slots.js:197](../src/ui/ui_slots.js#L197) |
| `UI.polar(cv, series, o)` | draw the polar intensity graph of one or more beams on a canvas (series and options as described above) | [ui_slots.js:219](../src/ui/ui_slots.js#L219) |

### ui_play.js

BeamShot interface, part 3: the Play screen.

| Name | What it is | Source |
|---|---|---|
| `UI.SHUTTERS` | value | [ui_play.js:14](../src/ui/ui_play.js#L14) |
| `UI.shutLabel` | same as shutLabel | [ui_play.js:14](../src/ui/ui_play.js#L14) |
| `UI.HAZES` | list | [ui_play.js:15](../src/ui/ui_play.js#L15) |
| `UI.camParams(cam)` | parameters for BS.cameraMap (the Beamshot tab) from the camera settings; the white-balance reference is the beam's own spectrum | [ui_play.js:29](../src/ui/ui_play.js#L29) |
| `UI.meterShutter(cam, Lp)` | the shutter that puts a field of the given metered luminance at mid grey, snapped to the nearest standard speed | [ui_play.js:36](../src/ui/ui_play.js#L36) |
| `UI.camControls(cam, onChange, o)` | camera control grid, used by the Play and Beamshot tabs; returns {el, refresh()}. o.skip lists controls to leave out | [ui_play.js:43](../src/ui/ui_play.js#L43) |
| `UI.savePrefs()` | store the Play settings (view, field of view, HUD, air, picture size, camera, eye options) in this browser | [ui_play.js:72](../src/ui/ui_play.js#L72) |
| `UI.meterMap` | value | [ui_play.js:97](../src/ui/ui_play.js#L97) |
| `UI.meterLegend` | object | [ui_play.js:97](../src/ui/ui_play.js#L97) |
| `UI.aim.setScene(key)` | change the test scene, move to its start position and set its usual ambient light | [ui_play.js:147](../src/ui/ui_play.js#L147) |
| `UI.aim.setAmbient(key, lux)` | set the ambient light preset and, optionally, its illuminance in lux | [ui_play.js:152](../src/ui/ui_play.js#L152) |
| `UI.aim.ambDirty` | set the ambient light preset and, optionally, its illuminance in lux | [ui_play.js:152](../src/ui/ui_play.js#L152) |
| `UI.aim.setMode(m)` | switch between a light in the hand ("hand") and a light put down in the scene ("fixed") | [ui_play.js:154](../src/ui/ui_play.js#L154) |
| `UI.aim.setOn(on)` | switch the flashlight on or off | [ui_play.js:159](../src/ui/ui_play.js#L159) |
| `UI.aim.setView(v)` | change what the picture shows: the eye, a camera or the light meter | [ui_play.js:161](../src/ui/ui_play.js#L161) |
| `UI.aim.setHaze(k)` | choose the air: clear or one of the haze presets | [ui_play.js:163](../src/ui/ui_play.js#L163) |
| `UI.aim.resetPose()` | go back to the start position of the scene | [ui_play.js:165](../src/ui/ui_play.js#L165) |
| `UI.aim.pos` | go back to the start position of the scene | [ui_play.js:165](../src/ui/ui_play.js#L165) |
| `UI.aim.eyeH` | go back to the start position of the scene | [ui_play.js:165](../src/ui/ui_play.js#L165) |
| `UI.aim.yaw` | go back to the start position of the scene | [ui_play.js:165](../src/ui/ui_play.js#L165) |
| `UI.aim.pitch` | go back to the start position of the scene | [ui_play.js:165](../src/ui/ui_play.js#L165) |
| `UI.aim.placeLight()` | put the light down where it is (switches to the "fixed" mode) | [ui_play.js:167](../src/ui/ui_play.js#L167) |
| `UI.aim.fixed` | put the light down where it is (switches to the "fixed" mode) | [ui_play.js:167](../src/ui/ui_play.js#L167) |
| `UI.aim.aimFixedAtCrosshair()` | point the placed light at the spot under the cross-hair | [ui_play.js:169](../src/ui/ui_play.js#L169) |
| `UI.aim.stepLevel(dir)` | brighter (+1) or dimmer (-1) by one output step | [ui_play.js:176](../src/ui/ui_play.js#L176) |
| `UI.aim.pose()` | everything the Beamshot tab needs to repeat this view | [ui_play.js:203](../src/ui/ui_play.js#L203) |
| `UI.aim.snapshot()` | a copy of the picture as a 2D canvas (the view is drawn again first, because a graphics canvas is only readable straight after drawing) | [ui_play.js:209](../src/ui/ui_play.js#L209) |
| `UI.aim.pxCap()` | the most pixels the picture may have: the measured cap, or more in Sharp mode on a real graphics card | [ui_play.js:285](../src/ui/ui_play.js#L285) |
| `UI.aim.startScale()` | the picture scale to start from: the recommendation of the hardware check or a default, changed by the Picture setting | [ui_play.js:287](../src/ui/ui_play.js#L287) |
| `UI.aim.applyRes()` | apply the Picture setting (Auto, Fast or Sharp) | [ui_play.js:353](../src/ui/ui_play.js#L353) |
| `UI.aim.applyRec(rec)` | use a recommendation from the hardware check | [ui_play.js:358](../src/ui/ui_play.js#L358) |
| `UI.aim.tuneProgress(label, frac)` | show the progress of the speed test on the start screen | [ui_play.js:364](../src/ui/ui_play.js#L364) |
| `UI.aim.benchSize()` | the size the speed test draws at: the real picture if it is on screen, otherwise the last size used | [ui_play.js:366](../src/ui/ui_play.js#L366) |
| `UI.aim.benchPixels()` | number of pixels that the speed test draws | [ui_play.js:372](../src/ui/ui_play.js#L372) |
| `UI.aim.benchPoints(o)` | time the real scene at several render scales. Returns [{scale, ms, fps}] | [ui_play.js:375](../src/ui/ui_play.js#L375) |
| `UI.aim.selfTest()` | tests that need the real view: shaders built, a frame drawn, the eye model fed, a picture that is not empty | [ui_play.js:387](../src/ui/ui_play.js#L387) |
| `UI.aim.setLock(on)` | start or stop mouse look (pointer lock) | [ui_play.js:576](../src/ui/ui_play.js#L576) |
| `UI.aim.toggleFullscreen()` | enter or leave full screen | [ui_play.js:583](../src/ui/ui_play.js#L583) |
| `UI.aim.raf` | 0 | [ui_play.js:770](../src/ui/ui_play.js#L770) |

### ui_lights.js

BeamShot interface, part 4: the Lights tab.

| Name | What it is | Source |
|---|---|---|
| `UI.LENS_PRESETS` | same as LENS_PRESETS | [ui_lights.js:17](../src/ui/ui_lights.js#L17) |
| `UI.flash.rebuildEditors()` | rebuild the editors of the Lights tab for the active light | [ui_lights.js:192](../src/ui/ui_lights.js#L192) |
| `UI.flash.visible()` | true when the Advanced editors of the Lights tab are on screen | [ui_lights.js:360](../src/ui/ui_lights.js#L360) |

### ui_spectra.js

BeamShot interface, part 3: the Spectra tab.

| Name | What it is | Source |
|---|---|---|
| `UI.spectra` | object | [ui_spectra.js:9](../src/ui/ui_spectra.js#L9) |
| `UI.slotOverrides(sceneKey)` | overrides of scene materials, stored under "scene:slot" so a floor in one scene does not change another scene | [ui_spectra.js:12](../src/ui/ui_spectra.js#L12) |

### ui_render.js

BeamShot interface, part 5: the Beamshot tab.

| Name | What it is | Source |
|---|---|---|
| `UI.render.setFromAim(pose, auto)` | take over the view you were playing in (scene, camera, light, ambient light); with auto, the trace starts at once | [ui_render.js:51](../src/ui/ui_render.js#L51) |

### ui_hw.js

BeamShot interface, part 6: the Hardware tab.

| Name | What it is | Source |
|---|---|---|
| `UI.hw.getCaps(fresh)` | what the browser reports about this device (kept, unless fresh is true) | [ui_hw.js:16](../src/ui/ui_hw.js#L16) |
| `UI.hw.sigNow()` | short name of this device (screen, graphics, processor), so that a saved result is used only on the same device | [ui_hw.js:18](../src/ui/ui_hw.js#L18) |
| `UI.hw.rec(pr)` | what the Play view should start with: the measured choice for this device, or sensible defaults until it has been measured | [ui_hw.js:25](../src/ui/ui_hw.js#L25) |
| `UI.hw.needsTune()` | true when no saved check result matches this device | [ui_hw.js:31](../src/ui/ui_hw.js#L31) |
| `UI.hw.run(o)` | o.quick: only the graphics tests and the speed test (what the Play view does by itself). o.onStep(label, fraction) reports progress. | [ui_hw.js:43](../src/ui/ui_hw.js#L43) |
| `UI.hw.autoTune()` | run the quick check (graphics tests and speed test) and apply what it recommends | [ui_hw.js:77](../src/ui/ui_hw.js#L77) |
| `UI.hw.scheduleCpu()` | measure the processor once, when the background beam tracing is idle | [ui_hw.js:79](../src/ui/ui_hw.js#L79) |

### ui_help.js

BeamShot interface, part 7a: the Help tab.

| Name | What it is | Source |
|---|---|---|
| `UI.help` | object | [ui_help.js:154](../src/ui/ui_help.js#L154) |

## Graphics and hardware probe: `BSGL` and `BSHW`

The WebGL2 renderer (`BSGL`) and the hardware probe (`BSHW`) are in `src/gl`. `BSGL.View` is the game view; its methods are described in [INTERFACE.md](INTERFACE.md).

### gl_shaders.js

BeamShot real-time view, part 1: shader sources (WebGL2, GLSL ES 3.00).

| Name | What it is | Source |
|---|---|---|
| `BSGL.VS_INST` | value | [gl_shaders.js:10](../src/gl/gl_shaders.js#L10) |
| `BSGL.VS_QUAD` | value | [gl_shaders.js:20](../src/gl/gl_shaders.js#L20) |
| `BSGL.FS_SHADOW` | value | [gl_shaders.js:25](../src/gl/gl_shaders.js#L25) |
| `BSGL.FS_SCENE` | value | [gl_shaders.js:29](../src/gl/gl_shaders.js#L29) |
| `BSGL.VS_LAMP` | the flashlight itself when it stands in the scene: a dark body and a lens that shines with I(theta) / (area * cos) | [gl_shaders.js:109](../src/gl/gl_shaders.js#L109) |
| `BSGL.FS_LAMP` | value | [gl_shaders.js:113](../src/gl/gl_shaders.js#L113) |
| `BSGL.VS_FS` | value | [gl_shaders.js:132](../src/gl/gl_shaders.js#L132) |
| `BSGL.FS_HAZE` | haze: march the view ray through the part of the beam cone it crosses, add single scattering | [gl_shaders.js:137](../src/gl/gl_shaders.js#L137) |
| `BSGL.FS_DOWN` | value | [gl_shaders.js:211](../src/gl/gl_shaders.js#L211) |
| `BSGL.FS_UP` | acc_k = wOct * binomial(level k) + bilinear(acc_{k+1}); uCoarse = 0 for the coarsest level | [gl_shaders.js:221](../src/gl/gl_shaders.js#L221) |
| `BSGL.FS_STATS` | statistics grid: 34 columns x 18 rows twice (left: mean ln Y, mean ln S, mean Y, mean S; right: mean X Y, mean Y Y, mean Z Y); column 32 holds the centre patch | [gl_shaders.js:237](../src/gl/gl_shaders.js#L237) |
| `BSGL.FS_FINAL` | value | [gl_shaders.js:257](../src/gl/gl_shaders.js#L257) |

### gl_view.js

BeamShot real-time view, part 2: the WebGL2 renderer.

| Name | What it is | Source |
|---|---|---|
| `BSGL.probe()` | quick test for WebGL2 and floating point render targets: {ok, reason, f32, f16, maxTex, renderer, software} | [gl_view.js:14](../src/gl/gl_view.js#L14) |
| `BSGL.View(canvas, opts)` | the WebGL2 renderer of the Play view; options include maxPixels and shadowSize (see INTERFACE.md) | [gl_view.js:112](../src/gl/gl_view.js#L112) |

### hw_probe.js

BeamShot hardware check, part 1: what this device can do, and tests that try each thing out.

| Name | What it is | Source |
|---|---|---|
| `BSHW.sleep` | value | [hw_probe.js:13](../src/gl/hw_probe.js#L13) |
| `BSHW.now` | same as now | [hw_probe.js:13](../src/gl/hw_probe.js#L13) |
| `BSHW.glCaps()` | what the WebGL2 context offers: extensions, limits and the renderer name | [hw_probe.js:22](../src/gl/hw_probe.js#L22) |
| `BSHW.pads()` | the connected game controllers | [hw_probe.js:48](../src/gl/hw_probe.js#L48) |
| `BSHW.caps()` | everything the browser reports: graphics, processor, display, input, storage and browser | [hw_probe.js:54](../src/gl/hw_probe.js#L54) |
| `BSHW.signature(caps)` | a short name for "this device", so a saved result is used again only on the same machine and screen | [hw_probe.js:69](../src/gl/hw_probe.js#L69) |
| `BSHW.measureRefresh(ms)` | measure the display refresh rate over about ms milliseconds | [hw_probe.js:83](../src/gl/hw_probe.js#L83) |
| `BSHW.tryGL(o)` | o.onTest(test, count) is called as each result arrives. Returns the list of {id, label, ok (true, false or 'warn'), detail, ms}. | [hw_probe.js:112](../src/gl/hw_probe.js#L112) |
| `BSHW.benchScales(o)` | o.render(scale, i) draws one frame at that render scale; o.finish() waits until the graphics card has finished everything. Returns [{scale, ms, fps}] in the order tested; stops early when a size is already far too slow. | [hw_probe.js:174](../src/gl/hw_probe.js#L174) |
| `BSHW.recommend(R)` | choose how sharp the picture can be while the frame time stays near target: ms = fixed + per-pixel cost * scale^2 | [hw_probe.js:193](../src/gl/hw_probe.js#L193) |
| `BSHW.benchCPU(o)` | o.spawn() resolves a worker handle {postMessage, onmessage, terminate, local}; o.cfg is a flashlight configuration; o.workers how many to run together | [hw_probe.js:220](../src/gl/hw_probe.js#L220) |
| `BSHW.testPointerLock()` | try pointer lock (needs a click) and report whether it worked | [hw_probe.js:245](../src/gl/hw_probe.js#L245) |
| `BSHW.testFullscreen()` | try full screen (needs a click) and report whether it worked | [hw_probe.js:257](../src/gl/hw_probe.js#L257) |
| `BSHW.report(R)` | plain text report of a check result, to copy | [hw_probe.js:267](../src/gl/hw_probe.js#L267) |

