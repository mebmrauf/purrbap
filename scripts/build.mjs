import { build } from 'vite';
import { cpSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');

function dirSizeBytes(dir) {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    total += st.isDirectory() ? dirSizeBytes(full) : st.size;
  }
  return total;
}

async function run() {
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });

  // 1. Build multi-page extension surfaces and service worker as ES modules
  await build({
    root,
    configFile: false,
    publicDir: resolve(root, 'public'),
    build: {
      outDir: dist,
      emptyOutDir: false,
      target: 'es2022',
      minify: 'esbuild',
      rollupOptions: {
        input: {
          'background/service-worker': resolve(root, 'src/background/service-worker.ts'),
          'popup/index': resolve(root, 'src/popup/index.html'),
          'options/index': resolve(root, 'src/options/index.html'),
          'offscreen/offscreen': resolve(root, 'src/offscreen/offscreen.html'),
          'pages/blocked': resolve(root, 'src/pages/blocked.html'),
          'pages/newtab': resolve(root, 'src/pages/newtab.html')
        },
        output: {
          entryFileNames: (chunkInfo) => {
            if (chunkInfo.name === 'background/service-worker') {
              return 'background/service-worker.js';
            }
            return 'assets/[name]-[hash].js';
          },
          chunkFileNames: 'assets/chunks/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]'
        }
      }
    },
    resolve: {
      alias: {
        '@shared': resolve(root, 'src/shared')
      }
    }
  });

  // Move HTML pages out of src/ prefix if Vite nested them
  const srcOut = resolve(dist, 'src');
  if (existsSync(srcOut)) {
    for (const sub of ['popup', 'options', 'offscreen', 'pages']) {
      const from = resolve(srcOut, sub);
      const to = resolve(dist, sub);
      if (existsSync(from)) {
        mkdirSync(to, { recursive: true });
        cpSync(from, to, { recursive: true });
      }
    }
    rmSync(srcOut, { recursive: true, force: true });
  }

  // 2. Build content script as a standalone IIFE (no ES imports, shadow-isolated)
  await build({
    root,
    configFile: false,
    publicDir: false,
    build: {
      outDir: resolve(dist, 'content'),
      emptyOutDir: false,
      target: 'es2022',
      minify: 'esbuild',
      lib: {
        entry: resolve(root, 'src/content/index.ts'),
        name: 'PurrBapContent',
        formats: ['iife'],
        fileName: () => 'index.js'
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true
        }
      }
    },
    resolve: {
      alias: {
        '@shared': resolve(root, 'src/shared')
      }
    }
  });

  // 3. Copy manifest.json
  cpSync(resolve(root, 'manifest.json'), resolve(dist, 'manifest.json'));

  const totalKb = (dirSizeBytes(dist) / 1024).toFixed(1);
  console.log(`PurrBap built to dist/ (${totalKb} KB total before model opt-in download)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
