import { readFile } from 'node:fs/promises';
import { text } from './appearance.mjs';

const [source, sprite] = await Promise.all([
  readFile(new URL('cat-route.json', import.meta.url), 'utf8'),
  readFile(new URL('art/cat-sprite.png', import.meta.url), 'base64'),
]);
const route = JSON.parse(source);
const phase = (time, duration) => Number((time / duration).toFixed(6));

function bubble(phrase, start, end, duration, x, width, spriteHeight) {
  const size = width < 500 ? 14 : 21;
  const padding = width < 500 ? 7 : 9;
  const height = size + 2 * padding;
  const tip = -spriteHeight / 2;
  const bottom = tip - 7;
  const top = bottom - height;
  const boxWidth = Math.ceil(phrase.length * size * .59) + 2 * padding;
  const left = Math.max(5 - x, Math.min(width - x - boxWidth - 5, -boxWidth / 2));
  const timing = start
    ? `values="hidden;visible;hidden;hidden" keyTimes="0;${phase(start, duration)};${phase(end, duration)};1"`
    : `values="visible;hidden;hidden" keyTimes="0;${phase(end, duration)};1"`;
  return `<g visibility="hidden">
<animate attributeName="visibility" ${timing} calcMode="discrete" dur="${duration}s" repeatCount="indefinite"/>
<rect x="${left}" y="${top}" width="${boxWidth}" height="${height}" rx="2" fill="#121212" stroke="#969696"/>
<path d="M-5 ${bottom - .5} 0 ${tip} 5 ${bottom - .5}" fill="#121212" stroke="#969696" stroke-linejoin="round"/>
${text(left + padding, top + size + padding - 2, phrase, { size, weight: 650 })}
</g>`;
}

export function roamingCat(width, sections) {
  const narrow = width < 500;
  const size = narrow ? 32 : 48;
  const height = size * 28 / 32;
  const heroPath = route.hero[narrow ? 'narrow' : 'desktop'];
  const points = heroPath.map(([time, x, y]) => [time, x * width, y * sections.hero.height]);
  const greetings = route.hero.greetings.map(([start, end, phrase]) =>
    bubble(phrase, start, end, route.seconds, points.find(([time]) => time === start)[1], width, height));

  for (const name of ['coding', 'spotify', 'arch']) {
    const { path, greet: [start, end], greetings: phrases } = route[name];
    const { y: top, height: panelHeight } = sections[name];
    points.push(...path.map(([time, x, y]) => [time, x * width, top + y * panelHeight]));
    const x = path.find(([time]) => time === start)[1] * width;
    const duration = route.seconds * phrases.length;
    greetings.push(...phrases.map((phrase, index) => {
      const offset = index * route.seconds;
      return bubble(phrase, offset + start, offset + end, duration, x, width, height);
    }));
  }

  const { y: archTop, height: archHeight } = sections.arch;
  const [, startX, startY] = points[0];
  points.push(
    [27.1, width * .93, archTop + archHeight - size / 2],
    [29.7, width * .93, sections.coding.y],
    [31.1, width * .64, startY],
    [route.seconds, startX, startY],
  );
  const positions = points.map(([, x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(';');
  const times = points.map(([time]) => phase(time, route.seconds)).join(';');
  let facing = 1;
  const directions = points.map(([, x], i) => {
    const next = points[i + 1]?.[1];
    if (next !== undefined && next !== x) facing = next > x ? 1 : -1;
    return `${facing} 1`;
  }).join(';');

  return `<g class="profile-cat" transform="translate(${startX} ${startY})" aria-hidden="true" font-family="Geist, system-ui, sans-serif">
<animateTransform attributeName="transform" type="translate" values="${positions}" keyTimes="${times}" dur="${route.seconds}s" repeatCount="indefinite" calcMode="linear"/>
<g><animateTransform attributeName="transform" type="scale" values="${directions}" keyTimes="${times}" dur="${route.seconds}s" repeatCount="indefinite" calcMode="discrete"/>
<svg x="${-size / 2}" y="${-height / 2}" width="${size}" height="${height}" viewBox="0 0 32 28" overflow="hidden">
<image width="96" height="28" href="data:image/png;base64,${sprite}" style="image-rendering:pixelated"><animate attributeName="x" values="0;-32;0" dur=".46s" calcMode="discrete" repeatCount="indefinite"/></image>
</svg></g>
${greetings.join('\n')}
</g>`;
}
