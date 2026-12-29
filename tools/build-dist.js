#!/usr/bin/env node
'use strict';

/**
 * Clean static bundle builder for New Star Basket.
 * Zero external dependencies.
 *
 * Usage:
 *   node tools/build-dist.js           -> Web/PWA bundle in dist/ (includes sw.js)
 *   node tools/build-dist.js --native  -> Capacitor native bundle in dist/ (omits sw.js)
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const IS_NATIVE = process.argv.includes('--native');

const IGNORE_NAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini'
]);

const INCLUDE_FILES = IS_NATIVE
  ? ['index.html', 'manifest.json']
  : ['index.html', 'manifest.json', 'sw.js'];

const INCLUDE_DIRS = ['assets', 'src'];

let copiedCount = 0;
let totalBytes = 0;

function copyDirRecursive(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE_NAMES.has(entry.name)) continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      copiedCount += 1;
      totalBytes += fs.statSync(dstPath).size;
    }
  }
}

function copySingleFile(relPath) {
  const srcPath = path.join(ROOT, relPath);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Required file missing: ${relPath}`);
  }
  const dstPath = path.join(DIST, relPath);
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  fs.copyFileSync(srcPath, dstPath);
  copiedCount += 1;
  totalBytes += fs.statSync(dstPath).size;
}

function collectFilesExact(baseDir, currentDir, outSet) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFilesExact(baseDir, fullPath, outSet);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).split(path.sep).join('/');
      outSet.add(rel);
    }
  }
}

function verifyDist() {
  const distFiles = new Set();
  collectFilesExact(DIST, DIST, distFiles);

  const errors = [];

  const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const htmlRefs = [...indexHtml.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((ref) => !/^https?:\/\//i.test(ref) && !ref.startsWith('data:'));

  for (const ref of htmlRefs) {
    const cleanRef = ref.replace(/^\.\//, '');
    if (!distFiles.has(cleanRef)) {
      errors.push(`index.html reference missing (or case mismatch) in dist/: ${ref}`);
    }
  }

  if (!IS_NATIVE) {
    const swText = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8');
    const match = swText.match(/APP_ASSETS\s*=\s*\[([\s\S]*?)\];/);
    if (!match) {
      errors.push('sw.js: could not locate APP_ASSETS array');
    } else {
      const swAssets = [...match[1].matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
      for (const asset of swAssets) {
        if (asset === './') continue;
        const cleanAsset = asset.replace(/^\.\//, '');
        if (!distFiles.has(cleanAsset)) {
          errors.push(`sw.js asset missing (or case mismatch) in dist/: ${asset}`);
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error('\n[build-dist] Verification FAILED:');
    for (const err of errors) {
      console.error('  - ' + err);
    }
    process.exit(1);
  }
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  for (const relFile of INCLUDE_FILES) {
    copySingleFile(relFile);
  }
  for (const relDir of INCLUDE_DIRS) {
    const srcDir = path.join(ROOT, relDir);
    if (!fs.existsSync(srcDir)) {
      throw new Error(`Required directory missing: ${relDir}`);
    }
    copyDirRecursive(srcDir, path.join(DIST, relDir));
  }

  if (!IS_NATIVE) {
    fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
  }

  verifyDist();

  const sizeMb = (totalBytes / (1024 * 1024)).toFixed(2);
  const sizeKb = Math.round(totalBytes / 1024);
  console.log(
    `[build-dist] Mode: ${IS_NATIVE ? 'native (Capacitor, no sw.js)' : 'web (PWA)'}\n` +
    `[build-dist] Output: ${path.relative(ROOT, DIST)}/\n` +
    `[build-dist] Files: ${copiedCount} | Size: ${sizeKb} KB (${sizeMb} MB)\n` +
    `[build-dist] Verification: OK (exact case match)`
  );
}

main();
