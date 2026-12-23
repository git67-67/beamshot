# How the physics works

This document explains the model inside BeamShot: what is simulated, with which formulas and numbers, what is left out, and how each part is checked. It is written for people who will change the code. The user manual ([MANUAL.md](MANUAL.md)) explains the same things for people who only use the program.

Every statement here was checked against the source code. File names and function names are given so that you can read the code next to the text. All functions are listed in [API.md](API.md).

**How each stage is described.** For every stage you find four things: *what is modelled*, *how*, *what is left out* and *how it is tested*. When you change a stage, change its text here too. The list of things that are missing or approximate is collected in section 16, and the ideas for better models are in [ROADMAP.md](ROADMAP.md).

## 1. The chain in one picture

```mermaid
flowchart LR
  A["LED<br/>spectrum, die shape, dome"] --> B["Cavity<br/>gasket, reflector"]
  B --> C["Lens<br/>refraction, loss, diffusion"]
  C --> D["Far field<br/>intensity and colour over angle"]
  D --> E["Beam model<br/>lux and colour at any distance"]
  E --> F["Play view<br/>WebGL2, real time"]
  C --> G["Light tracing in a scene<br/>photons, haze, camera connection"]
  G --> H["Spectral image<br/>41 bands"]
  F --> I["Eye model<br/>adaptation, glare, night vision"]
  H --> I
  H --> J["Camera model<br/>exposure, white balance, noise"]
  I --> K["Picture"]
  J --> K
```

| Stage | What happens | Code |
|---|---|---|
| LED | Current, voltage, light output, spectrum, shape of the emitting area, dome | `src/engine/optics.js` |
| Cavity | Photons bounce between gasket, reflector wall and bore until they leave through the front | `src/engine/optics.js` (`BS.buildFlashlight`) |
| Lens | Refraction, reflection loss, absorption, optional diffusion | `src/engine/optics.js` |
| Far field | Where the light that leaves the front goes, and what colour it has in each direction | `src/engine/render.js` (`BS.makeFarField`) |
| Beam model | The far field turned into tables for lux and colour at any distance, near field included | `src/engine/lightmodel.js` |
| Play view | The beam model drawn 60 times a second with shadows, haze, the eye and cameras | `src/gl/*.js`, `src/ui/ui_play.js` |
| Light tracing | Photons follow the light into a scene and every scattering event is connected to the camera | `src/engine/render.js` (`BS.runBatch`) |
| Eye and camera | Turn physical light into a picture the way an eye or a camera would | `src/engine/post.js` |

Two routes lead from the flashlight to a picture. The **Play view** is fast and approximate: it uses the far field and the beam model. The **Beamshot** is slow and as exact as the model allows: it traces photons through the scene. Both end in the same eye and camera model, which is why a picture from the Play view and a picture from the Beamshot look alike.

## 2. Conventions and units

| Thing | Convention |
|---|---|
| Wavelength grid | 380 to 780 nm in steps of 5 nm: 81 values (`BS.WL0` = 380, `BS.WLS` = 5, `BS.NW` = 81). Every spectrum in the program is a `Float64Array(81)`. |
| Image bands | The Beamshot stores 41 bands of 10 nm, centred at 380, 390, … 780 nm (`BS.NB`, `BS.BW`, `BS.B0`, `BS.bandCenter(b)`). A band takes the value of every second grid point (`BS.bandSample`). |
| Far-field bands | 8 bands of 50 nm (`BS.FF_BANDS`) on a grid of 160 × 160 direction cells (`BS.FF_G`), plus a full 5 nm spectrum for the numbers. |
| Flashlight geometry | Millimetres. The z axis points out of the head. |
| Scene geometry | Metres. The y axis points up. The camera has `{pos, yaw, pitch, roll, vfov}` (`BS.makeCamera`); the light has a position, a forward and an up vector (`BS.lightFrame`: local x is right, y is up, z is forward). |
| Angles | Radians inside the engine (`BS.deg` converts degrees to radians). Degrees in the interface and in the tables. |
| Photons | Every photon carries the same power and one wavelength. Light is counted, not weighted. |
| Per unit emitted flux | The far field and the image are stored per unit of emitted flux and scaled at the end (lumens for the beam, radiant watts for the image). This is why the LED current can change without tracing again. |
| Luminous efficacy | `BS.KM` = 683.002 lm/W at 555 nm. The scotopic value `BS.KMP` = 1700.06 lm/W at 507 nm. |
| Random numbers | `BS.makeRng(seed)`: the sfc32 generator, seeded through splitmix32 with 12 warm-up draws. The same seed gives the same numbers, so tests are repeatable. |
| Data | `BS.D` holds `hw` (the library of LEDs, reflectors and gaskets), `spd` (colour matching functions, illuminants, camera sensitivities, ColorChecker, CRI samples, LED spectra) and `charts` (reflectance sets such as skin, leaves, paint chips, Munsell, clothes, food). They sit in `build/data.js`, made by `build/build_data.py` from the two source repositories and committed, so a normal build never needs those repositories. `BS.setData` installs them. |

## 3. Colour science

**Modelled.** Everything that is shown as a colour or as a colour number: chromaticity, colour temperature, Duv, colour rendering, the scotopic/photopic ratio, and the conversion to screen colours.

| Quantity | How | Function |
|---|---|---|
| Tristimulus values | Integral of the spectrum times the CIE 1931 2° colour matching functions, per nm, without the K factor. | `BS.xyzOf` |
| Chromaticity | x, y, and the CIE 1960 u, v. | `BS.xyOf`, `BS.uvOfXYZ` |
| Luminous efficacy of radiation (LER) | `KM` times the photopic share of the spectrum, in lm per optical watt. | `BS.luminousEfficacyOfRadiation` |
| Scotopic/photopic ratio (S/P) | `KMP · Σ S·V′ / (KM · Σ S·ȳ)` with the CIE 1951 scotopic curve V′ on the same grid. | `BS.scotopicRatio` |
| Colour temperature and Duv | The Planckian locus is tabulated in (u, v): 420 points from 900 K to 30 000 K, spaced evenly in log T. The nearest table point is found and a ternary search of 28 steps refines T between the neighbours. Duv is the signed distance to the locus, positive above it. | `BS.buildLocus`, `BS.cctDuv`, `BS.cctDuvXYZ` |
| Colour rendering index Ra | CIE 13.3-1995 with the first eight test colours. The reference light is a black body below 5000 K and CIE daylight from 5000 K up. Valid only for 1500 K to 20 000 K and \|Duv\| of at most 0.054; outside that Ra is `NaN`. | `BS.cri` |
| Black body, daylight | Planck's law; the CIE daylight spectrum from S0, S1, S2 with the usual x, y from CCT (two ranges, up to 7000 K and above). | `BS.blackbody`, `BS.daylightSpd` |
| Screen colours | XYZ to linear sRGB (D65), then the sRGB transfer curve. | `BS.xyz2rgb`, `BS.srgbEncode` |

