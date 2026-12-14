// Distances are measured in viewport heights. Each hold leaves room to read before the next move.
export const duration = 7.55;
export const landingMs = 3550;
export const revealMs = 1050;
export const shutAngle = 1.91951;

// The rig's open pose is correct, but its tour pivot leaves the lid short
// of the front lip. Rotate about a pin measured from the settled open pose.
// Return a 2D rigid transform (cos, sin, Y, Z) in the mesh's side plane.
export function lidTransform(angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const y = 0.175,
    z = -1.23;
  const pinY = -0.071597,
    pinZ = 0.008271;
  const delta = Math.max(0, angle - 0.43);
  const dy = 1 - Math.cos(delta),
    dz = Math.sin(delta);
  return [
    c,
    s,
    y * (1 - c) + z * s + pinY * dy + pinZ * dz,
    z * (1 - c) - y * s + pinZ * dy - pinY * dz,
  ];
}

export const cues = { features: 1.7, privacy: 4.25 };
export const clamp = (t) => Math.max(0, Math.min(1, t));
export function ease(t, a, b) {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}
const mix = (a, b, t) => a + (b - a) * t;

// Reduced motion uses complete stills. On short screens the four benefits
// get their own frame to avoid colliding with the preview caption.
export function positionAt(distance, height, reduced) {
  if (!reduced) return Math.min(duration, Math.max(0, distance));
  if (distance < 0.63) return 0;
  if (distance < 2.5) {
    if (height > 540) return cues.features;
    return distance >= 1.75 ? 1.88 : 1.42;
  }
  return distance < 5.45 ? 4.65 : duration;
}

// Move the physical display first, then bring up the desktop after the cable
// is seated. A single scroll position defines the whole sequence in reverse.
export function displayAt(t, setup, narrow) {
  const turn = 1 - ease(t, 5.35, 6.27);
  const fullWidth = setup.width * (narrow ? 0.77 : 0.68);
  const width = fullWidth * (1 - 0.17 * turn);
  return {
    x: setup.x + setup.width - fullWidth * 0.5 + fullWidth * 0.7 * turn,
    y: setup.y + ((fullWidth - width / 2) * 800) / 938,
    width,
    turn,
    visibility: ease(t, 5.32, 5.9),
    cable: ease(t, 5.9, 6.29),
    power: ease(t, 6.29, 6.48),
  };
}

// Keep the copy out of the WebGL draw state so the monitor can stay idle
// once its Live Activities have resolved.
export const displayCopyAt = (t) => ease(t, 6.54, 6.96);

// One unwrapped orbit. Keep the thumb recess on the optical axis during
// the macro pullback, then track the centre of the opening computer.
function landingAt(p, { w, h, hero }) {
  const trace = ease(p, 0.06, 0.29);
  const swing = ease(p, 0.075, 0.975);
  const lift = ease(p, 0.105, 0.88);
  const settle = ease(p, 0.5, 1);
  const macro = 7.25 * Math.max(w, 1.6 * h);
  const orbit = Math.min(1.02 * w, 1.25 * h);
  // Interpolate magnification in stops to keep the first few frames legible.
  const scale = ease(p, 0, 0.48);
  const width = mix(macro * (orbit / macro) ** scale, hero.width, settle);
  return {
    x: mix(w / 2, hero.x, settle),
    y: mix(h / 2, hero.y, settle),
    width,
    closed: 1 - lift,
    pose: [
      mix(shutAngle, 0.43, lift),
      (1 - swing) * Math.PI * 2,
      mix(0.176 + 0.234 * ease(p, 0.09, 0.43), -0.081, ease(p, 0.48, 0.97)),
      1.024,
    ],
    target: [0, mix(0.24, 1.19, lift), 1.23 * (1 - trace), 1 - settle],
  };
}

export function sceneAt(t, layout, intro, key, expansion, music = key === 'padlock' ? 1 : 0) {
  const { w, h, hero, setup } = layout;
  const narrow = w <= 800 && h > 540;
  const zoom = ease(t, 0, 1.08);
  const pull = ease(t, 1.95, 3.07);
  const close = ease(t, 2.25, 3.12);
  const open = ease(t, 3.23, 4.07);
  const connect = ease(t, 5.18, 6.38);
  // Pan from the menu bar to the actual lock-screen player for its preview.
  // Leave the controls below the expanded island clear of the feature picker.
  const focusWidth =
    Math.min(w * 3.18, h * (narrow ? 1.55 : h <= 540 ? 1.78 : 2.27)) * (1 + 0.22 * music);
  const leftWidth = Math.min(narrow ? w * 1.02 : w * 0.555, h * (narrow ? 0.76 : 1.05));
  const leftX = narrow ? w * 0.5 : w * 0.54 - leftWidth * 0.455;
  const closed = close - open;
  // Keep the folded body in the same visual area as the open screen.
  const leftY = h * (narrow ? 0.68 : 0.55) - leftWidth * (narrow ? 0.105 : 0.131) * closed;
  function frame(start, detail, face, end) {
    return mix(mix(mix(start, detail, zoom), face, pull), end, connect);
  }
  const width = frame(hero.width, focusWidth, leftWidth, setup.width * 0.48);
  const x = frame(hero.x, w / 2, leftX, setup.x + setup.width * 0.222);
  const y = frame(
    hero.y,
    mix(h * 0.045 + focusWidth * 0.294, h * (narrow ? 0.157 : 0.19) - focusWidth * 0.013, music),
    leftY,
    setup.y + setup.width * (narrow ? 0.526 : 0.45),
  );
  // Keep the open panel perpendicular to the lens. Move above the deck
  // during the hinge rotation, then settle at the height of the front lip.
  const elevation = frame(-0.081, 0.02, -0.081, -0.081);
  const openAngle = 0.349 - elevation;
  const pose = [
    mix(openAngle, shutAngle, closed),
    closed ? -closed * 0.53 : 0,
    elevation + closed * 0.405,
    frame(1.024, 0.965, 0.973, 1) - 0.065 * closed,
  ];
  let screen = key,
    amount = expansion * (1 - ease(t, 2.28, 2.67));
  const elapsed = (t === 0 ? intro : 1) * (landingMs + revealMs);
  amount *= ease(elapsed, landingMs, landingMs + 530);
  if (screen === 'padlock') amount = 0;
  if (t >= 2.7) {
    screen = t < 4.47 ? 'scan' : 'match';
    amount = ease(t, 3.87, 4.17) * (1 - ease(t, 4.77, 5.01));
  }
  // The native checkmark lands with a small compression before the lock screen lifts.
  amount *= 1 - 0.09 * ease(t, 4.39, 4.47) * (1 - ease(t, 4.47, 4.57));
  if (t >= 5.03) {
    screen = 'notched';
    amount = ease(t, 5.03, 5.48);
  }
  // Only the Music preview has an active player. The authentication scene
  // starts with a clean lock screen even when Music was selected manually.
  const player = music * (1 - ease(t, 2.35, 2.96));
  const matched = ease(t, 4.47, 4.64);
  const locked = Math.max(player, ease(t, 2.91, 3.25)) * (1 - ease(t, 4.79, 5.09));
  const desktop = t < 3.15 ? (1 - music) * (1 - ease(t, 2.52, 3.03)) : ease(t, 4.88, 5.12);
  const display = t > 5.32 ? displayAt(t, setup, narrow) : null;
  const camera =
    elapsed < landingMs ? landingAt(elapsed / landingMs, layout) : { x, y, width, pose, closed };
  return { ...camera, amount, screen, desktop, locked, player, matched, display };
}
