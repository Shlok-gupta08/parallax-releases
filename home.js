import { feed, stableInstaller } from './releases.mjs';
import { icon } from './icons.js';
import {
  clamp,
  ease,
  cues,
  positionAt,
  sceneAt,
  displayAt,
  displayCopyAt,
  duration,
  landingMs,
  revealMs,
  openingClock,
} from './timeline.mjs';
import { studio, flatStudio } from './studio.js';

const $ = (query) => document.querySelector(query);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
document.querySelectorAll('[data-icon]').forEach((node) => (node.innerHTML = icon(node.dataset.icon)));
$('#compare').onclick = () => $('#layouts').showModal();
$('#download .close').onclick = () => $('#download').close();

const scenes = [
  [
    'controls',
    'Controls',
    'Control Center',
    'Set the brightness, turn up the volume and start a timer from a single panel. Choose the shortcuts that belong there.',
  ],
  [
    'agents',
    'AI Agents',
    'AI Agents',
    'Check session and weekly limits for Claude Code, Codex and Antigravity without leaving your editor.',
  ],
  [
    'voice',
    'Dictation',
    'Offline Dictation',
    'Hold your shortcut and speak. Your words appear in the app you’re using, even without an internet connection.',
  ],
  [
    'shelf',
    'Files',
    'File Shelf',
    'Drag files up to the notch. Switch desktops and drop them into a message, or send them straight to AirDrop.',
  ],
  [
    'padlock',
    'Music',
    'Lock Screen Player',
    'Skip a track, scrub through a song or open the lyrics. Your music stays within reach while your Mac stays locked.',
  ],
];
const story = $('.story'),
  stage = $('.stage'),
  viewport = $('.viewport'),
  hero = $('.hero');
const hardware = $('.hardware'),
  flat = $('.flat'),
  setup = $('.setup'),
  display = $('.display');
const shade = $('.shade'),
  face = $('.face'),
  closeup = $('.closeup'),
  facts = $('.facts');
const caption = $('.caption'),
  monitor = $('.monitor'),
  wire = $('.wire'),
  bezel = $('.bezel');
const introCopy = $('.intro'),
  preview = $('.preview-controls'),
  displayCopy = $('.display .copy');
const pickers = [...document.querySelectorAll('.picker')];
let selected = 0,
  manual = false,
  timer,
  frame,
  layout,
  draw,
  changed,
  previous;
let music = 0,
  musicFrom = 0,
  current = 0,
  previousTime;