**Left out.** CRI R9 to R14 (only Ra is computed), the known problems of CRI with narrow-band lights, the CIE 2015 colour matching functions, CAM16, and newer metrics (Rf, Rg, CQS). The 10° observer is not used.

**Tested.** `tests/test_core.js`: white points and colour temperatures of D65, illuminant A and F2; Planck 4000 K; CRI of A and D65 equals 100; CRI of F2, F7 and F11 close to the published values (about 64, 90 and 83); the luminous efficacy of a 555 nm line is about 683 lm/W; the scotopic curve peaks at 505 to 510 nm.

## 4. The LED

**Modelled.** Electrical behaviour, the spectrum, the size and shape of the emitting area, the dome, and the way light leaves the die.

### 4.1 Electrical model

An LED has two electrical modes, chosen by `output_mode`. In the detailed mode (anything but `simple`) the part has the numbers `vf_turn_on_v`, `vf_scale`, `base_efficacy_lm_w` and `droop_factor`:

- Forward voltage: `Vf = vf_turn_on_v + vf_scale · ln(I + 1)` (`BS.ledVf`). In the `simple` mode: `Vf = forward_voltage_v`.
- Light output: `Φ = I · Vf · base_efficacy_lm_w · exp(−droop_factor · I)` (`BS.ledLumens`). In the `simple` mode: `Φ = max_lumens · I / max_current_amps`.
- Radiant flux in watts is `Φ / LER`, where the LER belongs to the LED spectrum (`fl.ler`). The Beamshot needs watts, the Play view needs lumens.
- The beam **shape does not depend on current**, so changing the current only scales the numbers. The droop of the efficacy is the only current effect that is modelled. The colour shift of a hot LED is not.

### 4.2 Spectrum

The part library holds names and electrical data but no spectra. `BS.ledSpectrumFor(name)` chooses a spectrum and says where it came from. The label (`kind`) is shown as a badge so that people know how far to trust the colour numbers.

| Kind | Meaning | Rule in the code |
|---|---|---|
| `measured` | A real measurement of a Nichia 519A from the colorchecker data set | Name contains `519A` and the colour temperature in the name is within 700 K of the measurement |
| `blend` | Mixed from two measured high-CRI LEDs (3000 K and 5000 K) to reach the wanted colour temperature | Name matches a high-CRI family and the colour temperature is 2400 K to 7000 K (`BS.highCriSpectrum`) |
| `typical` | A typical high-power white LED spectrum (CIE LED-B series, Ra about 80) for the colour temperature in the name | `BS.typicalLedSpectrum` |
| `modelled` | A generated phosphor-converted amber with 2 % blue leakage | Colour temperature below 2400 K (`BS.amberSpectrum`) |
| `assumed` | The name has no colour temperature, so 5700 K was assumed | fallback |
| `custom` | Loaded or edited by the user | Spectra tab |

Of the 29 LEDs in the library: 1 is `measured`, 3 are `blend`, 23 are `typical`, 1 is `modelled` and 1 is `assumed`. If an LED has no spectrum at all, the engine uses the illuminant `LED-B4`. A test (`tests/test_leds.js`) makes sure that no LED is left without a labelled spectrum.

### 4.3 The emitting area and the emission

`BS.buildFlashlight` makes a sampler for the die (`makeDieSampler` in `optics.js`):

- **Shape (`shape`):** `square` (a rectangle `die_length_mm` × `die_width_mm`), `round` (diameter `die_length_mm`) or `polygon` (an outline in `die_outline`). Points are drawn uniformly over the area.
- **Arrays:** with `die_layout` = `array`, the die is split into `die_rows` × `die_columns` dies separated by `die_gap_mm`. A point that falls in a gap is kept with probability `die_gap_output` (default 0.5), which models the phosphor layer that covers the gaps.
- **Offset:** `offset_x_mm` and `offset_y_mm` move the die away from the axis.
- **Height:** the emitting plane lies `height_mm` (default 0.8) above the reflector floor, minus the thickness of the gasket when there is one (the LED sits in the gasket). A warning is recorded when the LED is lower than the gasket is thick.
- **Dome:** a hemisphere of silicone with the diameter `dome_size_mm` and refractive index `refractive_index` (default 1.41), centred on the emitter. A photon crosses the dome surface and is refracted. The Fresnel reflection at the dome surface is counted as lost light. A warning appears when die corners lie outside the dome (their photons are discarded).
- **Angular emission:** Lambertian by default. With `emission_exponent` m (default 1) the intensity is proportional to `cos^m θ`. With no colour effect the direction is drawn as `cos θ = u^(1/(m+1))`.
- **Phosphor path model:** with `color_tau` greater than 0 the spectrum is split at `color_split_nm` (default 490) by a logistic step 7 nm wide into a blue part B (the pump) and a yellow part Y (the phosphor). Light that leaves at an angle has crossed more phosphor, so the blue part is weighted by `g(μ) = exp(−τ · (1/μ − 1))`, with μ = cos θ limited to 0.04. Direction and colour are drawn together from a table with the density `μ^m · (g·B + Y)`. The result is the familiar yellow ring: colour temperature falls with the angle. The library does not give `color_tau`, so every library LED starts with 0 and the user can set it.

**Left out.** Variation of the phosphor over the die, light that returns to the die and is re-emitted, spectra that change with current or temperature, binning and tolerances.

**Tested.** `tests/test_optics.js`: a centred source in the dome transmits `1 − R`; the colour temperature falls with the angle when `color_tau` is set. `tests/test_leds.js`: every LED has a labelled spectrum.

## 5. The cavity and the reflector

