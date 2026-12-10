import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function buildEmblemInner(mode = 'light') {
  const isDarkBg = mode === 'white';
  const trunkColor = isDarkBg ? '#F8FAFC' : '#10192E';
  const bridgeStroke = isDarkBg ? '#60A5FA' : '#3155D9';
  const baseLine = isDarkBg ? '#CBD5E1' : '#10192E';
  const bookFill = isDarkBg ? '#1E293B' : '#FFFFFF';
  const bookStroke = isDarkBg ? '#93C5FD' : '#3155D9';

  return `
    <!-- Setu (Bridge) Base Arch -->
    <path d="M8 53 C16 45, 48 45, 56 53" stroke="${bridgeStroke}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    <path d="M16 49.5 V54 M48 49.5 V54 M7 55.5 H57" stroke="${baseLine}" stroke-width="2.2" stroke-linecap="round" fill="none"/>

    <!-- Open Book -->
    <path d="M13 38 C20 35.5, 27.5 36.8, 32 40.5 C36.5 36.8, 44 35.5, 51 38 L49.5 47.5 C43.5 45.2, 36.8 46.2, 32 49 C27.2 46.2, 20.5 45.2, 14.5 47.5 Z"
          fill="${bookFill}" stroke="${bookStroke}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M32 40.5 V49" stroke="${bookStroke}" stroke-width="2" stroke-linecap="round"/>
    <path d="M17.5 42.2 C22 41, 26.5 41.5, 29.5 43.2" stroke="#F5A623" stroke-width="1.5" stroke-linecap="round" fill="none"/>
    <path d="M46.5 42.2 C42 41, 37.5 41.5, 34.5 43.2" stroke="#F5A623" stroke-width="1.5" stroke-linecap="round" fill="none"/>

    <!-- Knowledge Tree Trunk & Branches -->
    <path d="M32 40.5 C32 34, 32 28, 32 21" stroke="${trunkColor}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    <path d="M32 32 C28 28.5, 24 26.5, 20.5 23.5" stroke="${trunkColor}" stroke-width="2.3" stroke-linecap="round" fill="none"/>
    <path d="M32 30.5 C36 27.5, 40 25.5, 43.5 22.5" stroke="${trunkColor}" stroke-width="2.3" stroke-linecap="round" fill="none"/>
    <path d="M32 26 C29.5 23, 27.5 20, 26.5 17" stroke="${trunkColor}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <path d="M32 26 C34.5 23, 36.5 20, 37.5 17" stroke="${trunkColor}" stroke-width="1.8" stroke-linecap="round" fill="none"/>

    <!-- Colorful Leaves Canopy (Royal Blue, Natural Green, Warm Orange, Gold) -->
    <!-- Apex Gold Leaf -->
    <path d="M32 7 C35 10.5, 35 15, 32 18 C29 15, 29 10.5, 32 7 Z" fill="#F5A623"/>
    <!-- Upper Left Green Leaf -->
    <path d="M23.5 10.5 C27 12.2, 28.2 16, 26.2 19 C22.8 17.5, 21.6 13.8, 23.5 10.5 Z" fill="#16A36A"/>
    <!-- Upper Right Royal Blue Leaf -->
    <path d="M40.5 10.5 C42.4 13.8, 41.2 17.5, 37.8 19 C35.8 16, 37 12.2, 40.5 10.5 Z" fill="#3155D9"/>
    <!-- Mid Left Warm Orange Leaf -->
    <path d="M14.5 17.5 C18.5 17.5, 21.5 20.2, 21 23.8 C17.2 23.8, 14.2 21, 14.5 17.5 Z" fill="#F97316"/>
    <!-- Mid Right Natural Green Leaf -->
    <path d="M49.5 17.5 C49.8 21, 46.8 23.8, 43 23.8 C42.5 20.2, 45.5 17.5, 49.5 17.5 Z" fill="#16A36A"/>
    <!-- Lower Left Royal Blue Leaf -->
    <path d="M14.5 27.2 C17.8 25.5, 21.5 26.8, 22.8 29.8 C19.5 31.2, 15.8 30, 14.5 27.2 Z" fill="#3155D9"/>
    <!-- Lower Right Warm Orange Leaf -->
    <path d="M49.5 27.2 C48.2 30, 44.5 31.2, 41.2 29.8 C42.5 26.8, 46.2 25.5, 49.5 27.2 Z" fill="#F97316"/>
    <!-- Inner Accent Leaves -->
    <circle cx="27.5" cy="23.5" r="2.6" fill="#F5A623"/>
    <circle cx="36.5" cy="23.5" r="2.6" fill="#22C55E"/>
  `;
}

