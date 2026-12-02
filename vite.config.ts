import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets, css, and js into dist/ so root-relative URLs still resolve
      // in production builds.
      {
        name: 'copy-unbundled-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const folders = [
            {src: 'src/assets', dest: 'src/assets'},
            {src: 'css', dest: 'css'},
            {src: 'js', dest: 'js'},
          ];
          for (const folder of folders) {
            const srcPath = path.resolve(__dirname, folder.src);
            const destPath = path.resolve(distDir, folder.dest);
            if (fs.existsSync(distDir) && fs.existsSync(srcPath)) {
              fs.cpSync(srcPath, destPath, {recursive: true, force: true});
            }
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          tablero: path.resolve(__dirname, 'tablero.html'),
          actividad: path.resolve(__dirname, 'actividad.html'),
          m2_arcade: path.resolve(__dirname, 'm2_arcade.html'),
          m6_viborita: path.resolve(__dirname, 'm6_viborita.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
