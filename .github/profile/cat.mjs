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

function speechLayout(section, width, spriteHeight) {
  if (!section.greet) return null;
  const fontSize = width < 500 ? 14 : 21;
  const padding = width < 500 ? 7 : 9;
  const height = fontSize + 2 * padding;
  const tipY = -spriteHeight / 2;
  const y = tipY - 7 - height;
  return { fontSize, padding, height, tipY, y, clearance: 4 - y };
}

function speech(section, width, catX, layout) {
  if (!layout) return '';
  const [start, end] = section.greet;
  const { fontSize, padding, height, tipY, y } = layout;
  const base = y + height;

  return section.greetings.map((greeting, index) => {
    const boxWidth = Math.ceil(greeting.length * fontSize * .59) + 2 * padding;
    const x = Math.max(4 - catX, Math.min(width - catX - boxWidth - 4, -boxWidth / 2));
    const duration = route.seconds * section.greetings.length;
    const shift = route.seconds * index;
    return `<g visibility="hidden">${intermittent(shift + start, shift + end, duration)}
<rect x="${x}" y="${y}" width="${boxWidth}" height="${height}" rx="2" fill="#121212" stroke="#969696"/>
<path d="M-5 ${base - .5} 0 ${tipY} 5 ${base - .5}" fill="#121212" stroke="#969696" stroke-linejoin="round"/>
${text(x + padding, y + fontSize + padding - 2, greeting, { size: fontSize, weight: 650 })}
</g>`;
  }).join('');
}

export function catOverlay(name, width, height, { column = 0, row = 0, leftInset = 0 } = {}) {
  const section = route[name];
  const { path } = section;
  const tile = name === 'links';
  const sceneWidth = tile ? width * 4 : width + leftInset;
  const offsetX = tile ? width * column : leftInset;
  const offsetY = tile ? height * row : 0;
  const size = tile ? 37 : width < 500 ? 36 : 48;
  const spriteHeight = size * 28 / 32;
  const layout = speechLayout(section, width, spriteHeight);
  const stop = layout && path.find(([t]) => t === section.greet[0]);
  const speechX = stop ? stop[1] * sceneWidth - offsetX : 0;
  const steps = [path[0], ...path, path.at(-1)];
  const times = [0, ...path.map(([t]) => time(t, route.seconds)), 1].join(';');
  const positions = steps.map(([t, x, y]) => {
    const panelY = y * height - offsetY;
    const greeting = layout && t >= section.greet[0] && t <= section.greet[1];
    const catY = greeting ? Math.max(panelY, layout.clearance) : panelY;
    return `${(x * sceneWidth - offsetX).toFixed(1)} ${catY.toFixed(1)}`;
  }).join(';');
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
</svg></g>
${speech(section, width, speechX, layout)}
</g></g>`;
}
