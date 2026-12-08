import { createRequire } from 'node:module';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire('e:/Github/Monopoly/e2e/package.json');
const { chromium } = require('@playwright/test');

const html = `<!doctype html>
<html>
<body style="margin:0;width:800px;height:600px;overflow:hidden;background:radial-gradient(circle at 50% 42%, #FFFDF8 0%, #F4EFE3 58%, #E5ECF6 100%);display:flex;align-items:center;justify-content:center;">
<svg width="800" height="600" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FDE68A"/>
      <stop offset="50%" stop-color="#D97706"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
    <linearGradient id="chestBody" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0284C7"/>
      <stop offset="100%" stop-color="#0369A1"/>
    </linearGradient>
    <linearGradient id="chestLid" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38BDF8"/>
      <stop offset="100%" stop-color="#0284C7"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="48%" r="42%">
      <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#FEF08A" stop-opacity="0"/>
    </radialGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#0F172A" flood-opacity="0.18"/>
    </filter>
  </defs>
  <rect x="26" y="26" width="748" height="548" rx="32" fill="none" stroke="#38BDF8" stroke-width="4" stroke-opacity="0.55"/>
  <rect x="40" y="40" width="720" height="520" rx="24" fill="none" stroke="url(#gold)" stroke-width="2.5" stroke-dasharray="10 6" stroke-opacity="0.8"/>
  <circle cx="400" cy="290" r="220" fill="url(#glow)"/>
  <g transform="translate(285 135) rotate(-14)" filter="url(#sh)">
    <rect width="125" height="155" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
    <rect x="10" y="10" width="105" height="26" rx="5" fill="#10B981"/>
    <line x1="16" y1="56" x2="106" y2="56" stroke="#94A3B8" stroke-width="5" stroke-linecap="round"/>
    <line x1="16" y1="76" x2="92" y2="76" stroke="#CBD5E1" stroke-width="4" stroke-linecap="round"/>
    <line x1="16" y1="94" x2="98" y2="94" stroke="#CBD5E1" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g transform="translate(415 118) rotate(12)" filter="url(#sh)">
    <rect width="125" height="155" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
    <rect x="10" y="10" width="105" height="26" rx="5" fill="#0EA5E9"/>
    <line x1="16" y1="56" x2="106" y2="56" stroke="#94A3B8" stroke-width="5" stroke-linecap="round"/>
    <line x1="16" y1="76" x2="92" y2="76" stroke="#CBD5E1" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g filter="url(#sh)">
    <path d="M220 250 C220 175 580 175 580 250 L560 270 L240 270 Z" fill="url(#chestLid)" stroke="#0369A1" stroke-width="4"/>
    <path d="M275 198 L295 198 L295 270 L275 270 Z" fill="url(#gold)"/>
    <path d="M505 198 L525 198 L525 270 L505 270 Z" fill="url(#gold)"/>
    <g fill="url(#gold)" stroke="#B45309" stroke-width="2">
      <ellipse cx="315" cy="268" rx="32" ry="14"/><ellipse cx="365" cy="256" rx="34" ry="15"/>
      <ellipse cx="420" cy="262" rx="35" ry="15"/><ellipse cx="475" cy="270" rx="30" ry="14"/>
      <ellipse cx="345" cy="276" rx="30" ry="13"/><ellipse cx="400" cy="274" rx="36" ry="15"/>
      <ellipse cx="455" cy="278" rx="28" ry="13"/>
      <circle cx="280" cy="225" r="16"/><circle cx="520" cy="218" r="14"/><circle cx="398" cy="205" r="15"/>
    </g>
    <rect x="215" y="268" width="370" height="190" rx="20" fill="url(#chestBody)" stroke="#075985" stroke-width="4"/>
    <rect x="215" y="268" width="370" height="26" rx="6" fill="url(#gold)"/>
    <rect x="275" y="268" width="22" height="190" fill="url(#gold)"/>
    <rect x="503" y="268" width="22" height="190" fill="url(#gold)"/>
    <rect x="368" y="282" width="64" height="74" rx="14" fill="url(#gold)" stroke="#92400E" stroke-width="3"/>
    <circle cx="400" cy="312" r="10" fill="#0F172A"/>
    <path d="M395 316 L405 316 L408 338 L392 338 Z" fill="#0F172A"/>
  </g>
  <path d="M165 180 L172 198 L190 205 L172 212 L165 230 L158 212 L140 205 L158 198 Z" fill="#F59E0B" opacity="0.85"/>
  <path d="M635 160 L640 174 L654 179 L640 184 L635 198 L630 184 L616 179 L630 174 Z" fill="#0EA5E9" opacity="0.75"/>
</svg>
</body>
</html>`;

const tmpPng = 'C:/Windows/Temp/card-community-chest.png';
const outWebp = path.resolve(__dirname, '../../public/assets/images/card-community-chest.webp');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.screenshot({ path: tmpPng, type: 'png' });
await browser.close();

execFileSync('python', [
  '-c',
  `from PIL import Image; import os; im = Image.open(r'${tmpPng}').convert('RGB'); im.save(r'${outWebp}', format='WEBP', quality=92, method=6); print('card-community-chest.webp', im.size, os.path.getsize(r'${outWebp}'))`,
], { stdio: 'inherit' });
