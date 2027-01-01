import { createHash } from 'node:crypto';
import { defineConfig, Plugin } from 'vite';

/** Emit a classic IIFE script so WKWebView can load the bundle from file:// without CORS. */
function classicScriptPlugin(): Plugin {
  return {
    name: 'classic-script',
    enforce: 'post',
    transformIndexHtml(html) {
      return html
        .replace(/\s*crossorigin(="[^"]*")?/g, '')
        .replace(/<script type="module"\s+src=/g, '<script defer src=')
        .replace(/<script type="module" src=/g, '<script defer src=');
    },
  };
}

/**
 * Bake a build id into the bundle and emit version.json beside index.html.
 * Home-screen Safari can cache index.html for ~10 minutes on GitHub Pages;
 * a cache-busted fetch of version.json detects a newer publish and reloads.
 */
function buildVersionPlugin(): Plugin {
  const version = createHash('sha256')
    .update(`${Date.now()}-${Math.random()}`)
    .digest('hex')
    .slice(0, 12);

  return {
    name: 'build-version',
    config() {
      return {
        define: {
          __BUILD_VERSION__: JSON.stringify(version),
        },
      };
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ version })}\n`,
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [classicScriptPlugin(), buildVersionPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        // Content hashes so a fresh index.html always pulls a new script URL
        // (GitHub Pages caches every path for max-age=600).
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