`BS.buildFlashlight(cfg)` returns `{trace, propagate, geo, warnings, ler, spd}`. One call of `trace(rng, out)` follows one photon from the die to the front of the light. It returns `false` when the photon was lost, and otherwise fills `out` with the exit position (mm), direction and wavelength.

### 5.1 Geometry

The numbers come from the reflector (`cfg.reflector`): `diameter_mm` (30), `wall_thickness_mm` (1), `height_mm` (20), `focus_offset_mm` (0), `thickness_height_mm` (0.5), `opening_diameter_mm`; the defaults in brackets apply when a value is missing. The construction is the same as in flashlight-sim.

- The wall is a paraboloid `x² + y² = 4 f z` with the vertex at z = 0. The rim radius is `Rmax = (diameter − 2 · wall) / 2`. With `eh = height − focus_offset` the focal length is `f = (−eh + sqrt(eh² + Rmax²)) / 2`, so the paraboloid reaches radius `Rmax` exactly at the rim.
- The floor is the plane `zBottom = f − focus_offset`, so the focal point lies `focus_offset_mm` above the floor. The rim is at `zTop = zBottom + height`. The emitting plane lies at `zBottom + (LED height − gasket thickness)`.
- The **bore** is the hole at the bottom where the LED sits. Its radius `rHole` is `opening_diameter_mm / 2`, or half the diagonal of the LED package (`footprint_x_mm`, `footprint_y_mm`) when the library gives no opening. If the opening is smaller than the package, the catalogue value is used and a warning is recorded.
- The paraboloid meets the bore wall at the height `zHoleTop = max(rHole² / (4 f), zBottom + thickness_height_mm)`. When the paraboloid starts at a larger radius than the bore, a flat **ledge** (a ring) closes the gap. A warning is recorded when the bore reaches the rim.
- A **gasket** (`cfg.gasket`) is optional: `thickness_mm`, `total_height_mm` (the part above the floor is `total − thickness`), `inner_diameter_mm` and `wall_shape` (`round` is a circular hole of that diameter, `square` is a square hole whose side is that value; with no inner diameter the hole is a rectangle that matches the LED package), `outer_diameter_mm` (limited to the bore), `reflectivity` and `specularity`. A gasket that does not fit in the bore is ignored with a warning.

What a photon does when it hits each surface:

| Surface | Where | What happens |
|---|---|---|
| Front plane | `z = zTop`, the rim | The photon leaves the cavity: it goes to the lens, or out of the light when there is no lens |
| Reflector wall | paraboloid between `zHoleTop` and `zTop` | Reflection with the coating reflectance, with the surface finish (5.3) |
| Ledge | flat ring at `zHoleTop` | Reflection with the same reflectance as the wall |
| Bore wall | cylinder of radius `rHole` from the floor to `zHoleTop` | Reflection with `reflectivity_cylinder` (default 0.8) |
| Floor | plane `z = zBottom` | The photon is absorbed |
| Gasket wall and top | ring or rectangle around the LED | Absorbed with probability `1 − reflectivity`; otherwise reflected like a mirror with probability `specularity`, and cosine-diffuse the rest |

### 5.2 Reflection

Every reflection is a random choice: the photon survives with a probability equal to the reflectance and keeps its power. This is analog Monte Carlo; there are no weights. The loop stops after at most 60 bounces. A photon that would reflect into the surface is lost.

**Reflectance of the wall** (`BS.makeReflectance(coating, target)`):

| Coating | How the curve is found |
|---|---|
| `metal` (aluminium, silver, gold, copper, chromium) | Complex refractive index n, k from Lorentz-Drude fits of Rakić et al., *Applied Optics* 37, 5271 (1998) (`BS.metalNK`). The unpolarised Fresnel formula gives the reflectance, tabulated once for 81 wavelengths and 65 angles. |
| `neutral` | A constant. |
| `spectrum` | A measured curve given by the user. |

When `scaleToLibrary` is on (the default), a metal curve is scaled so that its photopic-weighted reflectance at normal incidence equals the **catalogue reflectivity** of the reflector (`reflectivity_smooth`, default 0.85, or `reflectivity_op`, default 0.8, for orange peel). The wavelength shape and the angle dependence stay those of the metal.

### 5.3 Surface finish

| Finish | Model |
|---|---|
| `smooth` | Mirror reflection with a small random tilt of the normal. The tilt is Gaussian with the slope `σ = √2 · surface_roughness_nm · 10⁻⁹ / (surface_correlation_um · 10⁻⁶)`. With roughness 0 (the default) the wall is a perfect mirror. |
| `orange_peel` | A hexagonal lattice of spherical dimples laid out on the unfolded paraboloid. Pitch `op_dimple_pitch_mm` (default 1 mm), depth `op_dimple_depth_um` (default 20 µm, limited to 45 % of the pitch). The dimple radius of curvature is `Rc = ((pitch/2)² + depth²) / (2 · depth)`. The normal is tilted toward the nearest dimple centre by `offset / Rc`. |

Many library reflectors list a dimple depth of 140 µm. That is much rougher than real reflectors, so the library import replaces exactly that value by 20 µm and keeps any other value (`BS.cfgFromLibrary`).

**Left out.** Thin-film layers on the metal (protected aluminium), dust and ageing, scattering inside the coating, polarisation.

**Tested.** `tests/test_optics.js`: aluminium reflectance near 0.91 at 550 nm; silver 0.95 to 0.99; gold low at 450 nm and high at 650 nm; copper higher at 650 nm than at 450 nm; with R = 1 and no lens every photon exits; a point source at the focus gives a collimated beam whose fraction follows `cos²(θm)`; orange peel puts fewer photons in the 0.3° core and keeps the energy when R = 1.

## 6. The lens

`lens.kind` = `none` means no lens. Any other kind is a lens that covers the whole aperture (radius `Rmax`). A flat front surface is used when `front_radius_mm` is 0. Otherwise the front surface is a conic with that radius and the constant `conic`, with the sag `(R − sqrt(R² − (1+κ)r²)) / (1+κ)`; a warning is recorded when it is too strongly curved for the thickness.

