import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installMode } from '../../js/features/install.js';
import { collectSite } from '../../tools/collect-site.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = file => readFileSync(path.join(ROOT, file), 'utf8');
const sw = read('sw.js');
const listed = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(match => match[1]);

const walk = folder =>
  readdirSync(path.join(ROOT, folder)).flatMap(name => {
    const file = `${folder}/${name}`;
    return statSync(path.join(ROOT, file)).isDirectory() ? walk(file) : [file];
  });

// Every file under an absolute folder, as paths relative to it
const walk2 = (base, folder = '') =>
  readdirSync(path.join(base, folder)).flatMap(name => {
    const file = folder ? `${folder}/${name}` : name;
    return statSync(path.join(base, file)).isDirectory() ? walk2(base, file) : [file];
  });

test('the service worker keeps every app file, and only files that exist', () => {
  const needed = [
    ...walk('js').filter(file => file.endsWith('.js')),
    ...walk('css'),
    ...walk('icons'),
    'index.html',
    'manifest.webmanifest',
    'design/themes.css',
  ];
  const missing = needed.filter(file => !listed.includes(file));
  assert.deepEqual(missing, [], 'add these to FILES in sw.js (and change VERSION)');
  const gone = listed.filter(file => file !== './' && !existsSync(path.join(ROOT, file)));
  assert.deepEqual(gone, [], 'these are in sw.js but not in the repo');
  assert.equal(new Set(listed).size, listed.length, 'no file twice');
  assert.match(sw, /const VERSION = '[\w-]+';/);
});

test('every local file index.html loads is kept for offline use', () => {
  const html = read('index.html');
  const local = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(match => match[1]);
  assert.ok(local.includes('manifest.webmanifest'));
  assert.deepEqual(local.filter(file => !listed.includes(file)), []);
});

test('the manifest installs Padhai in Dusk Copper with icons that exist', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const dusk = JSON.parse(read('design/themes.json')).themes.dusk;
  assert.equal(manifest.name, 'Padhai');
  assert.equal(manifest.display, 'standalone');
  // Relative, so it works at harshit0742.github.io/Padhai/ and at localhost alike
  for (const key of ['id', 'start_url', 'scope']) assert.ok(manifest[key].startsWith('./'), key);
  assert.equal(manifest.background_color, dusk.colors.bg, 'the splash screen matches the default theme');
  assert.equal(manifest.theme_color, dusk.colors.bg);
  for (const item of manifest.icons) assert.ok(existsSync(path.join(ROOT, item.src)), item.src);
  assert.ok(manifest.icons.some(item => item.sizes === '512x512' && item.purpose === 'maskable'));
  assert.ok(manifest.icons.some(item => item.sizes === '192x192'));
});

test('the service worker never touches Supabase or Google calls, or anything but GET', () => {
  assert.match(sw, /if \(request\.method !== 'GET'\) return;/);
  assert.match(sw, /if \(url\.origin !== self\.location\.origin\) return;/);
});

test('install mode: installed, the browser’s offer, iPhone and iPad, or the browser menu', () => {
  assert.equal(installMode({ standalone: true, canPrompt: true }), 'installed');
  assert.equal(installMode({ canPrompt: true, userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/131' }), 'ready');
  assert.equal(installMode({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1' }), 'ios');
  assert.equal(installMode({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 5 }), 'ios');
  assert.equal(installMode({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 0 }), 'manual');
  assert.equal(installMode({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0' }), 'manual');
  assert.equal(installMode(), 'manual');
});

test('the published site has every file the offline copy needs, and nothing private', () => {
  const target = mkdtempSync(path.join(tmpdir(), 'padhai-site-'));
  try {
    collectSite(target, ROOT);
    const site = walk2(target);
    const needed = [...listed.filter(file => file !== './'), 'sw.js', 'manifest.webmanifest'];
    assert.deepEqual(needed.filter(file => !site.includes(file)), [], 'add these to SITE in tools/collect-site.mjs, or the live site is missing them');
    // Tests, docs, the database schema, tools and settings stay out
    assert.deepEqual(site.filter(file => /^(tests|docs|supabase|tools|node_modules|\.github|\.claude)\/|CLAUDE|package/.test(file)), []);
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
  // It never deletes: a folder that already has files in it is refused and left as it was
  assert.throws(() => collectSite('js', ROOT), /already has files in it/);
  assert.ok(existsSync(path.join(ROOT, 'js/app.js')));
});

test('both publish workflows collect the site with the same script', () => {
  for (const workflow of ['.github/workflows/pages.yml', '.github/workflows/vercel.yml']) {
    assert.match(read(workflow), /run: node tools\/collect-site\.mjs _site/, workflow);
    // They publish only after the tests pass on main
    assert.match(read(workflow), /workflows: \[Test\][\s\S]*conclusion == 'success'/, workflow);
  }
  // Vercel's token is a GitHub secret, never written in the repo
  assert.match(read('.github/workflows/vercel.yml'), /\$\{\{ secrets\.VERCEL_TOKEN \}\}/);
});
