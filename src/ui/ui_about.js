/* BeamShot interface, part 7: the About tab.
   What the program does, how the simulation works, what has been checked and what is left out,
   credits and licences, keys, saved files and privacy. */
(function () {
'use strict';
const UI = window.UI, BS = window.BS, h = UI.h;

const A = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const BUILD = window.BS_BUILD || {};       /* filled in by the build: the source address and commit when built in GitHub Actions */
(function () { const a = document.getElementById('source-link'); if (a && BUILD.source) { a.href = BUILD.source; a.hidden = false; } })();
const P = (...k) => h('p', null, ...k);
const B = t => h('b', null, t);
const UL = items => h('ul', null, items.map(i => h('li', null, i)));
const kb = (...t) => t.map(x => h('kbd', null, x)).reduce((a, x) => (a.push(x, ' '), a), []);
const prose = (...k) => h('div', { class: 'prose' }, ...k);

/* one credit: project or paper, what is taken from it, licence */
function cred(name, href, what, lic) {
  return h('div', { class: 'licrow' },
    h('div', null, href ? A(href, name) : B(name), h('div', { class: 'small muted' }, what)),
    h('span', { class: 'mono small' }, lic));
}

function whatPanel(n) {
  return UI.panel('What BeamShot does', prose(
    P('BeamShot follows light from the LED die of a flashlight through its dome, gasket, reflector and lens, then across a simple test scene, one wavelength at a time. Colour, hotspot, spill and haze come out of the physics. You can walk through the scene with a flashlight in your hand and watch your eyes adapt, including the night vision you lose when too much light lands close to you. For a picture you can trust to the last detail, the Beamshot tab traces the same view photon by photon.'),
    h('ol', null,
      h('li', null, B('Play. '), 'Walk around a test scene in real time. Six flashlights sit on a hotbar: press 1 to 6 to switch between them and compare. A light meter reads lux, colour temperature, Duv, colour rendering (Ra) and the scotopic to photopic ratio at the cross-hair. A polar graph shows the beam pattern, and the eye meter shows how well adapted you are.'),
      h('li', null, B('Lights. '), 'Choose the LED and reflector of each of the six lights from the library (' + n.led + ' LEDs, ' + n.refl + ' reflectors, ' + n.gask + ' gaskets), see how their beams compare, or open the editors to change any value.'),
      h('li', null, B('Spectra. '), 'Draw, generate, import or export the spectrum of the LED, the reflector coating, the lens or any scene material.'),
      h('li', null, B('Beamshot. '), 'Trace the view you have in the Play tab for as long as you like, develop the picture for an eye or a camera, read the spectrum of any pixel and save the result.'),
      h('li', null, B('Hardware. '), 'Tests your graphics card, processor, screen and controls by using them, and sets the picture quality of the Play tab for your device. It runs by itself the first time you open the Play tab.'))));
}

function howPanel() {
  return UI.panel('How the simulation works', prose(
    h('h3', null, 'Light source and optics'),
    P('Photons start on the LED die with wavelengths drawn from the LED spectrum. They leave through the silicone dome by Fresnel refraction and may hit the gasket, the bore, the reflector or the lens. At each surface a photon survives with a probability equal to the reflectance or transmittance for its wavelength and angle, otherwise it is absorbed. All surviving photons therefore carry the same power.'),
    P('Reflector coatings (aluminium, silver, gold, copper, chromium) use Lorentz–Drude optical constants, scaled to the reflectivity listed in the library. The surface is smooth, micro-rough or orange peel. A lens is a flat window or a plano-convex lens with a refractive index, dispersion from the Abbe number, an anti-reflection coating, a frosted or diffuser finish and an optional transmission spectrum.'),
    h('h3', null, 'Scene and traced picture'),
    P('Test scenes are built from planes, spheres, cylinders and boxes. Their materials have reflectance spectra: grey cards, ColorChecker patches, leaves, skin, fabric, food and more. Haze, mist and fog scatter light inside the beam.'),
    P('In the Beamshot tab a photon is connected to the camera at every bounce, so each one adds light to many pixels. The picture stores spectral radiance in 41 bands of 10 nm from 380 to 780 nm, per unit of emitted flux. LED current, exposure and the eye or camera model are applied afterwards, so you can change them without tracing again.'),
    h('h3', null, 'Live view'),
    P('The Play tab does not trace photons for every frame. When you pick a light, its beam is traced once in the background into a table of intensity and colour against the angle from the axis (the far field). The graphics card then lights every pixel of the scene from that table. Surfaces are lit by the angle and distance to the light, shadows come from a shadow map, haze is single scattering integrated along each view ray, and the light of the sky or room comes from a simple ambient model. Each pixel carries the CIE tristimulus values X, Y and Z and the scotopic luminance, so the eye model sees both cone and rod light. The colour of every surface under each LED is worked out from its reflectance spectrum in 8 spectral bands.'),
    h('h3', null, 'Eye'),
    P('The eye model keeps separate states for cones and rods. Each has a neural adaptation level that follows the luminance of the view with a lag, and a bleached fraction of its photopigment. Bleaching grows in bright light and recovers slowly in the dark, over minutes for cones and tens of minutes for rods. A bleached eye needs more light to see anything, so strong spill close to you hides the dim far field afterwards. The model also includes pupil size (Stanley and Davies, 1995), veiling glare (a Holladay–Stiles style 10 E/θ² falloff), the change from rod to cone vision, chromatic adaptation (CAT02) and noise in the rod signal. In the Play tab the eye follows the picture itself: the luminance around the cross-hair and the brightness of what is near you are read back from the graphics card every frame. The night vision meter and the Your eyes panel show the current state and the time to recover.'),
    h('h3', null, 'Camera'),
    P('The camera model uses the spectral sensitivities of a real sensor (four are included), a white balance for daylight, tungsten, LED light or a colour temperature, and a 3×3 colour matrix fitted on the 24 ColorChecker patches under that light. Exposure follows the reflected-light meter equation with ISO, shutter time, f-number and exposure compensation. It adds shot and read noise, vignetting and lens glare, and offers a filmic, sRGB or linear tone curve.')));
}

function limitsPanel() {
  return UI.panel('Accuracy and limits', prose(
    h('h3', null, 'What has been checked'),
    P('These checks ran on the same code as this page.'),
    UL([
      'Colour maths reproduces the published colour temperatures of the CIE illuminants D65, A and F2, the colour rendering indices of A, D65, F2, F7 and F11, the white point of equal energy light, and 683 lm/W at 555 nm.',
      'A perfect paraboloid sends the fraction cos²θ of the light into its collimated beam (0.7021 found, 0.7019 expected). Coated and uncoated windows transmit what the Fresnel equations predict. Orange peel widens the beam without losing light.',
      'A traced wall follows the inverse-square law and the cos⁴ falloff, a diffuse wall looks equally bright from every direction, and its colour matches the LED.',
      'The beam model behind the live view and a full light trace agree within 1.5 % on a wall 12 m away: brightness at the centre, colour, and the falloff away from the axis.',
      'The graphics card version of that model matches the same formula calculated on the processor. On a wall, a flood and a room, the median pixel agrees to within 0.5 %, and 97 to 99 % of the sampled pixels are within 10 %. Outdoors, with grass and foliage texture, 59 % are within 10 % and 97 % within 25 %.',
      'Every one of the ' + UI.lib.ledNames().length + ' LEDs has an explicit spectrum with a label that says where it comes from. A sweep of 203 library combinations of LED, reflector and gasket traces without invalid photons. The share of light that leaves the head ranges from 59 % to 87 %.',
      'The camera model records a metered grey card as nearly neutral grey for all four sensors, in daylight and in tungsten light.',
      'The eye model behaves as designed. A dark-adapted eye sees a 0.01 cd/m² grey patch that a bright-adapted eye does not, and sensitivity returns over minutes in the dark. This tests the logic of the model. It does not show agreement with any particular person.']),
    h('h3', null, 'Keep in mind'),
    UL([
      [B('Live view and Beamshot. '), 'The live view treats each flashlight as a point source with its far-field pattern, corrected for the size of the head. That is accurate a few head diameters away. In a check with a flood light the model was within 10 % at 1 m and within 25 % at 0.5 m. Closer than that it is a rough guide, and the screen says so. The Beamshot tab traces the real near field. The live view also adds a little procedural texture to grass and foliage so they do not look flat. The traced picture does not.'],
      [B('LED spectra. '), 'The flashlight-sim library has no LED spectra at all, so BeamShot supplies one for every LED and shows where it comes from on a badge. Measured: a spectrometer reading (the Nichia 519A, from the colorchecker data set). Blend: two measured high colour quality LEDs mixed to reach the colour temperature. Typical: a CIE LED illuminant of the colour temperature in the part name, which is how most LEDs here are covered. Modelled: a generated spectrum, used for the amber LED. Assumed: the part name has no colour temperature, so 5700 K was taken. Custom: your own. Replace any of them in the Spectra tab if you have a measurement of your own LED.'],
      [B('Lens values. '), 'The library has no lens catalogue. Each reflector entry gives a refractive index, a transmission, a finish and a diffusion angle, and BeamShot uses those, with an assumed thickness of 2 mm, Abbe number 60 and a simple anti-reflection value. The other entries in the lens menu are typical values added by BeamShot.'],
      [B('Orange peel. '), 'The library lists about 140 µm of dimple depth for every reflector. The value is the same everywhere, so it reads like a default and not a measurement. BeamShot uses 20 µm until you change it, and the reflector editor has a button to use the library value.'],
      [B('Part pairings. '), 'Library parts were not made to be mixed at random. In the sweep above, 122 of the 203 pairings raised a geometry warning, such as an LED wider than the bore or a lens too curved for its thickness. The Lights tab shows these warnings under Advanced.'],
      [B('Haze. '), 'Haze has the same density everywhere, scatters with a Henyey–Greenstein phase function and is lit only by the flashlight.'],
      [B('Eye model. '), 'It is a documented model with its constants listed in the source (EYE_DEFAULTS in the post-processing code). They are typical magnitudes, not values fitted to any person, so read recovery times as typical and not exact. The rod noise is stylised. Time acceleration in the Play tab speeds up only the slow pigment processes. There is no afterimage.'],
      [B('Left out. '), 'Polarisation, fluorescence, diffraction, thin-film interference, temperature effects in the LED and depth of field. The camera is a pinhole, so everything is sharp. Scenes are simple shapes.'],
      [B('Speed. '), 'The live view needs WebGL2 and runs at the frame rate your graphics card allows. The Hardware tab times it and picks the picture size. In the Beamshot tab one processor core traces roughly 0.1 to 0.5 million photons per second, and the Hardware tab measures your own. The Beamshot tab estimates the remaining noise. In the wall test 20 million photons gave an estimate of 5.5 %, and noise falls with the square root of the photon count.']])));
}

function credits() {
  const items = [
    cred('BeamShot', BUILD.source || null,
      BUILD.source ? 'The engine and the interface. The source code, build steps and tests are in this repository' + (BUILD.commit ? '; this page is build ' + BUILD.commit + '.' : '.')
        : 'The engine and the interface, new code written for this page. Its scripts are included in this page in readable form.', 'AGPL-3.0'),
    cred('flashlight-sim', 'https://github.com/ylinmtl/flashlight-sim', 'by ylinmtl. The hardware library of LEDs, reflectors and gaskets, and the geometry conventions of the head.', 'GPL-3.0'),
    cred('colorchecker', 'https://github.com/git67-67/colorchecker', 'by git67-67. The spectral data listed below.', 'AGPL-3.0'),
    cred('Cornell-box-path-tracer', 'https://github.com/git67-67/Cornell-box-path-tracer', 'by git67-67. No code or data from it is used. The repository has no licence file.', 'none stated'),
    cred('Metal optical constants', null, 'Lorentz–Drude fits of Rakić et al., Applied Optics 37, 5271 (1998), for aluminium, silver, gold, copper and chromium.', 'paper'),
    cred('Eye and camera models', null, 'Pupil size after Stanley and Davies (1995), veiling glare after Holladay and Stiles, chromatic adaptation with CAT02, a filmic tone curve after the ACES fit by Narkowicz, and the CIE 1951 scotopic V′(λ) table.', 'papers')];
  const srcs = h('details', { class: 'srcs' }, h('summary', null, 'Sources behind the spectral tables'),
    UL([
      'CIE 1931 2° colour matching functions, the CIE standard illuminants (A, D50, D55, D65, D75, E, F1–F12, the LED series and high-pressure discharge lamps) and measured lamp spectra, through colour-science 0.4.7.',
      'ColorChecker Classic reflectances: Ohta, the BabelColor average and ISO 17321-1.',
      'Camera sensitivities: Nikon D5100 and Sigma SD1 Merrill from Darrodi, Finlayson, Goodman and Mackiewicz, J. Opt. Soc. Am. A 32(3), 2015, through colour-science; Nikon D70 and onsemi AR0132AT from ISETCam.',
      'Two LED spectra measured with a spectrometer, which come with colorchecker.',
      'Test charts: ColorChecker Digital SG (ISETCam, Imai and Lin 2010); Dupont, Munsell, skin, leaves, foods and clothes (ISETCam reflectance measurements); 292 colour gels with transmittance measured from 405 to 700 nm.',
      'All tables are resampled to 380–780 nm in 5 nm steps.']));
  const note = h('div', { class: 'note' }, h('p', { style: { margin: 0 } },
    'BeamShot is released under the GNU Affero General Public License v3 (AGPL-3.0). The engine and the interface are new code written for this page, and the page includes data from a GPL-3.0 project and an AGPL-3.0 project. If you pass it on, or let other people use a copy that you host, keep this section and both licences, and make the source available to the people who use it. This page holds the complete source of its scripts in readable form. Licence texts: ',
    A('https://www.gnu.org/licenses/gpl-3.0.html', 'GPL-3.0'), ', ', A('https://www.gnu.org/licenses/agpl-3.0.html', 'AGPL-3.0'), '. This is a plain-language summary and not legal advice.'));
  return UI.panel('Credits and licences', [h('div', null, items), srcs, note]);
}

function keysPanel() {
  const row = (k, t) => h('tr', null, h('td', null, ...k), h('td', null, t));
  return UI.panel('Keys and controller in the Play tab', [
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'lib keystbl' }, h('tbody', null,
      row(kb('W', 'A', 'S', 'D'), 'Walk'),
      row(kb('Q', 'E'), 'Lower or raise the viewpoint'),
      row(kb('Shift', 'C'), 'Run or creep'),
      row(['drag, ', ...kb('←', '→', '↑', '↓')], 'Look around'),
      row(kb('M'), 'Mouse look: move the mouse to look, Esc lets go'),
      row(['wheel'], 'Zoom'),
      row([kb('1'), '–', kb('6')], 'Switch to that flashlight'),
      row(kb('X'), 'Back to the flashlight you held before'),
      row(kb('F'), 'Light on or off'),
      row([...kb('['), ...kb(']')], 'Output level down or up: Turbo, High, Medium, Low, Moon'),
      row(kb('G'), 'Change the air: clear, haze, mist, fog'),
      row(kb('V'), 'Eye, camera or meter view'),
      row(kb('B'), 'Take a beamshot of this view'),
      row(kb('R'), 'Reset the position'),
      row(kb('H'), 'Show or hide the display')))),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Controller: left stick walks (click it to run), right stick looks, D-pad up and down change the height, A switches the light, LB and RB change flashlight, X goes back to the previous one, the triggers change the output level, Y changes the view and Start takes a beamshot. On a touch screen use the pad under the picture. “Place light here” in the Advanced settings leaves the flashlight standing where it is, so you can walk away and look at it from another place.')]);
}

function filesPanel() {
  const row = (a, b) => h('tr', null, h('td', null, h('b', null, a)), h('td', null, b));
  return UI.panel('Saved files', [
    h('div', { class: 'tbl-wrap' }, h('table', { class: 'lib' }, h('tbody', null,
      row('Picture, .png', 'The picture as developed and shown on screen.'),
      row('Scene luminance, .zip', 'A Radiance RGBE picture in linear sRGB, as traced, without any eye or camera model. Luminance in cd/m² is (0.2126 R + 0.7152 G + 0.0722 B) divided by the EXPOSURE value 0.01 in the header. The zip also holds a README.'),
      row('Spectral image, .zip', 'Float32 spectral radiance in W m⁻² sr⁻¹ nm⁻¹ with 41 bands from 380 to 780 nm. The value of pixel (x, y) and band b is at index (y × width + x) × 41 + b. The file is large, 164 bytes per pixel. A meta.json describes it.'),
      row('Pixel spectrum, .csv', 'Flashlight, ambient and total spectrum under the reader, per 10 nm. Each value is the mean of the 5×5 pixels around the pixel you clicked, which smooths the noise, so it differs a little from the single pixel in the spectral image.'),
      row('Settings, .json', 'The flashlight, scene, camera, tracing and development settings of the render.'),
      row('Spectra, .csv or .json', 'Any curve from the Spectra tab. The same tab imports .csv, .txt, .tsv, .dat, .spd and .json files.'),
      row('Hardware report, .txt', 'What the Hardware tab found: graphics card, limits, test results, speed at each picture size, processor speed and screen.')))),
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Your own parts are kept in this browser only. They are not part of any saved file. The published page may ask you to confirm each save.')]);
}

function privacyPanel() {
  return UI.panel('Privacy', [
    h('p', { style: { margin: 0 } }, 'Everything runs in your browser. The live view draws on your graphics card, the tracer works in web workers on your own processor, and nothing you load or edit is uploaded. The hardware check reads what the browser reports about your graphics card, processor, screen and controllers and tests them, and keeps the result in this browser so it does not have to repeat it. Settings and your own parts stay in this browser’s local storage. The only outside request is for the Inter and IBM Plex Mono fonts from Google Fonts.')]);
}

function init() {
  const root = UI.tabs.about.panel;
  const n = { led: UI.lib.ledNames().length, refl: UI.lib.reflNames().length, gask: UI.lib.gasketNames().length };
  root.append(h('div', { class: 'cols wide' },
    h('div', { class: 'stack' }, whatPanel(n), howPanel(), limitsPanel()),
    h('div', { class: 'stack' }, credits(), keysPanel(), filesPanel(), privacyPanel())));
}

UI.addTab('about', 'About', { init });
})();