- **Refraction and reflection:** Snell's law at both surfaces; the Fresnel reflection of a dielectric (`BS.fres`).
- **Dispersion:** the refractive index depends on the wavelength through `BS.indexFn(n_d, abbe)` (defaults 1.52 and 60).
- **Anti-reflection coating:** the factor `ar` (default 0.12) multiplies the Fresnel reflection, so 12 % of the uncoated reflection is left. It is a factor, not a thin-film calculation.
- **Absorption:** the bulk absorption is derived from the net transmittance T that the library gives (`net_T`, default 0.98, or an 81-point `spectrum`). The program solves for the internal transmittance `a` of the slab so that `T = (1 − R)² a / (1 − R² a²)`, and the absorption coefficient follows from the thickness (`thickness_mm`, default 2).
- **Diffusion:** a lens with `finish` other than `clear` (frosted glass, diffusing film) scatters the exit direction with a Gaussian whose width follows `diffusion_fwhm_deg` (default 10°): `σ = FWHM / 2.3548`.
- Reflections between the two lens surfaces are followed for up to 10 round trips.

Thickness, Abbe number and the AR factor are not in the library. They are **assumed** values and are marked as assumed in the interface.

**Left out.** Thin-film coatings, birefringence, polarisation, lens edges and holders, light that leaks around the lens.

**Tested.** `tests/test_optics.js`: an uncoated slab transmits `(1 − R) / (1 + R)`; a coated slab reaches the library transmittance (tested for 0.98 and 0.90); a frosted lens of 10° FWHM gives a one-dimensional sigma of 4.25° (that is FWHM / 2.355).

## 7. The far field and the beam numbers

`BS.makeFarField(fl, seed)` collects the photons that leave the front. `run(n)` traces more photons; `result()` builds the maps and numbers from everything so far. `BS.farField(fl, N, seed)` does both in one call. Everything is per unit emitted flux.

- **Direction map:** 160 × 160 cells in the direction cosines (dx, dy) with 8 bands of 50 nm. The intensity of a cell is `counts · dz / (N · cell²)`, which is the count divided by emitted photons and by the solid angle of the cell. Cells near the horizon (dz < 0.03) stay empty.
- **Polar profile `Ith`:** 720 bins of 0.125° from 0° to 90°. The intensity per steradian is `counts / (N · solid angle of the ring)`.
- **Peak intensity:** the profile smoothed over ±4 bins gives the peak; the mean of the first six bins (the centre) competes with it, and the larger value is kept.
- **Widths:** `fwhm` and `w10` are the full angles at 50 % and 10 % of the smoothed peak, found by linear interpolation. If the profile never falls that low, the width is 180°.
- **Fractions** (all as shares of the emitted flux, not of the flux that left the front): `hotFrac` is the flux inside a cone with the half angle `fwhm / 2`; `coreFrac` is the flux inside a cone with the half angle `fwhm`; `spillFrac` is the flux that left the front outside that core cone; `efficiency` is the share that left the front at all.
- **Spectra:** `spdAll`, `spdHot` (angles up to `fwhm / 2`) and `spdSpill` (angles beyond `fwhm`) come from a thinned list of exit photons: every n-th photon is kept; when the list holds 300 000, every second one is dropped and n doubles. `spdCell` is a histogram of 80 cells of 5 nm used later to weight the colours inside each 50 nm band.
- **Exit statistics:** `meanExitRadius` and `meanExitZ`, the average radius and height at which photons leave the front. The beam model uses them for the size of the aperture.
- `BS.beamMetrics(ff, lumens)` turns this into lumens out, peak candela, throw (`2 · √cd`, the distance at which the peak gives 0.25 lux, as in ANSI FL1), beam widths, lumens in the hotspot and in the spill, and `lm10`, `lm30` (lumens inside cones of half angle 10° and 30°).

The interface traces in stages of 30 000, 250 000 and 1 500 000 photons (`UI.requestFarField`; the first stage is also sent early) and rebuilds the beam model after each stage, so a light is usable after about a second and improves while you play.

**Tested.** `tests/test_worker.js`: the far field arrives in two stages, the metrics are sane, an older request is dropped. `tests/test_optics.js`: the library sweep traces every library light and gets finite numbers.

## 8. Light in a scene (the Beamshot)

### 8.1 Method

The method is **light tracing with a connection to the camera** (`BS.runBatch` in `render.js`). Photons start at the flashlight, travel through the scene and scatter. At every scattering event, on a surface or in haze, the program connects that point to the pinhole camera and adds the light that would reach the camera along that path.

*Why this way?* A flashlight is a tiny, very bright and very directional source. A path tracer that starts at the camera rarely finds it by chance and needs a sampling rule for its complicated emission pattern. Starting at the source uses the traced emission as it is, and the connection to the camera gives smooth direct light quickly. The price is that every pixel needs photons to reach it, that depth of field is not possible, and that the picture is a pinhole picture.

A render job is a plain object (`BS.makeRenderContext(job)`): `flashlight` (the configuration), `scene` (`key` and optional material `slots`), `camera`, `light` (`O`, `fwd`, `up`), `haze` (`sigma`, `exp`, `g`, `albedo`), `maxDepth` (default 4) and `seed`.

Steps for one photon:

1. `fl.trace` lets the photon leave the front of the flashlight (millimetres, in the local frame). It is moved into the scene with the light frame (`BS.lightFrame`).
2. The loop runs for at most `maxDepth` steps. **Each step is one scattering event, either in the air or on a surface.**
3. If the air has haze, a free-flight distance `−ln(1 − u) / σ` is drawn. If it is shorter than the distance to the next surface, the photon scatters in the air: the point is connected to the camera, a new direction is drawn from the Henyey-Greenstein function, and the photon is absorbed with probability `1 − albedo`.
4. Otherwise the photon hits a surface. The hit point is connected to the camera. The last step of a path is connected but not continued. For the next step: a glossy material takes a specular GGX bounce with probability `min(0.9, gloss + 0.04)`; in every other case the photon survives with probability equal to the reflectance at its wavelength and leaves in a cosine-weighted direction.

### 8.2 The connection to the camera

For a point *p* seen from a pinhole camera at *c* (all in metres):

