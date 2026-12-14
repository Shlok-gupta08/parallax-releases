const shapes = {
  padlock: '<path d="M10 4l11-2v14a3.6 3.6 0 1 1-2-3.2V7l-9 1.8v9.5a3.6 3.6 0 1 1-2-3.2V5q0-.6 2-1Z"/>',
  apple:
    '<path d="M17.5 1c.3 2.7-2.2 5.5-4.9 5.2C12.4 3.6 14.9 1.3 17.5 1Zm4 15.9c-.6 1.9-2.7 6-5.1 6-1.5 0-2.3-1-4.1-1-1.7 0-2.6 1-4 1-2.8 0-6.3-6.2-6.3-10.5 0-3.7 2.6-6.2 5.6-6.2 1.6 0 3.3 1.1 4.5 1.1 1.1 0 3.1-1.3 5-1.1 1.1 0 3 .4 4.3 2.3-3.8 2.2-3.6 7 .1 8.4Z"/>',
  shelf:
    '<path d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2H2zm0 3h20v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>',
};
const lines = {
  controls:
    'M2 7h8m6 0h6M2 17h2m6 0h12M16 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M10 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  agents: 'M6 7l-5 5 5 5m12-10 5 5-5 5M14 4l-4 16',
  mixer: 'M4 2v10m0 6v4m8-20v3m0 6v11m8-20v10m0 6v4M2 15h4M10 8h4m4 7h4',
  windows: 'M2 5h20v14H2zM12 5v14',
  script: 'M3 6h18v15H3zM12 2v.1M7 10h10M7 14h10M7 18h5',
  voice: 'M2 10v4M6 6v12M10 2v20M14 8v8M18 5v14M22 10v4',
  layers: 'M2 8l10-5 10 5-10 5zM2 13l10 5 10-5M2 17l10 5 10-5',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  download: 'M12 2v13m-5-5 5 5 5-5M4 16v4h16v-4',
};
export function icon(key) {
  const path =
    shapes[key] ||
    `<path d="${lines[key]}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">${path}</svg>`;
}
