# BeamShot user manual

BeamShot is a flashlight simulator that runs in your web browser. It follows the light from the LED inside a flashlight, through the reflector and the lens, onto a test scene, one wavelength (colour) at a time. You can walk around the scene with a flashlight in your hand, switch between six different lights, see what your own eyes would see (including how much night vision you lose), and make a slow, exact picture of any view.

This manual explains every tab, every control and every number. The Help tab inside BeamShot shows the same text, so you can read it next to the program. The round **?** button at the top right of the page opens the chapter of the tab you are on.

How to read this manual:

- Names of buttons, fields and panels are written in **bold**, exactly as they appear on the screen.
- A table of controls tells you what each control does, its unit and range, and its default value.
- "Default" means the value after a first start, before you have saved anything. When the default comes from the chosen library part (for example the LED), the table says "library" and gives one example.
- A line that starts with "Note" is something that can surprise you.
- Words you may not know are explained in the chapter **Words and units**.
- How BeamShot is built, and how to improve it, is not in this manual. That is in the folder `docs` of the source code (see **Where to go next** at the end).

## Start here

### What you need

- A current desktop browser: Chrome, Edge, Firefox or Safari. The live 3D view in the **Play** tab needs WebGL2. Without WebGL2 the other tabs still work, and the **Beamshot** tab traces pictures on the processor.
- A mouse and a keyboard. A game controller and a touch screen also work.
- Nothing to install and no account. After the page has loaded it needs no network connection (the only outside request is for two fonts, and the page works without them). Everything you make stays on your computer (see **Saved data, files and privacy**).
- A graphics card makes the Play tab smooth. The Beamshot tab uses the processor: more processor cores make it faster.

### Your first five minutes

1. Open the page. The **Play** tab opens first. On the very first start BeamShot tests your graphics for a few seconds (**Setting up for your device**). You can press **Skip**. The **Hardware** tab can run the test later.
2. Look around: drag with the mouse, or press **Mouse look** (key M) and move the mouse. The Esc key lets go of the mouse.
3. Walk with the keys W A S D. Hold Shift to run.
4. Press 1 to 6 to pick up a different flashlight. Press F to switch the light on or off.
5. Look at the **Light meter** panel. It reads the light at the cross-hair: lux, colour temperature, Duv, Ra and S/P.
6. Walk close to a wall and shine the light at it. Look at the **Your eyes** panel: strong light close to you bleaches your eyes, and you lose night vision. Switch the light off and watch your eyes recover.
7. Press B (or the button **Take a beamshot**). BeamShot opens the **Beamshot** tab and traces the same view photon by photon. It is slow, and it is the physically exact picture.

### The tabs