- The point must be in front of the camera (depth above 1 mm) and inside the image, with a margin of one pixel. For a surface the angle to the camera must be below 90° (`cos θ > 10⁻⁵`).
- The shadow ray from *p* to the camera must not be blocked (`scene.occluded`).
- **Surface value:** `f = ρ(λ)/π`, times `cos θ` toward the camera. A glossy material adds a specular lobe: `f = (ρ/π)(1 − F) + F · D · G / (4 cos θi cos θo)`. D is the GGX distribution with `α = rough²`, G is the Schlick form of the Smith term with `k = α/2`, and F is the Schlick Fresnel `F = gloss + (1 − gloss)(1 − v·h)⁵`.
- **Haze value:** the Henyey-Greenstein function `(1 − g²) / (4π (1 + g² − 2 g μ)^1.5)`, where μ is the cosine of the angle between the direction of travel of the photon and the direction to the camera. The scattering coefficient is `σ(λ) = σ · (550/λ)^exp`.
- **Attenuation:** `exp(−σ(λ) · d)` along the path to the camera.
- **Geometry:** the contribution is `f / (d² · Ω)`, where d is the distance and Ω is the solid angle of one pixel seen from the point, `pw · ph / (1 + tx² + ty²)^1.5`.
- **Splat:** the value is spread over the four nearest pixels with bilinear weights and over the two nearest of the 41 bands with linear weights.

The haze presets in the Play tab are:

| Preset | σ (1/m) | g | exp | albedo |
|---|---|---|---|---|
| Light haze, about 10 km visibility | 3.9 × 10⁻⁴ | 0.7 | 1.3 | 0.95 |
| Mist, about 2 km visibility | 2 × 10⁻³ | 0.8 | 0.4 | 0.99 |
| Fog, about 200 m visibility | 2 × 10⁻² | 0.85 | 0 | 0.999 |
| Dense fog, about 50 m visibility | 8 × 10⁻² | 0.85 | 0 | 0.999 |

An exponent of 4 would be pure molecular scattering (clear air). Droplets are larger than the wavelength, so fog scatters all colours alike (exponent 0).

### 8.3 The scenes

`BS.makeScene(key, slotOverrides)` builds one of five scenes (`BS.SCENE_NAMES`): `wall` (Test wall, a white wall 12 m away with a ColorChecker, grey card and Munsell board), `field` (Throw field, grass, fence posts, trees and a target board at 110 m), `room` (Room corner, a furnished room), `forest` (Forest path) and `close` (Close-up, a wall 1.2 m away). Scene geometry is a set of planes, spheres, vertical cylinders, boxes and chart quads. The finite shapes sit in a bounding volume hierarchy; planes are tested directly. Every scene has named material **slots** whose reflectance the user can replace.

The material library (`BS.matLib`) has the groups Neutral (6 greys), ColorChecker (24), Skin (up to 33), Vegetation (8 leaves), Paint chips (up to 120), Munsell (64), Clothes (41) and Food (27).

**Ambient light** is added after tracing, without more photons. The first-hit pass (`BS.primaryPass`) gives, for every pixel, the material, the visibility of the sky `0.5 + 0.5 · n_y` and the depth. `BS.ambientTables` combines the ambient spectrum with the reflectance of each material: the surface radiance is `E · ρ · vis / π`. The presets (`BS.AMBIENTS`) are None, Starlight (0.002 lx, D75), Full moon (0.2 lx, D50), Deep twilight (3 lx, D75), Sodium street lamp glow (2 lx, HPS spectrum) and Dim room (15 lx, illuminant A). This is a flat approximation: ambient light has no shadows and no inter-reflections.

**Left out.** Depth of field, lens flare, polarisation, fluorescence, subsurface scattering, transmission through leaves or cloth, inter-reflection of ambient light, textured materials, and any light that goes around the glossy-bounce shortcut: the probability of the specular bounce is a simple rule, not the exact Fresnel share, so light that bounces several times between glossy surfaces is approximate.

**Tested.** `tests/test_render.js`: the centre radiance of a wall equals `ρ / (π² D²)` per unit emitted flux (an exact result); the cos⁴ falloff across the image; a Lambertian wall looks equally bright from every angle; the inverse square law; the wall has the chromaticity of the LED; the primary pass finds surfaces and sky; the BVH agrees with brute force on 3000 rays in the forest scene; a haze render is finite and not zero; the metrics are finite.

## 9. The beam model

`BS.makeBeamModel(ff, fl, opt)` in `lightmodel.js` condenses a far field into small tables. The same tables feed the GPU shaders (as a float texture) and the CPU readouts (the lux meter, the polar graph), so the picture and the instruments agree.

1. **Profile.** The polar profile is smoothed with a window that grows with the angle (few photons fall in the narrow rings near the axis): the half width is `max(base, min(30, 0.04 · i))` bins, where `base` is a tenth of the hotspot radius, between 1 and 8 bins. It is resampled to 512 points on a grid that is quadratic in the angle, `θ = 90° · (i/511)²`, so the centre has fine steps. It is divided by its peak.
2. **Colour against angle.** The 8-band direction map is averaged around the axis into 40 rings (the ring index grows with `√θ`). Inside every 50 nm band the beam's own spectrum (`spdCell`) sets the shape, which gives X/Y, Z/Y and scotopic S/Y for each ring (`bandChannels`). Rings without photons copy the nearest ring that has some.
3. **Near field.** A surface only a few head diameters away does not see a point source, it sees the whole aperture, and that softens the hotspot. The table has 28 rows for aperture half angles α from 0.15° to 75°, spaced evenly in log α. Row j holds the profile averaged over a disc of radius α, using 5 rings × 12 points = 60 directions across the disc.
4. **Aperture radius.** `R = meanExitRadius` (the average radius where photons leave), limited to between 1 mm and the reflector radius. For a surface at distance d the table row follows from `α = atan(R / d)`.

The answers are `relIntensity(θ, d)` (intensity relative to the peak), `candela(θ, d, lumens) = relIntensity · peak · lumens`, `lux(θ, d, lumens) = candela / d²` (on a plane that faces the light), `colourAt(θ)` and `spectrumAt(θ)` (the hotspot spectrum up to `fwhm / 2`, the spill spectrum beyond `fwhm`, the whole beam between). `BS.beamTint(model, ρ)` gives the X, Y, Z and scotopic value of a surface relative to white under the beam's own spectrum. `BS.ambientRow(key, lux, ρ)` gives the radiance of a surface under an ambient preset.

**Accuracy.** The near-field table is least accurate close to the light. The test (section 15) compares it with a direct count of photons on a small disc: on the axis it agrees to within 16 % from 0.5 m, but off axis at the steep edge of a narrow hotspot the model can be wrong by a factor of two at 1 m. The Play tab shows the message "Very close to the light: the near field is only approximate here." when the aim point is closer than 0.8 m.

