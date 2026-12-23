/* ---------- collect-site: copy only what the browser needs into one folder ----------
   Used by both publish workflows (GitHub Pages and Vercel), so there is one list of
   published files. Tests, docs, the database schema, tools and the notes in CLAUDE.md files
   are never published. It never deletes anything: the folder must be new or empty.
   Run: node tools/collect-site.mjs _site */
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Files and folders the live site serves, relative to the repo root. */
export const SITE = ['index.html', 'sw.js', 'manifest.webmanifest', 'css', 'js', 'icons', 'design/themes.css'];

/** Copy SITE into `target`, which must not exist yet or be empty. Returns the paths copied. */
export const collectSite = (target, root = ROOT) => {
  const into = path.resolve(root, target);
  if (existsSync(into) && readdirSync(into).length) {
    throw new Error(`${target} already has files in it. Pick a new folder, like _site, or empty it yourself first.`);
  }
  for (const item of SITE) {
    const from = path.join(root, item);
    if (!existsSync(from)) throw new Error(`${item} is missing, so the site can't be published.`);
    mkdirSync(path.dirname(path.join(into, item)), { recursive: true });
    // Notes for whoever works on the code (js/CLAUDE.md) aren't part of the app
    cpSync(from, path.join(into, item), { recursive: true, filter: source => path.basename(source) !== 'CLAUDE.md' });
  }
  return SITE;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node tools/collect-site.mjs <new folder>');
    process.exit(1);
  }
  try {
    collectSite(target);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  console.log(`Collected ${SITE.join(', ')} into ${target}`);
}
