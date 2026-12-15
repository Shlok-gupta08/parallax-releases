// Distances are measured in viewport heights. Each hold leaves room to read before the next move.
export const duration = 7.55;
export const landingMs = 4800;
export const revealMs = 1050;
// Advance only between presented frames. Shader stalls and background tabs
// must not consume an entire stage of the opening.
export function openingClock() {
  let lastFrame, elapsed = 0;
  return (now) => {
    if (now != null && lastFrame != null) elapsed += Math.min(100, Math.max(0, now - lastFrame));
    lastFrame = now;
    return elapsed;
  };
}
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

// The top centre of the active glass, measured in studio.mesh coordinates.
// Track the same point on the lid through its rigid hinge transform.
function notchAt(angle) {
  const [c, s, ty, tz] = lidTransform(angle);
  return [c * 2.3507 + s * 2.0758 + ty, s * 2.3507 - c * 2.0758 + tz];
}

// Project the top of the screen in the final hero shot. This lets us
// interpolate the notch's position in pixels independently of magnification.
function heroNotchY(hero) {
  const [y, z] = notchAt(0.43);
  const c = Math.cos(-0.081),
    s = Math.sin(-0.081);
  const depth = (y - 1.19) * s + z * c;
  const height = (y - 1.19) * c - z * s;
  const scale = (14.14 * 1.024 * 12.5) / (2 * 1.455 * 21);
  return hero.y - (hero.width * scale * height) / (12.5 - depth);
}

const [closedY, closedZ] = notchAt(shutAngle);

function landingAt(ms, { w, h, hero }, key, expansion) {
  const lift = ease(ms, 65, 1660);
  const angle = mix(shutAngle, 0.43, lift);
  const [ny, nz] = notchAt(angle);
  const follow = ease(ms, 0, 725);
  const settle = ease(ms, 3160, landingMs);
  const macro = 7.25 * Math.max(w, 1.6 * h);
  const close = Math.min(5.45 * h, 5.25 * w);
  const focus = Math.exp(mix(Math.log(macro), Math.log(close), ease(ms, 485, 1800)));
  const width = Math.exp(mix(Math.log(focus), Math.log(hero.width), settle));
  const scanY = h * mix(0.245, 0.14, ease(w / h, 0.55, 1.15));
  const gaze = mix(h / 2, scanY, ease(ms, 250, 1680));

  const scan = ease(ms, 1660, 2060);
  const confirm = ease(ms, 2370, 2680);
  const retract = ease(ms, 2850, 3200);
  const controls = ms >= 3200;
  return {
    x: mix(w / 2, hero.x, settle),
    y: mix(gaze, heroNotchY(hero), settle),
    width,
    closed: 1 - lift,
    pose: [angle, 0, mix(0.176, -0.081, ease(ms, 15, 1100)), 1.024],
    target: [0, ny + (0.24 - closedY) * (1 - follow), nz + (1.23 - closedZ) * (1 - follow), 1 - settle],
    power: ease(ms, 670, 1450),
    screen: controls ? key : ms < 2370 ? 'scan' : 'match',
    amount: controls
      ? expansion * ease(ms, 3550, 4250)
      : scan * (1 - retract) * (1 - 0.055 * Math.sin(Math.PI * confirm)),
    locked: 1 - ease(ms, 3020, 3600),
    desktop: ease(ms, 3200, 3780),
    player: 0,
    matched: confirm,
    scanPhase: ease(ms, 1900, 2370),
    display: null,
  };
}

export function sceneAt(t, layout, intro, key, expansion, music = key === 'padlock' ? 1 : 0) {
  const ms = intro * (landingMs + revealMs);
  if (t === 0 && ms < landingMs) return landingAt(ms, layout, key, expansion);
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
  return { x, y, width, pose, closed, amount, screen, desktop, locked, player, matched, display };
}