## 10. The Play view on the GPU

`src/gl/gl_view.js` (`BSGL.View`) and `src/gl/gl_shaders.js` draw one frame like this:

1. **Shadow map** of the flashlight (2048 × 2048 by default). Only redrawn when the light or the scene changed. Back faces are drawn so that lit faces never shadow themselves.
2. **Scene pass** into a floating-point target that holds X, Y, Z in cd/m² and the scotopic luminance. For each pixel the illuminance is `E = rel · peakCd / d² · shadow`, where `rel` comes from the beam-model table for the angle and distance. The radiance is `ambient · (0.5 + 0.5 n_y) + (1 − F) · E · cos θi / π · albedo + E · specular`, with the same GGX gloss as the Beamshot and the tint of the surface under the beam's own spectrum. There is no light bounce: only direct light and the flat ambient term.
3. **The flashlight in the scene.** The lens of a light that stands in the scene shines with a luminance `I(θ) / (π R² cos θ)`, where R is the aperture radius; its body is dark.
4. **Haze** (only when haze is on): the view ray is cut where it crosses the cone of the beam and the cone of the hotspot, and every piece inside is sampled 20 times with **equiangular sampling** (samples are placed where the distance to the light is small, because the light falls off as 1/d²). Single scattering with the Henyey-Greenstein function and `exp(−σ (d + s))` attenuation.
5. **Field statistics** for the eye: a grid of 34 × 18 cells holds mean ln Y, mean ln S, mean Y, mean S and the mean chromaticity. It is read back one frame later, so the GPU never waits for it.
6. **Glare pyramid**, the same maths as `BS.veilField` (section 12).
7. **Final pass:** the eye (mode 0), a camera (mode 1) or the light meter (mode 2). The eye and camera code is a port of `BS.eyeMap` and `BS.cameraMap` into GLSL. Differences: the noise comes from a hash instead of the JavaScript random generator, and a small dither is added before the 8-bit output.

Values are stored multiplied by `HDR_K`: 1 for 32-bit float targets, smaller when only 16-bit floats are available.

The eye state itself (`BS.makeEye`) lives on the CPU. Each frame, the statistics (`Lp`, `Ls`, white) from the previous frame go into `eye.update(dt, speed, Lp, Ls, white)` in `ui_play.js`, and the result is sent to the shader as uniforms.

## 11. The eye

`BS.makeEye(opt)` and `BS.eyeMap(channels, W, H, eye, opt)` in `post.js`. The model has two receptor systems, cones and rods. For each system there are two states.

- **Neural adaptation level** (`Lc` for cones, `Lr` for rods) follows the field luminance in the log domain with different speeds up and down.
- **Bleached fraction** (`Bc`, `Br`) of the visual pigment follows `dB/dt = ((1 − B) · I/I0 − B) / τ`, where I is the retinal illuminance in trolands: the luminance times the pupil area. The solution is a step toward `Bss = r / (1 + r)` (with `r = I / I0`) with the time constant `τ / (1 + r)`. The `speed` setting multiplies the time that passes for this slow process only, so a user can wait for dark adaptation 20 times faster.

The threshold is raised by bleaching like an equivalent background: `K · (1 − exp(−4.5 B)) / (1 − exp(−4.5))` log units.

From the state, the semi-saturation constants follow: `σC = sigC0 · 10^(elevation) + kC · Lc` for cones and the same with `sigR0`, `kR`, `Lr` for rods. The response of a pixel with photopic luminance Y or scotopic luminance S is a Naka-Rushton curve, `R = Yⁿ / (Yⁿ + σⁿ)`, followed by a visibility floor: `R` below `floor` is shown as black and the rest is stretched to 0 to 1.

How a pixel becomes a colour:

1. **Veil.** Veiling glare is added to Y and S (section 12). X and Z get the veil in the colour of the eye's adapted white.
2. **Cone signal.** Chromatic adaptation (CAT02, below) shifts the colour toward D65. The adapted chromaticity is converted to linear sRGB, and colours outside the sRGB gamut are pulled toward grey. The result is multiplied by the cone response `Rc`, so the colour keeps its chromaticity and gets its brightness from the response curve.
3. **Rod signal.** The rod response `Rr` gets noise (below). The rods add a grey with a blue tint (0.80, 0.92, 1.0), with the weight `Rr · (1 − Rc) · 0.85 · mesopicWeight`. The weight is 1 when the cone adaptation level is under 0.01 cd/m² and falls to 0 at 3 cd/m².
4. **Output.** Linear sRGB goes through the sRGB curve into 8 bits (`BS.srgb8`).

**Chromatic adaptation.** The eye's white point `eye.white` follows the mean chromaticity of the field with a time constant of `tauChroma` (6 s). The picture is adapted from that white to D65 by a von Kries transform in CAT02 space with the degree of adaptation `chromaAdapt` (0.7): `BS.catMatrix(whiteSrc, whiteDst, D)`.

**Noise.** The number `Ts = S · pupil area · (pixel size / 0.15°)²` is proportional to the photons that fall on one picture element. The rod response is multiplied by `1 + 0.8 · rel · (u1 + u2 + u3 − 1.5) · 1.15`, where u1 to u3 are uniform random numbers and `rel = min(1, 0.45 / √Ts) · noise`. This is a stylised noise: the retina pools many receptors, so the visible noise is weaker than the shot noise of one receptor.

**Field statistics.** `BS.fieldStats` gives the luminance that drives adaptation. It is centre-weighted (a Gaussian) and uses the geometric mean of the log-average and the arithmetic average, as a wide dim surround and a bright patch around the fovea both matter. The GPU computes the same numbers on the 34 × 18 grid.

**The pupil** (`BS.pupilDiameter(L)`) follows Stanley and Davies (1995) for a field of 10⁴ deg²: `D = 7.75 − 5.75 · x / (x + 2)` with `x = (L · 10⁴ / 846)^0.41`. It is 7.6 mm at 0.0001 cd/m² and 2.6 mm at 100 cd/m². The pupil sets the retinal illuminance for bleaching and the photon count for noise. It does not scale the picture, because the response constants are already in cd/m².

**Status** (`eye.status()`) is what the interface shows: the bleached fractions, the log elevation of the thresholds, the adaptation levels, `thresholdRod` and `thresholdCone` (the smallest scotopic or photopic luminance with a response above the floor), the mesopic weight and `darkAdapt`, a number from 1 (fully dark adapted) to 0 (six or more log units less sensitive).

