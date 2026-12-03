import { readFile } from 'node:fs/promises';
import { text } from './appearance.mjs';

const [routeSource, sprite] = await Promise.all([
  readFile(new URL('cat-route.json', import.meta.url), 'utf8'),
  readFile(new URL('art/cat-sprite.png', import.meta.url), 'base64'),
]);
const route = JSON.parse(routeSource);
const time = (seconds, duration) => Number((seconds / duration).toFixed(6));

function intermittent(start, end, duration) {
  return `<animate attributeName="visibility" values="hidden;visible;hidden;hidden" keyTimes="0;${time(start, duration)};${time(end, duration)};1" calcMode="discrete" dur="${duration}s" repeatCount="indefinite"/>`;
}

const speechPlacement = {
  coding: { right: 622, top: 6 },
  spotify: { right: 549, top: 5 },
  arch: { right: 694, top: 4 },
};

function wrap(greeting, limit) {
  const lines = [];
  let line = '';
  for (const word of greeting.split(' ')) {
    if (line && line.length + word.length + 1 > limit) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  return [...lines, line];
}

function speech(name, section, width, height) {
  if (!section.greet) return '';
  const [start, end] = section.greet;
  const narrow = width < 500;
  const fontSize = narrow ? 12 : 21;
  const lineHeight = fontSize + 4;
  const padding = narrow ? 6 : 9;

  return section.greetings.map((greeting, index) => {
    // Keep the live metrics and track metadata visible while the cat talks.
    const lines = narrow ? wrap(greeting, 16) : [greeting];
    const longest = Math.max(...lines.map((line) => line.length));
    const boxWidth = Math.ceil(longest * fontSize * .59) + 2 * padding;
    const boxHeight = lines.length * lineHeight + 2 * padding - 4;
    const { right, top } = speechPlacement[name];
    const x = narrow ? 12 : right - boxWidth;
    const y = narrow ? height - boxHeight - 6 : top;
    const duration = route.seconds * section.greetings.length;
    const shift = route.seconds * index;
    const copy = lines.map((line, row) =>
      text(x + padding, y + fontSize + padding - 2 + row * lineHeight, line, { size: fontSize, weight: 650 })).join('');
    return `<g visibility="hidden">${intermittent(shift + start, shift + end, duration)}
<rect x="${x}" y="${y}" width="${boxWidth}" height="${boxHeight}" rx="2" fill="#121212" stroke="#969696"/>
${copy}
</g>`;
  }).join('');
}

export function catOverlay(name, width, height, { column = 0, row = 0 } = {}) {
  const section = route[name];
  const { path } = section;
  const tile = name === 'links';
  const sceneWidth = tile ? width * 4 : width;
  const offsetX = tile ? width * column : 0;
  const offsetY = tile ? height * row : 0;
  const size = tile ? 37 : width < 500 ? 36 : 48;
  const spriteHeight = size * 28 / 32;
  const steps = [path[0], ...path, path.at(-1)];
  const times = [0, ...path.map(([t]) => time(t, route.seconds)), 1].join(';');
  const positions = steps.map(([, x, y]) =>
    `${(x * sceneWidth - offsetX).toFixed(1)} ${(y * height - offsetY).toFixed(1)}`).join(';');
  let facing = 1;
  const directions = steps.map(([, x], i) => {
    const next = steps[i + 1]?.[1];
    if (next !== undefined && next !== x) facing = next > x ? 1 : -1;
    return `${facing} 1`;
  }).join(';');
  const [start] = path[0];
  const [end] = path.at(-1);
  const border = '<style>@media (prefers-reduced-motion:reduce){.profile-cat{display:none}}</style>';

  return `${border}<g class="profile-cat" aria-hidden="true" font-family="Geist, system-ui, sans-serif">
<g visibility="hidden">
${intermittent(start, end, route.seconds)}
<animateTransform attributeName="transform" type="translate" values="${positions}" keyTimes="${times}" dur="${route.seconds}s" repeatCount="indefinite" calcMode="linear"/>
<g><animateTransform attributeName="transform" type="scale" values="${directions}" keyTimes="${times}" dur="${route.seconds}s" repeatCount="indefinite" calcMode="discrete"/>
<svg x="${-size / 2}" y="${-spriteHeight / 2}" width="${size}" height="${spriteHeight}" viewBox="0 0 32 28" overflow="hidden">
<image width="96" height="28" href="data:image/png;base64,${sprite}" style="image-rendering:pixelated"><animate attributeName="x" values="0;-32;0" dur=".46s" calcMode="discrete" repeatCount="indefinite"/></image>
</svg></g></g>
${speech(name, section, width, height)}
</g>`;
}
