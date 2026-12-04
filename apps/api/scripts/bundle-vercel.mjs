import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const apiRoot = path.resolve(import.meta.dirname, '..');
const repoRoot = path.resolve(apiRoot, '..', '..');
const webRoot = path.join(repoRoot, 'apps', 'web');
const entryFile = path.join(apiRoot, 'dist', 'main.js');
const outDir = path.join(apiRoot, 'dist-vercel');
const outFile = path.join(outDir, 'main.js');

function loadEsbuild() {
  const roots = [apiRoot, repoRoot, webRoot];
  for (const dir of roots) {
    try {
      const req = createRequire(path.join(dir, 'package.json'));
      const resolved = req.resolve('esbuild');
      return import(pathToFileURL(resolved).href);
    } catch {
      // Try next workspace root or resolve through vite's dependency tree.
    }
  }

  try {
    const webReq = createRequire(path.join(webRoot, 'package.json'));
    const viteEntry = webReq.resolve('vite');
    const viteReq = createRequire(viteEntry);
    return import(pathToFileURL(viteReq.resolve('esbuild')).href);
  } catch (error) {
    throw new Error(`Unable to locate esbuild in workspace: ${String(error)}`);
  }
}

function copySwaggerAssets(targetDir) {
  const candidateRoots = [apiRoot, repoRoot];
  for (const dir of candidateRoots) {
    try {
      const req = createRequire(path.join(dir, 'package.json'));
      const pkgPath = req.resolve('swagger-ui-dist/package.json');
      const srcDir = path.dirname(pkgPath);
      const assets = [
        'swagger-ui.css',
        'swagger-ui-bundle.js',
        'swagger-ui-standalone-preset.js',
        'favicon-16x16.png',
        'favicon-32x32.png',
      ];
      for (const asset of assets) {
        const src = path.join(srcDir, asset);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(targetDir, asset));
        }
      }
      return assets.length;
    } catch {
      // Continue trying fallback roots.
    }
  }
  return 0;
}

if (!fs.existsSync(entryFile)) {
  throw new Error(`Compiled API entrypoint not found: ${entryFile}`);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const esbuild = await loadEsbuild();
const optionalExternals = [
  '@nestjs/microservices',
  '@nestjs/microservices/*',
  'class-transformer/storage',
  'pg-native',
  'sqlite3',
  'better-sqlite3',
  'mysql',
  'mysql2',
  'oracledb',
  'mssql',
  'mongodb',
  '@google-cloud/spanner',
  '@sap/hana-client',
  '@sap/hana-client/*',
  'sql.js',
  'react-native-sqlite-storage',
  'typeorm-aurora-data-api-driver',
  'redis',
  'pg-query-stream',
  '@fastify/static',
  'fastify',
  '@nestjs/platform-fastify',
];

await esbuild.build({
  entryPoints: [entryFile],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: outFile,
  external: optionalExternals,
  logLevel: 'info',
});

const copiedSwagger = copySwaggerAssets(outDir);
const sizeMb = (fs.statSync(outFile).size / (1024 * 1024)).toFixed(2);
console.log(`Bundled Vercel API at ${outFile} (${sizeMb} MB, swaggerAssets=${copiedSwagger})`);