All constants live in `BS.EYE_DEFAULTS`:

| Constant | Value | Meaning |
|---|---|---|
| `tauRegCone` | 110 s | Time constant of cone pigment regeneration in the dark |
| `tauRegRod` | 400 s | The same for rods |
| `I0` | 10^4.3 td | Retinal illuminance that bleaches half of the cone pigment in steady state |
| `I0rod` | 10^4.1 td | The same for rods |
| `Kcone` | 3.5 | Threshold rise in log units when the cones are fully bleached |
| `Krod` | 5.0 | The same for rods |
| `sigC0` | 0.8 cd/m² | Cone semi-saturation when fully dark adapted |
| `sigR0` | 0.12 scotopic cd/m² | The same for rods |
| `nC`, `nR` | 0.75, 0.6 | Exponents of the cone and rod response curves |
| `kC`, `kR` | 0.8, 0.5 | The semi-saturation rises by this share of the adaptation level |
| `tauUpC`, `tauDnC` | 0.15 s, 1.8 s | Speed of the cone neural adaptation for brighter and for darker fields |
| `tauUpR`, `tauDnR` | 0.4 s, 6 s | The same for rods |
| `tauChroma` | 6 s | Time constant of the adapted white point |
| `chromaAdapt` | 0.7 | Degree of chromatic adaptation (D in CAT02) |
| `glare` | 1 | Multiplier of the veiling glare |
| `noise` | 0.4 | Strength of the rod noise |
| `floor` | 0.02 | Response below this is shown as black |

With these constants a fully dark-adapted eye shows a scotopic luminance of about 1.8 × 10⁻⁴ cd/m² and a photopic luminance of about 4.5 × 10⁻³ cd/m² (`status().thresholdRod`, `thresholdCone`). The built-in "bright" start state (`eye.reset('bright')`: a field of 100 cd/m² with some bleaching) raises the rod threshold by 3.4 log units to about 0.55 scotopic cd/m².

**Left out.** Differences between people and ages, the difference between the fovea and the periphery (the same response is applied to every pixel), afterimages, the pupil reflex over time (the pupil is computed from the luminance at once), colour vision of the rods, and the Purkinje shift beyond the fixed rod tint.

**Tested.** `tests/test_post.js`: the pupil (7.3 mm in the dark, about 2.6 mm at 100 cd/m²); a dark-adapted eye sees a 0.01 cd/m² grey and a bright-adapted eye does not; a dim pixel recovers over minutes and monotonically; full dark adaptation after an hour; 20 times time acceleration recovers 10 minutes of dark in 30 s; 10 s of 30 cd/m² spill adapts the neural gain but bleaches little, and 30 s later the neural adaptation has recovered more; a field at the adaptation level lands mid-bright and neutral; the chromatic adaptation is the identity when the white does not change and maps illuminant A to D65.

## 12. Glare

`BS.veilField(src, W, H, wOct)` adds **veiling luminance**, the haze that a bright light puts over the whole view. It follows the classic Holladay-Stiles form, `L = 10 E / θ²`, built as a sum over octaves:

- A pyramid of blurred, 2 × 2-averaged copies of the image is made (at most 11 levels). Level k holds the light that is scattered over about 2^k pixels.
- The levels are added from the coarsest to the finest with a bilinear 2 × upsample at each step, so the whole sum costs about 1.3 full-resolution passes.
- Each octave has the weight `BS.EYE_VEIL` = 0.01327 times the `glare` setting. A uniform field then gets about 10 % veil.

Cameras use 12 % of the eye's veil (`EYE_VEIL · 0.12 · glare`) on each colour channel before the colour matrix.

**Tested.** `tests/test_post.js`: a uniform field gives about 10 % veil (between 7 % and 13 %); the halo of a point source falls off with distance; the energy of the halo is bounded.

## 13. Cameras

`BS.cameraMap(channels, W, H, p, rng)` with the settings `p = {iso, shutter, fnum, wbKind, wbK, ledSpd, camKey, tone, noise, vignette, glare, exposureComp}`.

1. **Sensor sensitivities** (`BS.cameraSens(camKey)`) for four cameras (`nikon5100`, `sigmasd1`, `nikond70`, `ar0132at`) from the colorchecker data, sampled at the 41 band centres and scaled so that G responds like Y to equal-energy light.
2. **White balance** (`BS.wbSpectrum`, `BS.whiteBalance`): the light that should record as neutral is tungsten (illuminant A), daylight (D55), the LED itself (`ledSpd`), or a colour temperature in Kelvin (daylight spectrum from 4500 K up, black body below). The multipliers make that light give equal R, G and B.
3. **Colour matrix** (`BS.cameraMatrix`): a 3 × 3 matrix from white-balanced camera RGB to XYZ, fitted by least squares on the 24 ColorChecker patches under the white-balance light, with CAT02 adaptation to D65.
4. **Exposure** follows the reflected-light meter equation. A pixel whose luminance L satisfies `L · t · ISO / (12.5 · N²) = 1` records 18 % of the clip level (`t` is the shutter time, `N` the f-number). `exposureComp` is in EV: +1 doubles the value.
5. **Vignette** `1 − vignette · r² · 0.7`, with r from 0 in the centre to 1 in the corner.
6. **Noise** (when on): the full well is `30000 · 100 / max(50, ISO) · 0.9 + 800` electrons, the read noise is `2.5 + 3.0 · √(ISO/100)` electrons, plus shot noise. The random numbers come from a sum of four uniform values, which is much cheaper than Box-Muller and good enough for sensor noise.
7. **Clip** at 1.0 (full well).
8. **Tone curve** (`BS.TONE`): `linear`, `srgb`, or `filmic` (the ACES fit by K. Narkowicz, 2016, applied to 0.8 x). Then the sRGB transfer function (not for `linear`).

**Left out.** A Bayer pattern and demosaicing, lens distortion, lens flare, colour noise from the pipeline, JPEG processing.

**Tested.** `tests/test_post.js`: the camera G channel is about the luminance; +1 EV doubles the linear value; the sensor clips at white; the noise at ISO 3200 is visible but not wild.

## 14. The HDR file

