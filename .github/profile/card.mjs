import { readFile } from 'node:fs/promises';
import { escape, petals, profileStyles } from './appearance.mjs';
import { roamingCat } from './cat.mjs';

async function artwork(narrow) {
  const name = narrow ? 'card-narrow' : 'card';
  const [poster, ichigo, arch] = await Promise.all([
    readFile(new URL(`art/${name}-poster.png`, import.meta.url), 'base64'),
    readFile(new URL(`art/${name}-ichigo.png`, import.meta.url), 'base64'),
    readFile(new URL(`../../assets/mono/arch${narrow ? '-narrow' : ''}.svg`, import.meta.url), 'utf8'),
  ]);
  return { poster, ichigo, arch: arch.replace(/\s*<style>[\s\S]*?<\/style>/, '') };
}

export async function profileCard({ narrow, coding, spotify, alt }) {
  const { poster, ichigo, arch } = await artwork(narrow);
  const width = narrow ? 420 : 840;
  const heroHeight = narrow ? 494 : 520;
  const scale = width / 840;
  const archHeight = narrow ? 201 : 229;
  const [x, y, stageWidth, stageHeight] = narrow ? [257, 39, 152, 152] : [532, 52, 290, 252];
  const sections = {
    hero: { height: heroHeight },
    coding: { y: heroHeight, height: coding.height * scale },
    spotify: { y: heroHeight + coding.height * scale, height: spotify.height * scale },
    arch: { y: heroHeight + (coding.height + spotify.height) * scale, height: archHeight },
  };
  const height = sections.arch.y + archHeight;
  const frames = Array.from({ length: 16 }, (_, index) =>
    `${-(index % 4) * stageWidth} ${-Math.floor(index / 4) * stageHeight}`);
  const activity = [coding, spotify].map(({ id, markup }) =>
    `<g transform="translate(0 ${sections[id].y}) scale(${scale})">${markup}</g>`).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
<title>${escape(alt)}</title>
${profileStyles}
<image width="${width}" height="${heroHeight}" href="data:image/png;base64,${poster}"/>
<defs><clipPath id="hero-interior"><rect x="2" y="${narrow ? 26 : 39}" width="${width - 4}" height="${heroHeight - (narrow ? 28 : 41)}"/></clipPath></defs>
<g clip-path="url(#hero-interior)">${petals({ width, height: heroHeight, seed: narrow ? 423 : 845, count: narrow ? 26 : 45 })}</g>
<svg class="ichigo-motion" x="${x}" y="${y}" width="${stageWidth}" height="${stageHeight}" overflow="hidden">
<g><animateTransform attributeName="transform" type="translate" values="${frames.join(';')}" dur="1.6s" calcMode="discrete" repeatCount="indefinite"/>
<image width="${stageWidth * 4}" height="${stageHeight * 4}" href="data:image/png;base64,${ichigo}"/>
</g></svg>
${activity}
<g transform="translate(0 ${sections.arch.y})">${arch}</g>
${roamingCat(width, sections)}
</svg>\n`;
}
