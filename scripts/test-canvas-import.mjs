import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const sha = '2e256d4e1b0b52dfd358a24e30abbd7e11b93ee8';
const upstream = process.env.NEO_TEST_BASE ?? `https://cdn.jsdelivr.net/gh/funige/neo@${sha}/dist/`;
const root = 'nico-neo-bookmarklet';

async function exercise(root, bookmarklet, sha) {
  const target = document.getElementById('OImgBlog');
  const ctx = target.getContext('2d', { willReadFrequently: true });
  const alerts = [];
  window.alert = (message) => alerts.push(message);
  window.confirm = (message) => {
    if (/^(?:Window view|Page view)\?$/.test(message) || /^(?:ウィンドウビュー|ページビュー)？$/.test(message)) {
      return true;
    }
    throw new Error(`予期しない NEO の確認: ${message}`);
  };
  // Redirect only the release lookup and CDN asset URLs to the fixture.
  const originalFetch = window.fetch;
  window.fetch = (url, options) => String(url).startsWith('https://api.github.com/repos/funige/neo/')
    ? Promise.resolve(Response.json({ sha })) : originalFetch(url, options);
  for (const [type, key] of [[HTMLScriptElement, 'src'], [HTMLLinkElement, 'href']]) {
    const { get, set } = Object.getOwnPropertyDescriptor(type.prototype, key);
    Object.defineProperty(type.prototype, key, { configurable: true, get, set(value) {
      set.call(this, /^https:\/\/(?:cdn\.jsdelivr\.net|oekakibbs\.moe)\//.test(value)
        ? new URL(value).pathname.split('/').at(-1) : value);
    } });
  }
  const launch = new Function(bookmarklet.slice('javascript:'.length));
  const equal = (actual, expected, label) => {
    if (String(actual) !== String(expected)) throw new Error(`${label}: ${actual} != ${expected}`);
  };
  const waitFor = async (condition, label) => {
    for (let attempt = 0; attempt < 100; ++attempt) {
      const result = condition();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`waiting for ${label}: ${alerts.join('; ')}`);
  };
  const until = (selector) => waitFor(() => document.querySelector(selector), selector);
  const closed = () => waitFor(() => !document.getElementById(root), 'NEO to close');
  const editor = () => until(`#${root} #neo-submit`);
  const close = () => document.querySelector(`#${root} .nico-neo-close`).click();
  const pixel = (context, x, y) => context.getImageData(x, y, 1, 1).data;
  const layer = (i) => Neo.painter.canvasCtx[i];
  const red = [255, 0, 0, 255];
  const blue = [0, 0, 255, 255];
  const green = [0, 255, 0, 255];
  const clear = [0, 0, 0, 0];
  const put = (context, color, x, y) => {
    context.fillStyle = color;
    context.fillRect(x, y, 1, 1);
  };
  const draw = () => {
    const { destCanvas: canvas, zoom, zoomX, zoomY } = Neo.painter;
    const { left, top } = canvas.getBoundingClientRect();
    const x = Math.ceil(left + canvas.width / 2 + (15 - zoomX) * zoom);
    const y = Math.ceil(top + canvas.height / 2 + (10 - zoomY) * zoom);
    for (const type of ['mousedown', 'mouseup']) {
      canvas.dispatchEvent(new MouseEvent(type, {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
        buttons: type === 'mousedown' ? 1 : 0,
      }));
    }
  };
  const choose = async (label) => {
    const dialog = await until('dialog[open]');
    const button = [...dialog.querySelectorAll('button')].find(({ textContent }) => textContent === label);
    if (!button) throw new Error(`missing choice: ${label}`);
    button.click();
  };
  const draftKeys = ['timestamp', 'layer0', 'layer1'];
  const stored = () => draftKeys.map((key) => localStorage.getItem(key));
  let submitted = false;
  document.querySelector('form').addEventListener('submit', (event) => {
    event.preventDefault();
    submitted = true;
  });
  let changed = 0;
  target.addEventListener('change', () => ++changed);

  put(ctx, '#f00', 0, 0);
  put(document.getElementById('OEditBlog').getContext('2d'), '#00f', 0, 0);
  launch();
  put(ctx, '#0f0', 0, 0);
  await editor();
  equal([layer(0).canvas.width, layer(0).canvas.height], [32, 24], 'canvas dimensions');
  equal(pixel(layer(0), 0, 0), red, 'launch pixels, not interaction canvas or later update');
  equal(pixel(layer(0), 31, 23), clear, 'transparent area');
  draw();
  close();
  equal(pixel(ctx, 0, 0), green, 'close leaves source unchanged');
  equal(pixel(ctx, 15, 10), clear, 'unsubmitted stroke remains in NEO');

  launch();
  const submit = await editor();
  draw();
  const drawn = pixel(Neo.painter.getImage().getContext('2d'), 15, 10);
  if (String(drawn) === '255,255,255,255') {
    const { mouseX, mouseY, tool, securityCount } = Neo.painter;
    throw new Error(`NEO did not draw a stroke at ${mouseX},${mouseY} (${tool.constructor.name}, ${securityCount} presses)`);
  }
  submit.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, buttons: 1 }));
  submit.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  await closed();
  equal(pixel(ctx, 15, 10), drawn, 'stroke reflected');
  equal(pixel(ctx, 0, 0), green, 'source pixels retained on reflect');
  equal([submitted, changed], [false, 1], 'only native change notification');
  launch();
  await editor();
  equal(pixel(layer(0), 15, 10), drawn, 'reopen reflected pixels');
  close();

  ctx.clearRect(0, 0, target.width, target.height);
  launch();
  await editor();
  equal(pixel(layer(0), 0, 0), clear, 'empty target stays empty');
  close();
  put(ctx, '#f00', 0, 0);
  const readPixels = ctx.getImageData;
  ctx.getImageData = () => { throw new DOMException('Blocked read', 'SecurityError'); };
  launch();
  await waitFor(() => alerts.some((text) => text.includes('取り込')), 'read failure alert');
  ctx.getImageData = readPixels;
  equal(Boolean(document.getElementById(root)), false, 'read failure does not open NEO');
  equal(pixel(ctx, 0, 0), red, 'read failure leaves source unchanged');

  const makeLayer = (color, x) => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 24;
    put(canvas.getContext('2d'), color, x, 0);
    return canvas.toDataURL();
  };
  const draft = [String(Date.now()), makeLayer('#00f', 1), makeLayer('#0f0', 2)];
  draftKeys.forEach((key, i) => localStorage.setItem(key, draft[i]));
  launch();
  await choose('キャンセル');
  await closed();
  equal(stored(), draft, 'cancel preserves draft');
  equal(pixel(ctx, 0, 0), red, 'cancel preserves source');

  launch();
  await choose('お絵カキコの絵を取り込む');
  await editor();
  equal(pixel(layer(0), 0, 0), red, 'canvas choice loads target');
  equal(pixel(layer(0), 1, 0), clear, 'canvas choice excludes draft');
  draw();
  dispatchEvent(new Event('pagehide'));
  equal(stored(), draft, 'canvas choice and edits preserve draft on page exit');
  close();

  ctx.getImageData = () => { throw new DOMException('Blocked read', 'SecurityError'); };
  launch();
  await choose('NEO の下書きを復元する');
  await editor();
  ctx.getImageData = readPixels;
  equal(pixel(layer(0), 0, 0), clear, 'restore excludes target');
  equal(pixel(layer(0), 1, 0), blue, 'restore draft background layer');
  equal(pixel(layer(1), 2, 0), green, 'restore draft foreground layer');
  close();
  equal(pixel(ctx, 0, 0), red, 'restore and close leave target unchanged');
  equal(stored(), draft, 'restore without posting retains the original draft');

  const brokenDraft = [draft[0], draft[1], 'data:image/png;base64,AAAA'];
  localStorage.setItem('layer1', brokenDraft[2]);
  launch();
  await editor();
  equal(pixel(layer(0), 0, 0), red, 'unreadable draft falls back to canvas');
  close();
  equal(stored(), brokenDraft, 'unreadable draft is not removed');

  target.width = 800;
  target.height = 700;
  launch();
  await editor();
  const button = document.getElementById('neo-window');
  const toggleWindow = () => {
    button.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, buttons: 1 }));
    button.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  };
  const bar = document.querySelector('.nico-neo-bar');
  const canvas = Neo.painter.destCanvas;
  const pageHeight = canvas.height;
  toggleWindow();
  const windowView = document.getElementById('neo-windowView');
  equal(windowView.contains(button), true, 'window mode entered');
  equal(canvas.height > pageHeight, true, 'window mode enlarges drawing area');
  for (const id of ['neo-redo', 'neo-undo', 'neo-fill', 'neo-window']) {
    const control = document.getElementById(id);
    const { top, left, width, height } = control.getBoundingClientRect();
    equal(top >= bar.getBoundingClientRect().bottom, true, `${id} is below NicoNEO title bar`);
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    equal(control.contains(hit), true, `${id} can receive pointer input`);
  }
  toggleWindow();
  equal(document.getElementById('neo-pageView').contains(button), true, 'page mode restored');
  equal(canvas.height, pageHeight, 'page drawing size restored');
  close();
}