| Tab | Use it to | Chapter |
| --- | --- | --- |
| **Play** | Walk around a test scene with a flashlight in your hand, compare six lights in real time and watch your eyes adapt. | [The Play tab](#the-play-tab) |
| **Lights** | Choose and edit the LED, reflector, lens and gasket of each of the six lights, and compare their beams. | [The Lights tab](#the-lights-tab) |
| **Spectra** | Draw, generate, import and export the spectrum of an LED, a coating, a lens or a scene material. | [The Spectra tab](#the-spectra-tab) |
| **Beamshot** | Trace an exact picture of a view, develop it for an eye or a camera, read pixels and save the result. | [The Beamshot tab](#the-beamshot-tab) |
| **Hardware** | Test your graphics card, processor, screen and controls, and set the picture quality of the Play tab. | [The Hardware tab](#the-hardware-tab) |
| **Help** | Read this manual inside the program. | [The Help tab](#the-help-tab) |
| **About** | See what BeamShot does, what was checked, what is left out, the credits and the licences. | [The About tab](#the-about-tab) |

The page address changes with the tab (for example `#lights`). You can bookmark a tab or send the address to someone.

## Workflows

This chapter puts the tabs together. Each workflow is a list of steps that you can follow from start to end. The big picture is this:

| Stage | Tab | What comes out |
| --- | --- | --- |
| 1. Build the lights | **Lights** (and **Spectra** for your own colours) | Six flashlights with numbers for throw, hotspot, spill, colour and efficiency. |
| 2. Try them | **Play** | A feeling for each light, lux and colour at the cross-hair, and the state of your eyes. |
| 3. Make the exact picture | **Beamshot** | A traced picture, an eye or camera version of it, pixel spectra and files. |
| 4. Keep the results | **Beamshot**, **Spectra**, **Hardware** | Pictures, HDR data, spectral images, spectra and reports. |

### Workflow 1: choose a flashlight for a job

Example: a night walk on a forest path.

1. Open the **Lights** tab. Read the six cards: throw, hotspot, spill, CCT and Ra.
2. In **Compare the lights** click **Set all to full power**. Switch **Scale each light to its own peak** on and off, and use **Log** to see the spill.
3. Open the **Play** tab. In **Scene** choose **Forest path**. Leave **Light around you** at **Full moon, 0.2 lx** or choose **Starlight, 0.002 lx** for a darker night.
4. Walk along the path. Press 1 to 6 and look at the same tree each time. Read **Compare lights**: it gives the lux on the surface at the cross-hair for all six lights at once.
5. Watch **Your eyes**. Note the **Night vision** after a minute with each light.
6. Choose the light that shows the far tree and keeps your night vision. If two lights are close, press B with each one from the same spot and compare the two traced pictures.

### Workflow 2: design your own flashlight

1. In the **Lights** tab click **Edit every detail** on the light closest to what you want.
2. In **Parts** choose the LED. In **LED emitter** check **Die length**, **Die width** and **Max current**. The **Drive** section shows the lumens, the voltage, the power and the efficacy.
3. Choose the reflector. In **Reflector** change **Depth**, **Diameter** and **Opening (bore)**. A deeper reflector with a smaller LED throws farther. A shallower one floods.
4. Look at **Beam** after each change. Read **peak intensity**, **throw to 0.25 lx**, **hotspot FWHM** and **of beam as spill**. If a warning box appears, read it (see **How to read the geometry warnings** in the Lights chapter).
5. Look at **Head cross-section** and click **Trace again** to see where the rays go.
6. Try a **Lens preset** or a **Surface finish** of **Orange peel** to smooth the hotspot.
7. Compare your light with the others in **Compare the lights**.
8. Click **Try them in the game**. Test the light in **Close-up** and in **Throw field**.
9. Make a beamshot to confirm the result with the exact near field (see Workflow 5).
10. Click **Save as mine** next to the LED, the reflector and the gasket that you changed, so that you can use them again.

### Workflow 3: use the spectrum of your own LED

1. Get a table of wavelength (nm) and relative power. A CSV or text file with two columns is enough (see **Files this tab reads and writes** in the Spectra chapter).
2. In the **Lights** tab hold the light, click **Edit every detail** and then **Edit spectrum** in **LED emitter**.
3. In the Spectra tab click **Import a CSV, TXT or JSON file** (or paste the numbers and click **Use pasted values**).
4. Read the numbers under the curve: **CCT, Duv**, **Colour rendering Ra**, **Scotopic / photopic** and **Peak**. Check that they match what you know about the LED.
5. Click **Apply to the LED**. The card in the Lights tab shows the badge **custom**.
6. Type a **Name** and click **Save to my spectra** to keep the curve.
7. In the Play tab the **Light meter** now shows the colour temperature and the Ra of the new light. In a beamshot the **Pixel reader** shows the colour of the light on a white wall.

### Workflow 4: does this light cost me my night vision?

This is the question that the Play tab was made for.

1. In the **Play** tab choose **Close-up** in **Scene** and **Full moon, 0.2 lx** in **Light around you**.
2. In **Your eyes** click **Reset to dark adapted**. Choose **Real time** or **×10** in **How fast your eyes adapt**.
3. Pick the light (key 1 to 6) at **Turbo** and point it at the wall. Watch **Night vision**, "Lost … log units" and the message. Note how long it takes to reach "Blinded".
4. Press F to switch the light off. Read how long the recovery takes in the line "Recovering: about …".
5. Try the same light at **Low** or **Moon**, and try the other lights. A wide, strong flood close to a wall costs the most. A light with a good hotspot that you keep pointed far away costs little.
6. For exact numbers make a beamshot of the same view. In **Develop the picture as** set **Eyes before this view** to **Fully dark adapted** and **Time looking at this view** to 60 s. Read **Night vision lost**, **Detection threshold** and **Back within 0.3 log units** in **Night vision after this view**.

### Workflow 5: make a beamshot that looks like a photograph

1. In the **Play** tab put yourself where the camera should be. Choose the scene, the **Air** (try **Mist, about 2 km visibility** to show the beam) and the output level. Aim the light.
2. Press V to switch to **Camera**, open **Advanced settings** and click **Meter the shutter**.
3. Press B. The Beamshot tab opens and starts the trace.
4. In **Quality** choose **Size** 640 or 800 and **Photons to trace** 200 M photons (fine), or **Until I stop it**.
5. In **Develop the picture as** click **Camera**. Choose the **Camera**, **ISO**, **Shutter**, **Aperture** and **White balance**. These changes do not need a new trace.
6. Watch the noise figure in the status line. When it is low enough, click **Pause**.
7. Click **Picture (.png)** and **Settings (.json)**. The settings file lets you repeat the render later.

### Workflow 6: take the data out for your own analysis

1. Make a beamshot (Workflow 5) and let it finish.
2. Click **HDR (.hdr in a .zip)** for the scene luminance. Open the .hdr in a program that reads Radiance files. The luminance in cd/m² is (0.2126 R + 0.7152 G + 0.0722 B) divided by 0.01.
3. Click **Spectral image (.zip)** for the full spectral radiance. For example, in Python:

```python
import json, zipfile
import numpy as np

z = zipfile.ZipFile("BeamShot-field-eye-480x270-spectral.zip")
meta = json.loads(z.read("meta.json"))
name = [n for n in z.namelist() if n.endswith(".f32")][0]
cube = np.frombuffer(z.read(name), dtype="<f4")
cube = cube.reshape(meta["height"], meta["width"], meta["bands"])
print(meta["wavelengths_nm"][:3], cube[100, 200, :3])   # pixel x=200, y=100
```

4. Click a pixel and **Pixel spectrum (.csv)** for one spectrum with the flashlight and ambient parts split.

### Workflow 7: check that your computer is ready

1. Open the **Hardware** tab and click **Run the full check again**.
2. Read the four tiles. "Software renderer" means that the Play tab runs without a graphics card.
3. Read **Graphics tests**. All rows should say **Works**.
4. Read **Processor**: **One worker** and the workers together tell you how fast the Beamshot tab will be. For example, 20 million photons at 1 million photons per second take 20 seconds.
5. Choose **Picture detail** if you want to override the choice.

### Workflow 8: keep your work

Your parts and spectra live in this browser only. There is no account and no cloud copy.

1. Export every spectrum that you care about: **Export CSV** or **Export JSON** in the Spectra tab.
2. Keep the **Settings (.json)** of every beamshot that you may want to repeat. It contains the flashlight and the scene materials.
3. BeamShot has no button to export **My parts** (LEDs, reflectors, gaskets). Write the numbers down, or keep the settings files. Clearing the browser data deletes the parts.

## Words and units

### Light and beam

| Word | What it means |
| --- | --- |
| Lumen (lm) | The total amount of visible light that a source gives out. Each colour counts by how well the eye sees it. **Out (lm)** is the lumens that leave the lens. |
| Candela (cd) | How strong the light is in one direction (lumens per steradian). **peak intensity** is the candela at the centre of the beam. 1 kcd is 1,000 cd. |
| Lux (lx) | The light that falls on a surface (lumens per square metre). On the axis, lux is the candela divided by the distance in metres squared (the inverse-square law). |
| Luminance (cd/m²) | How bright a surface looks, in candela per square metre. This is what the eye sees. The eye model and the traced picture work in luminance. |
| Throw | How far the beam reaches. BeamShot gives the **throw to 0.25 lx**: the distance at which the centre of the beam still lights a surface with 0.25 lux. It is the square root of (peak candela divided by 0.25). A peak of 250 kcd gives 1,000 m. This is the same rule as the FL1 flashlight standard. |
| Hotspot (FWHM) | The bright centre of the beam. FWHM means full width at half maximum: the full angle, in degrees, across which the intensity is at least half of the peak. |
| Width at 10 % of peak | The full angle across which the intensity is at least a tenth of the peak. It shows how wide the soft edge is. |
| Spill | The wide, weaker light around the hotspot. BeamShot counts the share of the beam's lumens that leave outside an angle twice as wide as the hotspot. Spill lights up what is near you. It does not reach far, and close to you it can blind your eyes. |
| Optical efficiency | Lumens that leave the head divided by the lumens of the bare LED. The rest is lost in the reflector, the lens and the gasket. |
| Flood and thrower | A flood has a wide beam with much spill. A thrower has a narrow, strong hotspot that reaches far. |

### Colour

| Word | What it means |
| --- | --- |
| Spectrum | How much power the light has at each wavelength. BeamShot uses 380 to 780 nm in steps of 5 nm (81 points). |
| CIE x, y | Two numbers that give the colour of a light, without its brightness. |
| CCT | Correlated colour temperature, in kelvin (K). A low value looks warm (orange), a high value looks cool (blue-white). |
| Duv | How far the colour is from the black-body curve of the same CCT. A positive value is greenish, a negative value is pinkish. Values close to zero look like white light. |
| Ra | Colour rendering index. 100 means that colours look as they do under a reference light of the same CCT. High-CRI flashlights are about 90 or more. Ra is not meaningful for strongly coloured light, and the screen shows n/a when it cannot be worked out. |
| S/P ratio | The scotopic lumens divided by the photopic lumens of the same light. A higher value means the light is more effective for a dark-adapted eye (night vision) than its lux suggests. Blue-white light has a high S/P ratio, amber light has a very low one. |
| Efficacy of radiation | Lumens per optical watt of the spectrum (lm/W). The most that is possible is 683 lm/W, at 555 nm. |

### Your eyes

| Word | What it means |
| --- | --- |
| Photopic and scotopic | Photopic vision uses the cones (daylight, colour). Scotopic vision uses the rods (night, no colour). Between roughly 0.001 and 3 cd/m² both work together (mesopic vision). |
| Dark adaptation | The slow rise of night vision in the dark. A real eye needs 20 to 30 minutes. |
| Bleached pigment | Bright light uses up the light-sensitive pigment in the cones and rods. The pigment comes back slowly in the dark. A bleached eye needs more light to see anything. |
| Night vision lost | How much less sensitive your eye is than a fully dark-adapted eye, in log units (1 log unit is 10 times). |
| Pupil | The opening of the eye. It is small in bright light and large in the dark. BeamShot uses the model of Stanley and Davies (1995). |
| Veiling glare | Light scattered inside the eye. It lays a bright haze over the dim parts of the view and hides faint things. |

### Camera

| Word | What it means |
| --- | --- |
| EV | Exposure value. One EV step doubles or halves the brightness. |
| ISO, shutter, aperture | The three camera settings that set the exposure: sensor gain, exposure time and lens opening (f-number). |
| White balance | The colour that the camera treats as white. |
| Tone curve | How the camera or screen squeezes the very large range of light into a picture: **Filmic** (soft highlights), **Plain sRGB** or **Linear (clips)**. |
| Vignetting | Dark corners of a picture. |
| Lens glare | A soft haze around bright light sources inside the camera lens. |

### The simulation

| Word | What it means |
| --- | --- |
| Photon | One packet of light that the program follows from the LED through the optics and the scene. Each photon has one wavelength. |
| Path tracing | Following photons through many bounces. A photon that bounces off a surface or scatters in the air can still reach the camera. |
| Far field | The pattern of intensity and colour against the angle from the axis, far from the light. The live view in the Play tab lights the scene from this pattern. |
| Near field | The light very close to the head, where the size of the head matters. The live view is rough closer than about 1 m. The Beamshot tab traces the near field exactly. |
| Noise | The speckle in a traced picture. It falls as you trace more photons. |
| Random seed | A number that sets the random choices of a trace. The same seed and the same settings give the same picture. |
| HDR | High dynamic range: a picture that keeps real luminance values, not just what a screen can show. |
| Library part and my part | A library part comes with BeamShot (from the flashlight-sim data). My parts are the ones you saved yourself. |

## The Play tab

### What this tab is for

The Play tab is a small game. You walk around a test scene at night with a flashlight in your hand, and the screen shows what you would see. One key switches between six lights, and the meters show the numbers behind the picture: lux, colour, beam shape and the state of your eyes.

Use it to feel the difference between a thrower and a flood, to see how much spill is too much, and to see how much night vision a light costs you. The picture is drawn in real time by your graphics card. For an exact picture, use **Take a beamshot** (see [The Beamshot tab](#the-beamshot-tab)).

### What you see

- **The picture** with a cross-hair in the middle. The cross-hair is the point that the meters read.
- **A display on the picture.** It shows the lux at the cross-hair, the colour temperature and Duv, and the aim line (for example "12.3 m · Ground", "Aim: open sky" or "Light off"). It also shows a night vision bar with a percentage and, when something needs your attention, a short message. Press H to hide the display.
- **Two small buttons and a status line.** The status line says which view you are in, the frame rate and, when the program has lowered the picture size to keep the frame rate up, the percentage of resolution (for example "Eye · 60 fps · 55 % res"). The buttons are **Mouse look** and **Full screen**.
- **The hotbar** at the bottom: six lights with a number, a name and the lumens of the LED, then the output buttons (Turbo to Moon) and the **F** button.
- **On a touch screen**, a walking pad with the buttons ▲ ◀ ▼ ▶, **Up**, **Down** and **Run**.
- **Side panels:** **Light meter**, **Your eyes**, **Beam pattern**, **Compare lights**, **Scene** and **Advanced settings**, followed by the button **Take a beamshot**.
- **Two overlays that you normally do not see.** **Setting up for your device** appears on the first start (see [The Hardware tab](#the-hardware-tab)). **The live 3D view cannot run here** appears when the browser has no WebGL2, or when the live view stopped after repeated errors. Its button **Open Beamshot** takes you to the Beamshot tab, which does not need WebGL2.

### Controls

#### The picture buttons

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Mouse look** | Locks the mouse to the picture so that moving the mouse turns your head. The Esc key lets go. Same as the key M. Hidden when the browser or window cannot do it. | on or off | off |
| **Full screen** | Shows the picture on the whole screen. Hidden when the browser cannot do it. | on or off | off |

#### The hotbar: six lights

Press the number, or click the button, to pick up that light. Press X to go back to the light you held before. The number on each button is the light output of the LED (before the reflector and the lens).

| Key | Light | LED | Reflector | LED output |
| --- | --- | --- | --- | --- |
| 1 | **Thrower** | Nichia 719A 5000K | Wildtrail WT90 | 960 lm |
| 2 | **Flood** | Nichia 719A 5000K | Convoy L6/L7 11mm | 960 lm |
| 3 | **All-round** | Luminus SFT40 6500K | Convoy M1/M21B 10mm | 2,548 lm |
| 4 | **Pocket EDC** | Nichia 219F 5700K | Skilhunt M200 V4 | 793 lm |
| 5 | **Warm high-CRI** | Nichia 519A 4000K | Convoy S2+/S3/T4 | 952 lm |
| 6 | **Amber** | Lumen Pioneer LHP531 1800K | Convoy M1/M21B 9mm | 2,325 lm |

You can change the LED, reflector, lens and gasket of any of the six lights in [The Lights tab](#the-lights-tab). The hotbar shows the new names and numbers at once.

#### Output level

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Turbo** | Full output. | 100 % of the full LED current | selected |
| **High** | A strong but lower output. | 40 % | |
| **Medium** | | 10 % | |
| **Low** | | 2 % | |
| **Moon** | A very dim output for the dark. | 0.3 % | |
| **F** | Switches the light on or off. Same as the key F. | on or off | on |

The keys [ and ] (and the minus and plus keys) step down and up through the five levels. The fine control is **Output level (fine)** in **Advanced settings**. Each light remembers its own level.

#### The walking pad (touch screens)

| Control | What it does |
| --- | --- |
| **▲** | Walk forward. |
| **◀** | Step left. |
| **▼** | Walk back. |
| **▶** | Step right. |
| **Up** | Raise the viewpoint. |
| **Down** | Lower the viewpoint. |
| **Run** | Hold to run. |
| **Take a beamshot** | Hands the view you are looking at to the Beamshot tab (see **How to take a beamshot from the game** below). Same as the key B. |

#### Light meter

The meter reads the light that falls on the surface at the cross-hair. It adds the beam of your light and the light around you.

| Reading | What it shows | Unit |
| --- | --- | --- |
| **lux** (large number) | Illuminance at the cross-hair, from the beam and the surroundings together. A small colour swatch beside it shows the colour of that light. | lx |
| Where line | How far away the surface is, what it is, and the angle between the cross-hair and the beam axis. Or "The cross-hair points at open sky." | m and degrees |
| **Colour temperature** | CCT of the light that arrives at the surface. | K |
| **Duv** | Distance of that light from the black-body curve. | no unit |
| **Ra (colour rendering)** | Colour rendering index of the light. Shows n/a until the first reading is ready, and when it cannot be worked out. | 0 to 100 |
| **S/P ratio** | Scotopic to photopic ratio of the light. | no unit |
| **Surface looks like** | Luminance of the surface in the picture, as the program draws it. | cd/m² |
| Mix line | The share of the beam and of the surroundings, for example "Beam 23.0 lx + surroundings 0.200 lx". It also says "Light off" or "Not lit by the beam here (shadow or turned away)". | lx |

Note: the surroundings count too. In the Throw field with Full moon (0.2 lx) a weak flashlight spot can read only a little more than the moon.

#### Your eyes

This panel shows the state of your simulated eyes. It is the reason for the game: strong light that lands close to you bleaches your eyes, and the far target then looks darker.

| Control or reading | What it shows or does | Unit and range | Default |
| --- | --- | --- | --- |
| **Night vision** (large percentage and bar) | How close your eyes are to full dark adaptation. The bar is green above 80 %, amber from 40 % to 80 % and red below 40 %. | 0 to 100 % | 100 % |
| Line under the bar | "Fully dark adapted", or "Lost 1.3 log units, 20× less sensitive". | log units | |
| Adapted line | The luminance your eyes are adapted to now, and the pupil size. | cd/m² and mm | |
| Pigment line | The share of the pigment that is bleached in the rods and in the cones. | % | |
| Target line | The luminance of the surface at the cross-hair, and how many times it is above your detection threshold now ("far above your threshold", "4.2× above your threshold" or "below your threshold"). | cd/m² | |
| Foreground line | The luminance of what is near you in the view, and how many times it is the target. A high ratio means that the foreground is masking the target. | cd/m² | |
| Recovery line | "Night vision is intact." or how long recovery would take: with the light off, or at the current rate. With time acceleration it also gives the real-time duration. | minutes | |
| Message | "Blinded: N log units of night vision lost. Look away or switch the light off." (more than 2 log units lost, light on). "Spill near you is masking the far target." "Night vision is reduced. Switch the light off and wait." "Night vision is recovering." "Very close to the light: the near field is only approximate here." (closer than 0.8 m). | | |
| **How fast your eyes adapt** | **Real time**, **×10**, **×30** or **×60**. A real eye needs 20 to 30 minutes in the dark. The faster settings speed up only the slow chemistry of the rods and cones (the pigment). The quick neural part always runs in real time. | ×1 to ×60 | **×10** |
| **Reset to dark adapted** | Makes your eyes fully dark adapted at once. | button | |

#### Beam pattern

| Control or reading | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| Polar graph | Intensity of the light you hold against the angle from its axis. A marker shows the angle to the cross-hair while the light is on. | cd | |
| **Linear** and **Log** buttons | The scale of the graph. Linear shows the shape of the hotspot. Log shows the weak spill. | Linear or Log | **Linear** |
| **Compare all six** (check box) | Draws all six lights in one graph, each scaled to its own peak, so that you compare shapes and not brightness. | on or off | off |
| **peak intensity** | The candela at the centre of the beam. | cd or kcd | |
| **throw to 0.25 lx** | The distance at which the centre of the beam gives 0.25 lux. | m | |
| **hotspot (FWHM)** | Full width of the beam at half the peak. | degrees | |
| **% of the light is spill** | The share of the beam outside an angle twice the hotspot. | % | |

#### Compare lights

One row for each of the six lights: the number, the name, the lux that this light would put on the surface at the cross-hair (held the same way), the colour temperature and a bar. The bar is on a log scale from 0.01 lx to 10,000 lx. Click a row to pick up that light. The panel can be folded.

#### Scene

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Scene** | The place you walk in. **Test wall**: a white wall 12 m away with a ColorChecker, a grey card and a Munsell board, posts and crates at 3 to 9 m. **Throw field**: open grass with fence posts at 10 to 70 m, trees from 14 m to 175 m and a white target board at 110 m. **Room corner**: a furnished room 5 m deep with a sofa, table, bookshelf, a person and a ColorChecker; light bounces off the cream walls. **Forest path**: a dirt path through woods, trunks and foliage from 4 m to 115 m, boulders on the track. **Close-up**: a wall 1.2 m away with a ColorChecker. It shows how near-field spill and hotspot size look and how far the eye is pushed. | list | **Throw field** |
| **Light around you** | The light that is there without your flashlight. **None (dark)**, **Starlight, 0.002 lx**, **Full moon, 0.2 lx**, **Deep twilight, 3 lx**, **Sodium street lamp glow, 2 lx** or **Dim room, 15 lx**. Each scene starts with its own value when you choose it. | lx | **Full moon, 0.2 lx** (Throw field) |
| **Air** | How clear the air is. **None (clear air)**, **Light haze, about 10 km visibility**, **Mist, about 2 km visibility**, **Fog, about 200 m visibility** or **Dense fog, about 50 m visibility**. Haze makes the beam visible and scatters light back at you. The key G steps through the options. | list | **None (clear air)** |

#### Advanced settings

This panel is folded at first. Its title carries the hint "hold, view, camera, eye".

**Holding the light**

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Holding the light** | **Hand-held**: the light is in your right hand, a little below your eyes, and points at the spot under the cross-hair. **Headlamp**: the light sits at your head. **On a stand**: the light stays where you put it while you walk around. | list | **Hand-held** |
| **Output level (fine)** | A slider for the output on a log scale. 0 is 100 % (the same as **Turbo**), −1 is 10 %, −2 is 1 %. The left end, −3.3, is about 0.05 %. Each light keeps its own value. | −3.3 to 0, step 0.01 (power of ten of the share of full current) | 0 |
| **Place light here** | Leaves the light standing where it is, pointing the way it points now. Then you can walk around it and look at it from somewhere else. It switches to **On a stand**. | button | |
| **Aim stand at cross-hair** | Points the standing light at the cross-hair. | button | |
| **Reset position** | Puts you back at the start of the scene. Same as the key R. | button | |

**How you see**

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **How you see** | **Eye**: the picture as your eyes see it, with their adaptation. **Camera**: the same scene through a camera; your eyes keep adapting while you look at it. **Light meter**: a false-colour picture of the luminance of the scene in cd/m², on a log scale from 0.001 to 1000, with no eye model. It shows how the beam falls off and where the spill lands. The key V steps through the three. | list | **Eye** |
| **Display exposure** | Makes the picture on the screen brighter or darker by this many EV steps. It changes only how the picture is shown, not your simulated eyes. | EV, −4 to 4, step 0.5 | 0 |
| **Daylight adapted** | Sets your eyes to daylight adaptation, as if you had come out of the sun. | button | |
| **Wait 5 min in the dark** | Lets five minutes pass in complete darkness. Your eyes recover for five real minutes. | button | |

The next fields show only when **How you see** is **Camera**:

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **ISO** | Sensor gain. Higher is brighter and noisier. | 100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600 | 1600 |
| **Shutter** | Exposure time. | 1/8000 s to 240 s | 1/15 s |
| **Aperture** | Lens opening. A smaller f-number lets in more light. | f/1.2 to f/16 | f/2.8 |
| **White balance** | The colour that counts as white. **LED light (as emitted)**, **Daylight 5500 K**, **Tungsten 2856 K** or **Custom (K)**. | list | **LED light (as emitted)** |
| **White balance** (K) | The colour temperature to use with **Custom (K)**. | K, 1500 to 12000, step 100 | 5500 |
| **Tone curve** | How light is squeezed into the picture: **Filmic**, **Plain sRGB** or **Linear (clips)**. | list | **Filmic** |
| **Exposure comp.** | Extra exposure on top of ISO, shutter and aperture. | EV, −6 to 6, step 0.3 | 0 |
| **Vignetting** | Darkening of the corners. 0 is none. | 0 to 1, step 0.05 | 0.25 |
| **Lens glare** | Soft haze around bright light sources. 0 is none. | 0 to 1, step 0.1 | 0.6 |
| **Meter the shutter** | Chooses the shutter time that puts the centre of the view at mid grey. | button | |

**Surroundings**

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Surroundings override** | Type the illuminance of the light around you. It replaces the choice in **Light around you**. Empty means the scene value. | lx, 0 or more | empty ("scene default") |
| **Edit reflectance** | One button for each surface that the scene lets you change (for example Ground, Foliage). It opens the Spectra tab with that reflectance curve, so you can make the grass brighter or the wall black. | button | |

**Picture**

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Field of view (vertical)** | How much you see up and down. The mouse wheel changes it too (zoom). | degrees, 15 to 90, step 1 | 55 |
| **Picture detail** | **Automatic (keeps the frame rate up)**, **Fast** or **Sharp**. Automatic lowers the picture size when your device is too slow. The **Hardware** tab chooses the start value for your device. | list | **Automatic (keeps the frame rate up)** |
| **Show the heads-up display (H)** | Shows or hides the display on the picture. | check box | on |

### Keys and controller

Keys work while the Play tab is open and you are not typing in a text field. They are ignored when Ctrl, Alt or the Command key is held.

| Key | What it does |
| --- | --- |
| W A S D | Walk. Walking speed is 3 m/s. |
| Q and E | Lower and raise the viewpoint. |
| Shift | Run (four times as fast). |
| C | Creep (a quarter as fast). |
| Drag with the mouse, or the arrow keys | Look around. |
| M | Mouse look on or off. The Esc key lets go. |
| Mouse wheel | Zoom (changes the field of view). |
| 1 to 6 (or the number pad) | Pick up that light. |
| X | Go back to the light you held before. |
| F | Light on or off. |
| [ and ] (also − and +) | Output level down or up. |
| G | Change the air. The screen says "Air:" and the new setting. |
| V | Eye, Camera or Light meter view. |
| B | Take a beamshot of this view. |
| R | Reset the position. |
| H | Show or hide the display. |

A game controller works when the browser sees it ("Controller connected" appears). It must report the standard layout.

| Controller | What it does |
| --- | --- |
| Left stick | Walk. Click the stick to run. |
| Right stick | Look around. |
| D-pad up and down | Raise and lower the viewpoint. |
| A | Light on or off. |
| X | Go back to the light you held before. |
| LB and RB | The previous and the next light. |
| LT and RT | Output level down and up. |
| Y | Eye, Camera or Light meter view. |
| Start | Take a beamshot. |

The stick dead zone is 16 %.

### How to …

#### How to compare two lights

1. Pick the first light (key 1 to 6). Aim at a surface and note the **lux** in the **Light meter**.
2. Press the number of the second light. Aim at the same surface from the same place.
3. Or open **Compare lights**: it shows all six at once for the surface at the cross-hair.
4. For the shape of the beams, tick **Compare all six** in **Beam pattern** and switch to **Log**.
5. For a fair comparison of the optics, give the lights the same output: click **Turbo** for each, or use **Set all to full power** in the Lights tab.

#### How to see how much night vision a light costs you

1. Choose **Close-up** in **Scene**. Wait a moment so that your eyes are dark adapted (or click **Reset to dark adapted**).
2. Hold the **Thrower** or the **All-round** light at **Turbo** and point it at the wall.
3. Watch **Your eyes**: the percentage falls, "Lost … log units" grows and the message "Blinded" appears.
4. Press F to switch off. "Recovering: about …" counts down. Use **×30** or **×60** in **How fast your eyes adapt** if you do not want to wait.
5. Try the same with **Moon** or **Low**. The same light at a low level costs much less.

#### How to see what spill does to your view of a far target

1. Choose **Throw field**. The target board is 110 m away.
2. Look at it with the **Thrower**: the hotspot reaches it and the foreground is dark.
3. Switch to the **Flood** and look again. The target line in **Your eyes** says how many times the target is above your threshold, and the foreground line says how bright the near ground is. A high foreground ratio means that spill near you is masking the far target.

#### How to look at your own light from the outside

1. Choose **On a stand** in **Holding the light**, or click **Place light here**.
2. Set **Air** to **Mist, about 2 km visibility** (or press G). The beam is now visible in the air.
3. Walk away and turn around. **Aim stand at cross-hair** points the light at the cross-hair again.

#### How to see the picture through a camera

1. Press V until the status line says "Camera", or choose **Camera** in **How you see**.
2. Open **Advanced settings** and set **ISO**, **Shutter** and **Aperture**. A bright light needs a faster shutter.
3. Click **Meter the shutter** to get a mid grey picture.
4. Change **White balance** to see how the colour of an LED changes with the setting.

#### How to take a beamshot from the game

1. Put yourself where you want the picture, aim the light, and set the scene, the air and the output level.
2. Press B or click **Take a beamshot**.
3. BeamShot opens the Beamshot tab with your position, aim, light, scene, air and eye state. The trace starts at once. If a trace is already running, BeamShot shows a message and you press **Restart** yourself. See [The Beamshot tab](#the-beamshot-tab) for the rest.

### Good to know

- **The live view is a model, not a trace.** When you pick a light, BeamShot first traces its beam in the background, in three steps of more and more photons, into a table of intensity and colour against angle. The graphics card then lights the scene from that table. While this runs, the screen says "Tracing the beam…". The model is good from about 1 m. Closer than about 0.8 m the screen warns you. The Beamshot tab traces the real near field.
- **The numbers in the meter come from the same model.** They are as good as the model: within about 10 % at 1 m and about 25 % at 0.5 m in the checks that were run.
- **Time acceleration affects only the slow part of the eye.** The default **×10** means that the bleaching and recovery of the pigment run ten times faster than real. The quick neural adaptation does not change.
- **The picture can look soft.** **Picture detail** set to **Automatic** lowers the resolution on a slow device. The status line shows the percentage. Use **Sharp** on a fast device, or **Fast** to get a smooth frame rate.
- **What is remembered.** The view, field of view, display, air, picture detail, camera settings and eye speed are saved in your browser, and so are the last scene and your six lights. See [Saved data, files and privacy](#saved-data-files-and-privacy).

### Files this tab reads and writes

The Play tab does not read or write files. It saves its small settings in the browser. The button **Take a beamshot** passes the view to the Beamshot tab, which can save files.

## The Lights tab

### What this tab is for

The Lights tab is where you build the six flashlights of the hotbar. For each light you choose the LED, the reflector, the lens and the gasket from the flashlight-sim library (or from your own saved parts). The tab shows how each choice changes the beam: how far it throws, how wide the hotspot is, how much light goes into spill and what colour the light has.

You can use the simple controls (the two pickers on each card) or open every parameter of the part in your hand. Each change re-traces the beam of that light in the background, so the numbers and plots follow your edit within a moment.

### What you see

- **A top line** with the text "Six flashlights are ready to try…" and the button **Try them in the game**.
- **Six light cards.** Each card has the name of the light, a picker for the LED and a picker for the reflector, a coloured badge for where the LED spectrum comes from, a line with CCT, Ra and Duv, a small spectrum bar, a small polar graph, a few readouts and two buttons.
- **The panel Compare the lights:** one big graph, six chips, a few controls and a table with one row for each light.
- **The folded section Advanced: every part of the light in your hand.** It holds all editors and plots for the one light that is in your hand.

### Controls

#### The top line

| Control | What it does |
| --- | --- |
| **Try them in the game** | Opens the Play tab. |

#### A light card

Each of the six cards works the same way.

| Control or reading | What it shows or does | Unit |
| --- | --- | --- |
| LED picker and reflector picker | Choose another LED or reflector from the library (or from My parts) for this light. The beam is traced again. | list |
| Spectrum badge | Where the LED spectrum comes from: **measured**, **blend**, **typical**, **modelled**, **assumed** or **custom** (see below). Point at the badge for details. | |
| Spectrum line | CCT, Ra and Duv of the LED spectrum, for example "5,000 K · Ra 97 · Duv +0.0011". Ra shows n/a when it cannot be worked out. | K, 0 to 100, no unit |
| **peak intensity** | The candela at the centre of the beam. | cd or kcd |
| **throw to 0.25 lx** | The distance at which the centre of the beam gives 0.25 lux. | m |
| **hotspot FWHM** | Full width of the beam at half the peak. | degrees |
| **lm out of the lens** | The light that leaves the head. | lm |
| **% optical efficiency** | Light out of the head divided by the light of the LED. | % |
| **% of beam is spill** | The share of the beam outside an angle twice the hotspot. | % |
| **Hold this light** | Puts this light in your hand. It then reads **In your hand** and is switched off as a button. The Play tab uses it. | button |
| **Edit every detail** | Holds this light, opens the section **Advanced: every part of the light in your hand** and scrolls to it. | button |

The badge says where the spectrum of the LED comes from. The flashlight-sim library has no spectra, so BeamShot has to supply one for every LED.

| Badge | Where the spectrum comes from |
| --- | --- |
| **measured** | A spectrometer reading (the Nichia 519A, from the colorchecker data). |
| **blend** | Two measured high colour quality LEDs, mixed until they reach the colour temperature in the part name. |
| **typical** | The CIE LED illuminant for the colour temperature in the part name. Most high-power white LEDs look like this (Ra about 77 to 85). |
| **modelled** | A generated phosphor-converted amber (for colour temperatures below 2,400 K). |
| **assumed** | BeamShot had no information and assumed a typical white LED. Replace it in the Spectra tab if you know better. |
| **custom** | A spectrum that you applied yourself, or an LED that you saved as one of My parts. |

#### Compare the lights

| Control or reading | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| Big graph | The intensity of the lights against the angle from the axis. | cd or relative | |
| Six chips (**1 Thrower** to **6 Amber**) | Show or hide that light in the graph. | pressed or not | all shown |
| **Linear** and **Log** buttons | The scale of the graph. | Linear or Log | **Linear** |
| **Scale each light to its own peak** (check box) | On: every light is scaled to its own peak, so you can compare the shapes. Off: absolute candela, so you can compare the strength. | on or off | on |
| **Set all to full power** | Puts every light on its highest output, so the numbers compare at full power. | button | |
| Table | One row for each light. Click a row (or press Enter or Space on it) to hold that light. | | |

The columns of the table:

| Column | Meaning | Unit |
| --- | --- | --- |
| **Light** | The name and number of the light. | |
| **LED** | The LED in this light. | |
| **Reflector** | The reflector in this light. | |
| **Level** | The output level of this light. | % of full current |
| **Out (lm)** | The lumens that leave the lens. | lm |
| **Peak (cd)** | The intensity at the centre of the beam. | cd |
| **Throw (m)** | The throw to 0.25 lx. | m |
| **Hotspot (°)** | The full width at half the peak. | degrees |
| **Spill (%)** | The share of the beam outside twice the hotspot. | % |
| **CCT (K)** | The colour temperature of the light that leaves the head. | K |
| **Ra** | The colour rendering index of that light. | 0 to 100 |

#### Advanced: every part of the light in your hand

This section is folded at first. Its hint says "LED, reflector, lens, gasket, drive, plots". A note at the top says which light you are editing ("You are editing 1 Thrower. Every value below changes only this light…"). To edit another light, click **Hold this light** on its card. The left column holds the editors, the right column holds the results.

**Parts**

| Control | What it does |
| --- | --- |
| LED, Reflector and Gasket pickers | Choose a part. Each list has a group "Library" (29 LEDs, 49 reflectors, 18 gaskets, plus "None" for the gasket) and a group "My parts". |
| Lens preset | **Clear window (library default)**, **No lens (open reflector)**, **Frosted window (10 degree diffusion)**, **Diffuser film (25 degree)**, **Uncoated acrylic (PMMA)**, **AR-coated BK7 glass**, **Plano-convex glass lens (front R 60 mm)** or **Custom values (edited below)**. |
| **Save as mine** | Saves the current values of the LED, the reflector or the gasket as one of your parts. A name field appears. Your parts keep the name you give them. |
| **Reset** | Restores the library values of the part that is selected. |
| **Delete** | Deletes the selected part from My parts. Library parts cannot be deleted. |

Each of the three parts has its own set of the buttons **Save as mine**, **Reset** and **Delete**.

**LED emitter** (the title shows the name of the LED)

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Edit spectrum** | Opens the Spectra tab with the emission spectrum of this LED. | button | |
| **Die length** | Length of the light-emitting area. A bigger source cannot be focused as tightly, so the hotspot widens and the throw falls. | mm, 0.05 or more, step 0.01 | library (Nichia 719A: 2) |
| **Die width** | Width of the light-emitting area. A round die uses only the length. | mm, 0.05 or more, step 0.01 | library (2) |
| **Die shape** | The outline of the emitting area: **square**, **round** or **polygon** (the outline stored with the part). | list | library (square) |
| **Die layout** | **monolithic**: one emitting area. **array**: several dice in rows and columns. | list | library (monolithic) |
| **Rows** | (array only) Number of rows of dice. | 1 to 12, step 1 | library |
| **Columns** | (array only) Number of columns of dice. | 1 to 12, step 1 | library |
| **Die gap** | (array only) Space between the dice. | mm, 0 or more, step 0.01 | library |
| **Gap emission** | (array only) Relative brightness of the phosphor between the dice. | 0 to 1, step 0.05 | 0.5 if the library has none |
| **Package width** | Width of the LED package on the board. | mm, 0.2 or more, step 0.01 | library (3.5) |
| **Package depth** | Depth of the LED package on the board. | mm, 0.2 or more, step 0.01 | library (3.5) |
| **Package height** | Height of the emitting surface above the board. | mm, 0.05 or more, step 0.01 | library (0.88) |
| **Dome diameter** | Diameter of the dome over the die. 0 means no dome (a flat emitter). | mm, 0 or more, step 0.1 | library (0) |
| **Dome index** | Refractive index of the dome material. | 1 to 2.5, step 0.01 | library (1) |
| **Offset X** | Shifts the emitter sideways from the axis of the reflector (a badly centred LED). | mm, step 0.05 | 0 |
| **Offset Y** | The same in the other direction. | mm, step 0.05 | 0 |
| **Emission exponent** | How the emission falls with the angle from the LED axis. 1 is Lambertian (the usual case). Larger values make the emission more forward. | 0.1 to 8, step 0.05 | library (1) |
| **Model** | How the light output is worked out. **Vf and efficacy**: from voltage and efficacy. **Lumens at max current**: from the lumens at the highest current. | list | library value (most LEDs use **Vf and efficacy**) |
| **Max current** | The full current (100 % output). | A, 0.01 or more, step 0.1 | library (1.8) |
| **Max lumens** | (simple model only) Lumens at the maximum current. | lm, 0 or more, step 10 | library |
| **Forward voltage** | (simple model only) The voltage that the LED needs. | V, 0 or more, step 0.05 | library |
| **Vf turn-on** | (advanced model) The voltage where the LED starts to conduct. | V | library (6.009) |
| **Vf scale** | (advanced model) How fast the voltage rises with the current. Voltage = Vf turn-on + Vf scale × ln(current + 1), with the current in A. | no unit, step 0.01 | library (0.962) |
| **Base efficacy** | (advanced model) Lumens per watt at a very low current. | lm/W, 1 or more, step 1 | library (106.1) |
| **Droop factor** | (advanced model) How fast the efficacy falls as the current rises: efficacy = base efficacy × exp(−droop factor × current). Light output = current × voltage × efficacy. | no unit, 0 or more, step 0.001 | library (0.184) |
| **Phosphor path tau** | Wide-angle light crosses more phosphor and turns yellower. 0 switches the effect off. | 0 to 3, step 0.05 | 0 |
| **Blue/yellow split** | The wavelength that divides the LED spectrum into the blue part (from the pump) and the yellow part (from the phosphor). Used when **Phosphor path tau** is above 0. | nm, 440 to 560, step 5 | 490 |

**Reflector** (the title shows the name of the reflector)

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Diameter** | Outer diameter of the reflector at the front. The opening that lets the light out is smaller by twice the wall thickness. | mm, 4 or more, step 0.1 | library (Wildtrail WT90: 91.5) |
| **Depth** | Depth of the reflector from the base to the front. | mm, 2 or more, step 0.1 | library (83.2) |
| **Opening (bore)** | Diameter of the round hole at the bottom of the reflector where the LED sits. | mm, 0 or more, step 0.1 | library (15.8) |
| **Use opening as bore** | On: the bore has the size of **Opening (bore)**. Off: the bore is sized from the footprint of the emitter. | check box | library |
| **Focus offset** | Moves the focus of the paraboloid relative to the emitter plane. A small shift widens the beam and adds spill. | mm, step 0.05 | 0 |
| **Wall thickness** | Thickness of the reflector wall. | mm, 0 or more, step 0.05 | library (1) |
| **Base thickness** | Thickness of the base plate of the reflector. | mm, 0 or more, step 0.05 | library (0.5) |
| **Surface finish** | **Smooth** or **Orange peel** (a surface of small dimples that smooths the beam). | list | library (smooth) |
| **Smooth surface** | (finish Smooth) Reflectivity of the reflector surface. | 0.3 to 1, step 0.005 | library (0.85) |
| **Orange peel surface** | (finish Orange peel) Reflectivity of the reflector surface. | 0.3 to 1, step 0.005 | library |
| **Bore wall** | Reflectivity of the straight wall of the bore. | 0.3 to 1, step 0.005 | library (0.8) |
| **Micro roughness** | (finish Smooth) Height roughness of the surface (RMS). It scatters a small part of the beam. | nm, 0 or more, step 1 | 0 |
| **Correlation length** | (finish Smooth) Typical width of the roughness features. | µm, 1 or more, step 1 | 25 |
| **Dimple pitch** | (finish Orange peel) Distance between the dimples. | mm, 0.1 or more, step 0.05 | library |
| **Dimple depth** | (finish Orange peel) Sag of each spherical dimple. It sets how far the beam is spread. BeamShot starts at 20 µm. The library lists about 140 µm for every reflector. | µm, 0.5 or more, step 0.5 | 20 |
| **Use library value** | (finish Orange peel) Sets **Dimple depth** back to the library value. | button | |
| **Kind** | The coating: **Metal (measured optical constants)**, **Neutral grey (flat reflectivity)** or **Custom reflectance spectrum**. | list | **Metal (measured optical constants)** |
| **Metal** | (kind Metal) **Chromium**, **Aluminium**, **Silver**, **Gold** or **Copper**. The metal gives the colour and the angle dependence. | list | **Aluminium** |
| **Scale to the library reflectivity** | (kinds Metal and Custom) Keeps the catalogue reflectivity as the average and uses the metal or curve only for the colour. | check box | on |
| **Edit reflectance spectrum** | (kind Custom reflectance spectrum) Opens the Spectra tab with the reflectance curve. | button | |
| **Edit coating in Spectra tab** | Opens the Spectra tab with the reflectance curve of the coating. | button | |

**Lens** (the title shows the finish and the refractive index, for example "clear, n=1.52")

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Lens** | **Window or lens** or **None (open reflector)**. | list | **Window or lens** |
| **Material** | Fills in **Index n(d)** and **Abbe number**: **Custom values**, **Crown glass (library default) n=1.52**, **N-BK7 borosilicate n=1.5168**, **Fused silica n=1.4585**, **Acrylic (PMMA) n=1.4917**, **Polycarbonate n=1.5855** or **Dense flint SF11 n=1.7847**. | list | **Crown glass (library default) n=1.52** |
| **Thickness** | Thickness of the window or lens on the axis. | mm, 0.1 or more, step 0.1 | 2 |
| **Index n(d)** | Refractive index for yellow light. | 1 to 2.2, step 0.001 | 1.52 |
| **Abbe number** | How much the index changes with colour (dispersion). A smaller number means more colour fringing. | 15 to 100, step 0.1 | 60 |
| **AR residual** | Share of the uncoated Fresnel reflection that remains. 1 means no coating, 0 means a perfect anti-reflection coating. | 0 to 1, step 0.01 | 0.12 |
| **Net transmission** | Transmission at normal incidence including both surfaces and the glass. Not shown when a transmission spectrum is set. | 0.3 to 1, step 0.005 | 0.98 |
| **Surface** | **Clear**, **Frosted** or **Diffuser film**. | list | **Clear** |
| **Diffusion FWHM** | (Frosted and Diffuser film) How wide the lens spreads a thin ray. | degrees, 0 to 90, step 0.5 | 10 |
| **Front radius** | Radius of the front surface. 0 means flat. A positive value makes the front convex (a lens that focuses). | mm, step 1 | 0 |
| **Conic constant** | Shape of the front surface. 0 is a sphere. | no unit, step 0.05 | 0 |
| **Edit transmission** | Opens the Spectra tab with the transmission curve of the lens. | button | |
| **Clear** | (when a transmission spectrum is set) Removes the spectrum again. | button | |

**Gasket** (the title shows the name of the gasket, or "none"). The fields appear only when a gasket is chosen. A gasket is a ring around the emitter that blocks or reflects stray light.

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Outer diameter** | Outer diameter of the ring. | mm, 0.5 or more, step 0.1 | library |
| **Inner diameter** | Size of the hole around the emitter: the diameter of a round hole, or the side of a square hole (see **Opening shape**). | mm, 0.2 or more, step 0.1 | library |
| **Thickness** | Thickness of the ring wall. | mm, 0 or more, step 0.05 | library |
| **Total height** | Total height of the ring. | mm, 0 or more, step 0.05 | library |
| **Opening shape** | The shape of the hole around the emitter: **round** (a circle) or **square** (a square whose side is the **Inner diameter**). All gaskets of the library are round. | list | library (round) |
| **Reflectivity** | How much light the ring reflects. 0 is a black absorber. | 0 to 1, step 0.05 | library |
| **Specularity** | How mirror-like the ring is. 1 is a mirror and 0 is matt. | 0 to 1, step 0.05 | library |

**Drive** (the title shows the lumens of the LED). The numbers belong to the output level of the light you hold.

| Reading | Meaning | Unit |
| --- | --- | --- |
| **LED luminous flux** | Light output of the bare LED. | lm |
| **Forward voltage** | The voltage over the LED. | V |
| **Electrical power** | Voltage times current. | W |
| **Efficacy** | Lumens per electrical watt (what the LED turns into light, before the optics). | lm/W |

**Beam** (right column). A warning box at the top lists geometry warnings, for example an LED that is wider than the bore.

| Reading | Meaning | Unit |
| --- | --- | --- |
| **beam flux (… % of LED)** | The light that leaves the head and the share of the LED light. | lm |
| **peak intensity** | The candela at the centre. | cd or kcd |
| **throw to 0.25 lx** | The distance at which the centre gives 0.25 lux. | m |
| **hotspot FWHM** | Full width at half the peak. | degrees |
| **width at 10 % of peak** | Full width at a tenth of the peak. | degrees |
| **of beam as spill (beyond 2× hotspot)** | The share of the beam outside twice the hotspot angle. | % |
| **Flux inside 10°** | The light inside a cone of 10°. | lm |
| **Flux inside 30°** | The light inside a cone of 30°. | lm |
| **Hotspot flux** | The light inside the hotspot. | lm |
| **Spill flux** | The light outside twice the hotspot angle. The rest of the beam lies between the two. | lm |
| **Lux at 10 m on axis** | Illuminance on a surface 10 m away on the axis. | lx |
| **Lux at 1 m, 30° off axis** | Illuminance on a surface 1 m away, 30° away from the axis. | lx |

**Head cross-section**

| Control or reading | Meaning | Unit |
| --- | --- | --- |
| Drawing | A cut through the head with traced rays from the emitter. | |
| **Trace again** | Draws a new random set of rays. | button |
| **Focal length f** | Focal length of the paraboloid. | mm |
| **f / D** | Focal length divided by the diameter of the opening. A small number means a deep reflector. | no unit |
| **Reflector depth** | The depth of the reflector. | mm |
| **Aperture diameter** | The opening that lets the light out (diameter minus twice the wall). | mm |
| **Bore radius** | Radius of the bore. | mm |
| **Emitter height above floor** | Height of the emitting surface above the board. | mm |

**Intensity by angle** is a graph of the intensity against the angle from the axis on a log scale, with dashed lines at half of the hotspot width and half of the width at 10 % of the peak. **Beam pattern** is a map of the far-field intensity in log false colour. **Emitted spectrum** compares the spectrum of the beam centre and of the spill with the spectrum of the LED, so you can see colour shifts inside the beam.

### How to …

#### How to swap the LED or the reflector of a light

1. In the card of the light, open the LED picker or the reflector picker and choose another part.
2. Wait a moment. The readouts show the new peak intensity, throw, hotspot and spill.
3. Click **Try them in the game** to see it. The hotbar shows the new names.

#### How to compare lights fairly

1. In **Compare the lights** click **Set all to full power**.
2. Keep **Scale each light to its own peak** on to compare the shapes. Switch it off to compare the strength.
3. Read the table: a high **Peak (cd)** and a long **Throw (m)** mean a thrower. A wide **Hotspot (°)** with a large **Spill (%)** means a flood.
4. Use **Log** to see the weak outer parts of the beam.

#### How to change the shape of a beam

1. Click **Edit every detail** on a card and open **Reflector**.
2. For more throw, make **Depth** larger or **Die length** and **Die width** smaller. For more flood, do the opposite, or use **Focus offset**.
3. Open **Beam**: the new numbers appear. Open **Head cross-section** and click **Trace again** to see the rays.
4. Change **Surface finish** to **Orange peel** to smooth the hotspot. The beam gets wider and the peak lower.

#### How to add a lens, a diffuser or a gasket

1. Open **Parts** and choose a **Lens preset** (for example **Frosted window (10 degree diffusion)**), or open **Lens** and set **Surface**.
2. For a lens that focuses, set **Front radius** to a positive number (for example 60 mm).
3. For a gasket, choose one in the **Gasket** picker. Its fields appear in **Gasket**.

#### How to make your own LED or reflector

1. Choose the library part that is closest to what you want.
2. Change its values in **LED emitter** or **Reflector**.
3. Click **Save as mine** next to the picker, type a name and confirm. The part is now in the group "My parts" of the picker.
4. To give an LED its own spectrum, click **Edit spectrum** and use the Spectra tab (see [The Spectra tab](#the-spectra-tab)).

#### How to read the geometry warnings

When the **Beam** panel shows a warning box, a combination of parts is physically doubtful. Typical examples are an LED that is wider than the bore, or a lens that is too curved for its thickness. The trace still runs, but the result may not be a real flashlight. Library parts were not made to be mixed at random: in a test of 203 combinations, 122 raised a warning.

### Good to know

- **Every change is traced again.** The numbers and plots follow your edit after a moment. While the trace runs, some readouts show "…".
- **Edits belong to the light in your hand.** The six lights are independent. The lights and your edits are remembered in the browser.
- **The library has no spectra.** BeamShot supplies one for every LED and tells you where it comes from (the badge). Open the Spectra tab to replace it with your own measurement.
- **Orange peel depth.** The library says about 140 µm for every reflector. That reads like a default and not like a measurement, so BeamShot uses 20 µm. Click **Use library value** to see the difference.
- **Lens values are assumed.** The library has no lens catalogue. BeamShot uses the library values for index, transmission, finish and diffusion, and assumes a thickness of 2 mm, an Abbe number of 60 and an AR residual of 0.12.
- **The throw is a number, not a promise.** It is the distance where the centre of the beam gives 0.25 lux in clear air. Haze, a dark target and your eyes make the real reach different.

### Files this tab reads and writes

The Lights tab does not read or write files. **My parts** (LEDs, reflectors and gaskets that you saved) and the six lights are kept in your browser (see [Saved data, files and privacy](#saved-data-files-and-privacy)).

## The Spectra tab

### What this tab is for

Every colour in BeamShot comes from a spectrum: how much light (or how much reflectance, or how much transmission) there is at each wavelength from 380 to 780 nm, in steps of 5 nm. The Spectra tab is the editor for these curves. Use it to:

- give an LED its own spectrum (for example from a measurement of your own light),
- change the colour of a reflector coating or the transmission of a lens (a filter),
- change the colour of a surface in the scene (make the grass brighter, make the wall red),
- look up the spectra of standard light sources, colour charts and filters, and
- import and export curves as CSV, text or JSON files.

### What you see

- **The curve editor** (panel **Spectrum**): a graph with wavelength on the horizontal axis. You draw on it with the mouse. Under it are the readouts for the colour of the curve.
- **A column of panels:** **Use this spectrum**, **What to edit**, **Library**, **Generate**, **Adjust** and **Import, export and save**.

You can also open the editor from other tabs: the buttons **Edit spectrum** (LED), **Edit coating in Spectra tab** (reflector), **Edit transmission** (lens) and **Edit reflectance** (scene material) all jump here with the right curve loaded.

### Controls

#### Spectrum

| Control or reading | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| The curve | Drag across the curve to draw. Hold Shift to smooth instead. With the keyboard (the curve must have focus): left and right arrow keys move along the curve, up and down change the value. You can also drop a file onto the curve to import it. | | |
| **Brush** | **Draw** sets the values under the brush. **Smooth** averages them. | Draw or Smooth | **Draw** |
| Brush width (slider) | The width of the brush on the wavelength axis. | nm, 5 to 80, step 1 | 20 |
| **Undo** | Takes back the last change. | button | |
| **Redo** | Puts back a change that you took back. | button | |
| **Reset curve** | Goes back to the curve as it was loaded into the editor. | button | |

For an **emission curve** (light) the readouts are:

| Reading | Meaning | Unit |
| --- | --- | --- |
| Colour swatch | The colour of the light, shown at a fixed brightness. | |
| **CIE x, y** | Chromaticity of the light. | no unit |
| **CCT, Duv** | Colour temperature and distance from the black-body curve. Shows "not near the white locus" when the light is too coloured for these numbers to mean anything (Duv beyond ±0.05). | K, no unit |
| **Colour rendering Ra** | Colour rendering index. A dash when the light is not near white. | 0 to 100 |
| **Scotopic / photopic** | The S/P ratio. | no unit |
| **Efficacy of radiation** | Lumens per optical watt. | lm/W |
| **Peak** | The wavelength of the highest point. | nm |

For a **reflectance or transmission curve** (a surface, a coating or a lens) the readouts are the swatch (how a flat sample with this curve looks under D65 daylight), the **Photopic mean** (the average over what the eye sees), the **Mean 400 to 700 nm** and **Lowest, highest** values, all in %.

If the curve is empty the panel says "The curve is empty. Draw or load a spectrum."

#### What to edit

| Control | What it does |
| --- | --- |
| Target list | Chooses which curve you edit: **LED emission** (the LED of the light in your hand), **Reflector coating: reflectance**, **Lens: transmission**, one **Scene** surface for each material that the current scene lets you change (for example the grass), **Scratch pad: emission** or **Scratch pad: reflectance or transmission**. The scratch pads are free places to draw, look things up and export, without touching any light or scene. |
| **Reload current value** | Throws away your edits and loads the current value of the target again. |

#### Use this spectrum

| Control | What it does |
| --- | --- |
| **Save to my spectra** | Saves the curve in your browser under the name in the field **Name** (see **Import, export and save**). |
| **Apply to the LED** | Uses the curve. The button name follows the target: **Apply to the LED** sets the spectrum of the LED in the light you hold (its badge becomes **custom**). **Apply to the coating** gives the reflector a custom reflectance spectrum. **Apply to the lens** sets the transmission of the lens. **Apply to the scene material** changes that surface in the scene. For a scratch pad the button reads **Keep on the pad** and changes nothing else. |
| **Restore library value** | Undoes **Apply**. For a scene surface the button reads **Remove the override**. Not shown for the scratch pads. |

For the reflector coating target there is one more check box: **Scale to the reflector’s catalogue reflectivity.** It keeps the colour of the curve but uses the library value as the average brightness.

#### Library

| Control | What it does |
| --- | --- |
| Group list | The group of spectra to browse: **Light sources (CIE, fluorescent, LED, HPS, measured)**, **White LED spectra (library)**, **My saved spectra**, **Metals, normal-incidence reflectance**, **ColorChecker patches**, the colour charts (leaves, skin, Dupont, Munsell, foods, clothes, ColorChecker SG) and the colour gels (292 filters). A line under the list says what the group is good for. |
| **Filter by name** | Shows only the entries whose name contains this text. |
| The list | The entries of the group. |
| **Load into editor** | Loads the chosen entry into the curve editor. |

The data come from the colorchecker project (illuminants, LED spectra, colour charts and gels) and from the Rakić metal fits.

#### Generate

Makes a curve from a formula. The list **Generator** depends on the kind of curve.

| Generator | Fields | Unit and range | Default |
| --- | --- | --- | --- |
| **Gaussian line** (light) | **Centre**, **FWHM** | nm, 380 to 780 and 2 to 300 | 520, 30 |
| **Blackbody** (light) | **Temperature** | K, 1000 to 20000, step 10 | 2800 |
| **Daylight (CIE D series)** (light) | **CCT** | K, 4000 to 25000, step 50 | 6500 |
| **Phosphor-converted white LED** (light) | **CCT**, **Pump peak**, **Phosphor peak**, **Phosphor FWHM** | K 2000 to 10000, nm 420 to 480, nm 520 to 640, nm 60 to 200 | 4000, 451, 565, 118 |
| **Equal energy** (light) | none | | |
| **Flat** (surface) | **Value** | 0 to 1, step 0.01 | 0.5 |
| **Edge or step (filter edge)** (surface) | **Edge**, **Width**, **Below the edge**, **Above the edge** | nm 380 to 780, nm 1 to 200, 0 to 1, 0 to 1 | 550, 20, 0.02, 0.9 |
| **Band or notch** (surface) | **Centre**, **FWHM**, **Base**, **Peak** | nm 380 to 780, nm 2 to 300, 0 to 1, 0 to 1 | 550, 40, 0.05, 0.9 |

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Centre** | The middle wavelength of a line or band. | nm, 380 to 780, step 1 | 520 |
| **FWHM** | The full width of a line or band at half its height. | nm, 2 to 300, step 1 | 30 |
| **Share when adding** | (light only) How much of the new curve is mixed into the old one when you press **Add to curve**. | %, 1 to 90, step 1 | 15 |
| **Replace curve** | Replaces the curve in the editor with the generated one. | button | |
| **Add to curve** | (light only) Mixes the generated curve into the current one: the current curve gets the share 100 minus **Share when adding**, the new one gets **Share when adding**. Use it to add a green or red line to an LED. | button | |

#### Adjust

| Control | What it does |
| --- | --- |
| **Normalise** | Scales the curve so that its highest point is 1. |
| **Smooth** | Averages neighbouring points once. |
| **Smooth x4** | The same, four times. |
| **Clamp** | Limits the values to the range 0 to 1 (for light: removes negative values). |
| **Invert** | Turns the curve upside down (1 minus the value). |
| **Clear** | Sets every point to zero. |
| **Multiply** with the field **Multiply by** | Multiplies every point by the number in the field. Default 1.2. For a surface or lens the result stays between 0 and 1. |
| **Shift** with the field **Shift by** | Moves the curve along the wavelength axis by this many nm. Default 10 nm. Positive moves it to longer wavelengths. |

Each of these can be undone with **Undo**.

#### Import, export and save

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Import a CSV, TXT or JSON file** | Reads a spectrum from a file (types .csv, .txt, .tsv, .dat, .spd and .json). See **Files this tab reads and writes** below. | file | |
| Paste field | Paste two columns here: wavelength in nm, then the value. Commas, tabs, spaces or semicolons all work. | text | |
| **Use pasted values** | Reads the pasted text. | button | |
| **Name** | The name of the curve, used for saving and for the file names. | text | |
| **Export CSV** | Saves the curve as a CSV file. | button | |
| **Export JSON** | Saves the curve as a JSON file. | button | |
| **My spectra** list with **Load** and **Delete** | The curves that you saved. **Load** puts one into the editor. **Delete** removes it from your browser. | | |

### How to …

#### How to give an LED your own spectrum

1. Open the **Lights** tab and click **Edit every detail** on the light you want. In **LED emitter** click **Edit spectrum**. (Or open **Spectra** and choose **LED emission** in **What to edit**.)
2. Get the curve in. Either import a file (**Import a CSV, TXT or JSON file**), paste two columns and press **Use pasted values**, load a close library spectrum with **Load into editor**, or make one with **Generate**.
3. Check the readouts: **CCT, Duv**, **Colour rendering Ra** and **Peak**.
4. Click **Apply to the LED**. The card of the light in the Lights tab now has the badge **custom**.
5. To keep the curve for later, type a **Name** and click **Save to my spectra**.

#### How to change the colour of a surface in the scene

1. Choose the scene in the Play tab. In **Advanced settings** click **Edit reflectance** next to the surface, or open the Spectra tab and choose that surface in **What to edit**.
2. Load a ColorChecker patch with **Load into editor**, or draw the curve yourself.
3. Click **Apply to the scene material**. The Play tab and the Beamshot tab use the new colour.
4. Click **Remove the override** to go back.

#### How to put a coloured filter in front of the light

1. Choose **Lens: transmission** in **What to edit**.
2. In **Library** choose a colour gel and click **Load into editor**.
3. Click **Apply to the lens**. The Lights tab shows the changed colour and the lower output.
4. **Clear** in the **Lens** section of the Lights tab removes the filter.

#### How to export a spectrum for another program

1. Choose the curve in **What to edit** (or load it from the **Library**).
2. Type a **Name** and click **Export CSV** or **Export JSON**.

### Good to know

- **The grid is fixed.** Every curve is stored on 81 points, from 380 to 780 nm in steps of 5 nm. Imported curves are resampled to this grid.
- **A light curve is relative.** Only its shape counts. BeamShot scales it to the right number of lumens for the LED.
- **Surface curves are fractions** between 0 and 1.
- **Your curves stay in your browser.** **My spectra** is saved in this browser only.

### Files this tab reads and writes

**Reads** (import by button, drag and drop, or paste):

- **Text, CSV, TSV, DAT or SPD:** one pair of numbers per line, wavelength in nm and then the value. The numbers can be separated by spaces, tabs, commas or semicolons. A decimal comma is accepted. Empty lines, lines that start with # or / and lines that are not numbers (such as a header) are skipped. If the largest wavelength is below 3, the wavelengths are read as micrometres. For surface curves, values that go up to between 1.5 and 100 are read as percent and divided by 100.
- **JSON:** a list of numbers (81 values are read as 380 to 780 nm in 5 nm steps, other lengths are spread evenly over 380 to 780 nm), a list of pairs, a list of objects with a wavelength and a value, an object with the lists under names such as nm and v, or an object that has wavelengths as keys. The name is taken from the field "name" if there is one.
- Outside the range of the data, a light curve is set to zero and a surface curve keeps its end values. The tab tells you how many points it found, their range and what it did.

**Writes:**

- **Export CSV:** a text file `<name>.csv` with four comment lines (the title, the name, the kind and the column names) followed by 81 lines "wavelength_nm,value".
- **Export JSON:** `<name>.json` with the fields name, kind, unit, nm (81 wavelengths) and v (81 values).
- **Save to my spectra:** stores the curve in your browser (see [Saved data, files and privacy](#saved-data-files-and-privacy)).

## The Beamshot tab

### What this tab is for

The Beamshot tab makes the physically exact picture of a view. It follows individual photons from the LED through the optics, off the surfaces of the scene and through the air, and counts the light that reaches the camera. Then it "develops" the picture the way an eye or a camera would. The tab takes minutes to hours for a clean picture, and you can leave it running.

What you can do without tracing again: change the output level, the ambient light, the eye or camera settings and the exposure. What needs a new trace: the position, the aim, the scene, the light (also switching it on or off), the air, the picture size and shape, the number of bounces and the seed.

### What you see

- **The picture**, with a marker where you click to read a pixel.
- **A status line and a progress bar.** For example "Paused at 3,500,000 photons (2 min), noise about 8 %." The noise figure is an estimate of how much speckle is left.
- **Two boxes that appear when needed.** One says that the view, the light or the scene has changed since the render started and that you should press **Restart** (the output level, the ambient light and the eye or camera settings update by themselves). The other lists warnings about the light (the same as in the Lights tab).
- **The buttons** **Render** (**Restart**), **Pause** (**Continue**) and **Discard**, and below them the row **Save** with five buttons.
- **Two panels under the picture:** **Pixel reader** and **Night vision after this view**.
- **Four panels at the side:** **Quality**, **View**, **Light and ambient** and **Develop the picture as**.

### Controls

#### Render, Pause and Discard

| Control | What it does |
| --- | --- |
| **Render** | Starts a trace with the settings of the panels. When a picture exists, the button reads **Restart** and starts again from nothing. |
| **Pause** | Stops the trace and keeps what has been traced. While paused (or when the trace has finished and you raised the photon target) the button reads **Continue** and carries on. |
| **Discard** | Throws the picture away and stops all workers. |

The button **Take a beamshot** in the Play tab opens this tab, copies the view and starts a trace at once. If a trace is already running, you get a message and must press **Restart** yourself.

#### Save

| Button | What it saves | File name |
| --- | --- | --- |
| **Picture (.png)** | The picture as shown, through the eye or camera model. | `BeamShot-<scene>-<view>-<width>x<height>.png` |
| **HDR (.hdr in a .zip)** | The scene luminance as a Radiance RGBE picture, without any eye or camera model. A README.txt tells you how to get cd/m². | `BeamShot-<scene>-<view>-<width>x<height>-hdr.zip` |
| **Settings (.json)** | Everything needed to repeat this render, including the flashlight and the scene materials. | `BeamShot-<scene>-<view>-<width>x<height>-settings.json` |
| **Pixel spectrum (.csv)** | The spectral radiance per 10 nm band of the pixel that you read, as the mean of the 5×5 pixels around it. Only active after you clicked the picture. | `BeamShot-pixel-<x>-<y>-mean5x5.csv` |
| **Spectral image (.zip)** | The spectral radiance of every pixel in 41 bands from 380 to 780 nm, as 32-bit floats, with a meta.json. The button shows the size in MB. | `BeamShot-<scene>-<view>-<width>x<height>-spectral.zip` |

In the file names `<scene>` is wall, field, room, forest or close, and `<view>` is eye, camera or meter. See **Files this tab reads and writes** for the formats.

#### Pixel reader

Click the picture to read a pixel. The values are the mean of the 5×5 pixels around the pixel. The graph shows the spectrum of that pixel: the total (solid), the flashlight part (dashed) and the ambient part (grey dotted).

| Reading | Meaning | Unit |
| --- | --- | --- |
| **Pixel** | The position in the picture. | x, y in pixels |
| **Luminance** | The luminance of the scene at that pixel, without any eye or camera model. | cd/m² |
| **Scotopic luminance** | The same, weighted for night vision. | cd/m² |
| **Chromaticity x, y** | The colour of the light that comes from that pixel. | no unit |
| **Colour temperature** | The CCT of that light, or "not near white". | K |
| **Light from** | How much of the light comes from the flashlight and how much from the ambient light, for example "62 % flashlight, 38 % ambient". | % |
| **Visible to this eye** | Whether the eye, as it is adapted after this view, can see that pixel: "far above the eye's threshold", "4.2× above the eye's threshold" or "below the eye's threshold (0.42×)". | |

#### Night vision after this view

This panel tells you what the view cost your eyes. It follows the eye model through the view and shows the state at the end.

| Reading | Meaning | Unit |
| --- | --- | --- |
| **Field (photopic / scotopic)** | The luminance of the whole view that the eye adapts to, for day vision and for night vision. | cd/m² |
| **Eye adapted to** | The luminance that the cones are adapted to at the end. | cd/m² |
| **Pupil** | The size of the pupil at that luminance. | mm |
| **Pigment bleached** | How much of the pigment is bleached, in the rods and in the cones. | % |
| **Night vision lost** | How much less sensitive the rods are than when fully dark adapted: "none", or "1.3 log units (20× less sensitive)". | log units |
| **Detection threshold** | The smallest luminance the rods can detect now, and the same value for a fully adapted eye. | cd/m² |
| **Back within 0.3 log units** | How long in the dark until the threshold is within 0.3 log units (2 times) of the fully adapted value: "not lost", a time, or "more than 30 min in the dark". | min |

The small graph shows the detection threshold over thirty minutes in the dark after this view. The higher the curve starts, the more night vision this view cost.

#### Quality

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Size** | The width of the picture. | **320**, **480**, **640** or **800** px wide | 480 |
| **Shape** | The shape of the picture: **16:9 (as in the game)**, **16:10**, **3:2 (camera)**, **4:3** or **Square**. | list | 16:9 |
| **Photons to trace** | How many photons to follow: **2 M photons (draft)**, **20 M photons (good)**, **200 M photons (fine)**, **2 G photons (very fine)** or **Until I stop it**. One processor core traces about 100 to 300 thousand photons per second. A few million photons give a draft. A beam that lights a distant target in a few pixels needs hundreds of millions. | list | 20 M photons (good) |
| **Light bounces** | How many surfaces a photon may touch. 1 is direct light only. Each extra bounce adds light that has already bounced off a surface or scattered in the air. | 1 to 12, step 1 | 4 |
| **Workers** | Background threads that trace photons. More threads are faster and use more memory. A line under the panel says how much memory the trace needs. | 2 to 16, step 1 | your processor threads minus 1 when you have 4 or more (at most 8), otherwise the number of threads (at least 2) |
| **Random seed** | Sets the random choices. The same seed and settings give the same picture. | 1 to 99999, step 1 | 1 |
| **Air** | **None (clear air)**, **Light haze, about 10 km visibility**, **Mist, about 2 km visibility**, **Fog, about 200 m visibility** or **Dense fog, about 50 m visibility**. | list | **None (clear air)** |

#### View

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| Scene line | Shows the scene that is used. You choose the scene in the Play tab. | | |
| **Use the game view** | Takes the position, aim, light and eye state from the Play view. | button | |
| **x**, **height y**, **z** (camera) | Where your eyes are. | m | 0, 1.6, 0 |
| **Turn (yaw)** | Which way the camera looks. 0° looks along +z, 90° along +x. | degrees | 0 |
| **Tilt (pitch)** | Up (positive) or down (negative) from level. | degrees, −89 to 89, step 1 | 0 |
| **Vertical field of view** | How much the camera sees up and down. | degrees, 10 to 120, step 1 | 55 |
| **x**, **height y**, **z** (flashlight) | Where the centre of the lens is. | m | 0.22, 1.22, 0.3 |
| **Aim turn (yaw)** | Which way the flashlight points. | degrees, step 0.5 | −0.11 |
| **Aim tilt (pitch)** | Up (positive) or down (negative) from level. | degrees, −89 to 89, step 0.5 | 0.2 |

The panel has two groups: **Camera (your eye position)** and **Flashlight (lens centre) and where it points**. The default numbers are the ones that the game gives when you have not moved. If you change a number by hand, the picture is marked as out of date until you press **Restart**.

#### Light and ambient

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Light on** | Switches the flashlight on or off. With the light off you get only the ambient light. Needs a new trace. | check box | on |
| **Output** | **Turbo**, **High**, **Medium**, **Low** or **Moon** (100, 40, 10, 2 and 0.3 % of the full LED current). | list | **Turbo** |
| **Output level** | Fine control of the output on a log scale. 0 is 100 %. | −3.3 to 0, step 0.01 | 0 |
| **Ambient light** | The light around you: **None (dark)**, **Starlight, 0.002 lx**, **Full moon, 0.2 lx**, **Deep twilight, 3 lx**, **Sodium street lamp glow, 2 lx** or **Dim room, 15 lx**. | list | **Full moon, 0.2 lx** |
| **Ambient override** | Type the illuminance of the ambient light. It replaces the list. | lx, 0 or more | empty |

The output level and the ambient light are applied after tracing, so you can change them without starting over.

#### Develop the picture as

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Eye**, **Camera**, **Light meter** buttons | How the picture is shown: through an eye, through a camera or as a false-colour luminance map. | list | **Eye** |
| **Eyes before this view** | The state of the eyes before they see this view: **Fully dark adapted**, **Adapted to daylight**, **As at the end of the game** (the state in the Play tab) or **Adapted to a luminance…**. | list | **Fully dark adapted** |
| **Adapted to** | (only for **Adapted to a luminance…**) The luminance the eyes are adapted to. | cd/m², above 0 | 1 |
| **Time looking at this view** | How long the eyes look at the view before the picture is taken. The eye adapts to the scene for this long. 0 is the first instant. | s, 0 to 3600, step 5 | 10 |
| **Display exposure** | Makes the picture brighter or darker on the screen. | EV, −6 to 6, step 0.5 | 0 |
| **Veiling glare** | Stray light in the eye that lifts the black level around bright areas. | check box | on |
| **Rod noise** | The grain of night vision in a very dark view (a stylised effect). | check box | on |

The next fields show only for **Camera**:

| Control | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Camera** | The sensor: **Nikon D5100**, **Sigma SD1 Merrill (Foveon X3)**, **Nikon D70** or **onsemi AR0132AT (automotive)**. Each has its own colour response. | list | **Nikon D5100** |
| **ISO** | Sensor gain. | 100 to 25600 | 1600 |
| **Shutter** | Exposure time. | 1/8000 s to 240 s | 1/15 s |
| **Aperture** | Lens opening. | f/1.2 to f/16 | f/2.8 |
| **White balance** | **LED light (as emitted)**, **Daylight 5500 K**, **Tungsten 2856 K** or **Custom (K)**. | list | **LED light (as emitted)** |
| **White balance** (K) | The temperature for **Custom (K)**. | K, 1500 to 12000, step 100 | 5500 |
| **Tone curve** | **Filmic**, **Plain sRGB** or **Linear (clips)**. | list | **Filmic** |
| **Exposure comp.** | Extra exposure. | EV, −6 to 6, step 0.3 | 0 |
| **Vignetting** | Dark corners. | 0 to 1, step 0.05 | 0.25 |
| **Lens glare** | Haze around bright lights. | 0 to 1, step 0.1 | 0.6 |
| **Meter the shutter** | Picks the shutter that puts the centre of the picture at mid grey. | button | |

These camera settings are the same as in the Play view. Sensor noise is simulated from the number of photons that reach each pixel. For **Light meter** the picture is a false-colour map of the scene luminance on a log scale from 0.001 to 1000 cd/m², with no eye model.

### How to …

#### How to make a first beamshot

1. In the Play tab, go to a place, aim the light and choose the scene, the air and the output.
2. Press B or click **Take a beamshot**.
3. The Beamshot tab opens and the trace starts. The first picture appears within seconds and gets cleaner as photons are added.
4. Watch the noise figure in the status line. When it is low enough, click **Picture (.png)**.

#### How to get a cleaner picture

1. Choose more photons in **Photons to trace**, or **Until I stop it** and press **Pause** when the picture is good.
2. Press **Continue** after raising the photon target to add to the same picture.
3. A beam that lights a distant target in only a few pixels needs hundreds of millions of photons. Use a smaller **Size** to get more photons into each pixel.
4. Raise **Workers** if you have more processor cores.

#### How to see the same view through an eye, a camera and a meter

1. After the trace, click **Eye**, **Camera** and **Light meter** in **Develop the picture as**. The trace does not run again.
2. For the eye, try **Fully dark adapted** and then **Adapted to daylight** in **Eyes before this view**. The difference is what a bright place before the shot costs you.
3. For the camera, change **ISO**, **Shutter** or **Aperture**, or click **Meter the shutter**.

#### How to see what a view cost your night vision

1. Make the beamshot with **Eyes before this view** set to **Fully dark adapted**.
2. Read **Night vision after this view**. **Night vision lost** and **Back within 0.3 log units** give the cost. The small graph shows how the threshold comes back in the dark.
3. Use **Time looking at this view** to see the difference between a glance (10 s) and staring at the light (a minute or more).

#### How to read and save the spectrum of a pixel

1. Click the pixel in the picture. The marker shows where it is.
2. Read **Luminance**, **Chromaticity x, y**, **Colour temperature** and **Light from**. The graph shows the spectrum.
3. Click **Pixel spectrum (.csv)** to save it.

### Good to know

- **Traced pictures are noisy at first.** The noise falls as the square root of the number of photons. The estimate in the status line comes from comparing two halves of the workers.
- **The trace is physical.** Light bounces, haze and the real near field of the head are included. The live view in the Play tab is a faster model of the same thing.
- **The units are real.** Luminance is in cd/m² and spectral radiance is in W per m² per sr per nm.
- **Memory.** A larger size and more workers need more memory. The line in **Quality** tells you the amount, and BeamShot lowers the number of workers when it would be too much.
- **Closing the page loses the picture.** Save what you want to keep.

### Files this tab reads and writes

The Beamshot tab does not read files. It writes five kinds of file (see the table under **Save**).

- **Picture (.png):** the developed picture.
- **HDR (.hdr in a .zip):** `<name>.hdr` is a Radiance RGBE picture in linear sRGB primaries. The header says EXPOSURE=0.01, so the luminance in cd/m² is (0.2126 R + 0.7152 G + 0.0722 B) divided by 0.01. The picture has no eye or camera model. The zip also holds a README.txt.
- **Settings (.json):** the image size, the tracing settings (photons, bounces, air, seed, workers, time, noise estimate), the view and the light, the development settings (view, eye, camera), and the flashlight and scene materials.
- **Pixel spectrum (.csv):** the first line is the header `wavelength_nm,flashlight_W_m2_sr_nm,ambient_W_m2_sr_nm,total_W_m2_sr_nm`, followed by one line for each 10 nm band from 380 to 780 nm (41 lines).
- **Spectral image (.zip):** `<name>.f32` holds 32-bit little-endian floats in row-major order from the top left. The index is (y × width + x) × 41 + band. The unit is W m⁻² sr⁻¹ nm⁻¹ (flashlight plus ambient light). `meta.json` gives the width, height, wavelengths, unit, layout, photon count and the settings.

## The Hardware tab

### What this tab is for

BeamShot uses your graphics card for the live view in the Play tab and your processor for the traced pictures. The Hardware tab tests both by really using them, measures how fast they are, and chooses how sharp the picture of the Play tab can be on your device. It also shows what the browser reports about your screen and controls. You can copy or save a report if you need help.

The quick part of the check (the graphics tests and the speed test) runs by itself the first time you open the Play tab on a device. The full check adds the processor test, the refresh rate and the input tests.

### What you see

- **A row of four tiles** at the top: the graphics card (or "Software renderer"), the picture quality that was chosen, the processor and the screen.
- **Warning notes** when something needs your attention (for example "The live 3D view needs WebGL2", or "The browser is drawing in software").
- **Panels:** **Hardware check**, **Graphics tests**, **Speed test**, **Processor**, **Screen and controls** and the folded panel **Everything the browser reports**.

### Controls

#### Hardware check

| Control or reading | What it does | Unit and range | Default |
| --- | --- | --- | --- |
| **Run the full check again** | Runs all checks again: the screen refresh rate, the graphics tests, a test frame, the speed test at several picture sizes and the processor test. It takes a little while, and a bar shows the step. | button | |
| **Copy report** | Copies a text report of everything the check found to the clipboard. | button | |
| **Save report** | Saves the same report as the file `BeamShot hardware report.txt`. | button | |
| Graphics tile | The graphics card, and whether it draws in hardware ("graphics card") or in software ("drawing in software, no graphics card"). | | |
| Quality tile | The share of full sharpness chosen for the Play view, the time per frame and the quality level, for example "25 % sharp · 39.8 ms, picture quality chosen: Basic". Before the speed test it says "picture quality not measured yet". | % and ms | |
| Processor tile | The number of threads, and after the full check the photons per second. | threads | |
| Screen tile | The screen size in pixels, the refresh rate and the scaling. | | |
| **Picture detail** | The same setting as in the Play tab: **Automatic (chosen for this device)**, **Fast** or **Sharp**. | list | **Automatic (chosen for this device)** |

The quality levels are **Basic** (the browser draws in software), **Low**, **Medium**, **Good**, **High** and **Ultra** (a large picture). A line under the buttons says what was chosen: the start sharpness of the Play view, whether the picture may be large, and the size of the shadow map.

#### Graphics tests

One row for each test, with a chip, the name of the test, a line of detail and the time it took. The chip says **Works**, **Limited**, **Skipped** or **Fails**.

| Test | What it checks |
| --- | --- |
| **WebGL2 graphics** | That the browser can open a WebGL2 context, and which one. |
| **Floating point picture buffer (32 bit)** | That the card can store and read back exact 32-bit numbers. The live view keeps the light of the picture in such a buffer. |
| **Floating point picture buffer (16 bit)** | The same for 16-bit numbers. |
| **One-channel float buffer (shadow map)** | That a one-channel float buffer works. The shadow map uses it. |
| **Depth buffer (32 bit float)** | That a floating-point depth buffer works. |
| **Large textures** | The biggest texture the card accepts. |
| **Shader precision** | That shaders use full 32-bit numbers. |
| **Reading results back without stalling** | That the picture can be read back while drawing goes on. BeamShot reads the luminance of the view this way for the eye model. |
| **Extra features** | A list of useful extras: a GPU timer, parallel shader compile and the number of extensions. |
| **The game’s shaders build and link** | That the shaders of the Play tab compile on this card. |
| **A test frame draws** | That the scene, the shadows, the haze and the eye pass run without a graphics error. |
| **The eye model can read the picture** | That the luminance of the centre of the view can be read back. |
| **The picture shows something** | That the test frame is not black or flat. |

#### Speed test

The speed test draws the game at several picture sizes and times each one.

| Column | Meaning | Unit |
| --- | --- | --- |
| **Sharpness** | The picture size as a share of the full size. | % |
| **Time per frame** | How long one frame took. | ms |
| **Speed** | The same as frames per second, with a bar (green is fast enough, amber is slower, red is too slow). The row that was chosen is highlighted. | fps |

Under the table a line gives the fitted cost: a fixed time for every frame plus a time for a full-size picture. The target frame time is 11.5 ms, which leaves room for 60 frames per second.

#### Processor

| Reading | Meaning |
| --- | --- |
| **Threads reported** | How many threads the processor has, as the browser tells. |
| **Memory reported** | The memory in GB, if the browser tells it. |
| **Background workers** | Whether the browser can run the tracing workers ("available"). If not, tracing runs inside the page and is slower. |
| **One worker** | Photons per second of one worker (after the full check). |
| Workers together | Photons per second of all workers, and how close that is to perfect scaling. |
| **Speed test** | Says when the processor test runs: by itself a few seconds after the first start, or with the full check. |

#### Screen and controls

| Control or reading | What it does or shows |
| --- | --- |
| **Screen** | The screen in pixels, the window size and the scaling. |
| **Refresh rate** | Measured by the full check, in Hz. |
| **Colour** | The colour range of the screen (sRGB or wide), whether it can show HDR, and whether reduced motion is requested. |
| **Pointer** | Mouse, trackpad or touch. |
| **Mouse look (pointer lock)** | Whether mouse look works. It needs a click, so use the button. |
| **Test mouse look** | Tries mouse look. |
| **Full screen** | Whether full screen works. It needs a click, so use the button. |
| **Test full screen** | Tries full screen. |
| **Controllers** | The game controllers that the browser sees. Connect one and press a button on it if it says "No controller found". |

#### Everything the browser reports

A folded panel (hint "limits and extensions") with the graphics renderer string and the limits and extensions of WebGL2. It is for people who need to send a precise report.

### How to …

#### How to run the full check

1. Open the Hardware tab and click **Run the full check again**.
2. Wait for the bar to finish. Do not switch to other programs, because that can slow the tests.
3. Read the tiles and the notes. If a test fails, the note says what to do.

#### How to make the Play view faster

1. Check the first tile. "Software renderer" means the browser does not use your graphics card. Turn on hardware acceleration in the browser settings and restart the browser.
2. Set **Picture detail** to **Fast**, or let **Automatic (chosen for this device)** choose.
3. Close other tabs and programs that use the graphics card.
4. Run **Run the full check again** to see the new speed.

#### How to send a report when something does not work

1. Click **Save report** (or **Copy report**).
2. Send the text with a description of what you did.

### Good to know

- **The result is remembered** for this device in the browser (under the name `beamshot.hw`). It is used again until the device changes (another graphics card, another screen). Then the quick check runs again by itself.
- **Skip does not save.** If you press **Skip** on the first-start screen, BeamShot uses safe settings for this visit and does not remember them. The check runs again next time.
- **Software drawing is slow, not broken.** Without a graphics card the Play tab still works at a reduced picture size (it starts at a low sharpness, for example 25 % to 40 %).
- **No WebGL2.** The Lights, Spectra and Beamshot tabs still work. The Beamshot tab traces on the processor.

### Files this tab reads and writes

It writes one file: **Save report** gives `BeamShot hardware report.txt` (plain text). It keeps its result in your browser.

## The Help tab

### What this tab is for

The Help tab shows this manual inside the program, so you can read about a control while you look at it.

### What you see

- **A contents list** with every chapter and section of the manual. The chapter that you are reading is highlighted. On a narrow screen the list starts closed.
- **A search field.**
- **The manual**, with the same chapters as this text.
- **A round ? button** at the top right of every other tab. It opens the manual at the chapter of the tab you are on. On the Help tab it is hidden, and a button **Back to** the previous tab takes its place.

### Controls

| Control | What it does |
| --- | --- |
| **Search the manual** | Type one or more words. Only the sections that contain all the words stay in the list, and the words are highlighted. The line under the field says how many sections match. Clear the field to see everything again. |
| **Contents** | The list of chapters and sections. Click one to jump to it. |
| **Back to** (the name of the tab) | Goes back to the tab you came from. |
| **?** (in the page header) | Opens the Help tab at the chapter of the current tab. |
| Links in the text | Move to another place in the manual. They do not change the address of the page. |

### How to …

#### How to find the explanation of a control

1. Press **?** on the tab you are using. The manual opens at its chapter.
2. Or open the Help tab and type the name of the control in **Search the manual**, for example "orange peel" or "Shutter".

### Good to know

- The text is made from the file `docs/MANUAL.md` of the source code when the page is built. If the page was built without that file, the tab says that the manual is not part of this build.
- The text uses the same names as the screen. Names of buttons and fields are in bold.

### Files this tab reads and writes

None.

## The About tab

### What this tab is for

The About tab tells you what BeamShot does, how the simulation works, what has been checked and what is left out, where the data come from and under which licence BeamShot is released.

### What you see

| Panel | What it holds |
| --- | --- |
| **What BeamShot does** | A short description of the program and of each tab. |
| **How the simulation works** | Five short sections: **Light source and optics**, **Scene and traced picture**, **Live view**, **Eye** and **Camera**. |
| **Accuracy and limits** | **What has been checked** (the tests that were run on the same code) and **Keep in mind** (the LED spectra, the lens values, orange peel, part pairings, haze, the eye model, what is left out and the speed). |
| **Credits and licences** | The projects and papers that BeamShot builds on, the licence (AGPL-3.0) and the folded list **Sources behind the spectral tables**. |
| **Keys and controller in the Play tab** | The same table of keys as in this manual. |
| **Saved files** | The files that BeamShot can write. |
| **Privacy** | What stays on your computer. |

### Good to know

- When the page is built by GitHub Actions, the credits link to the source repository and to the exact commit. A page built by hand shows no link.
- The About tab is the short version of the physics. The developer file `docs/PHYSICS.md` gives the equations and the assumptions.

### Files this tab reads and writes

None.

## Saved data, files and privacy

### What is kept in your browser

BeamShot keeps a few small records in the local storage of your browser. All names begin with `beamshot.`. Nothing is sent anywhere.

| Name | What it holds | Changed by |
| --- | --- | --- |
| `beamshot.user` | Your own parts (LEDs, reflectors, gaskets) and your saved spectra. | **Save as mine**, **Delete** (Lights tab). **Save to my spectra**, **Delete** (Spectra tab). |
| `beamshot.slots` | The six lights: which parts they use, their output level and their edits. | Every change in the Lights tab and the output buttons in the Play tab. |
| `beamshot.playprefs` | Play tab settings: the view (eye, camera, meter), field of view, display on or off, air, picture detail, camera settings and the eye speed. | The controls in the Play tab. |
| `beamshot.scene` | The scene that you chose last. | **Scene** in the Play tab. |
| `beamshot.renderprefs` | Beamshot tab settings: size, shape, photons, workers, bounces, air, view and the eye and camera choices. | The controls in the Beamshot tab. |
| `beamshot.hw` | The result of the hardware check for this device: tests, speed points, processor and screen. | The Hardware tab and the first start. |
| `bs_probe` | A test value that the hardware check writes and removes at once, to find out whether storage works. | The hardware check. |

Things to know:

- Another browser, another computer, a private window and another address (for example a copy of the file on your disk and the page on GitHub Pages) each have their own, separate records.
- Clearing the site data of the page deletes all of the above, including **My parts** and **My spectra**.
- If the browser blocks storage, BeamShot still works. It just forgets everything when you close the page.

To start fresh, clear the site data of the page in the browser settings. Or delete the entries that start with `beamshot.` in the developer tools of the browser (the Application or Storage tab, Local storage).

### Files you can save

| File | From | Chapter |
| --- | --- | --- |
| Picture, `.png` | Beamshot tab, **Picture (.png)** | [The Beamshot tab](#the-beamshot-tab) |
| Scene luminance, `.zip` with a Radiance `.hdr` and a README | **HDR (.hdr in a .zip)** | [The Beamshot tab](#the-beamshot-tab) |
| Spectral image, `.zip` with a `.f32` and a `meta.json` | **Spectral image (.zip)** | [The Beamshot tab](#the-beamshot-tab) |
| Pixel spectrum, `.csv` | **Pixel spectrum (.csv)** | [The Beamshot tab](#the-beamshot-tab) |
| Render settings, `.json` | **Settings (.json)** | [The Beamshot tab](#the-beamshot-tab) |
| Spectrum, `.csv` or `.json` | Spectra tab, **Export CSV** and **Export JSON** | [The Spectra tab](#the-spectra-tab) |
| Hardware report, `.txt` | Hardware tab, **Save report** | [The Hardware tab](#the-hardware-tab) |

The browser may ask where to save each file. When BeamShot runs inside another page (for example a published page that holds it), that page may ask you to confirm each save.

### Files you can load

Only spectra: the Spectra tab reads `.csv`, `.txt`, `.tsv`, `.dat`, `.spd` and `.json` files, by button, by drag and drop onto the curve, or by pasting the text. BeamShot cannot load pictures, render settings or the other files above.

### Privacy

- Everything runs in your browser. The live view uses your graphics card. The tracer runs in web workers on your own processor. Nothing that you load or edit is uploaded.
- The hardware check reads what the browser reports about your graphics card, processor, screen and controllers, and keeps the result in your browser.
- The only outside request that the page makes is for two fonts (Inter and IBM Plex Mono) from Google Fonts. Without them the page uses fonts that are already on your computer.
- The place that serves the page, for example GitHub Pages, sees the usual web request for the page, like for any other page. BeamShot adds nothing to it.

## Troubleshooting

| What you see | Why | What to do |
| --- | --- | --- |
| **The live 3D view cannot run here** in the Play tab | The browser has no WebGL2, or the window does not allow it, or the view stopped after repeated errors. | Click **Open Beamshot** (it does not need WebGL2). To fix the Play tab: turn on hardware acceleration, update the browser and the graphics driver, or try another browser. The Hardware tab shows the reason. |
| The Play view is slow or choppy | The graphics card is slow, or the browser draws in software. | Set **Picture detail** to **Fast**. Open the Hardware tab and click **Run the full check again**. Turn on hardware acceleration. Close other tabs. |
| The picture is very dark in the Play tab | In the dark, your simulated eyes see little, like real eyes. | Raise **Display exposure**, switch to **Camera** (press V) and click **Meter the shutter**, or switch to **Light meter** to see the luminance. Choose a brighter **Light around you**. |
| The picture goes white and then dark when you switch the light on | Your eyes adapt to the bright light and lose night vision. This is the point of the game. | Watch **Your eyes**. Lower the output, point the light away from near walls, or use a light with less spill. |
| The numbers show "…" or "Tracing the beam…" | The beam of the light is being traced in the background. | Wait a moment. It takes longer for a new part or after a big edit. |
| **Ra (colour rendering)** shows n/a | The first reading is not ready, or the light is too coloured for a meaningful Ra. | Wait a moment. For amber or coloured lights Ra has no meaning. |
| "Very close to the light: the near field is only approximate here." | You are closer than about 0.8 m to a surface. | Step back, or make a beamshot. The Beamshot tab traces the real near field. |
| Keys do nothing | The Play tab is not open, the focus is in a text field, or Ctrl, Alt or Command is held. | Open the Play tab, click the picture, release the other key. |
| "Mouse look is not available in this window" | The page runs in a frame that does not allow it, or the browser has no mouse look. | Use the arrow keys or drag to look. Open the page in its own window. |
| "Full screen is not available in this window" | The page runs in a frame that does not allow full screen. | Open the page in its own window. |
| The traced picture is noisy | Too few photons. | Choose more **Photons to trace**, or **Until I stop it**, and press **Continue**. See [The Beamshot tab](#the-beamshot-tab). |
| The Beamshot tab does not start | A trace is already running. | Press **Restart**. |
| The picture is marked as out of date | The view, the light or the scene changed after the trace started. | Press **Restart** to trace the new view. Changes of output, ambient light, eye and camera do not need it. |
| The Beamshot tab says it reduced the workers | The picture and the workers need more memory than the budget. | Choose a smaller **Size**, or accept fewer workers. |
| "Could not read that spectrum" or "No wavelength and value pairs were found" | The file has no two numeric columns. | Check the file in a text editor. See **Files this tab reads and writes** in [The Spectra tab](#the-spectra-tab). |
| Files do not save | The browser blocked the download, or the page that holds BeamShot needs your confirmation. | Allow downloads for the page. Confirm the save when asked. |
| **My parts** or **My spectra** are gone | Browser data was cleared, you use a private window, or you opened another copy of the page. | Parts and spectra are stored per browser and per address. Export spectra and keep the settings files (see Workflow 8). |
| Colours look wrong in the camera view | The white balance does not fit the light. | Try **LED light (as emitted)**, **Daylight 5500 K**, **Tungsten 2856 K** or **Custom (K)**. |
| A controller is not found | The browser sees it only after a button press. | Connect it and press a button on it. |
| The page looks plain, or the font is different | The page could not load its two fonts. | Nothing is wrong. BeamShot uses system fonts when it is offline. |

## Where to go next

This manual is for people who use BeamShot. If you want to know how it is built, why it was made this way and how to improve it, read the developer documents in the folder `docs` of the source code:

| File | What it holds |
| --- | --- |
| `docs/README.md` | An index of all documents and the order to read them. |
| `docs/DEVELOPER.md` | The overview for new developers: architecture, the map of the repository, how to run, build and test, the rules of the code and the traps to avoid. |
| `docs/PHYSICS.md` | The model: equations, units, assumptions and what is left out. |
| `docs/ENGINE.md` | The calculation engine, file by file. |
| `docs/INTERFACE.md` | The interface, the graphics code and the hardware check, file by file. |
| `docs/DECISIONS.md` | Why things are done this way: the decision log and the history of the project. |
| `docs/ROADMAP.md` | Ideas for improvements, with the effort and the risk of each. |
| `docs/API.md` | A list of every function and data item of the engine and the interface. It is made by a script. |
| `docs/PUBLISHING.md` | How to put the page on GitHub Pages. |
| `docs/MANUAL.md` | This manual, as one text file. The Help tab shows it. |
