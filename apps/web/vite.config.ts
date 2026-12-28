import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';

const assetPackDir = path.resolve(__dirname, '../../packages/assets/pack');
const apiTarget =
  process.env.services__api__http__0 ||
  process.env.services__api__https__0 ||
  'http://127.0.0.1:5000';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'serve-molk-asset-pack',
      configureServer(server) {
        server.middlewares.use('/assets/pack', (req, res, next) => {
          const clean = (req.url || '/').split('?')[0].replace(/^\/+/, '');
          const full = path.join(assetPackDir, clean);
          if (full.startsWith(assetPackDir) && fs.existsSync(full) && fs.statSync(full).isFile()) {
            const ext = path.extname(full).toLowerCase();
            const mime =
              ext === '.json'
                ? 'application/json; charset=utf-8'
                : ext === '.jpg' || ext === '.jpeg'
                ? 'image/jpeg'
                : ext === '.webp'
                ? 'image/webp'
                : 'image/png';
            res.setHeader('Content-Type', mime);
            fs.createReadStream(full).pipe(res);
            return;
          }
          next();
        });
      },
      writeBundle() {
        const outDir = path.resolve(__dirname, 'dist/assets/pack');
        fs.mkdirSync(outDir, { recursive: true });
        for (const f of fs.readdirSync(assetPackDir)) {
          fs.copyFileSync(path.join(assetPackDir, f), path.join(outDir, f));
        }
      }
    }
  ],
  resolve: {
    alias: {
      'react-native': 'react-native-web'
    },
    extensions: ['.web.tsx', '.web.ts', '.tsx', '.ts', '.web.js', '.js']
  },
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        secure: false
      },
      '/hubs': {
        target: apiTarget,
        ws: true,
        changeOrigin: true,
        secure: false
      }
    }
  }
});