function request() {
  if (!frame) frame = requestAnimationFrame(render);
}
function select(index, byHand = false) {
  manual ||= byHand;
  if (byHand) autoplay(false);
  if (index !== selected) {
    musicFrom = music;
    changed = performance.now();
  }
  selected = index;
  for (const picker of pickers) {
    picker.style.setProperty('--active', index);
    [...picker.children].forEach((button, i) => button.setAttribute('aria-pressed', i === index));
  }
  const [, , title, text] = scenes[index];
  $('.caption h2').textContent = title;
  $('.caption p').textContent = text;
  if (!motion.matches && changed && !caption.inert)
    caption.animate(
      [
        { opacity: 0, transform: 'translateY(9px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 450, easing: 'ease-out' },
    );
  request();
}
for (const picker of pickers) {
  scenes.forEach(([key, label], index) => {
    const button = document.createElement('button');
    button.innerHTML = icon(key) + label;
    button.onclick = () => select(index, true);
    picker.append(button);
  });
}
select(0);

function autoplay(active) {
  if (
    !active ||
    root.dataset.opening ||
    manual ||
    motion.matches ||
    document.hidden ||
    $('#download').open
  ) {
    clearTimeout(timer);
    timer = null;
  } else if (!timer) {
    timer = setTimeout(() => {
      timer = null;
      select((selected + 1) % scenes.length);
    }, 5400);
  }
}

function measure() {
  const bounds = viewport.getBoundingClientRect(),
    slot = $('.slot').getBoundingClientRect();
  const h = bounds.height,
    w = bounds.width;
  const extra = stage.offsetHeight - h;
  stage.style.top = -extra + 'px';
  story.style.height = stage.offsetHeight + duration * h + 'px';
  for (const [name, at] of Object.entries(cues))
    $('#' + name).style.top = extra + (name === 'features' && h <= 540 ? 1.34 : at) * h + 'px';
  layout = {
    w,
    h,
    extra,
    offset: story.offsetTop + extra,
    hero: {
      x: slot.left + slot.width / 2,
      y: slot.top - bounds.top + slot.height / 2,
      width: slot.width,
    },
    setup: { x: setup.offsetLeft - setup.offsetWidth / 2, y: setup.offsetTop, width: setup.offsetWidth },
  };
  previousTime = previous = null;
  request();
}

function show(element, value, dy = 0) {
  element.style.opacity = value;
  element.style.transform = dy ? 'translate3d(0,' + dy + 'px,0)' : 'none';
  const hidden = value < 0.1;
  if (element.inert !== hidden) element.inert = hidden;
}

function finishOpening() {
  if (!root.dataset.opening) return;
  delete root.dataset.opening;
  request();
}

const openingTime = openingClock();

// Draw the exact poster pose before starting the clock. Texture uploads
// and the first shader compilation can take several frames on a cold load.
function openingProgress(now) {
  if (motion.matches || scrollY > 0) finishOpening();
  if (!root.dataset.opening || !draw) return 1;
  if (root.dataset.opening === 'loading') return 0;
  const elapsed = openingTime(document.hidden ? null : now);
  if (elapsed >= landingMs + revealMs) finishOpening();
  else if (elapsed >= landingMs && root.dataset.opening !== 'reveal') root.dataset.opening = 'reveal';
  return clamp(elapsed / (landingMs + revealMs));
}

function render(now) {
  frame = 0;
  if (!layout) return;
  const { w, h, offset } = layout;
  const distance = (scrollY - offset) / h;
  const still = motion.matches;
  const t = positionAt(distance, h, still);
  const intro = openingProgress(now);
  autoplay(distance < 1.96);
  // Keep the poster on screen while loading. Painting the flat fallback here
  // would compete with the model for bandwidth and decode time.
  if (root.dataset.opening === 'loading' && !draw) return;
  if (t !== previousTime) {
    paintSections(t, h);
    previousTime = t;
  }
  paintLaptop(t, now, w, h, still, intro);
}

function paintSections(t, h) {
  const out = ease(t, 0, 0.58);
  show(hero, 1 - out);
  introCopy.style.transform = 'translateY(' + -56 * out + 'px)';
  show(preview, 1 - ease(t, 0, 0.29), 32 * out);
  shade.style.opacity = ease(t, 0.47, 1.04) * (1 - ease(t, 2.21, 2.51));
  const detail = ease(t, 0.84, 1.21) * (1 - ease(t, 1.97, 2.27));
  show(closeup, detail, (1 - detail) * (t < 1.95 ? 25 : -28));
  const compact = h <= 540;
  const factsOnly = compact ? ease(t, 1.5, 1.69) : 0;
  show(caption, 1 - factsOnly, -12 * factsOnly);
  show(facts, (compact ? factsOnly : ease(t, 1.16, 1.49)) * (1 - ease(t, 2, 2.25)));
  [...facts.children].forEach((item, i) => {
    const enter = ease(t, 1.15 + i * 0.07, 1.44 + i * 0.07);
    show(item, enter, 24 * (1 - enter));
  });
  const enter = ease(t, 2.62, 3.18),
    exit = ease(t, 5.06, 5.51);
  show(face, enter * (1 - exit), 35 * (1 - enter) - 50 * exit);
  for (const [i, line] of [...face.children].entries()) {
    const step = ease(t, 2.68 + i * 0.095, 3.06 + i * 0.095);
    show(line, step, 16 * (1 - step));
  }
  const { turn, visibility, cable, power } = displayAt(t, layout.setup, layout.w <= 800 && h > 540);
  show(display, visibility);
  // Keep the CSS fallback in sync if the WebGL context is lost mid-scroll.
  monitor.style.transform = `perspective(1800px) translate3d(${turn * 70}%,0,0) rotateY(${turn * -36}deg) scale(${1 - 0.17 * turn})`;
  wire.style.strokeDashoffset = 1 - cable;
  bezel.style.opacity = power;
  const copy = displayCopyAt(t);
  show(displayCopy, copy, 26 * (1 - copy));
}

function paintLaptop(t, now, w, h, still, intro) {
  const swap = changed && !still ? clamp((now - changed) / 620) : 1;
  if (swap >= 0.28) current = selected;
  const amount = swap < 0.28 ? 1 - swap / 0.28 : 1 - (1 - (swap - 0.28) / 0.72) ** 3;
  const target = scenes[selected][0] === 'padlock' ? 1 : 0;
  music = musicFrom + (target - musicFrom) * ease(swap, 0, 1);
  const state = sceneAt(t, layout, intro, scenes[current][0], amount, music);
  const signature = JSON.stringify(state);
  if (previous !== signature) {
    previous = signature;
    const { x, y, width, pose } = state;
    // A tall hero can extend below the fold. Start the camera at the top
    // of the visible page and follow the slot back into its normal frame.
    const orbit = state.target?.[3] ?? 0;
    hardware.style.translate = orbit ? `0 ${-layout.extra * orbit}px` : '';
    const baseline = y + width * (0.269 + 0.047 * pose[2]);
    hardware.style.setProperty(
      '--contact',
      `translate3d(${x - 500}px,${baseline - 32}px,0) scale(${width / 1000})`,
    );
    const density = 1 - ease(t, 0.24, 0.85) * (1 - ease(t, 2.32, 2.98));
    hardware.style.setProperty('--density', density * (1 - orbit));
    const rendered = draw?.(state, w, h);
    if (rendered && root.dataset.opening === 'loading') root.dataset.opening = 'orbit';
    if (!rendered && intro < 1) {
      finishOpening();
      return;
    }
    if (!rendered) flatStudio(flat, state);
    hardware.classList.toggle('fallback', !rendered);
    monitor.hidden = !!rendered || !state.display;
    const content =
      {
        scan: 'Face Unlock scanning',
        match: state.desktop ? 'the desktop' : 'a successful face match',
        notched: 'Live Activities mirrored on an external display',
      }[state.screen] || scenes[current][2];
    const label =
      state.closed > 0.96 ? 'Closed Space Black MacBook Pro' : 'MacBook Pro showing ' + content;
    if (hardware.ariaLabel !== label) hardware.ariaLabel = label;
  }
  if (intro < 1 || swap < 1) request();
}

measure();
const observer = new ResizeObserver(measure);
[stage, viewport, $('.slot')].forEach((el) => observer.observe(el));
window.addEventListener('scroll', request, { passive: true });
window.addEventListener('hashchange', finishOpening);
window.addEventListener('pagehide', finishOpening);
document.addEventListener('intro-skipped', request);
motion.addEventListener('change', request);
document.addEventListener('visibilitychange', () => {
  openingTime(null);
  request();
});
$('#download').addEventListener('close', request);
let lastIntroProgress = 0;
function notifyIntroProgress() {
  const now = performance.now();
  if (now - lastIntroProgress < 200) return;
  lastIntroProgress = now;
  document.dispatchEvent(new Event('intro-progress'));
}

studio($('canvas'), () => {
  previous = null;
  request();
}, { deferExtras: true, onProgress: notifyIntroProgress })
  .then((renderer) => {
    draw = renderer;
    previous = null;
    request();
  })
  .catch(() => {
    hardware.classList.add('fallback');
    finishOpening();
    request();
  });

const expand = $('#expand');
expand.onclick = () => {
  const open = expand.getAttribute('aria-expanded') !== 'true';
  expand.setAttribute('aria-expanded', open);
  $('#catalog').inert = !open;
};

const reveal = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries)
      if (isIntersecting) {
        target.classList.add('in');
        reveal.unobserve(target);
      }
  },
  { threshold: 0.08 },
);
document.querySelectorAll('.reveal').forEach((el) => reveal.observe(el));