const [js, css, bookmarklet] = await Promise.all([
  exec('curl', ['-fsSL', '--max-time', '15', new URL('neo.js', upstream).href], { maxBuffer: 2 ** 20 }),
  exec('curl', ['-fsSL', '--max-time', '15', new URL('neo.css', upstream).href]),
  readFile(new URL('../dist/bookmarklet.url.txt', import.meta.url), 'utf8'),
]);
const html = `<!doctype html><meta charset="utf-8">
<form><canvas id="OImgBlog" width="32" height="24"></canvas><button>投稿</button></form>
<canvas id="OEditBlog" width="32" height="24"></canvas><pre id="result">pending</pre>
<script>addEventListener('load', () => (${exercise})(${JSON.stringify(root)}, ${JSON.stringify(bookmarklet).replaceAll('<', '\\u003c')}, ${JSON.stringify(sha)}).then(
  () => { document.getElementById('result').textContent = 'PASS'; },
  (error) => { document.getElementById('result').textContent = String(error.stack); }
));</script>`;
const profile = await mkdtemp(join(tmpdir(), 'niconeo-chrome-'));
const fixture = join(profile, 'fixture.html');
await Promise.all([
  writeFile(fixture, html),
  writeFile(join(profile, 'neo.js'), js.stdout),
  writeFile(join(profile, 'neo.css'), css.stdout),
]);
const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
  '--headless', '--disable-gpu', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-background-networking', '--no-proxy-server', '--window-size=960,720',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const exited = once(chrome, 'exit');
