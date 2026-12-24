#!/usr/bin/env node
/**
 * Safe atomic build for dsh-buddy-x:
 * 1. Verify typescript, esbuild, and lightningcss exist before touching `lib/`.
 * 2. Emit server JS + `.d.ts` + client JS into `.lib-staging/` via `tsc`.
 * 3. Bundle `.lib-staging/client/index.js` -> `.lib-staging/client.js` via `esbuild`,
 *    inlining CSS Modules via `lightningcss` and wrapping in `window.__ModuleLoader__.load`.
 * 4. Verify required outputs exist, then atomically swap `.lib-staging/` -> `lib/`.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { basename, dirname, join, resolve as resolvePath, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const tscBin = join(root, 'node_modules', 'typescript', 'bin', 'tsc')
const stagingDir = join(root, '.lib-staging')
const outDir = join(root, 'lib')
const oldDir = join(root, '.lib-old')

if (!existsSync(tscBin)) {
  console.error('[dsh-buddy-x] build aborted: missing node_modules/typescript — run `npm install --cache /tmp/npm-cache-buddy-x --no-bin-links --legacy-peer-deps` first')
  process.exit(1)
}

let esbuild
let transformCss
try {
  esbuild = await import('esbuild')
  ;({ transform: transformCss } = await import('lightningcss'))
} catch (error) {
  console.error(`[dsh-buddy-x] build aborted: missing build dependency (${error instanceof Error ? error.message : String(error)})`)
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const PLUGIN_ID = manifest.name
const PLATFORM_MODULES = ['react', 'react-dom', 'react-dom/client', '@deepseek-ai/cordis']

function sourceAssetPath(source, importer) {
  const emitted = resolvePath(dirname(importer), source)
  if (existsSync(emitted)) return emitted
  const marker = `${sep}.lib-staging${sep}`
  const idx = emitted.indexOf(marker)
  if (idx !== -1) {
    const candidate = `${emitted.slice(0, idx)}${sep}src${sep}${emitted.slice(idx + marker.length)}`
    if (existsSync(candidate)) return candidate
  }
  return emitted
}

rmSync(stagingDir, { recursive: true, force: true })
mkdirSync(stagingDir, { recursive: true })

try {
  const declDir = join(stagingDir, 'types')
  execFileSync(process.execPath, [tscBin, '-p', 'tsconfig.json', '--outDir', stagingDir, '--declarationDir', declDir], {
    cwd: root,
    stdio: 'inherit',
  })
  execFileSync(process.execPath, [tscBin, '-p', 'tsconfig.client.json', '--outDir', stagingDir, '--declarationDir', declDir], {
    cwd: root,
    stdio: 'inherit',
  })

  const mode = process.env.NODE_ENV ?? 'production'
  await esbuild.build({
    entryPoints: [join(stagingDir, 'client', 'index.js')],
    outfile: join(stagingDir, 'client.js'),
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    sourcemap: false,
    minify: false,
    external: PLATFORM_MODULES,
    define: {
      __BUDDYX_VERSION__: JSON.stringify(manifest.version),
      'process.env.NODE_ENV': JSON.stringify(mode),
    },
    banner: {
      js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, factory: (require) => {\nvar module = { exports: {} }; var exports = module.exports;`,
    },
    footer: {
      js: 'return module.exports;\n} });',
    },
    plugins: [
      {
        name: 'buddyx-css-modules-inline',
        setup(build) {
          build.onResolve({ filter: /\.module\.css$/ }, (args) => {
            const abs = sourceAssetPath(args.path, join(args.resolveDir, '_entry.js'))
            return { path: abs, namespace: 'buddyx-css' }
          })
          build.onLoad({ filter: /.*/, namespace: 'buddyx-css' }, (args) => {
            const source = readFileSync(args.path)
            const { code, exports: cssExports } = transformCss({
              filename: args.path,
              code: source,
              cssModules: { pattern: 'bx_[hash]_[local]' },
              minify: true,
            })
            const classMap = {}
            const sorted = Object.entries(cssExports ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            for (const [local, exp] of sorted) classMap[local] = exp.name
            const contents = [
              `const css = ${JSON.stringify(code.toString())};`,
              `const tagId = ${JSON.stringify(`${PLUGIN_ID}/${basename(args.path)}`)};`,
              `if (typeof document !== 'undefined' && document.querySelector('style[data-plugin-css=' + JSON.stringify(tagId) + ']') === null) {`,
              `  const tag = document.createElement('style');`,
              `  tag.dataset.plugin = ${JSON.stringify(PLUGIN_ID)};`,
              `  tag.dataset.pluginCss = tagId;`,
              `  tag.textContent = css;`,
              `  document.head.appendChild(tag);`,
              `}`,
              `export default ${JSON.stringify(classMap)};`,
            ].join('\n')
            return { contents, loader: 'js', resolveDir: dirname(args.path) }
          })
        },
      },
    ],
  })

  for (const rel of ['index.js', 'client.js', join('cli', 'login.js'), join('types', 'index.d.ts')]) {
    if (!existsSync(join(stagingDir, rel))) {
      throw new Error(`missing expected staged artifact: ${rel}`)
    }
  }

  rmSync(oldDir, { recursive: true, force: true })
  if (existsSync(outDir)) renameSync(outDir, oldDir)
  try {
    renameSync(stagingDir, outDir)
  } catch (swapError) {
    if (existsSync(oldDir) && !existsSync(outDir)) renameSync(oldDir, outDir)
    throw swapError
  }
  rmSync(oldDir, { recursive: true, force: true })
  console.log(`[dsh-buddy-x] built lib/ atomically (${manifest.version})`)
} catch (error) {
  rmSync(stagingDir, { recursive: true, force: true })
  console.error('[dsh-buddy-x] build failed (existing lib/ preserved):', error instanceof Error ? error.message : String(error))
  process.exit(1)
}
