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

export default defineConfig({
  base: './',
  plugins: [classicScriptPlugin()],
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
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
