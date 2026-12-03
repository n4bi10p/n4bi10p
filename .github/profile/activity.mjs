import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { escape, panel, text } from './appearance.mjs';
import { catOverlay } from './cat.mjs';

const zone = 'Asia/Kolkata';
const repo = new URL('../../', import.meta.url);
const spotifyHome = 'https://open.spotify.com/';
const now = new Date();
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: zone });
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
});
const today = dateFormat.format(now);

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

function albumCover(album) {
  if (!Array.isArray(album?.images)) return null;
  const images = album.images.filter((image) =>
    typeof image?.url === 'string' && /^https:\/\/(?:i\.scdn\.co|image-cdn-[a-z]{2}\.spotifycdn\.com)\/image\/[a-z0-9]+$/i.test(image.url)
    && (image.width == null || image.height == null || image.width === image.height));
  const image = images.findLast(({ width }) => width >= 256) ?? images[0];
  if (!image) return null;
  const name = typeof album.name === 'string' && clean(album.name);
  return {
    image: image.url,
    alt: name ? `Album artwork for ${name}` : 'Album artwork',
    url: /^[a-zA-Z0-9]{22}$/.test(album.id ?? '') ? `${spotifyHome}album/${album.id}` : null,
  };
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
    cover: albumCover(track.album),
    checked: `${today} · ${timeFormat.format(now)} IST`,
  };
}

const caption = { size: 20, color: '#bcbcbc', tracking: 1 };

function codingPanel(data) {
  const heading = text(23, 32, 'WAKATIME', caption)
    + text(815, 32, '“I use Arch btw!”', { size: 24, anchor: 'end' });
  const rule = '<path d="M22 45h796" stroke="#535353"/>';
  if (data.state) {
    return panel({
      height: 91, overlay: catOverlay('coding', 840, 91), seed: 2290, title: `WakaTime. ${data.state}. I use Arch btw!`,
      body: heading + rule + text(23, 76, data.state, { size: 26, color: '#ccc' }),
    });
  }
  const stats = [[23, 'TODAY · IST', data.today], [303, 'LAST 7 DAYS', data.week], [584, 'BLOCKS TODAY', String(data.blocks)]];
  const body = stats.map(([x, label, value]) =>
    text(x, 71, label, { ...caption, size: 19 })
    + text(x, 111, value, { size: 32 })).join('');
  return panel({
    height: 126, overlay: catOverlay('coding', 840, 126), seed: 2290, title: `WakaTime. ${data.today} today in IST, ${data.week} in seven days, ${data.blocks} coding blocks today. I use Arch btw!`,
    body: heading + rule + body,
  });
}

function fit(value, max) {
  const characters = [...value];
  return characters.length > max ? `${characters.slice(0, max - 1).join('')}…` : value;
}

const profileWidth = 840;
const coverSize = 126;
const coverShare = 100 * coverSize / profileWidth;

function spotifyPanel(data) {
  const heading = text(22, 32, 'SPOTIFY', caption);
  if (data.state) {
    return panel({
      height: 87, overlay: catOverlay('spotify', profileWidth, 87), seed: 4017, title: `Spotify. ${data.state}.`,
      body: heading + text(22, 73, data.state, { size: 26, color: '#ddd' }),
    });
  }
  // The two adjacent images use the same source height and proportional widths.
  const leftInset = data.cover ? coverSize : 0;
  const width = profileWidth - leftInset;
  const height = data.cover ? coverSize : 133;
  return panel({
    width, height, overlay: catOverlay('spotify', width, height, { leftInset }), seed: 4017,
    title: `Spotify. ${data.title} by ${data.artists}. Playing at ${data.checked}.`,
    body: heading + text(width - 25, 32, 'PLAYING AT LAST CHECK', { ...caption, size: 18, anchor: 'end' })
      + text(22, 78, fit(data.title, data.cover ? 35 : 42), { size: 29 })
      + text(22, 109, fit(data.artists, 27), { size: 23, color: '#ddd' })
      + text(width - 25, 109, data.checked, { size: 20, color: '#bcbcbc', anchor: 'end' }),
  });
}

function spotifyRow(data, alt, path) {
  const link = data.url ?? spotifyHome;
  const cover = data.cover
    ? `<a href="${data.cover.url ?? link}"><img align="absmiddle" width="${coverShare}%" src="${escape(data.cover.image)}" alt="${escape(data.cover.alt)}"></a>`
    : '';
  const panelShare = data.cover ? 100 - coverShare : 100;
  return `<div>${cover}<a href="${link}"><img align="absmiddle" width="${panelShare}%" src="${path}" alt="${escape(alt)}"></a></div>`;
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
const previous = contents.match(region)?.[0];
if (!previous) throw new Error('README activity markers missing');
const codingAlt = waka.state ? `WakaTime. ${waka.state}.`
  : `WakaTime. ${waka.today} today in IST. ${waka.week} in seven days. ${waka.blocks} coding blocks today.`;
const spotifyAlt = spotify.state ? `Spotify. ${spotify.state}.`
  : `Spotify. ${spotify.title} by ${spotify.artists}. Playing at ${spotify.checked}.`;
// A new URL prevents stale SVGs from being reused by the profile image cache.
const illustrations = new Map([
  ['coding', codingPanel(waka)],
  ['spotify', spotifyPanel(spotify)],
].map(([name, svg]) => {
  const version = createHash('sha256').update(svg).digest('hex').slice(0, 16);
  return [name, { path: `assets/activity/${name}-${version}.svg`, svg }];
}));
const codingPath = illustrations.get('coding').path;
const spotifyPath = illustrations.get('spotify').path;
const block = [
  `<div><img align="absmiddle" width="100%" src="${codingPath}" alt="${escape(codingAlt)} I use Arch btw!"></div>`,
  spotifyRow(spotify, spotifyAlt, spotifyPath),
].join('\n');

await mkdir(new URL('assets/activity/', repo), { recursive: true });
await Promise.all([...illustrations.values()].map(({ path, svg }) => writeFile(new URL(path, repo), svg)));
await writeFile(readme, contents.replace(region, () => block));

const oldPaths = [...previous.matchAll(/src="(assets\/activity\/(?:coding|spotify)-[0-9a-f]{16}\.svg)"/g)]
  .map(([, path]) => path)
  .filter((path) => path !== codingPath && path !== spotifyPath);
await Promise.all(oldPaths.map((path) => rm(new URL(path, repo), { force: true })));
// Let Actions publish the explicit unavailable state, then flag the failed API check.
if (waka.failed || spotify.failed) process.exitCode = 1;