`BS.hdrBytes(channels, W, H, scale)` writes a Radiance picture (RGBE, uncompressed). The primaries are linear sRGB and the scene luminance in cd/m² is multiplied by `scale` (default 0.01), so 100 cd/m² is stored as 1.0. The header holds the same number as `EXPOSURE`. The file keeps only X, Y, Z converted to RGB, not the scotopic channel, so an eye model run on the HDR file later lacks the rod information.

**Tested.** `tests/test_post.js`: header, decoding of one pixel, black pixel.

## 15. How it was checked

The automated tests check **physical invariants**, not snapshots of earlier output. A test fails when physics breaks, not when a number moves by a little. The full list per stage is in the "Tested" paragraphs above. Run them with `npm test` (about 110 s on two CPUs) or `npm run test:quick` (a few seconds, without the slow tests).

**Near field against photon counts** (`tests/test_lightmodel.js`). For two lights the test counts photons that land on a small disc at 0.5, 1, 2, 5 and 20 m and compares the illuminance with the beam model. "Model / exact" below is the ratio of the two; 1.00 is perfect. The test passes when the on-axis ratios from 1 m on are within a factor of 1.5 and the rms of ln(ratio) over all probe points is below 0.25.

| Light | Beam | On axis, 0.5 m | On axis, 1 m | 2 m | 5 m | 20 m | Worst probe | rms of ln ratio |
|---|---|---|---|---|---|---|---|---|
| thrower | FWHM 1.9°, 287 cd/lm, aperture 24.8 mm | 1.09 | 1.16 | 0.99 | 0.90 | 0.97 | 1.94 (1 m, 3.8° off axis) | 0.225 |
| flood | FWHM 66.9°, 0.69 cd/lm, aperture 21.1 mm | 1.16 | 1.06 | | | | 0.83 (0.5 m, 33° off axis) | 0.149 |

**Beam model against the path-traced picture** (`tests/test_preview.js`). A Luminus SFT40 in a Convoy L21A/L21B 11 mm reflector (peak 40 667 cd, FWHM 10.1°) lights a wall 12 m away. The CPU reference preview (`src/engine/preview.js`, used only by this test) is compared with a full light-tracing render (4 million far-field photons, a render of about one minute). Limits of the test and values of the last run:

| Check | Limit | Last run |
|---|---|---|
| Luminance in the centre of the wall | within 5 % | ratio 1.002 (70.60 against 70.46 cd/m²) |
| Chromaticity of the wall (x, y) | within 0.004 | 0.3114, 0.3233 against 0.3121, 0.3246 |
| Camera G channel | within 5 % | ratio 1.003 |
| Luminance at three pixels away from the centre | within 5 % | ratios 0.989, 1.011, 0.987 |
| Aim probe at 12 m | within 12 % of the expected lux | 281.6 lx against 282.4 lx |
| Moonlit wall | within 5 % | equal to four digits (0.02546 cd/m²) |

**GPU against CPU.** During development the GPU picture was compared with the CPU reference in a browser harness: the median ratio of GPU to CPU luminance was between 0.996 and 1.000 on the wall (thrower and flood) and in the room scene; in the large throw field 59 % of the pixels agreed within 10 % and 97 % within 25 %. These numbers were recorded once. The harness is not part of the repository and was not re-run for this document. Turning it into an automated browser test is on the [ROADMAP](ROADMAP.md).

## 16. Known limits

| Area | What is approximate or missing | Effect | Idea |
|---|---|---|---|
| Optics | Only a paraboloid reflector with an optional flat or conic window lens is modelled. TIR collimators, aspheres and multi-lens optics are not. | The library cannot represent those lights. | A general surface description (conics, splines, meshes) in `optics.js`. |
| Optics | No thin-film coatings, no polarisation. AR coating is a factor. | Small errors in colour and transmittance at steep angles. | Thin-film matrix model for coatings. |
| LED | Dome Fresnel loss is lost light; no return to the die; the spectrum does not change with current or temperature. | A few percent in output. | Re-emission model; a spectrum per current. |
| LED | Library spectra are mostly typical, not measured. | Colour numbers of a real LED can differ. | Load the manufacturer spectrum in the Spectra tab; ship more measured spectra. |
| Reflector | Orange peel is an ideal lattice of dimples; the library value of 140 µm is replaced by 20 µm. | Hotspot softness is a guess. | Fit the dimple model to measured beam shots. |
| Near field | A point source with an aperture correction. | Hotspot edges are wrong by up to a factor of two at 1 m for narrow beams; below 0.8 m the interface warns. | Trace the real emitter into the scene (as the Beamshot does) or tabulate a near-field light field. |
| Play view | Direct light and flat ambient only; one shadow map; single-scattering haze. | No light bounce from walls; no soft shadows from the extended source. | A few bounces with light probes; soft shadows from the aperture size. |
| Beamshot | Pinhole camera; paths of at most `maxDepth` events; glossy bounce rule is approximate; plain reflectance spectra only. | No depth of field; light bounces are a little off for glossy scenes. | Depth of field by a lens model; exact lobe choice. |
| Scenes | Ambient light has no shadows and no inter-reflection. | Moonlit scenes look flat. | Trace the ambient light as well. |
| Eye | Typical constants; no afterimage; stylised noise; no fovea or periphery; the pupil is not animated. | Adaptation times are right on average, not for one person. | Per-person presets; a retinal mosaic model. |
| Camera | Three channels, no demosaicing, simple noise. | Pixel-level noise differs from a real sensor. | Bayer pattern and a noise calibration. |
| HDR | The file has no scotopic channel. | The eye model cannot be rerun on the file. | A second file or a custom header with the S channel. |

## 17. Sources of the constants

- Metal optical constants: Rakić et al., *Applied Optics* 37, 5271 (1998).
- Colour rendering: CIE 13.3-1995. Colour matching: CIE 1931 2°. Scotopic curve: CIE 1951.
- Chromatic adaptation: CAT02.
- Pupil diameter: Stanley and Davies (1995).
- Veiling glare: Holladay-Stiles, `10 E / θ²`.
- Filmic tone curve: K. Narkowicz, ACES fit (2016).
- Phase function: Henyey-Greenstein. Gloss: GGX with the Schlick approximations.
- Source projects: the hardware library comes from flashlight-sim (GPL-3.0), the spectral data from colorchecker (AGPL-3.0). See `NOTICE.md`.