const pending = new Map();
let id = 0;
let buffered = '';
chrome.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  buffered += chunk;
  for (let end; (end = buffered.indexOf('\0')) !== -1;) {
    const message = JSON.parse(buffered.slice(0, end));
    buffered = buffered.slice(end + 1);
    pending.get(message.id)?.(message);
  }
});
async function command(method, params, sessionId) {
  const request = ++id;
  const { promise, resolve } = Promise.withResolvers();
  pending.set(request, resolve);
  try {
    chrome.stdio[3].write(`${JSON.stringify({ id: request, method, params, sessionId })}\0`);
    const reply = await Promise.race([
      promise,
      exited.then(() => { throw new Error('Chrome exited before replying'); }),
      delay(4000, null, { ref: false }).then(() => { throw new Error(`Chrome timed out: ${method}`); }),
    ]);
    if (reply.error) throw new Error(reply.error.message);
    return reply.result;
  } finally {
    pending.delete(request);
  }
}
try {
  const { targetId } = await command('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  await command('Page.navigate', { url: pathToFileURL(fixture).href }, sessionId);
  let result = 'pending';
  for (let attempt = 0; attempt < 160 && result === 'pending'; ++attempt) {
    const reply = await command('Runtime.evaluate', {
      expression: 'document.getElementById("result")?.textContent',
    }, sessionId);
    result = reply.result.value ?? 'pending';
    if (result === 'pending') await delay(50);
  }
  assert.equal(result, 'PASS');
  console.log('Canvas import, NEO drawing, draft selection and window mode passed.');
} finally {
  chrome.kill();
  await exited.catch(() => {});
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
