import { generateAssetsManifest } from './assetsManifest.js';

await generateAssetsManifest({ root: process.cwd() });
