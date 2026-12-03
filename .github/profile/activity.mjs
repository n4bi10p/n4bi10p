import { readFile, writeFile } from 'node:fs/promises';

const zone = 'Asia/Kolkata';
const repo = new URL('../../', import.meta.url);
const icon = (await readFile(new URL('spotify-icon.svg', import.meta.url), 'utf8'))
  .replace(/^<\?xml[^>]*\?>/, '');
const spotifyHome = 'https://open.spotify.com/';
const now = new Date();
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: zone });
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
});
const today = dateFormat.format(now);

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => value.replace(/[&<>"']/g, (char) => entities[char]);
const clean = (value) => value.replace(/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, ' ').trim();

async function json(url, options = {}) {
  const response = await fetch(url, {
    ...options, signal: AbortSignal.timeout(12_000), redirect: 'error',
  });
  if (response.status === 204) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new Error('Invalid JSON response');
  }
}

async function snapshot(provider, configured, getData) {
  if (!configured) return { state: 'Awaiting authorization' };
  try {
    return await getData();
  } catch (error) {
    const code = /^HTTP \d{3}$/.test(error.message) ? error.message : 'network or response error';
    console.error(`${provider}: ${code}`);
    return { state: 'Temporarily unavailable', failed: true };
  }
}

function seconds(value) {
  if (!Number.isFinite(value) || value < 0) throw new Error('Invalid duration');
  return value;
}

function formatHours(total) {
  const minutes = Math.floor(total / 60);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

async function coding() {
  const headers = { Authorization: `Bearer ${process.env.WAKATIME_TOKEN}` };
  const root = 'https://api.wakatime.com/api/v1/users/current/';
  const start = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000);
  const week = new URLSearchParams({ start: start.toISOString().slice(0, 10), end: today, timezone: zone });
  const day = new URLSearchParams({ date: today, timezone: zone, slice_by: 'project' });
  const [summary, durations] = await Promise.all([
    json(`${root}summaries?${week}`, { headers }),
    json(`${root}durations?${day}`, { headers }),
  ]);
  if (!Array.isArray(summary?.data) || !Array.isArray(durations?.data)) {
    throw new Error('Invalid WakaTime response');
  }
  const weekly = summary.data.reduce((total, day) => total + seconds(day.grand_total?.total_seconds), 0);
  const daily = summary.data.find((day) => day.range?.date === today)?.grand_total?.total_seconds ?? 0;
  const blocks = durations.data.filter((block) => seconds(block.duration) > 0);
  return { today: formatHours(seconds(daily)), week: formatHours(weekly), blocks: blocks.length };
}

async function playing() {
  const client = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString('base64');
  const token = await json('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${client}` },
    body: new URLSearchParams({
      grant_type: 'refresh_token', refresh_token: process.env.SPOTIFY_REFRESH_TOKEN,
    }),
  });
  if (typeof token?.access_token !== 'string' || !token.access_token) throw new Error('Missing access token');
  const data = await json('https://api.spotify.com/v1/me/player/currently-playing', {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!data?.is_playing) return { state: 'Nothing playing at last check' };
  const track = data.item;
  // Local files, ads, and episodes do not have a public Spotify track link.
  if (track?.type !== 'track' || track.is_local || !/^[a-zA-Z0-9]{22}$/.test(track.id ?? '')) {
    return { state: 'No shareable track at last check' };
  }
  if (typeof track.name !== 'string' || !Array.isArray(track.artists)) throw new Error('Invalid track');
  const artists = track.artists.map(({ name }) => clean(name)).join(', ');
  return {
    title: clean(track.name), artists, url: `${spotifyHome}track/${track.id}`,
    checked: `${today} · ${timeFormat.format(now)} IST`,
  };
}

function label(x, y, value, size = 24, color = '#f5f5f5', anchor = 'start') {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${escape(value)}</text>`;
}

function strip(height, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="${height}" viewBox="0 0 840 ${height}" preserveAspectRatio="none" role="img">
<title>${escape(title)}</title>
<path fill="#969696" d="M0 0h840v${height}H0z"/>
<path fill="#0f0f0f" d="M2 0h836v${height - 2}H2z"/>
<g font-family="monospace">${body}</g>
</svg>\n`;
}

function codingPanel(data) {
  const heading = `${label(22, 30, 'WAKATIME', 24)}${label(818, 30, '“I use Arch btw!”', 24, '#ddd', 'end')}`;
  if (data.state) {
    return strip(83, `WakaTime. ${data.state}. I use Arch btw!`,
      `${heading}${label(22, 65, data.state, 24, '#bcbcbc')}`);
  }
  const stats = [[22, 'TODAY · IST', data.today], [306, 'LAST 7 DAYS', data.week], [593, 'BLOCKS TODAY', String(data.blocks)]];
  const body = stats.map(([x, caption, value]) =>
    `${label(x, 59, caption, 19, '#bcbcbc')}${label(x, 94, value, 30)}`).join('');
  return strip(108, `WakaTime. ${data.today} today in IST, ${data.week} in seven days, ${data.blocks} coding blocks today. I use Arch btw!`,
    `${heading}<path d="M22 39h796" stroke="#555"/>${body}`);
}

function fit(value, max) {
  const characters = [...value];
  return characters.length > max ? `${characters.slice(0, max - 1).join('')}…` : value;
}

function spotifyPanel(data) {
  const logo = icon.replace('<svg ', '<svg x="22" y="13" width="56" height="56" ');
  if (data.state) {
    return strip(83, `Spotify. ${data.state}.`,
      `${logo}${label(104, 32, 'SPOTIFY', 21, '#bcbcbc')}${label(104, 65, data.state)}`);
  }
  return strip(114, `Spotify. ${data.title} by ${data.artists}. Playing at ${data.checked}.`,
    `${logo}${label(104, 30, 'SPOTIFY / PLAYING AT LAST CHECK', 20, '#bcbcbc')}
${label(104, 62, fit(data.title, 43), 27)}${label(104, 92, fit(data.artists, 34), 22, '#ddd')}
${label(818, 92, data.checked, 18, '#bcbcbc', 'end')}`);
}

const hasSpotify = ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET', 'SPOTIFY_REFRESH_TOKEN']
  .every((name) => process.env[name]);
const [waka, spotify] = await Promise.all([
  snapshot('WakaTime', process.env.WAKATIME_TOKEN, coding),
  snapshot('Spotify', hasSpotify, playing),
]);

const readme = new URL('readme.md', repo);
const contents = await readFile(readme, 'utf8');
const region = /(?<=<!-- activity:start -->\n)[\s\S]*?(?=\n<!-- activity:end -->)/;
if (!region.test(contents)) throw new Error('README activity markers missing');
const codingAlt = waka.state ? `WakaTime. ${waka.state}.`
  : `WakaTime. ${waka.today} today in IST. ${waka.week} in seven days. ${waka.blocks} coding blocks today.`;
const spotifyAlt = spotify.state ? `Spotify. ${spotify.state}.`
  : `Spotify. ${spotify.title} by ${spotify.artists}. Playing at ${spotify.checked}.`;
const block = [
  `<div><img align="absmiddle" width="100%" src="assets/mono/coding.svg" alt="${escape(codingAlt)} I use Arch btw!"></div>`,
  `<div><a href="${spotify.url ?? spotifyHome}"><img align="absmiddle" width="100%" src="assets/mono/spotify.svg" alt="${escape(spotifyAlt)}"></a></div>`,
].join('\n');
await Promise.all([
  writeFile(new URL('assets/mono/coding.svg', repo), codingPanel(waka)),
  writeFile(new URL('assets/mono/spotify.svg', repo), spotifyPanel(spotify)),
  writeFile(readme, contents.replace(region, () => block)),
]);
// Let Actions publish the explicit unavailable state, then flag the failed API check.
if (waka.failed || spotify.failed) process.exitCode = 1;
