/* BeamShot interface, part 4: the Lights tab.
   Six light cards (LED and reflector pickers, spectrum badge, small polar graph), a compare table and a big polar graph. Under "Advanced" sit the
   detailed editors of the light in your hand: every LED, reflector, lens, gasket and drive value, the head cross-section and the beam plots. */
(function () {
'use strict';
const UI = window.UI, BS = window.BS, h = UI.h, $ = UI.$;

const LENS_PRESETS = {
  clear: { label: 'Clear window (library default)', v: { kind: 'window', thickness_mm: 2, n_d: 1.52, abbe: 60, ar: 0.12, net_T: 0.98, finish: 'clear', diffusion_fwhm_deg: 10, front_radius_mm: 0, conic: 0, spectrum: null } },
  none: { label: 'No lens (open reflector)', v: { kind: 'none' } },
  frosted: { label: 'Frosted window (10 degree diffusion)', v: { kind: 'window', thickness_mm: 2, n_d: 1.52, abbe: 60, ar: 0.12, net_T: 0.92, finish: 'frosted', diffusion_fwhm_deg: 10, front_radius_mm: 0, conic: 0, spectrum: null } },
  film: { label: 'Diffuser film (25 degree)', v: { kind: 'window', thickness_mm: 1, n_d: 1.49, abbe: 57, ar: 0.6, net_T: 0.85, finish: 'film', diffusion_fwhm_deg: 25, front_radius_mm: 0, conic: 0, spectrum: null } },
  pmma: { label: 'Uncoated acrylic (PMMA)', v: { kind: 'window', thickness_mm: 2.5, n_d: 1.4917, abbe: 57.4, ar: 1, net_T: 0.92, finish: 'clear', diffusion_fwhm_deg: 10, front_radius_mm: 0, conic: 0, spectrum: null } },
  bk7: { label: 'AR-coated BK7 glass', v: { kind: 'window', thickness_mm: 2, n_d: 1.5168, abbe: 64.2, ar: 0.06, net_T: 0.995, finish: 'clear', diffusion_fwhm_deg: 10, front_radius_mm: 0, conic: 0, spectrum: null } },
  convex: { label: 'Plano-convex glass lens (front R 60 mm)', v: { kind: 'window', thickness_mm: 4, n_d: 1.5168, abbe: 64.2, ar: 0.12, net_T: 0.98, finish: 'clear', diffusion_fwhm_deg: 10, front_radius_mm: 60, conic: 0, spectrum: null } }
};
UI.LENS_PRESETS = LENS_PRESETS;

const F = UI.flash = { rays: 60, rayData: null };
let sectionTimer = 0;

/* ---------------- left column: parts and editors ---------------- */
function optGroup(label, names, user) { return names.length ? h('optgroup', { label }, names.map(n => h('option', { value: n }, n))) : null; }

function partRow(kind, title, libNames, userKey, getName, setName, dirtyKey) {
  const sel = h('select', { id: 'sel-' + kind, 'aria-label': title });
  function fill() {
    UI.clear(sel); const un = Object.keys(UI.user[userKey] || {});
    if (kind === 'gasket') sel.append(h('option', { value: 'None' }, 'None'));
    sel.append(optGroup('Library (' + libNames.length + ')', libNames), optGroup('My parts', un));
    sel.value = getName() || (kind === 'gasket' ? 'None' : libNames[0]);
  }
  fill(); sel.addEventListener('change', () => { setName(sel.value); UI.flash.rebuildEditors(); UI.applyCfg(true); });
  const name = h('input', { type: 'text', placeholder: 'name for my part', 'aria-label': 'Name for my ' + title, style: { display: 'none' } });
  const save = h('button', { class: 'btn sm', type: 'button', title: 'Save the current ' + title + ' values as one of my parts', onclick: () => {
    if (name.style.display === 'none') { name.style.display = ''; name.value = (getName() || title) + ' edited'; name.focus(); name.select(); return; }
    const nm = name.value.trim(); if (!nm) return; const S = UI.S;
    const obj = kind === 'led' ? S.cfg.led : kind === 'reflector' ? S.cfg.reflector : S.cfg.gasket; if (!obj) { UI.toast('Pick a gasket first'); return; }
    const copy = UI.clone(obj); copy.name = nm; UI.user[userKey][nm] = UI.plain(copy); UI.saveUser(); name.style.display = 'none';
    if (kind === 'led') S.ledName = nm; else if (kind === 'reflector') S.reflName = nm; else S.gasketName = nm; fill(); UI.toast('Saved "' + nm + '" to my parts');
  } }, 'Save as mine');
  const del = h('button', { class: 'btn sm danger', type: 'button', title: 'Delete the selected part from my parts', onclick: () => {
    const nm = sel.value; if (!UI.user[userKey][nm]) { UI.toast('Only parts you saved can be deleted'); return; }
    delete UI.user[userKey][nm]; UI.saveUser(); fill(); UI.toast('Deleted "' + nm + '"');
  } }, 'Delete');
  const reset = h('button', { class: 'btn sm', type: 'button', title: 'Restore the library values of this part', onclick: () => { setName(sel.value); UI.flash.rebuildEditors(); UI.applyCfg(true); } }, 'Reset');
  const el = h('div', { class: 'stack', style: { gap: '6px' } }, h('div', { class: 'row' }, h('label', { class: 'small muted', for: 'sel-' + kind, style: { width: '72px' } }, title), h('div', { class: 'grow' }, sel)), h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, name, save, reset, del));
  el.fill = fill; return el;
}

function partsPanel() {
  const S = UI.S;
  const led = partRow('led', 'LED', UI.lib.ledNames(), 'leds', () => S.ledName, n => UI.lib.led(n), 'led');
  const refl = partRow('reflector', 'Reflector', UI.lib.reflNames(), 'reflectors', () => S.reflName, n => UI.lib.reflector(n), 'reflector');
  const gask = partRow('gasket', 'Gasket', UI.lib.gasketNames(), 'gaskets', () => S.gasketName, n => UI.lib.gasket(n), 'gasket');
  const lensSel = h('select', { id: 'sel-lens', 'aria-label': 'Lens preset' }, Object.keys(LENS_PRESETS).map(k => h('option', { value: k }, LENS_PRESETS[k].label)), h('option', { value: 'custom' }, 'Custom values (edited below)'));
  lensSel.value = 'clear'; F.lensSel = lensSel;
  lensSel.addEventListener('change', () => { if (lensSel.value === 'custom') return; UI.S.cfg.lens = UI.clone(LENS_PRESETS[lensSel.value].v); UI.S.lensTouched = true; UI.flash.rebuildEditors(); UI.applyCfg(true); });
  F.partRows = { led, refl, gask };
  const lens = h('div', { class: 'row' }, h('label', { class: 'small muted', for: 'sel-lens', style: { width: '72px' } }, 'Lens'), h('div', { class: 'grow' }, lensSel));
  return UI.panel('Parts', [led, refl, gask, lens, h('p', { class: 'small muted', style: { margin: 0 } }, 'LED, reflector and gasket entries come from the flashlight-sim hardware library. Edit any value below; the beam is re-traced as you type.')]);
}

function mark(kind) { return () => { UI.S.dirty[kind] = true; if (kind === 'lens') UI.S.lensTouched = true; UI.cfgChanged(); }; }

function ledEditor() {
  const S = UI.S, l = S.cfg.led, c = mark('led'), o = (x) => Object.assign({ onChange: c }, x || {});
  const body = [];
  const spdLine = h('div', { class: 'small' });
  function spdInfo() {
    const st = BS.specStats(BS.normalizeEmission(l.spd));
    UI.clear(spdLine).append(h('span', { class: 'muted' }, 'Spectrum: '), h('b', null, l.spdName || 'custom'), h('span', { class: 'muted mono' }, '  ' + Math.round(st.cct) + ' K, Duv ' + st.duv.toFixed(4) + ', Ra ' + (isFinite(st.ra) ? st.ra.toFixed(0) : '–')));
  }
  spdInfo(); F.spdInfo = spdInfo;
  body.push(h('div', { class: 'row' }, h('div', { class: 'grow' }, spdLine), h('button', { class: 'btn sm', type: 'button', onclick: () => UI.spectra.edit('led') }, 'Edit spectrum')));
  body.push(h('div', { class: 'fgrid' },
    UI.num('Die length', l, 'die_length_mm', o({ unit: 'mm', min: 0.05, step: 0.01 })), UI.num('Die width', l, 'die_width_mm', o({ unit: 'mm', min: 0.05, step: 0.01 })),
    UI.sel('Die shape', l, 'shape', ['square', 'round', 'polygon'], o()),
    UI.sel('Die layout', l, 'die_layout', ['monolithic', 'array'], o({ after: () => UI.flash.rebuildEditors() })),
    l.die_layout === 'array' ? UI.num('Rows', l, 'die_rows', o({ min: 1, max: 12, step: 1 })) : null, l.die_layout === 'array' ? UI.num('Columns', l, 'die_columns', o({ min: 1, max: 12, step: 1 })) : null,
    l.die_layout === 'array' ? UI.num('Die gap', l, 'die_gap_mm', o({ unit: 'mm', min: 0, step: 0.01 })) : null,
    l.die_layout === 'array' ? UI.num('Gap emission', l, 'die_gap_output', o({ min: 0, max: 1, step: 0.05, title: 'Relative brightness of the phosphor between dice (0 to 1)' })) : null,
    UI.num('Package width', l, 'footprint_x_mm', o({ unit: 'mm', min: 0.2, step: 0.01 })), UI.num('Package depth', l, 'footprint_y_mm', o({ unit: 'mm', min: 0.2, step: 0.01 })),
    UI.num('Package height', l, 'height_mm', o({ unit: 'mm', min: 0.05, step: 0.01, title: 'Height of the emitting surface above the board' })),
    UI.num('Dome diameter', l, 'dome_size_mm', o({ unit: 'mm', min: 0, step: 0.1, title: '0 means no dome (flat emitter)' })), UI.num('Dome index', l, 'refractive_index', o({ min: 1, max: 2.5, step: 0.01 })),
    UI.num('Offset X', l, 'offset_x_mm', o({ unit: 'mm', step: 0.05, title: 'Shift the emitter sideways from the reflector axis' })), UI.num('Offset Y', l, 'offset_y_mm', o({ unit: 'mm', step: 0.05 })),
    UI.num('Emission exponent', l, 'emission_exponent', o({ min: 0.1, max: 8, step: 0.05, title: '1 = Lambertian. Larger values make the emission more forward.' }))
  ));
  body.push(h('h4', null, 'Output model'));
  body.push(h('div', { class: 'fgrid' },
    UI.sel('Model', l, 'output_mode', [['advanced', 'Vf and efficacy'], ['simple', 'Lumens at max current']], o({ wide: true, after: () => UI.flash.rebuildEditors() })),
    UI.num('Max current', l, 'max_current_amps', o({ unit: 'A', min: 0.01, step: 0.1, after: () => UI.flash.syncDrive() })),
    l.output_mode === 'simple' ? UI.num('Max lumens', l, 'max_lumens', o({ unit: 'lm', min: 0, step: 10 })) : null,
    l.output_mode === 'simple' ? UI.num('Forward voltage', l, 'forward_voltage_v', o({ unit: 'V', min: 0, step: 0.05 })) : null,
    l.output_mode !== 'simple' ? UI.num('Vf turn-on', l, 'vf_turn_on_v', o({ unit: 'V', step: 0.01 })) : null, l.output_mode !== 'simple' ? UI.num('Vf scale', l, 'vf_scale', o({ step: 0.01 })) : null,
    l.output_mode !== 'simple' ? UI.num('Base efficacy', l, 'base_efficacy_lm_w', o({ unit: 'lm/W', min: 1, step: 1 })) : null, l.output_mode !== 'simple' ? UI.num('Droop factor', l, 'droop_factor', o({ min: 0, step: 0.001 })) : null
  ));
  body.push(h('h4', null, 'Colour over angle'));
  body.push(h('div', { class: 'fgrid' },
    UI.num('Phosphor path tau', l, 'color_tau', o({ min: 0, max: 3, step: 0.05, title: 'Wide-angle light crosses more phosphor and turns yellower. 0 switches the effect off.' })),
    UI.num('Blue/yellow split', l, 'color_split_nm', o({ unit: 'nm', min: 440, max: 560, step: 5 }))));
  return body;
}

function reflectorEditor() {
  const S = UI.S, r = S.cfg.reflector, c = mark('reflector'), o = x => Object.assign({ onChange: c }, x || {});
  const rb = () => UI.flash.rebuildEditors();
  if (!r.coating) r.coating = { kind: 'metal', metal: 'aluminium', scaleToLibrary: true };
  const co = r.coating, cc = () => { S.dirty.reflector = true; UI.cfgChanged(); };
  const body = [h('div', { class: 'fgrid' },
    UI.num('Diameter', r, 'diameter_mm', o({ unit: 'mm', min: 4, step: 0.1 })), UI.num('Depth', r, 'height_mm', o({ unit: 'mm', min: 2, step: 0.1 })),
    UI.num('Opening (bore)', r, 'opening_diameter_mm', o({ unit: 'mm', min: 0, step: 0.1 })), UI.chk('Use opening as bore', r, 'use_opening', o({ title: 'Off: the bore is sized from the emitter footprint' })),
    UI.num('Focus offset', r, 'focus_offset_mm', o({ unit: 'mm', step: 0.05, title: 'Moves the paraboloid focus relative to the emitter plane' })), UI.num('Wall thickness', r, 'wall_thickness_mm', o({ unit: 'mm', min: 0, step: 0.05 })),
    UI.num('Base thickness', r, 'thickness_height_mm', o({ unit: 'mm', min: 0, step: 0.05 })),
    UI.sel('Surface finish', r, 'finish', [['smooth', 'Smooth'], ['orange_peel', 'Orange peel']], o({ after: rb }))
  )];
  body.push(h('h4', null, 'Reflectivity'));
  body.push(h('div', { class: 'fgrid' },
    r.finish === 'smooth' ? UI.num('Smooth surface', r, 'reflectivity_smooth', o({ min: 0.3, max: 1, step: 0.005 })) : UI.num('Orange peel surface', r, 'reflectivity_op', o({ min: 0.3, max: 1, step: 0.005 })),
    UI.num('Bore wall', r, 'reflectivity_cylinder', o({ min: 0.3, max: 1, step: 0.005 }))));
  if (r.finish === 'smooth') {
    body.push(h('div', { class: 'fgrid' }, UI.num('Micro roughness', r, 'surface_roughness_nm', o({ unit: 'nm', min: 0, step: 1, title: 'RMS height. Scatters a small part of the beam.' })), UI.num('Correlation length', r, 'surface_correlation_um', o({ unit: 'um', min: 1, step: 1 }))));
  } else {
    body.push(h('div', { class: 'fgrid' }, UI.num('Dimple pitch', r, 'op_dimple_pitch_mm', o({ unit: 'mm', min: 0.1, step: 0.05 })), UI.num('Dimple depth', r, 'op_dimple_depth_um', o({ unit: 'um', min: 0.5, step: 0.5, title: 'Sag of each spherical dimple. This sets how far the beam is softened.' }))));
    if (r.op_dimple_depth_lib !== undefined) body.push(h('div', { class: 'note' }, 'The library lists ' + r.op_dimple_depth_lib + ' um here and about the same for every reflector, so it looks like a default and not a measurement. A typical 20 um is used until you change it. ',
      h('button', { class: 'btn sm', type: 'button', onclick: () => { r.op_dimple_depth_um = r.op_dimple_depth_lib; rb(); cc(); } }, 'Use library value')));
  }
  body.push(h('h4', null, 'Coating'));
  const coatSel = UI.sel('Kind', co, 'kind', [['metal', 'Metal (measured optical constants)'], ['neutral', 'Neutral grey (flat reflectivity)'], ['spectrum', 'Custom reflectance spectrum']], { wide: true, onChange: () => { rb(); cc(); } });
  const coatRows = [coatSel];
  if (co.kind === 'metal') { coatRows.push(UI.sel('Metal', co, 'metal', Object.keys(BS.METALS).map(id => [id, BS.METALS[id].name]), { onChange: cc }), UI.chk('Scale to the library reflectivity', co, 'scaleToLibrary', { onChange: cc, title: 'Keeps the catalogue reflectivity as the luminous average and uses the metal only for the colour and angle dependence' })); }
  if (co.kind === 'spectrum') {
    if (!co.spectrum) co.spectrum = BS.coatingSpectrum({ kind: 'metal', metal: 'aluminium', scaleToLibrary: true }, r.reflectivity_smooth || 0.9);
    coatRows.push(UI.chk('Scale to the library reflectivity', co, 'scaleToLibrary', { onChange: cc }), h('button', { class: 'btn sm', type: 'button', onclick: () => UI.spectra.edit('coat') }, 'Edit reflectance spectrum'));
  }
  body.push(h('div', { class: 'stack', style: { gap: '7px' } }, coatRows));
  body.push(h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', onclick: () => UI.spectra.edit('coat') }, 'Edit coating in Spectra tab')));
  return body;
}

function lensEditor() {
  const S = UI.S, ln = S.cfg.lens, c = mark('lens'), o = x => Object.assign({ onChange: c }, x || {}), rb = () => UI.flash.rebuildEditors();
  const body = [UI.sel('Lens', ln, 'kind', [['window', 'Window or lens'], ['none', 'None (open reflector)']], o({ after: rb }))];
  if (ln.kind === 'none') return body;
  const matSel = h('select', { 'aria-label': 'Lens material' }, h('option', { value: '' }, 'Custom values'), BS.LENS_MATERIALS.map(m => h('option', { value: m.id }, m.name + '  n=' + m.nd)));
  const cur = BS.LENS_MATERIALS.find(m => Math.abs(m.nd - ln.n_d) < 1e-3 && Math.abs(m.abbe - ln.abbe) < 0.2); matSel.value = cur ? cur.id : '';
  matSel.addEventListener('change', () => { const m = BS.LENS_MATERIALS.find(x => x.id === matSel.value); if (m) { ln.n_d = m.nd; ln.abbe = m.abbe; c(); rb(); } });
  body.push(h('div', { class: 'field wide' }, h('label', null, 'Material'), matSel));
  body.push(h('div', { class: 'fgrid' },
    UI.num('Thickness', ln, 'thickness_mm', o({ unit: 'mm', min: 0.1, step: 0.1 })), UI.num('Index n(d)', ln, 'n_d', o({ min: 1, max: 2.2, step: 0.001 })), UI.num('Abbe number', ln, 'abbe', o({ min: 15, max: 100, step: 0.1 })),
    UI.num('AR residual', ln, 'ar', o({ min: 0, max: 1, step: 0.01, title: 'Share of the uncoated Fresnel reflection that remains. 1 = uncoated, 0 = perfect anti-reflection.' })),
    ln.spectrum ? null : UI.num('Net transmission', ln, 'net_T', o({ min: 0.3, max: 1, step: 0.005, title: 'Normal-incidence transmission including both surfaces and the bulk' })),
    UI.sel('Surface', ln, 'finish', [['clear', 'Clear'], ['frosted', 'Frosted'], ['film', 'Diffuser film']], o({ after: rb })),
    ln.finish !== 'clear' ? UI.num('Diffusion FWHM', ln, 'diffusion_fwhm_deg', o({ unit: 'deg', min: 0, max: 90, step: 0.5 })) : null,
    UI.num('Front radius', ln, 'front_radius_mm', o({ unit: 'mm', step: 1, title: '0 = flat. Positive = convex front.' })), UI.num('Conic constant', ln, 'conic', o({ step: 0.05 }))));
  body.push(h('div', { class: 'row' }, h('span', { class: 'small muted grow' }, ln.spectrum ? 'Using a custom transmission spectrum' : 'Flat transmission'),
    h('button', { class: 'btn sm', type: 'button', onclick: () => UI.spectra.edit('lens') }, 'Edit transmission'), ln.spectrum ? h('button', { class: 'btn sm', type: 'button', onclick: () => { ln.spectrum = null; c(); rb(); } }, 'Clear') : null));
  return body;
}

function gasketEditor() {
  const S = UI.S, g = S.cfg.gasket;
  if (!g) return [h('p', { class: 'small muted', style: { margin: 0 } }, 'No gasket. Pick one from the Gasket list to add a ring around the emitter that blocks or reflects stray light.')];
  const c = mark('gasket'), o = x => Object.assign({ onChange: c }, x || {});
  return [h('div', { class: 'fgrid' },
    UI.num('Outer diameter', g, 'outer_diameter_mm', o({ unit: 'mm', min: 0.5, step: 0.1 })), UI.num('Inner diameter', g, 'inner_diameter_mm', o({ unit: 'mm', min: 0.2, step: 0.1 })),
    UI.num('Thickness', g, 'thickness_mm', o({ unit: 'mm', min: 0, step: 0.05 })), UI.num('Total height', g, 'total_height_mm', o({ unit: 'mm', min: 0, step: 0.05 })),
    UI.sel('Opening shape', g, 'wall_shape', ['round', 'square'], o()),
    UI.num('Reflectivity', g, 'reflectivity', o({ min: 0, max: 1, step: 0.05, title: '0 = black absorber' })), UI.num('Specularity', g, 'specularity', o({ min: 0, max: 1, step: 0.05 })))];
}

function driveEditor() {
  const S = UI.S, l = S.cfg.led, d = S.cfg.drive;
  const kv = h('dl', { class: 'kv' });
  const amps = h('input', { type: 'number', step: 0.05, min: 0.01, 'aria-label': 'Drive current in amperes' }), rng = h('input', { type: 'range', min: 0.02, max: 1, step: 0.005, 'aria-label': 'Drive current as a share of the maximum' });
  function upd() {
    if (!kv.isConnected) return;
    const lm = BS.ledLumens(l, d.current_a), vf = BS.ledVf(l, d.current_a), P = d.current_a * vf;
    UI.clear(kv).append(h('dt', null, 'LED luminous flux'), h('dd', null, UI.fmt(lm, 0), h('span', { class: 'u' }, 'lm')), h('dt', null, 'Forward voltage'), h('dd', null, UI.fmt(vf, 2), h('span', { class: 'u' }, 'V')),
      h('dt', null, 'Electrical power'), h('dd', null, UI.fmt(P, 1), h('span', { class: 'u' }, 'W')), h('dt', null, 'Efficacy'), h('dd', null, P > 0 ? UI.fmt(lm / P, 0) : '–', h('span', { class: 'u' }, 'lm/W')));
    if (document.activeElement !== amps) amps.value = +d.current_a.toFixed(3); rng.value = d.current_a / (l.max_current_amps || 1);
  }
  F.syncDrive = () => { d.current_a = Math.min(d.current_a, l.max_current_amps || d.current_a); upd(); UI.setDrive(d.current_a); };
  amps.addEventListener('input', () => { const v = parseFloat(amps.value); if (isFinite(v) && v > 0) { d.current_a = v; upd(); UI.setDrive(v); } });
  rng.addEventListener('input', () => { const v = Math.max(0.01, +rng.value * (l.max_current_amps || 1)); d.current_a = v; upd(); UI.setDrive(v); });
  F.driveUpd = upd; upd();
  return [h('div', { class: 'row' }, h('label', { class: 'small muted', style: { width: '88px' } }, 'Current (A)'), h('div', { style: { width: '96px' } }, amps), h('div', { class: 'grow' }, rng)), kv,
    h('p', { class: 'small muted', style: { margin: 0 } }, 'The beam shape does not depend on current, so changing it updates brightness without re-tracing. Light output follows the library electrical model including droop.')];
}

/* rebuild the editors of the Lights tab for the active light */
F.rebuildEditors = function () {
  const box = F.editors; if (!box) return;
  const open = {}; $('details', box) && Array.from(box.querySelectorAll('details')).forEach((d, i) => { open[i] = d.open; });
  UI.clear(box);
  const mk = (t, body, hint, i, def) => { const d = UI.panel(t, body, { collapsible: true, hint, open: open[i] === undefined ? def : open[i] }); return d; };
  const S = UI.S;
  box.append(mk('LED emitter', ledEditor(), S.ledName + (S.dirty.led ? ' (edited)' : ''), 0, true), mk('Reflector', reflectorEditor(), S.reflName + (S.dirty.reflector ? ' (edited)' : ''), 1, true),
    mk('Lens', lensEditor(), S.cfg.lens.kind === 'none' ? 'none' : S.cfg.lens.finish + ', n=' + (+S.cfg.lens.n_d).toFixed(2), 2, false), mk('Gasket', gasketEditor(), S.gasketName === 'None' ? 'none' : S.gasketName, 3, false),
    mk('Drive', driveEditor(), UI.fmt(S.lumens, 0) + ' lm', 4, true));
  if (F.partRows) { F.partRows.led.fill(); F.partRows.refl.fill(); F.partRows.gask.fill(); }
  F.syncLens();
  if (F.driveUpd) { const kvEl = box.querySelector('dl.kv'); if (kvEl) F.driveUpd(); }
};

/* ---------------- right column ---------------- */
function geometryKV() {
  const fl = UI.S.fl; if (!fl) return [];
  const g = fl.geo, row = (a, b, u) => [h('dt', null, a), h('dd', null, b, u ? h('span', { class: 'u' }, u) : null)];
  return [].concat(row('Focal length f', UI.fmt(g.f, 2), 'mm'), row('f / D', UI.fmt(g.fOverD, 2)), row('Reflector depth', UI.fmt(g.H, 1), 'mm'), row('Aperture diameter', UI.fmt(2 * g.Rmax, 1), 'mm'), row('Bore radius', UI.fmt(g.rHole, 2), 'mm'), row('Emitter height above floor', UI.fmt(g.ez - g.zBottom, 2), 'mm'));
}

function traceRays(n) {
  const fl = UI.S.fl, g = fl.geo, rng = BS.makeRng((Math.random() * 1e9) | 0), out = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lam: 0 };
  const slab = Math.max(0.06 * g.Rmax, 0.5), rays = []; let tries = 0, lost = 0;
  while (rays.length < n && tries < 90000) {
    tries++; const path = [], ok = fl.trace(rng, out, path); let my = 0;
    for (let i = 1; i < path.length; i += 3) { const a = Math.abs(path[i]); if (a > my) my = a; }
    if (my > slab || path.length < 6) continue;
    if (ok) rays.push({ p: path, ok: true, dx: out.dx, dz: out.dz, lam: out.lam });
    else if (lost < Math.ceil(n / 6)) { lost++; rays.push({ p: path, ok: false }); }
  }
  return rays;
}

function drawSection() {
  const S = UI.S, fl = S.fl, cv = $('#sec-canvas'); if (!fl || !cv || !F.visible()) return;
  const { ctx, w, h: hh } = UI.fit(cv, 1.05), T = UI.theme(), g = fl.geo, cfg = S.cfg;
  ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  const Rm = g.Rmax, zB = g.zBottom, zT = g.zTop, lT = g.lThick, lensOn = g.lensOn;
  const xmin = -Rm * 1.3, xmax = Rm * 1.3, zmin = zB - 3.2, zmax = zT + (lensOn ? lT : 0) + Rm * 0.8, sc = Math.min((w - 16) / (xmax - xmin), (hh - 16) / (zmax - zmin));
  const X = x => w / 2 + x * sc, Z = z => hh - 8 - (z - zmin) * sc;
  /* grid ticks every 5 mm */
  ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.fillStyle = T.muted; ctx.font = '10px ' + getComputedStyle(document.body).fontFamily;
  const step = Rm > 30 ? 10 : 5;
  for (let x = Math.ceil(xmin / step) * step; x <= xmax; x += step) { ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), hh); ctx.stroke(); }
  for (let z = Math.ceil(zmin / step) * step; z <= zmax; z += step) { ctx.beginPath(); ctx.moveTo(0, Z(z)); ctx.lineTo(w, Z(z)); ctx.stroke(); }
  ctx.fillText('grid ' + step + ' mm', 6, 12);
  /* reflector body */
  const f = g.f, wt = Math.max(0.3, +cfg.reflector.wall_thickness_mm || 1), prof = [];
  prof.push([g.rHole, zB], [g.rHole, g.zHoleTop]); if (g.ledge && g.rStart > g.rHole + 1e-6) prof.push([g.rStart, g.zHoleTop]);
  for (let i = 0; i <= 64; i++) { const z = g.zHoleTop + (zT - g.zHoleTop) * i / 64; prof.push([Math.sqrt(4 * f * z), z]); }
  ctx.fillStyle = 'rgba(128,142,158,.38)'; ctx.strokeStyle = T.fg; ctx.lineWidth = 1.6;
  for (const sgn of [1, -1]) {
    ctx.beginPath(); prof.forEach((p, i) => { const x = X(sgn * p[0]), y = Z(p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    for (let i = prof.length - 1; i >= 0; i--) ctx.lineTo(X(sgn * (prof[i][0] + wt)), Z(prof[i][1]));
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); prof.forEach((p, i) => { const x = X(sgn * p[0]), y = Z(p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
  }
  /* board and emitter package */
  const l = cfg.led, fx = (+l.footprint_x_mm || 3) / 2, ox = +l.offset_x_mm || 0;
  ctx.fillStyle = 'rgba(70,84,100,.55)'; ctx.fillRect(X(-Rm - wt), Z(zB), (2 * (Rm + wt)) * sc, 2.6 * sc);
  ctx.fillStyle = 'rgba(190,198,208,.85)'; ctx.fillRect(X(ox - fx), Z(g.ez), 2 * fx * sc, Math.max(1, (g.ez - zB) * sc));
  /* gasket */
  if (g.gOn && isFinite(g.rG) && isFinite(g.rGo)) { ctx.fillStyle = 'rgba(30,34,40,.9)'; for (const sgn of [1, -1]) ctx.fillRect(X(sgn > 0 ? g.rG : -g.rGo), Z(g.zGTop), (g.rGo - g.rG) * sc, Math.max(1, (g.zGTop - zB) * sc)); }
  /* dome and die */
  if (g.domeR > 0) { ctx.strokeStyle = 'rgba(255,214,120,.9)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(X(ox), Z(g.ez), g.domeR * sc, Math.PI, 2 * Math.PI); ctx.stroke(); }
  const nC = l.die_layout === 'array' ? (+l.die_columns || 1) : 1, dW = nC * (+l.die_length_mm || 1) + (nC - 1) * (+l.die_gap_mm || 0);
  ctx.strokeStyle = '#ffcf5a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(ox - dW / 2), Z(g.ez)); ctx.lineTo(X(ox + dW / 2), Z(g.ez)); ctx.stroke();
  /* lens */
  if (lensOn) {
    const Rf = +cfg.lens.front_radius_mm || 0, kap = +cfg.lens.conic || 0, sag = r => Rf ? (Rf - Math.sqrt(Math.max(0, Rf * Rf - (1 + kap) * r * r))) / (1 + kap) : 0;
    ctx.beginPath(); ctx.moveTo(X(-Rm), Z(zT)); ctx.lineTo(X(Rm), Z(zT));
    for (let i = 0; i <= 24; i++) { const r = Rm - 2 * Rm * i / 24; ctx.lineTo(X(r), Z(zT + lT - sag(Math.abs(r)))); }
    ctx.closePath(); ctx.fillStyle = 'rgba(110,185,255,.28)'; ctx.fill(); ctx.strokeStyle = T.accent; ctx.lineWidth = 1.2; ctx.stroke();
  }
  /* rays */
  if (!F.rayData || F.rayData.sig !== F.raySig) { F.rayData = { sig: F.raySig, rays: traceRays(F.rays) }; }
  for (const r of F.rayData.rays) {
    const p = r.p; ctx.beginPath(); ctx.moveTo(X(p[0]), Z(p[2]));
    for (let i = 3; i < p.length; i += 3) ctx.lineTo(X(p[i]), Z(p[i + 2]));
    if (r.ok) {
      const lx = p[p.length - 3], lz = p[p.length - 1], t = r.dz > 0.05 ? (zmax - lz) / r.dz : 0; ctx.lineTo(X(lx + r.dx * t), Z(lz + r.dz * t));
      ctx.strokeStyle = 'rgba(255,170,40,.5)'; ctx.lineWidth = 1;
    } else { ctx.strokeStyle = 'rgba(120,130,140,.45)'; ctx.lineWidth = 1; }
    ctx.stroke();
  }
  ctx.fillStyle = T.muted; ctx.fillText('mm, axis section; rays in the cutting plane (grey = absorbed)', 6, hh - 6);
}

function metricsPanel() {
  const S = UI.S, ff = S.ff, wrap = $('#metrics'); if (!wrap) return;
  const warns = S.fl ? (S.fl.warnings || []) : [], wb = $('#warns'); UI.clear(wb); wb.hidden = !warns.length && !S.flError;
  if (S.flError) wb.append(h('div', null, 'Could not build this flashlight: ' + S.flError + '. The previous valid design is still shown.'));
  warns.forEach(x => wb.append(h('div', null, '• ' + x)));
  if (!S.fl) return;
  UI.clear(wrap);
  if (!ff) { wrap.append(h('p', { class: 'muted' }, 'Tracing the first photons...')); return; }
  const m = BS.beamMetrics(ff, S.lumens), stat = (v, l) => h('div', { class: 'stat' }, h('b', null, v), h('span', null, l));
  wrap.append(h('div', { class: 'stats' },
    stat(UI.fmt(m.lumensOut, 0) + ' lm', 'beam flux (' + UI.fmt(100 * m.efficiency, 0) + ' % of LED)'), stat(UI.si(m.peakCd, 'cd', 1), 'peak intensity'), stat(UI.fmt(m.throwM, 0) + ' m', 'throw to 0.25 lx'),
    stat(UI.fmt(m.fwhm, 1) + '°', 'hotspot FWHM'), stat(UI.fmt(m.w10, 1) + '°', 'width at 10 % of peak'), stat(UI.fmt(100 * m.spillFrac / Math.max(1e-9, m.efficiency), 0) + ' %', 'of beam as spill (beyond 2× hotspot)')));
  const kv = h('dl', { class: 'kv', style: { marginTop: '8px' } },
    h('dt', null, 'Flux inside 10°'), h('dd', null, UI.fmt(m.lm10, 0), h('span', { class: 'u' }, 'lm')), h('dt', null, 'Flux inside 30°'), h('dd', null, UI.fmt(m.lm30, 0), h('span', { class: 'u' }, 'lm')),
    h('dt', null, 'Hotspot flux'), h('dd', null, UI.fmt(m.hotLm, 0), h('span', { class: 'u' }, 'lm')), h('dt', null, 'Spill flux'), h('dd', null, UI.fmt(m.spillLm, 0), h('span', { class: 'u' }, 'lm')),
    h('dt', null, 'Lux at 10 m on axis'), h('dd', null, UI.fmt(m.peakCd / 100, 1), h('span', { class: 'u' }, 'lx')), h('dt', null, 'Lux at 1 m, 30° off axis'), h('dd', null, UI.fmt(ff.Ith[Math.min(ff.Ith.length - 1, Math.floor(30 / ff.dth))] * S.lumens, 0), h('span', { class: 'u' }, 'lx')));
  wrap.append(kv);
  const st = h('div', { class: 'small muted', style: { marginTop: '6px' } }, S.ffBusy ? [h('span', { class: 'busy' }), 'Refining: ' + (ff.N / 1e6).toFixed(2) + ' M photons traced'] : (ff.N / 1e6).toFixed(2) + ' M photons traced, ' + UI.fmt(100 * ff.efficiency, 1) + ' % leave the head');
  wrap.append(st);
}

function plotIntensity() {
  const S = UI.S, ff = S.ff, cv = $('#plot-int'); if (!ff || !cv || !F.visible()) return;
  const { ctx, w, h: hh } = UI.fit(cv, 1.55), T = UI.theme(), m = BS.beamMetrics(ff, S.lumens);
  ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  const L = 44, R = 10, Tp = 12, B = 28, pw = w - L - R, ph = hh - Tp - B, maxA = Math.min(90, Math.max(20, ff.w10 * 3.2));
  const peak = Math.max(1, m.peakCd), top = Math.pow(10, Math.ceil(Math.log10(peak * 1.05))), bot = top / 1e6;
  const X = a => L + a / maxA * pw, Y = v => Tp + ph * (1 - (Math.log10(Math.max(v, bot)) - Math.log10(bot)) / (Math.log10(top) - Math.log10(bot)));
  ctx.strokeStyle = T.grid; ctx.fillStyle = T.muted; ctx.lineWidth = 1; ctx.font = '10px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'right';
  for (let e = Math.log10(bot); e <= Math.log10(top) + 1e-9; e++) { const y = Y(Math.pow(10, e)); ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke(); ctx.fillText(e >= 3 ? Math.pow(10, e - 3) + 'k' : '' + Math.pow(10, e), L - 5, y + 3); }
  ctx.textAlign = 'center'; const astep = maxA > 45 ? 15 : 5; for (let a = 0; a <= maxA; a += astep) { const x = X(a); ctx.beginPath(); ctx.moveTo(x, Tp); ctx.lineTo(x, Tp + ph); ctx.stroke(); ctx.fillText(a + '°', x, hh - 12); }
  ctx.save(); ctx.translate(11, Tp + ph / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('intensity (cd)', 0, 0); ctx.restore();
  ctx.beginPath(); let first = true;
  for (let i = 0; i < ff.Ith.length; i++) { const a = (i + 0.5) * ff.dth; if (a > maxA) break; const v = ff.Ith[i] * S.lumens; if (v <= bot) { first = true; continue; } const x = X(a), y = Y(v); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); }
  ctx.strokeStyle = T.accent; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.setLineDash([4, 3]); ctx.strokeStyle = T.warn; ctx.lineWidth = 1; for (const [a, lab] of [[ff.fwhm / 2, 'FWHM/2'], [ff.w10 / 2, '10 %']]) { if (a > maxA) continue; ctx.beginPath(); ctx.moveTo(X(a), Tp); ctx.lineTo(X(a), Tp + ph); ctx.stroke(); ctx.fillStyle = T.warn; ctx.textAlign = 'left'; ctx.fillText(lab, X(a) + 3, Tp + 10 + (lab === '10 %' ? 11 : 0)); }
  ctx.setLineDash([]);
}

const INFERNO = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]];
function infernoAt(t) { t = Math.max(0, Math.min(1, t)) * (INFERNO.length - 1); const i = Math.min(INFERNO.length - 2, t | 0), u = t - i, a = INFERNO[i], b = INFERNO[i + 1]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
let mapImg = null;
function plotMap() {
  const S = UI.S, ff = S.ff, cv = $('#plot-map'); if (!ff || !cv || !F.visible()) return;
  const { ctx, w, h: hh } = UI.fit(cv, 1), T = UI.theme(), G = ff.G, NB = ff.NBF;
  if (!mapImg || mapImg.width !== G) { mapImg = document.createElement('canvas'); mapImg.width = G; mapImg.height = G; }
  const mc = mapImg.getContext('2d'), id = mc.createImageData(G, G); let mx = 0; const tot = new Float32Array(G * G);
  for (let i = 0; i < G * G; i++) { let s = 0; for (let b = 0; b < NB; b++) s += ff.map[i * NB + b]; tot[i] = s; if (s > mx) mx = s; }
  const lo = Math.log10(mx / 1e4 + 1e-30), hi = Math.log10(mx + 1e-30);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const v = tot[(G - 1 - y) * G + x], t = v > 0 ? (Math.log10(v) - lo) / (hi - lo) : 0, c = infernoAt(t), o = (y * G + x) * 4; id.data[o] = c[0]; id.data[o + 1] = c[1]; id.data[o + 2] = c[2]; id.data[o + 3] = 255; }
  mc.putImageData(id, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, hh); ctx.imageSmoothingEnabled = true; ctx.drawImage(mapImg, 0, 0, w, hh);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '10px ' + getComputedStyle(document.body).fontFamily; ctx.lineWidth = 1;
  for (const a of [10, 30, 60]) { const r = Math.sin(a * Math.PI / 180) * w / 2; ctx.beginPath(); ctx.arc(w / 2, hh / 2, r, 0, 2 * Math.PI); ctx.stroke(); ctx.fillText(a + '°', w / 2 + r * 0.72 + 2, hh / 2 - r * 0.72 - 2); }
  ctx.fillText('4 decades, log scale', 6, hh - 6);
}

function plotSpectrum() {
  const S = UI.S, ff = S.ff, cv = $('#plot-spd'); if (!ff || !cv || !S.fl || !F.visible()) return;
  const { ctx, w, h: hh } = UI.fit(cv, 1.55), T = UI.theme();
  ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  const L = 12, R = 10, Tp = 10, B = 34, pw = w - L - R, ph = hh - Tp - B, X = nm => L + (nm - 380) / 400 * pw;
  for (let i = 0; i < pw; i += 2) { const c = UI.specRGB(380 + i / pw * 400); ctx.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; ctx.fillRect(L + i, Tp + ph + 6, 2, 6); }
  const norm = a => { const n = BS.normalizeEmission(a); return n; };
  const led = norm(S.fl.spd), all = norm(ff.spdAll), hot = norm(ff.spdHot), spill = norm(ff.spdSpill);
  let mx = 0; for (const a of [led, all, hot, spill]) for (let i = 0; i < 81; i++) mx = Math.max(mx, a[i]); mx *= 1.1;
  ctx.strokeStyle = T.grid; ctx.fillStyle = T.muted; ctx.font = '10px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'center'; ctx.lineWidth = 1;
  for (let nm = 400; nm <= 780; nm += 50) { ctx.beginPath(); ctx.moveTo(X(nm), Tp); ctx.lineTo(X(nm), Tp + ph); ctx.stroke(); ctx.fillText(nm, X(nm), hh - 6); }
  const draw = (a, col, wd, dash) => { ctx.beginPath(); for (let i = 0; i < 81; i++) { const x = X(380 + 5 * i), y = Tp + ph * (1 - a[i] / mx); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]); };
  draw(led, T.muted, 1.2, [4, 3]); draw(spill, '#e07a30', 1.5); draw(hot, T.accent, 1.8);
  const sh = BS.specStats(hot), ss = BS.specStats(spill), sl = BS.specStats(led);
  $('#spd-legend').replaceChildren(h('span', null, h('i', { style: { background: T.accent } }), 'hotspot ' + Math.round(sh.cct) + ' K'), h('span', null, h('i', { style: { background: '#e07a30' } }), 'spill ' + Math.round(ss.cct) + ' K'), h('span', null, h('i', { style: { background: T.muted } }), 'LED ' + Math.round(sl.cct) + ' K, Ra ' + (isFinite(sl.ra) ? sl.ra.toFixed(0) : '–')));
}

function redrawAll() { drawSection(); plotIntensity(); plotMap(); plotSpectrum(); }


/* ---------------- the six light cards ---------------- */
const L = UI.lights = { cards: [], mode: 'linear', norm: true, show: [], stale: false, tick: 0, userSig: '' };
/* true when the Advanced editors of the Lights tab are on screen */
F.visible = () => UI.current === 'lights' && !!F.adv && F.adv.open;
const setT = (el, t) => { if (el && el._t !== t) { el._t = t; el.textContent = t; } };
const thou = n => !isFinite(n) ? '–' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const reflLabel = n => { const r = BS.D.hw.reflectors[n] || UI.user.reflectors[n]; return r && +r.diameter_mm ? n + '  ·  Ø' + (+r.diameter_mm).toFixed(0) + ' × ' + (+r.height_mm).toFixed(0) + ' mm' : n; };
let barColours = null;
function drawSpdBar(cv, v) {
  const fit = UI.fit(cv, 7.5), ctx = fit.ctx, w = fit.w, hh = fit.h, T = UI.theme();
  ctx.clearRect(0, 0, w, hh); ctx.fillStyle = T.bg; ctx.fillRect(0, 0, w, hh);
  if (!barColours) { barColours = []; for (let i = 0; i < 81; i++) { const c = UI.specRGB(380 + 5 * i); barColours.push('rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'); } }
  let mx = 0; for (let i = 0; i < 81; i++) if (v[i] > mx) mx = v[i]; if (!(mx > 0)) return;
  const bw = w / 81;
  for (let i = 0; i < 81; i++) { const bh = Math.max(1, (v[i] / mx) * (hh - 3)); ctx.fillStyle = barColours[i]; ctx.fillRect(i * bw, hh - bh, bw + 0.6, bh); }
  ctx.fillStyle = T.muted; ctx.font = '9px ' + getComputedStyle(document.body).fontFamily; ctx.textAlign = 'left'; ctx.fillText('400', 3, 10); ctx.textAlign = 'right'; ctx.fillText('700 nm', w - 3, 10);
}
function fillPickers(c) {
  const og = (label, names, lab) => names.length ? h('optgroup', { label }, names.map(n => h('option', { value: n }, lab ? lab(n) : n))) : null;
  UI.clear(c.ledSel).append(og('Library (' + UI.lib.ledNames().length + ')', UI.lib.ledNames()), og('My LEDs', Object.keys(UI.user.leds || {})));
  UI.clear(c.reflSel).append(og('Library (' + UI.lib.reflNames().length + ')', UI.lib.reflNames(), reflLabel), og('My reflectors', Object.keys(UI.user.reflectors || {}), reflLabel));
}
function buildCard(s, i) {
  const c = { slot: s, i, dirty: true };
  c.title = h('b', { class: 'lt' }, s.label);
  c.hold = h('button', { class: 'btn sm', type: 'button', onclick: () => UI.selectSlot(i) }, 'Hold this light');
  c.presetSel = h('select', { 'aria-label': 'Start light ' + (i + 1) + ' from a preset', onchange: () => { if (c.presetSel.value) UI.loadPreset(i, c.presetSel.value); c.presetSel.value = ''; } },
    h('option', { value: '' }, 'Start from a preset…'), UI.PRESETS.map(p => h('option', { value: p.key }, p.label)));
  c.ledSel = h('select', { id: 'lt-led-' + i, 'aria-label': 'LED of light ' + (i + 1), onchange: () => UI.changePart(i, 'led', c.ledSel.value) });
  c.reflSel = h('select', { id: 'lt-refl-' + i, 'aria-label': 'Reflector of light ' + (i + 1), onchange: () => UI.changePart(i, 'refl', c.reflSel.value) });
  c.badge = h('span', { class: 'kindslot' }); c.spdLine = h('div', { class: 'small muted mono' }); c.spdCv = h('canvas', { class: 'spdbar', role: 'img', 'aria-label': 'Spectrum of the LED of light ' + (i + 1) });
  c.desc = h('p', { class: 'small muted', style: { margin: 0 } }); c.stats = h('div'); c.polar = h('canvas', { class: 'plot', role: 'img', 'aria-label': 'Polar graph of the beam of light ' + (i + 1) });
  c.edit = h('button', { class: 'btn sm', type: 'button', title: 'Hold this light and open the detailed editors', onclick: () => { UI.selectSlot(i); F.adv.open = true; updateAdvNote(); setTimeout(() => { redrawAll(); F.adv.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 0); } }, 'Edit every detail');
  c.el = h('section', { class: 'panel lightcard' },
    h('header', null, h('span', { class: 'keycap', title: 'Press ' + (i + 1) + ' in the game' }, String(i + 1)), c.title, c.hold),
    h('div', { class: 'body' }, c.desc, c.presetSel,
      h('div', { class: 'pick' }, h('label', { for: 'lt-led-' + i, class: 'small muted' }, 'LED'), c.ledSel),
      h('div', { class: 'row', style: { gap: '6px' } }, c.badge, c.spdLine), c.spdCv,
      h('div', { class: 'pick' }, h('label', { for: 'lt-refl-' + i, class: 'small muted' }, 'Reflector'), c.reflSel),
      c.stats, c.polar, h('div', { class: 'row' }, c.edit)));
  c.el.style.setProperty('--c', s.color); fillPickers(c); return c;
}
function updateCard(c) {
  c.dirty = false; const s = c.slot, i = c.i, active = i === UI.active; if (!s.cfg) return; const l = s.cfg.led;
  c.el.classList.toggle('active', active); c.hold.disabled = active; setT(c.hold, active ? 'In your hand' : 'Hold this light'); setT(c.title, s.label);
  const P = UI.PRESETS.find(p => p.key === s.preset); setT(c.desc, P ? P.info : 'Your own combination of LED and reflector.');
  if (c.ledSel.value !== s.ledName) c.ledSel.value = s.ledName; if (c.reflSel.value !== s.reflName) c.reflSel.value = s.reflName;
  const kind = l.spdKind || (UI.user.leds[s.ledName] ? 'custom' : 'assumed'), key = kind + '|' + (l.spdNote || '');
  if (c.badge._k !== key) { c.badge._k = key; const b = UI.kindBadge(kind); b.title = (UI.KINDS[kind] ? UI.KINDS[kind][1] : '') + (l.spdNote ? ' ' + l.spdNote : ''); UI.clear(c.badge).append(b); }
  const st = UI.spdInfo(l.spd);
  setT(c.spdLine, thou(st.cct) + ' K · Ra ' + (isFinite(st.ra) ? Math.round(st.ra) : 'n/a') + ' · Duv ' + (st.duv >= 0 ? '+' : '\u2212') + Math.abs(st.duv).toFixed(4) + ' · S/P ' + st.sp.toFixed(2));
  drawSpdBar(c.spdCv, l.spd);
  const sm = UI.slotSummary(s); UI.clear(c.stats);
  if (!sm) c.stats.append(h('p', { class: 'muted small', style: { margin: 0 } }, s.ffBusy ? 'Tracing the beam…' : 'No beam yet.'));
  else {
    const stat = (v, lab) => h('div', { class: 'stat' }, h('b', null, v), h('span', null, lab));
    c.stats.append(h('div', { class: 'stats mini' }, stat(UI.si(sm.peakCd, 'cd', 1), 'peak intensity'), stat(UI.fmt(sm.throwM, 0) + ' m', 'throw to 0.25 lx'), stat(UI.fmt(sm.fwhm, 1) + '°', 'hotspot FWHM'),
      stat(thou(sm.out) + ' lm', 'out of the lens'), stat(UI.fmt(100 * sm.eff, 0) + ' %', 'optical efficiency'), stat(UI.fmt(sm.spill, 0) + ' %', 'of beam is spill')));
  }
  UI.polar(c.polar, [{ label: s.label, color: s.color, prof: UI.slotProfile(s), bold: true }], { mini: true, norm: true, mode: 'linear', aspect: 1.9 });
}

/* ---------------- compare: one polar graph and a table ---------------- */
function comparePanel() {
  L.cv = h('canvas', { class: 'plot cmpplot', role: 'img', 'aria-label': 'Polar graph comparing the beams of the six flashlights' });
  L.modeSeg = UI.seg([['linear', 'Linear'], ['log', 'Log']], L.mode, v => { L.mode = v; drawCompare(); });
  L.normChk = h('label', { class: 'field chk', title: 'On: every light is scaled to its own peak, so the shapes can be compared. Off: absolute candela.' }, h('input', { type: 'checkbox', checked: true, onchange: e => { L.norm = e.target.checked; drawCompare(); } }), h('span', null, 'Scale each light to its own peak'));
  L.show = UI.slots.map(() => true);
  L.chips = h('div', { class: 'plegend big' }, UI.slots.map((s, i) => {
    const b = h('button', { type: 'button', class: 'lchip', 'aria-pressed': 'true', onclick: () => { L.show[i] = !L.show[i]; b.setAttribute('aria-pressed', String(L.show[i])); drawCompare(); } }, h('i', { style: { background: s.color } }), String(i + 1) + ' ' + s.label);
    b._i = i; return b;
  }));
  L.table = h('table', { class: 'lib cmp' }); L.tbody = h('tbody'); L.table.append(h('thead', null, h('tr', null, ['', 'Light', 'LED', 'Reflector', 'Level', 'Out (lm)', 'Peak (cd)', 'Throw (m)', 'Hotspot (°)', 'Spill (%)', 'CCT (K)', 'Ra'].map((t, k) => h('th', { class: k >= 4 ? 'num' : '' }, t)))), L.tbody);
  const full = h('button', { class: 'btn sm', type: 'button', title: 'Put every light on its highest output so the numbers compare at full power', onclick: () => UI.slots.forEach(s => UI.setLevel(s, 1)) }, 'Set all to full power');
  return UI.panel('Compare the lights', [
    h('p', { class: 'small muted', style: { margin: 0 } }, 'Numbers are for each light at its own output level (the Level column). The polar graph shows how the intensity falls off with the angle from the beam axis: 0° straight ahead, 90° to the side.'),
    h('div', { class: 'row' }, L.modeSeg, L.normChk, full), L.cv, L.chips, h('div', { class: 'tbl-wrap' }, L.table)]);
}
function levelName(v) { const k = UI.LEVELS.find(x => Math.abs(Math.log(x[1] / v)) < 0.06); return k ? k[0] : (v >= 0.1 ? Math.round(100 * v) : (100 * v).toFixed(1)) + ' %'; }
function drawCompare() {
  if (!L.cv || UI.current !== 'lights') return;
  UI.polar(L.cv, UI.slots.map((s, i) => ({ label: s.label, color: s.color, prof: L.show[i] ? UI.slotProfile(s) : null, bold: i === UI.active })), { mode: L.mode, norm: L.norm, aspect: 1.6 });
}
function updateTable() {
  UI.clear(L.tbody);
  UI.slots.forEach((s, i) => {
    const sm = UI.slotSummary(s), n = (v, d) => sm ? UI.fmt(v, d) : '…';
    const tr = h('tr', { class: i === UI.active ? 'sel' : '', tabindex: '0', title: 'Hold light ' + (i + 1), onclick: () => UI.selectSlot(i), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); UI.selectSlot(i); } } },
      h('td', null, h('i', { class: 'dotc', style: { background: s.color } })), h('td', null, h('b', null, i + 1 + ' ' + s.label)), h('td', null, s.ledName), h('td', null, s.reflName), h('td', { class: 'num' }, levelName(s.level)),
      h('td', { class: 'num' }, sm ? thou(sm.out) : '…'), h('td', { class: 'num' }, sm ? thou(sm.peakCd) : '…'), h('td', { class: 'num' }, n(sm && sm.throwM, 0)), h('td', { class: 'num' }, n(sm && sm.fwhm, 1)), h('td', { class: 'num' }, n(sm && sm.spill, 0)),
      h('td', { class: 'num' }, sm ? thou(sm.spd.cct) : '…'), h('td', { class: 'num' }, sm && isFinite(sm.spd.ra) ? Math.round(sm.spd.ra) : sm ? 'n/a' : '…'));
    L.tbody.append(tr);
  });
}
function updateAll() {
  L.cards.forEach(c => updateCard(c)); updateTable(); drawCompare(); updateAdvNote();
  const sig = Object.keys(UI.user.leds || {}).join('|') + '#' + Object.keys(UI.user.reflectors || {}).join('|');
  if (sig !== L.userSig) { L.userSig = sig; L.cards.forEach(c => { fillPickers(c); c.ledSel.value = c.slot.ledName; c.reflSel.value = c.slot.reflName; }); }
}
function scheduleUpdate() {
  if (UI.current !== 'lights') { L.stale = true; return; }
  if (L.tick) return; L.tick = requestAnimationFrame(() => { L.tick = 0; updateAll(); });
}
function updateAdvNote() {
  if (!F.advNote) return; const s = UI.slot(); if (!s) return;
  UI.clear(F.advNote).append(h('span', { class: 'swatch', style: { background: s.color } }), 'You are editing ', h('b', null, (UI.active + 1) + ' ' + s.label), '. Every value below changes only this light. Use "Hold this light" on a card to edit another one.');
}