async function download() {
  autoplay(false);
  const modal = $('#download');
  const status = $('#download [role=status]');
  const link = $('#download a');
  link.hidden = true;
  status.textContent = 'Checking for the latest version…';
  if (modal.open) return;
  modal.showModal();
  const controller = new AbortController();
  modal.addEventListener('close', () => controller.abort(), { once: true });
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(feed, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw Error();
    const installer = stableInstaller(await response.json());
    if (controller.signal.aborted || !modal.open) return;
    if (!installer) {
      status.textContent = 'Coming soon. The first public Mac installer hasn’t been released yet.';
      return;
    }
    link.href = installer.url;
    link.textContent = 'Download Parallax ' + installer.version + ' (.dmg)';
    status.textContent = installer.unnotarized
      ? 'This Apple silicon build has not been notarized by Apple. macOS may prevent it from opening. If the download doesn’t start, use the link below.'
      : 'Your download should start automatically. If it doesn’t, use the link below.';
    link.hidden = false;
    window.location.assign(installer.url);
  } catch {
    if (modal.open && !controller.signal.aborted) status.textContent = 'We couldn’t check for a stable installer. Please try again.';
    if (modal.open && controller.signal.aborted && link.hidden) status.textContent = 'The release check timed out. Please try again.';
  } finally {
    clearTimeout(timeout);
  }
}
document.querySelectorAll('[data-download]').forEach((button) => (button.onclick = download));

const menu = $('#menu');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', open);
  $('nav').classList.toggle('open', open);
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target)) toggleMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleMenu(false);
});
