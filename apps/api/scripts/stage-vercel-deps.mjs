import fs from 'node:fs';
import path from 'node:path';

const apiRoot = path.resolve(import.meta.dirname, '..');
const apiNodeModules = path.join(apiRoot, 'node_modules');
const repoRoot = path.resolve(apiRoot, '..', '..');
const packagesRoot = path.join(repoRoot, 'packages');
const workspaceLevelDirs = new Set([apiRoot, path.dirname(apiRoot), repoRoot]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function loadWorkspacePackages() {
  const map = new Map();
  if (!fs.existsSync(packagesRoot)) {
    return map;
  }

  for (const entry of fs.readdirSync(packagesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const pkgDir = fs.realpathSync(path.join(packagesRoot, entry.name));
    const pkgJsonPath = path.join(pkgDir, 'package.json');
    if (fs.existsSync(pkgJsonPath)) {
      const pkg = readJson(pkgJsonPath);
      if (pkg?.name) {
        map.set(pkg.name, pkgDir);
      }
    }
  }
  return map;
}

const workspacePackages = loadWorkspacePackages();

function resolvePackageDir(pkgName, startDir) {
  const wsDir = workspacePackages.get(pkgName);
  if (wsDir) {
    return {
      pkgJsonPath: path.join(wsDir, 'package.json'),
      realDir: wsDir,
      isWorkspaceLevel: true,
      isWorkspacePkg: true,
    };
  }

  const parts = pkgName.split('/');
  let current = path.resolve(startDir);

  while (true) {
    const candidatePkgJson = path.join(current, 'node_modules', ...parts, 'package.json');
    if (fs.existsSync(candidatePkgJson)) {
      const realDir = fs.realpathSync(path.dirname(candidatePkgJson));
      return {
        pkgJsonPath: path.join(realDir, 'package.json'),
        realDir,
        isWorkspaceLevel: workspaceLevelDirs.has(current),
        isWorkspacePkg: false,
      };
    }

    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

function copyWorkspacePackage(realDir, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  fs.copyFileSync(path.join(realDir, 'package.json'), path.join(targetDir, 'package.json'));
  const distDir = path.join(realDir, 'dist');
  if (fs.existsSync(distDir)) {
    fs.cpSync(distDir, path.join(targetDir, 'dist'), {
      recursive: true,
      dereference: true,
    });
  }
}

function copyRegistryPackage(realDir, targetDir) {
  fs.mkdirSync(path.dirname(targetDir), { recursive: true });
  fs.cpSync(realDir, targetDir, {
    recursive: true,
    dereference: true,
    filter: (src) => {
      const base = path.basename(src);
      return base !== '.bin' && base !== '.git';
    },
  });
}

function collectNestedPkgDirs(nodeModulesDir) {
  const nestedDirs = [];
  if (!fs.existsSync(nodeModulesDir)) {
    return nestedDirs;
  }

  for (const entry of fs.readdirSync(nodeModulesDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) {
      continue;
    }
    const entryPath = path.join(nodeModulesDir, entry.name);
    if (entry.name.startsWith('@')) {
      for (const scoped of fs.readdirSync(entryPath, { withFileTypes: true })) {
        const scopedPath = path.join(entryPath, scoped.name);
        if (fs.existsSync(path.join(scopedPath, 'package.json'))) {
          nestedDirs.push(scopedPath);
        }
      }
    } else if (fs.existsSync(path.join(entryPath, 'package.json'))) {
      nestedDirs.push(entryPath);
    }
  }

  return nestedDirs;
}

function enqueueDeps(pkgJson, searchFromDir, queue) {
  const depMaps = [
    pkgJson.dependencies,
    pkgJson.optionalDependencies,
    pkgJson.peerDependencies,
  ];
  for (const map of depMaps) {
    if (!map || typeof map !== 'object') {
      continue;
    }
    for (const depName of Object.keys(map)) {
      queue.push({ depName, searchFromDir });
    }
  }
}

const rootPkg = readJson(path.join(apiRoot, 'package.json'));
const queue = [];
const stagedTopLevel = new Set();
const visitedRealDirs = new Set();
let materializedCount = 0;

enqueueDeps(rootPkg, apiRoot, queue);

while (queue.length > 0) {
  const { depName, searchFromDir } = queue.shift();
  const resolved = resolvePackageDir(depName, searchFromDir);
  if (!resolved) {
    continue;
  }

  const pkgJson = readJson(resolved.pkgJsonPath);
  let copiedDir = resolved.realDir;

  if (resolved.isWorkspaceLevel && !stagedTopLevel.has(depName)) {
    stagedTopLevel.add(depName);
    const targetDir = path.join(apiNodeModules, ...depName.split('/'));
    const existing = fs.lstatSync(targetDir, { throwIfNoEntry: false });
    if (existing) {
      let shouldReplace =
        existing.isSymbolicLink() ||
        !existing.isDirectory() ||
        resolved.isWorkspacePkg;
      if (!shouldReplace) {
        const targetPkgPath = path.join(targetDir, 'package.json');
        const existingVersion = fs.existsSync(targetPkgPath)
          ? readJson(targetPkgPath).version
          : null;
        shouldReplace = existingVersion !== pkgJson.version;
      }
      if (shouldReplace) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
    }

    if (!fs.lstatSync(targetDir, { throwIfNoEntry: false })) {
      if (resolved.isWorkspacePkg) {
        copyWorkspacePackage(resolved.realDir, targetDir);
      } else {
        copyRegistryPackage(resolved.realDir, targetDir);
      }
      materializedCount += 1;
    }
    copiedDir = targetDir;
  }

  if (visitedRealDirs.has(resolved.realDir)) {
    continue;
  }
  visitedRealDirs.add(resolved.realDir);

  enqueueDeps(pkgJson, resolved.realDir, queue);

  for (const nestedDir of collectNestedPkgDirs(path.join(copiedDir, 'node_modules'))) {
    const nestedRealDir = fs.realpathSync(nestedDir);
    if (visitedRealDirs.has(nestedRealDir)) {
      continue;
    }
    visitedRealDirs.add(nestedRealDir);
    const nestedPkgJson = readJson(path.join(nestedRealDir, 'package.json'));
    enqueueDeps(nestedPkgJson, nestedRealDir, queue);
  }
}

console.log(
  `Staged Vercel API dependencies in ${apiNodeModules}: visited=${visitedRealDirs.size}, materialized=${materializedCount}`,
);