/* ---------------- build the tab ---------------- */
function init() {
  const panel = UI.tabs.lights.panel;
  F.editors = h('div', { class: 'stack' });
  const left = h('div', { class: 'stack' }, partsPanel(), F.editors);
  const sec = h('canvas', { id: 'sec-canvas', class: 'plot', role: 'img', 'aria-label': 'Cross-section of the flashlight head with traced rays' });
  const secCtl = h('div', { class: 'row' }, h('label', { class: 'small muted' }, 'Rays'), h('input', { type: 'range', min: 10, max: 160, step: 10, value: F.rays, style: { width: '120px' }, 'aria-label': 'Number of rays drawn', oninput: e => { F.rays = +e.target.value; F.raySig = Math.random(); drawSection(); } }),
    h('button', { class: 'btn sm', type: 'button', onclick: () => { F.raySig = Math.random(); drawSection(); } }, 'Trace again'));
  const right = h('div', { class: 'stack' },
    UI.panel('Beam', [h('div', { id: 'warns', class: 'warnbox', hidden: true }), h('div', { id: 'metrics' })]),
    UI.panel('Head cross-section', [sec, secCtl, h('dl', { class: 'kv', id: 'geo' })]),
    h('div', { class: 'plots' },
      UI.panel('Intensity by angle', [h('canvas', { id: 'plot-int', class: 'plot', role: 'img', 'aria-label': 'Intensity against angle from the axis, logarithmic' })]),
      UI.panel('Beam pattern', [h('canvas', { id: 'plot-map', class: 'plot', role: 'img', 'aria-label': 'Far-field intensity map, logarithmic false colour' })])),
    UI.panel('Emitted spectrum', [h('canvas', { id: 'plot-spd', class: 'plot', role: 'img', 'aria-label': 'Spectrum of the beam centre and spill compared with the LED' }), h('div', { id: 'spd-legend', class: 'legend' }),
      h('p', { class: 'small muted', style: { margin: 0 } }, 'Hotspot and spill spectra come from the traced photons, so reflector colour and phosphor path effects show up here.')]));
  F.advNote = h('div', { class: 'note' });
  F.adv = UI.panel('Advanced: every part of the light in your hand', [F.advNote, h('div', { class: 'cols' }, left, right)], { collapsible: true, open: false, hint: 'LED, reflector, lens, gasket, drive, plots' });
  F.adv.addEventListener('toggle', () => { if (F.adv.open) setTimeout(redrawAll, 0); });
  L.cards = UI.slots.map(buildCard);
  panel.append(h('div', { class: 'stack' },
    h('div', { class: 'row' }, h('p', { class: 'grow', style: { margin: 0 } }, 'Six flashlights are ready to try. Swap the LED or the reflector of any of them. Every LED has a spectrum, and its badge tells you where it comes from.'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => UI.showTab('play') }, 'Try them in the game')),
    h('div', { class: 'lightgrid' }, L.cards.map(c => c.el)), comparePanel(), F.adv));
  F.raySig = Math.random();
  F.rebuildEditors();
  UI.on('fl', () => { F.raySig = Math.random(); const g = $('#geo'); UI.clear(g).append(...geometryKV()); metricsPanel(); drawSection(); if (F.spdInfo) F.spdInfo(); const c = L.cards[UI.active]; if (c) c.dirty = true; scheduleUpdate(); });
  UI.on('ff', () => { metricsPanel(); plotIntensity(); plotMap(); plotSpectrum(); });
  UI.on('drive', () => { if (F.driveUpd) F.driveUpd(); metricsPanel(); plotIntensity(); scheduleUpdate(); });
  UI.on('slot', () => scheduleUpdate()); UI.on('active', () => { updateAdvNote(); scheduleUpdate(); }); UI.on('level', () => scheduleUpdate());
  let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(redrawAll, 120); });
  const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)'); if (mq && mq.addEventListener) mq.addEventListener('change', () => setTimeout(redrawAll, 50));
  try { new MutationObserver(() => setTimeout(redrawAll, 50)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) { /* optional */ }
  if (UI.S.fl) { UI.emit('fl'); UI.emit('ff'); }
  updateAll();
}
UI.flash.redraw = redrawAll;
UI.flash.syncLens = function () {
  const ln = UI.S.cfg && UI.S.cfg.lens; if (!F.lensSel || !ln) return;
  const same = p => {
    if (p.kind !== ln.kind) return false; if (p.kind === 'none') return true;
    return !ln.spectrum && p.finish === ln.finish && Math.abs(p.thickness_mm - ln.thickness_mm) < 1e-6 && Math.abs(p.n_d - ln.n_d) < 1e-3 && Math.abs(p.ar - ln.ar) < 1e-3 && Math.abs(p.net_T - ln.net_T) < 5e-3 &&
      Math.abs((p.front_radius_mm || 0) - (+ln.front_radius_mm || 0)) < 1e-6 && (p.finish === 'clear' || Math.abs(p.diffusion_fwhm_deg - ln.diffusion_fwhm_deg) < 0.01);
  };
  const k = Object.keys(LENS_PRESETS).find(k => LENS_PRESETS[k].v && same(LENS_PRESETS[k].v));
  F.lensSel.value = k || 'custom';
};
UI.addTab('lights', 'Lights', { init, show() { if (L.stale) { L.stale = false; updateAll(); } updateAdvNote(); setTimeout(() => { drawCompare(); redrawAll(); }, 0); } });
})();