function buildIconSvg(mode = 'light') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256" fill="none">
  ${buildEmblemInner(mode)}
</svg>`;
}

function buildFaviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256" fill="none">
  <rect width="64" height="64" rx="14" fill="#10192E"/>
  <rect x="2" y="2" width="60" height="60" rx="12" stroke="#3155D9" stroke-width="2" fill="none"/>
  <g transform="translate(4, 3) scale(0.88)">
    ${buildEmblemInner('white')}
  </g>
</svg>`;
}

function buildHorizontalLogoSvg(mode = 'dark', portalSubtitle = 'Seekho. Badho. Safal Bano.') {
  const isWhite = mode === 'white';
  const primaryText = isWhite ? '#FFFFFF' : '#10192E';
  const accentText = '#F5A623';
  const subText = isWhite ? '#CBD5E1' : '#475569';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 72" width="640" height="144" fill="none">
  <g transform="translate(4, 4)">
    ${buildEmblemInner(isWhite ? 'white' : 'light')}
  </g>
  <text x="78" y="37" font-family="Plus Jakarta Sans, Inter, Arial, sans-serif" font-size="25" font-weight="800" letter-spacing="0.5" fill="${primaryText}">GURUKUL<tspan fill="${accentText}">SETU</tspan></text>
  <text x="79" y="55" font-family="Inter, Arial, sans-serif" font-size="11.5" font-weight="600" letter-spacing="0.6" fill="${subText}">${portalSubtitle}</text>
</svg>`;
}

function renderPng(svg, width) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
  });
  return resvg.render().asPng();
}

const targets = [
  { dir: path.join(rootDir, 'apps/student/public'), name: 'GurukulSetu', subtitle: 'Seekho. Badho. Safal Bano.' },
  { dir: path.join(rootDir, 'apps/admin/public'), name: 'GurukulSetu Admin', subtitle: 'Centralized Admin Portal' },
];

for (const target of targets) {
  const brandDir = path.join(target.dir, 'brand');
  fs.mkdirSync(brandDir, { recursive: true });

  const iconLightSvg = buildIconSvg('light');
  const primarySvg = buildHorizontalLogoSvg('dark', target.subtitle);
  const darkSvg = buildHorizontalLogoSvg('dark', target.subtitle);
  const whiteSvg = buildHorizontalLogoSvg('white', target.subtitle);
  const faviconSvg = buildFaviconSvg();

  // Save SVGs
  fs.writeFileSync(path.join(brandDir, 'logo-primary.svg'), primarySvg);
  fs.writeFileSync(path.join(brandDir, 'logo-icon.svg'), iconLightSvg);
  fs.writeFileSync(path.join(brandDir, 'logo-white.svg'), whiteSvg);
  fs.writeFileSync(path.join(brandDir, 'logo-dark.svg'), darkSvg);
  fs.writeFileSync(path.join(target.dir, 'favicon.svg'), faviconSvg);

  // Save PNG logo variations (transparent backgrounds)
  fs.writeFileSync(path.join(brandDir, 'logo-primary.png'), renderPng(primarySvg, 800));
  fs.writeFileSync(path.join(brandDir, 'logo-icon.png'), renderPng(iconLightSvg, 512));
  fs.writeFileSync(path.join(brandDir, 'logo-white.png'), renderPng(whiteSvg, 800));
  fs.writeFileSync(path.join(brandDir, 'logo-dark.png'), renderPng(darkSvg, 800));

  // Save browser favicons & PWA icons
  fs.writeFileSync(path.join(target.dir, 'favicon-16x16.png'), renderPng(faviconSvg, 16));
  fs.writeFileSync(path.join(target.dir, 'favicon-32x32.png'), renderPng(faviconSvg, 32));
  fs.writeFileSync(path.join(target.dir, 'apple-touch-icon.png'), renderPng(faviconSvg, 180));
  fs.writeFileSync(path.join(target.dir, 'icon-192.png'), renderPng(faviconSvg, 192));
  fs.writeFileSync(path.join(target.dir, 'icon-512.png'), renderPng(faviconSvg, 512));

  // Save Web App Manifest
  const manifest = {
    name: target.name,
    short_name: target.name,
    description: 'GurukulSetu - Seekho. Badho. Safal Bano.',
    start_url: '/',
    display: 'standalone',
    theme_color: '#10192E',
    background_color: '#F5F7FC',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
  fs.writeFileSync(
    path.join(target.dir, 'manifest.webmanifest'),
    JSON.stringify(manifest, null, 2)
  );
}

console.log('Generated all GurukulSetu SVG & PNG brand assets and favicons.');
