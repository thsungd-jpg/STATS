import fs from 'node:fs/promises';
import path from 'node:path';

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a', '.ogg']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov']);
const TEXT_EXTS = new Set(['.txt', '.md', '.rtf']);

function isHiddenOrJunk(name) {
  return name === '.DS_Store' || name.startsWith('._');
}

async function walkFiles(dirAbs) {
  /** @type {string[]} */
  const out = [];
  const entries = await fs.readdir(dirAbs, { withFileTypes: true });
  for (const entry of entries) {
    if (isHiddenOrJunk(entry.name)) continue;
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function toPublicUrl(rootAbs, fileAbs) {
  const publicDir = path.join(rootAbs, 'public');
  const rel = path.relative(publicDir, fileAbs).split(path.sep).join('/');
  return encodeURI('/' + rel);
}

function byName(a, b) {
  return a.localeCompare(b, undefined, { sensitivity: 'base' });
}

export async function generateAssetsManifest({ root = process.cwd() } = {}) {
  const assetsDir = path.join(root, 'public', 'assets');
  const manifestPath = path.join(assetsDir, 'assets-manifest.json');

  // Only scan user-content subfolders (avoid UI assets like Buttons/)
  const scanDirs = {
    images: path.join(assetsDir, 'images'),
    audio: path.join(assetsDir, 'audio'),
    videos: path.join(assetsDir, 'videos'),
    text: path.join(assetsDir, 'text'),
  };

  await fs.mkdir(assetsDir, { recursive: true });

  /** @type {string[]} */
  const imagesAll = [];
  /** @type {string[]} */
  const backgroundImages = [];
  /** @type {string[]} */
  const images = [];
  /** @type {string[]} */
  const audio = [];
  /** @type {string[]} */
  const videos = [];
  /** @type {string[]} */
  const text = [];

  const safeWalk = async (dir) => {
    try {
      return await walkFiles(dir);
    } catch {
      return [];
    }
  };

  const imageFiles = await safeWalk(scanDirs.images);
  const audioFiles = await safeWalk(scanDirs.audio);
  const videoFiles = await safeWalk(scanDirs.videos);
  const textFiles = await safeWalk(scanDirs.text);

  for (const abs of imageFiles) {
    const ext = path.extname(abs).toLowerCase();
    const base = path.basename(abs).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) continue;
    const url = toPublicUrl(root, abs);
    imagesAll.push(url);
    if (base.startsWith('background')) backgroundImages.push(url);
    else images.push(url);
  }

  for (const abs of audioFiles) {
    const ext = path.extname(abs).toLowerCase();
    if (!AUDIO_EXTS.has(ext)) continue;
    audio.push(toPublicUrl(root, abs));
  }

  for (const abs of videoFiles) {
    const ext = path.extname(abs).toLowerCase();
    if (!VIDEO_EXTS.has(ext)) continue;
    videos.push(toPublicUrl(root, abs));
  }

  for (const abs of textFiles) {
    const ext = path.extname(abs).toLowerCase();
    if (!TEXT_EXTS.has(ext)) continue;
    text.push(toPublicUrl(root, abs));
  }

  imagesAll.sort(byName);
  images.sort(byName);
  backgroundImages.sort(byName);
  audio.sort(byName);
  videos.sort(byName);
  text.sort(byName);

  const manifest = {
    generatedAt: new Date().toISOString(),
    images,
    backgroundImages,
    audio,
    videos,
    text,
  };

  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return manifest;
}
