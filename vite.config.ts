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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const folders = [
            {src: 'src/assets', dest: 'src/assets'},
            {src: 'css', dest: 'css'},
            {src: 'js', dest: 'js'},
          ];
          for (const folder of folders) {
            const srcPath = path.resolve(import.meta.dirname, folder.src);
            const destPath = path.resolve(distDir, folder.dest);
            if (fs.existsSync(distDir) && fs.existsSync(srcPath)) {
              fs.cpSync(srcPath, destPath, {recursive: true, force: true});
            }
          }
          const maratonFiles = ['maraton/cards.js', 'maraton/api.php', 'save_score.php', 'seguimiento_api.php', '.htaccess'];
          for (const relFile of maratonFiles) {
            const srcFile = path.resolve(import.meta.dirname, relFile);
            const destFile = path.resolve(distDir, relFile);
            if (fs.existsSync(distDir) && fs.existsSync(srcFile)) {
              fs.mkdirSync(path.dirname(destFile), {recursive: true});
              fs.cpSync(srcFile, destFile, {force: true});
            }
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
          actividades: path.resolve(import.meta.dirname, 'actividades.html'),
          seguimiento: path.resolve(import.meta.dirname, 'seguimiento.html'),
          tablero: path.resolve(import.meta.dirname, 'tablero.html'),
          actividad: path.resolve(import.meta.dirname, 'actividad.html'),
          m2_arcade: path.resolve(import.meta.dirname, 'm2_arcade.html'),
          m6_viborita: path.resolve(import.meta.dirname, 'm6_viborita.html'),
          maraton_index: path.resolve(import.meta.dirname, 'maraton/index.html'),
          maraton_player: path.resolve(import.meta.dirname, 'maraton/player.html'),
          maraton_presenter: path.resolve(import.meta.dirname, 'maraton/presenter.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
