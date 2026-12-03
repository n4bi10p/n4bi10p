import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { escape, panel, text } from './appearance.mjs';
import { profileCard } from './card.mjs';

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

async function albumCover(album) {
  if (!Array.isArray(album?.images)) return null;
  const images = album.images.filter((image) =>
    typeof image?.url === 'string' && /^https:\/\/(?:i\.scdn\.co|image-cdn-[a-z]{2}\.spotifycdn\.com)\/image\/[a-z0-9]+$/i.test(image.url)
    && (image.width == null || image.height == null || image.width === image.height));
  const image = images.findLast(({ width }) => width >= 256) ?? images[0];
  if (!image) return null;
  // A self-contained SVG image cannot load a remote cover inside GitHub's README.
  const maxBytes = 512 * 1024;
  let bytes;
  try {
    const response = await fetch(image.url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxBytes) return null;
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > maxBytes) return null;
      chunks.push(chunk);
    }
    bytes = Buffer.concat(chunks, length);
  } catch {
    return null;
  }
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg'
    : bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'image/png' : null;
  if (!mime) return null;
  return {
    image: `data:${mime};base64,${bytes.toString('base64')}`,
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
    cover: await albumCover(track.album),
    checked: `${today} · ${timeFormat.format(now)} IST`,
  };
}

const caption = { size: 20, color: '#bcbcbc', tracking: 1 };

function codingPanel(data) {
  const id = 'coding';
  const heading = text(23, 32, 'WAKATIME', caption)
    + text(815, 32, '“I use Arch btw!”', { size: 24, anchor: 'end' });
  const rule = '<path d="M22 45h796" stroke="#535353"/>';
  if (data.state) {
    const height = 91;
    return { id, height, markup: panel({
      id, height, seed: 2290,
      body: heading + rule + text(23, 76, data.state, { size: 26, color: '#ccc' }),
    }) };
  }
  const stats = [[23, 'TODAY · IST', data.today], [303, 'LAST 7 DAYS', data.week], [584, 'BLOCKS TODAY', String(data.blocks)]];
  const body = stats.map(([x, label, value]) =>
    text(x, 71, label, { ...caption, size: 19 })
    + text(x, 111, value, { size: 32 })).join('');
  const height = 126;
  return { id, height, markup: panel({
    id, height, seed: 2290,
    body: heading + rule + body,
  }) };
}

function fit(value, max) {
  const characters = [...value];
  return characters.length > max ? `${characters.slice(0, max - 1).join('')}…` : value;
}

