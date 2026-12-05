// node render.mjs stills 2 7.5 12   -> work/still_*.jpg
// node render.mjs full              -> out/готово.mp4
// Нужны: media/cut.mp4 (после «Чистой нарезки») и work/subs.json (по одному слову).
// Крупный план: у сцены data-zoom="x,y,ширина" — кусок кадра 1080×1920 (высота = ширина×16/9) растягивается на весь экран.
// Музыка: node music.mjs <сек> -> work/music.wav, или media/music.mp3. Громкость: MUSIC=0.08
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const [mode = 'stills', ...args] = process.argv.slice(2);
const FPS = 30, PAGES = 3, SRC = 'media/cut.mp4';
fs.mkdirSync('work', { recursive: true }); fs.mkdirSync('out', { recursive: true });
const subs = fs.existsSync('work/subs.json') ? JSON.parse(fs.readFileSync('work/subs.json', 'utf8')).subs : [];
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(f => fs.existsSync(f));
if (!CHROME) { console.error('Не нашёл Google Chrome.'); process.exit(1); }
const browsers = [];
const open = async () => {
  // у каждого потока свой браузер: фоновые вкладки в одном браузере зависают на скриншоте
  const b = await puppeteer.launch({ headless: true, executablePath: CHROME, protocolTimeout: 600000,
    args: ['--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  browsers.push(b);
  const p = await b.newPage();
  await p.setViewport({ width: 1080, height: 1920 });
  p.on('pageerror', e => console.error('Ошибка на странице:', e.message));
  await p.evaluateOnNewDocument(s => { window.SUBS = s; }, subs);
  await p.goto('file://' + path.resolve('video.html'), { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.fonts.ready);
  return p;
};
const page = await open();
const { DUR, SFX, ZOOM } = await page.evaluate(() => ({ DUR: window.DUR, SFX: window.SFX,
  ZOOM: [...document.querySelectorAll('.scene[data-zoom]')].map(s => [+s.dataset.s, +s.dataset.e, ...s.dataset.zoom.split(',').map(Number)]) }));
const zcrop = ([, , x, y, w]) => `crop=${Math.round(w / 2) * 2}:${Math.round(w * 16 / 9 / 2) * 2}:${x}:${y},scale=1080:1920`;
const shot = async (p, t, file) => { await p.evaluate(t => render(t), t); await p.screenshot({ path: file, omitBackground: true }); };

if (mode === 'stills') {
  for (const t of args.map(Number)) {
    await shot(page, t, 'work/_ov.png');
    const z = ZOOM.find(z => t >= z[0] && t < z[1]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', SRC, '-i', 'work/_ov.png', '-filter_complex',
      `[0:v]${z ? zcrop(z) : 'scale=1080:1920'}[b];[b][1:v]overlay`, '-frames:v', '1', `work/still_${t}.jpg`]);
  }
  console.log('Кадры: work/still_*.jpg');
} else {
  const n = Math.round(DUR * FPS);
  fs.rmSync('work/ov', { recursive: true, force: true }); fs.mkdirSync('work/ov', { recursive: true });
  const pages = [page, ...await Promise.all(Array.from({ length: PAGES - 1 }, open))];
  let done = 0;
  await Promise.all(pages.map(async (p, k) => {
    for (let i = k; i < n; i += PAGES) {
      await shot(p, i / FPS, `work/ov/o${String(i).padStart(5, '0')}.png`);
      if (++done % 30 === 0) process.stdout.write(`\rграфика: ${Math.round(done / n * 100)}%`);
    }
  }));
  console.log('\nсклеиваю…');
  const inA = [], mix = ['[va]'], flt = ['[0:a]asplit=2[va][vk]'];
  let k = 2;
  const music = ['media/music.mp3', 'media/music.wav', 'work/music.wav'].find(f => fs.existsSync(f));
  if (music) {
    inA.push('-stream_loop', '-1', '-i', music);
    flt.push(`[${k}:a]volume=${process.env.MUSIC || 0.12},afade=t=in:d=1,afade=t=out:st=${(DUR - 1.5).toFixed(2)}:d=1.5[mu0]`,
      `[mu0][vk]sidechaincompress=threshold=0.02:ratio=4:attack=30:release=400[mu]`);
    mix.push('[mu]'); k++;
  } else flt.push('[vk]anullsink');
  SFX.filter(([t, name]) => t >= 0 && t < DUR && fs.existsSync(`a/sfx/${name}.wav`)).forEach(([t, name, vol]) => {
    inA.push('-i', `a/sfx/${name}.wav`); flt.push(`[${k}:a]adelay=${Math.round(t * 1000)}:all=1,volume=${vol}[s${k}]`); mix.push(`[s${k}]`); k++;
  });
  // база: видео на весь экран; на сценах data-zoom — крупный план поверх
  let base = '[0:v]scale=1080:1920,setsar=1[b0]';
  if (ZOOM.length) {
    base = `[0:v]split=${ZOOM.length + 1}[m0]` + ZOOM.map((_, i) => `[z${i}]`).join('') + ';[m0]scale=1080:1920,setsar=1[b0]';
    ZOOM.forEach((z, i) => { base += `;[z${i}]${zcrop(z)},setsar=1[zz${i}];[b${i}][zz${i}]overlay=0:0:enable='between(t,${z[0]},${z[1] - 0.001})'[b${i + 1}]`; });
  }
  flt.push(base, `[b${ZOOM.length}][1:v]overlay[v]`,
    `${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5[a]`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', SRC, '-framerate', String(FPS), '-i', 'work/ov/o%05d.png', ...inA,
    '-filter_complex', flt.join(';'), '-map', '[v]', '-map', '[a]', '-t', String(DUR),
    '-c:v', 'libx264', '-crf', process.env.CRF || '19', '-preset', process.env.PRESET || 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', 'out/готово.mp4'],
    { stdio: ['ignore', 'ignore', 'inherit'] });
  fs.rmSync('work/ov', { recursive: true, force: true });
  console.log('Готово: out/готово.mp4');
}
for (const b of browsers) await b.close();
