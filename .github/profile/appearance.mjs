import { readFile } from 'node:fs/promises';

const [font, tree] = await Promise.all([
  readFile(new URL('art/geist-latin.woff2', import.meta.url), 'base64'),
  // Original tree silhouette from MIT-licensed nsakura at 355a99af0cae4234c8b9b18c1edfe9525ea890e0.
  readFile(new URL('art/tree.txt', import.meta.url), 'utf8'),
]);

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escape = (value) => value.replace(/[&<>"']/g, (char) => entities[char]);
const rows = tree.trimEnd().split('\n');
const columns = Math.max(...rows.map((row) => row.length));

export function treeArt({ x, y, width, height, color = '#292929' }) {
  const dx = width / columns;
  const dy = height / rows.length;
  const lines = rows.map((row, index) => {
    const runs = [...row.matchAll(/\S+/g)].map((run) =>
      `<tspan x="${run.index}">${escape(run[0])}</tspan>`).join('');
    return `<text y="${index + 1}">${runs}</text>`;
  });
  return `<g aria-hidden="true" fill="${color}" transform="translate(${x} ${y}) scale(${dx.toFixed(3)} ${dy.toFixed(3)})"
font-family="monospace" font-size="1.65">${lines.join('')}</g>`;
}

function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

export function petals({ width, height, seed, count, color = '#969696' }) {
  const next = random(seed);
  const points = Array.from({ length: count }, (_, index) => {
    const glyph = ['*', '+', '.', ':'][index % 4];
    const x = 6 + next() * (width - 12);
    const drift = (next() - .5) * width * .19;
    const sway = 5 + next() * width * .026;
    const steps = 14;
    const duration = 4.8 + (height / 140) + next() * 4;
    const offset = next() * duration;
    const path = Array.from({ length: steps + 1 }, (_, step) => {
      const p = step / steps;
      const px = x + p * drift + Math.sin(p * 4 * Math.PI) * sway;
      const py = -12 + p * (height + 24);
      return `${step ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`;
    }).join(' ');
    return `<text opacity="${(.30 + next() * .25).toFixed(2)}" font-size="${(8 + next() * 5).toFixed(0)}">${glyph}<animateMotion path="${path}" dur="${duration.toFixed(2)}s" begin="-${offset.toFixed(2)}s" repeatCount="indefinite"/></text>`;
  });
  return `<g class="petals" aria-hidden="true" fill="${color}" font-family="monospace">${points.join('')}</g>`;
}

export function text(x, y, value, {
  size = 24, color = '#f5f5f5', weight = 500, anchor = 'start', tracking,
} = {}) {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}"${tracking ? ` letter-spacing="${tracking}"` : ''}>${escape(value)}</text>`;
}

export function panel({ width = 840, height, title, body, overlay = '', seed, count = 10, tree = '', rules = '', background = '#101010', petalColor }) {
  const edge = width < 500 ? 1 : 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img">
<title>${escape(title)}</title>
<style>@font-face{font-family:Geist;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:400 700}@media (prefers-reduced-motion:reduce){.petals{display:none}}</style>
<path fill="#969696" d="M0 0h${width}v${height}H0z"/>
<defs><clipPath id="inside"><path d="M${edge} 0h${width - 2 * edge}v${height - edge}H${edge}z"/></clipPath></defs>
<g clip-path="url(#inside)">
<path fill="${background}" d="M0 0h${width}v${height}H0z"/>
${tree}${petals({ width, height, seed, count, color: petalColor })}
${rules}
<g font-family="ui-monospace, Menlo, Consolas, monospace">${body}</g>
</g>
${overlay}
</svg>\n`;
}
