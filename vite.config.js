import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { generateAssetsManifest } from './scripts/assetsManifest.js';

function assetsManifestPlugin() {
  const root = process.cwd();
  const assetsDir = path.join(root, 'public', 'assets');
  const manifestFile = path.join(assetsDir, 'assets-manifest.json');

  let timer;
  const schedule = (server) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => {
      await generateAssetsManifest({ root });
      if (server) server.ws.send({ type: 'full-reload' });
    }, 80);
  };

  return {
    name: 'assets-manifest',
    async buildStart() {
      await generateAssetsManifest({ root });
    },
    async configureServer(server) {
      await generateAssetsManifest({ root });
      server.watcher.add(path.join(assetsDir, '**/*'));
      const onChange = (file) => {
        if (!file) return;
        if (file === manifestFile) return;
        if (file.endsWith('.DS_Store')) return;
        schedule(server);
      };
      server.watcher.on('add', onChange);
      server.watcher.on('unlink', onChange);
      server.watcher.on('change', onChange);
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    assetsManifestPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'THE SUN GOD',
        short_name: 'SunGod',
        description: 'A minimal PWA music/video experience.',
        start_url: '.',
        display: 'standalone',
        background_color: '#fce4ec',
        theme_color: '#e0c3fc',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
});