const profileWidth = 840;
const coverSlotWidth = 126;
const coverSize = 102;
function spotifyPanel(data) {
  const id = 'spotify';
  const left = data.cover ? coverSlotWidth + 22 : 22;
  const heading = text(left, 32, 'SPOTIFY', caption);
  if (data.state) {
    const height = 87;
    return { id, height, markup: panel({
      id, height, seed: 4017,
      body: heading + text(22, 73, data.state, { size: 26, color: '#ddd' }),
    }) };
  }
  const height = data.cover ? 126 : 133;
  const coverX = (coverSlotWidth - coverSize) / 2;
  const coverY = (height - coverSize) / 2;
  const artwork = data.cover
    ? `<image x="${coverX}" y="${coverY}" width="${coverSize}" height="${coverSize}" href="${data.cover.image}"/>`
    : '';
  const markup = panel({
    id, height, seed: 4017,
    body: artwork + heading + text(profileWidth - 25, 32, 'PLAYING AT LAST CHECK', { ...caption, size: 18, anchor: 'end' })
      + text(left, 78, fit(data.title, data.cover ? 35 : 42), { size: 29 })
      + text(left, 109, fit(data.artists, 27), { size: 23, color: '#ddd' })
      + text(profileWidth - 25, 109, data.checked, { size: 20, color: '#bcbcbc', anchor: 'end' }),
  });
  return { id, height, markup };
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
const linksRegion = /(?<=<!-- activity:links:start -->\n)[\s\S]*?(?=\n<!-- activity:links:end -->)/;
const previous = contents.match(region)?.[0];
if (previous === undefined || !linksRegion.test(contents)) throw new Error('README activity markers missing');
const codingAlt = waka.state ? `WakaTime. ${waka.state}.`
  : `WakaTime. ${waka.today} today in IST. ${waka.week} in seven days. ${waka.blocks} coding blocks today.`;
const spotifyAlt = spotify.state ? `Spotify. ${spotify.state}.`
  : `Spotify. ${spotify.title} by ${spotify.artists}. Playing at ${spotify.checked}.`;
const alt = [
  'Nabil Shaikh (@n4bi10p). cyberpsycho. AI and Web3 developer, 6× hackathon winner, Pune.',
  'Ichigo and a pixel cat under a falling cherry blossom tree.',
  'Projects: ZEXVRO, agent-ready PaaS on Stellar. DEDSEC, private paid access on Midnight. FAIR, a Pune tech community I co-founded.',
  'Tech stack: Python, C++, TypeScript, Rust, JavaScript, Solidity, React, Next.js, Node.js, NestJS, Docker, Linux, AWS, Azure, GCP, Supabase, MongoDB, MySQL, Stellar/Soroban, Midnight, and Aptos. AI tools: Codex, AGY, Claude Code, T3 Code, and Cursor.',
  codingAlt, 'I use Arch btw!', spotifyAlt,
  'Arch loadout: n4bi10p@blackrose. Host: Katana GF76. Kernel: Linux 6.18.62-1-lts. Terminal: kitty. CPU: Intel Core i5-11400H. GPU: NVIDIA GeForce GTX 1650. Memory: 32.00 GiB.',
].join(' ');
const codingArt = codingPanel(waka);
const spotifyArt = spotifyPanel(spotify);
// A new URL prevents stale SVGs from being reused by the profile image cache.
const illustrations = await Promise.all([false, true].map(async (narrow) => {
  const svg = await profileCard({ narrow, coding: codingArt, spotify: spotifyArt, alt });
  const version = createHash('sha256').update(svg).digest('hex').slice(0, 16);
  return { path: `assets/activity/card-${version}.svg`, svg };
}));
const [desktop, mobile] = illustrations;
const raw = 'https://raw.githubusercontent.com/n4bi10p/n4bi10p/main/';
const block = `<div><picture><source media="(max-width: 540px)" srcset="${raw}${mobile.path}"><img align="absmiddle" width="100%" src="${raw}${desktop.path}" alt="${escape(alt)}"></picture></div>`;
const links = [
  `<a href="${spotify.url ?? spotifyHome}">Spotify ↗</a>`,
  spotify.cover?.url && `<a href="${spotify.cover.url}">Album ↗</a>`,
  '<a href="assets/mono/arch.svg">Fastfetch ↗</a>',
].filter(Boolean).join(' · ');

await mkdir(new URL('assets/activity/', repo), { recursive: true });
await Promise.all(illustrations.map(({ path, svg }) => writeFile(new URL(path, repo), svg)));
await writeFile(readme, contents.replace(region, () => block).replace(linksRegion, () => `<div><sub>${links}</sub></div>`));

const current = new Set(illustrations.map(({ path }) => path));
const oldPaths = [...previous.matchAll(/(?:src|srcset)="(?:https:\/\/raw\.githubusercontent\.com\/n4bi10p\/n4bi10p\/main\/)?(assets\/activity\/(?:card|coding|spotify)-[0-9a-f]{16}\.svg)"/g)]
  .map(([, path]) => path)
  .filter((path) => !current.has(path));
await Promise.all(oldPaths.map((path) => rm(new URL(path, repo), { force: true })));
// Let Actions publish the explicit unavailable state, then flag the failed API check.
if (waka.failed || spotify.failed) process.exitCode = 1;
