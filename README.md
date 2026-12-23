# BeamShot

https://git67-67.github.io/beamshot/#play

A flashlight beam simulator that runs in your browser. Walk around a night scene with a flashlight in your hand, switch between six lights to compare them, read a lux meter, and watch your own eyes adapt, or lose their night vision when too much light lands too close. When you want a picture you can trust, trace it photon by photon, one wavelength at a time.

![The Play tab: a forest path lit by a thrower, with the light meter and the eye panel](assets/play.jpg)

*The Play tab. This screenshot was made with software rendering, so the frame rate shown is much lower than a graphics card gives.*

A hosted copy runs on GitHub Pages. Once this repository has been published, open the **github-pages** entry in the *Deployments* list on the right of the repository's front page. See [docs/PUBLISHING.md](docs/PUBLISHING.md) for how to publish your own.

## What you can do

- **Play.** A first-person view drawn by your graphics card (WebGL2). Walk through a test scene (wall, field, room corner, forest path, close-up) with six flashlights on a hotbar. Keys 1 to 6 switch between them, so comparing lights takes a second.
- **Measure.** A light meter reads lux, colour temperature, Duv, colour rendering (Ra) and the scotopic to photopic ratio at the cross-hair. A polar graph shows the beam of each light, in linear or log scale, and can overlay all six.
- **See what your eyes would do.** Cones and rods adapt separately, with pupil size, veiling glare, the change from rod to cone vision and slow pigment recovery. A light with a lot of spill close to you costs you night vision, and the far field disappears. The screen shows how much you lost and how long recovery takes.
- **Choose the parts.** The Lights tab picks the LED, reflector and gasket of each light from the [flashlight-sim](https://github.com/ylinmtl/flashlight-sim) library (29 LEDs, 49 reflectors, 18 gaskets) and has editors for every value. Every LED has a spectrum, and a badge says where it comes from: measured, blend, typical, modelled, assumed or your own.
- **Edit spectra.** The Spectra tab draws, generates, imports and exports the spectrum of the LED, the reflector coating, the lens or any scene material.
- **Take a beamshot.** The Beamshot tab traces the view you have in the Play tab photon by photon, through the LED dome, gasket, reflector and lens and across the scene, in 41 wavelength bands. It then develops the result for an eye or a camera. It is slow on purpose. Save the picture (.png), the scene luminance (.hdr), the spectral image, the spectrum of any pixel (.csv) and the settings (.json).
- **Check the device.** The Hardware tab tests your graphics card, processor, screen and controls by using them, and sets the picture quality of the Play tab. It runs once by itself the first time you open Play.

![The Lights tab with three of the six lights, their spectra and polar graphs](assets/lights.png)

![A traced beamshot of the forest path, 20 million photons, noise about 11 percent](assets/beamshot.jpg)

*A beamshot of the same forest path: 20 million photons in 49 seconds on two processor cores, with about 11 % noise left. Noise falls with the square root of the number of photons, so more photons give a cleaner picture.*

## Try it

Open the hosted page, or build the single file yourself:

```
npm run build
```

and open `dist/BeamShot.html` in a browser. It is one self-contained file, with no server and no packages to install. The only network request it makes is for the Inter and IBM Plex Mono web fonts from Google Fonts; without a connection it uses system fonts. Your own parts and spectra stay in your browser.

The Play tab needs WebGL2. Without it the other tabs, including Beamshot, still work. BeamShot has been tested in Chromium, the engine behind Chrome and Edge. Firefox and Safari have not been tested.

### Keys in the Play tab

| Key | Action |
| --- | --- |
| W A S D | Walk (Shift runs, C creeps) |
| Q / E | Lower or raise the viewpoint |
| drag, arrow keys | Look around |
| M | Mouse look (Esc lets go) |
| mouse wheel | Zoom |
| 1 to 6 | Switch to that flashlight |
| X | Back to the previous flashlight |
| F | Light on or off |
| [ and ] | Output level down or up: Turbo, High, Medium, Low, Moon |
| G | Change the air: clear, haze, mist, fog |
| V | Eye, camera or meter view |
| B | Take a beamshot of this view |
| R | Reset the position |
| H | Show or hide the display |

A game controller works too: left stick walks (click it to run), right stick looks, D-pad up and down change the height, A switches the light, LB and RB change flashlight, X goes back to the previous one, the triggers change the output level, Y changes the view and Start takes a beamshot.

## How accurate is it?

Most of these checks are part of `npm test` and run on the same code as the page:

- The colour maths reproduces the published colour temperatures of the CIE illuminants D65, A and F2, the colour rendering indices of A, D65, F2, F7 and F11, the white point of equal-energy light and 683 lm/W at 555 nm.
- A perfect paraboloid sends the fraction cos²θ of the light into its collimated beam (0.7021 found, 0.7019 expected). Coated and uncoated windows transmit what the Fresnel equations predict. Orange peel widens the beam without losing light.
- A traced wall follows the inverse-square law and the cos⁴ falloff, a diffuse wall looks equally bright from every direction, and its colour matches the LED.
- The beam model behind the live view and a full light trace agree within 1.5 % on a wall 12 m away: brightness at the centre, colour, and the falloff away from the axis.
- The graphics card version of that model matches the same formula on the processor: on a wall, a flood and a room the median pixel agrees to within 0.5 %, and 97 to 99 % of the sampled pixels are within 10 %. Outdoors, with grass and foliage texture, 59 % are within 10 % and 97 % within 25 %. (This comparison was made once with a browser test harness and is not part of `npm test`.)
- Every LED has an explicit spectrum, and where the part name gives a colour temperature the spectrum matches it. A sweep of 203 combinations of LED, reflector and gasket traces without invalid photons; the share of light that leaves the head ranges from 59 % to 87 %.

### Limits to keep in mind

- **The live view is an approximation.** It treats each flashlight as a point source with its traced far-field pattern, corrected for the size of the head. That is accurate a few head diameters away: within 10 % at 1 m and 25 % at 0.5 m in a check with a flood light. Closer than that it is a rough guide. The Beamshot tab traces the real near field.
- **Most LED spectra are typical, not measured.** The flashlight-sim library has no LED spectra. One LED is a real measurement, three are blends of measured ones, most are a CIE LED illuminant of the colour temperature in the part name, and the amber one is modelled. Replace any of them in the Spectra tab if you have a measurement of your own LED.
- **Lens values are assumed.** The library has no lens catalogue, so BeamShot assumes a 2 mm thickness, Abbe number 60 and a simple anti-reflection value.
- **Orange peel.** The library lists about 140 µm of dimple depth for every reflector, which reads like a default. BeamShot uses 20 µm until you change it.
- **The eye model is typical, not personal.** Its constants are typical magnitudes, not values fitted to any person. There is no afterimage.
- **Left out:** polarisation, fluorescence, diffraction, thin-film interference, temperature effects in the LED and depth of field. Scenes are simple shapes.

The About tab in the page has the same list with more detail.

## Documentation

| Document | For |
| --- | --- |
| [docs/MANUAL.md](docs/MANUAL.md) | Using BeamShot: every tab, control and number, and the workflows. The **Help** tab of the page shows the same text, and the round **?** button opens the chapter for the tab you are on. |
| [docs/DEVELOPER.md](docs/DEVELOPER.md) | Changing the code: how it is built, the map of the repository, the rules and the tests. Start here. |
| [docs/PHYSICS.md](docs/PHYSICS.md) | The model: equations, units, assumptions, how it was checked, what is left out. |
| [docs/ENGINE.md](docs/ENGINE.md) and [docs/INTERFACE.md](docs/INTERFACE.md) | The calculation engine and the interface with the graphics code, file by file. |
| [docs/API.md](docs/API.md) | Every function and value, made from the code by a script. |
| [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/ROADMAP.md](docs/ROADMAP.md) | Why it is built this way, and ideas to improve it. |
| [docs/PUBLISHING.md](docs/PUBLISHING.md) | Putting the page on GitHub Pages. |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to send a change. |

[docs/README.md](docs/README.md) is the index. A test and a script keep the documents true: `npm run docs:check` checks them against the code and compares the manual with every control on the screen.

## Build and test

You need Node.js 18 or newer. There is nothing to install for the build or the engine tests.

```
npm run build          # writes dist/BeamShot.html
npm test               # all engine tests, about two minutes
npm run test:quick     # the fast ones, a few seconds
```

The browser test opens the built page in Chromium, checks that every tab opens, that nothing logs an error and that nothing scrolls sideways on a phone-sized screen. The documentation check also opens the page, and compares the manual with every control on the screen:

```
npm install
npx playwright install chromium
npm run test:browser
npm run docs:check
```

`npm run docs:api` rewrites `docs/API.md` from the code.

When the page is built by GitHub Actions it links back to its repository from the footer and the About tab. To get the same link in a local build, set `BEAMSHOT_REPO=owner/name` before running the build.

## How the repository is organised

```
src/engine/   optics, scene, path tracer, eye and camera models (plain JavaScript; runs in the page and in Web Workers)
src/gl/       WebGL2 renderer for the Play tab and the hardware probe
src/ui/       the seven tabs, the styles and the page shell
build/        build.js assembles one HTML file; data.js holds the part library and spectral tables
              and is generated by build_data.py from the two projects listed below
tools/        gen_api.js writes docs/API.md
tests/        engine tests and the documentation test (Node), browser tests (Playwright)
.github/      workflows: tests, GitHub Pages, releases
docs/         the manual, the developer documents and the publishing guide
```

The full map, file by file, is in [docs/DEVELOPER.md](docs/DEVELOPER.md).

## Credits and licence

BeamShot is free software under the [GNU Affero General Public License v3](LICENSE). It combines new code with data from two other projects:

- [flashlight-sim](https://github.com/ylinmtl/flashlight-sim) by ylinmtl (GPL-3.0): the hardware library of LEDs, reflectors and gaskets.
- [colorchecker](https://github.com/git67-67/colorchecker) by git67-67 (AGPL-3.0): the spectral tables (colour matching functions, illuminants, camera sensitivities, test colours, colour gels, two measured LED spectra).
- [Cornell-box-path-tracer](https://github.com/git67-67/Cornell-box-path-tracer) by git67-67 was used as a reference only. It has no licence file, so no code or data were taken from it.

[NOTICE.md](NOTICE.md) has the details, including the sources behind the spectral tables and the published papers whose equations and constants BeamShot uses. If you host a copy for other people, the AGPL asks you to offer them the source of what you host. This is a plain summary and not legal advice.
