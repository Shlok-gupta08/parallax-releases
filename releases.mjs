const repository = 'Shlok-gupta08/parallax-releases';
export const feed = `https://raw.githubusercontent.com/${repository}/updates/releases.json`;

export function stableInstaller(releases) {
  if (!Array.isArray(releases)) throw new Error('Invalid release feed');
  let best;
  for (const item of releases) {
    if (item?.draft !== false || item.prerelease !== false || !Array.isArray(item.assets)) continue;
    const match = /^v?(\d+\.\d+\.\d+)(?:\+build\.(\d+))?$/.exec(item.tag_name);
    if (!match) continue;
    const url = `https://github.com/${repository}/releases/download/${item.tag_name}/Parallax.dmg`;
    const asset = item.assets.find(a => a?.name === 'Parallax.dmg' &&
      typeof a.browser_download_url === 'string' && a.browser_download_url.replace(/%2B/i, '+') === url);
    if (!asset) continue;
    const version = match[1];
    const build = BigInt(match[2] ?? 0);
    const order = best ? version.localeCompare(best.version, 'en', { numeric: true }) : 1;
    if (order > 0 || (order === 0 && build > best.build)) {
      best = { url, version, build, unnotarized: item.unnotarized === true };
    }
  }
  return best && { url: best.url, version: best.version, unnotarized: best.unnotarized };
}
