# Dependency Upgrade Plan

Status of the `web` project's npm dependencies and a roadmap for the upgrades
that were **not** applied in the current low-risk maintenance pass.

All dependencies are pinned to exact versions (no semver ranges), so every bump
is deliberate. Verification for this pass = a clean `gulp build:dev:*` across all
targets (server, browser, extension, content-parser, embed, metadata-parser,
native-client reader + share-extension).

---

## ✅ Applied in this pass (safe, no source changes)

Patch/minor bumps and three major bumps of tiny, stable, still-CommonJS build
utilities. All verified with a full dev build.

| Package | From | To | Notes |
|---|---|---|---|
| `@types/bunyan` | 1.8.6 | 1.8.11 | patch |
| `@types/commonmark` | 0.27.4 | 0.27.10 | patch |
| `@types/cookie-parser` | 1.4.2 | 1.4.10 | patch |
| `@types/recharts` | 1.8.19 | 1.8.29 | patch (still matches recharts 1.8.5) |
| `@types/request` | 2.48.5 | 2.48.13 | patch |
| `@types/smoothscroll-polyfill` | 0.3.1 | 0.3.4 | patch |
| `ansi-colors` | 4.1.1 | 4.1.3 | patch |
| `cookie-parser` | 1.4.5 | 1.4.7 | patch |
| `commonmark` | 0.29.3 | 0.31.2 | API identical (`Parser`/`HtmlRenderer`/`Node`); confirmed the security-relevant `safe` render option is still functional in 0.31.2 |
| `fancy-log` | 1.3.3 | 2.0.0 | major, but CommonJS + same `log()` API (used in `build/`) |
| `gulp-sourcemaps` | 2.6.5 | 3.0.0 | major, but CommonJS + same `init()`/`write()` API |
| `plugin-error` | 1.0.1 | 2.0.1 | major, but CommonJS + same `new PluginError()` API |

---

## ⛔ Deferred — bigger refactors

Grouped into clusters because these upgrades are entangled: doing one usually
forces several others. Ordered roughly by dependency (do the top clusters
first).

### 1. TypeScript 3.9 → 5.9  ·  `@types/node` 12 → 22 — ✅ DONE

Completed on branch `chore/typescript-upgrade`. Landed on TypeScript **5.9.3**
(last 5.x; 6.0 is a further, separate step) and `@types/node` **22.20.0** (tracks
the Node 22 runtime — not 26). Turned out far smaller than feared because the
tsconfig does **not** enable `strict`/`strictNullChecks`, so the whole strict-null
error class never appeared — only ~10 real source errors across all targets.

Supporting changes made as part of this cluster:
- **`@types/express` 4.17.11 → 4.17.25** — stays Express 4, just makes the
  Express types compatible with `@types/node` 22 (fixed a `Response` vs
  `ServerResponse` conflict). Does **not** touch Express itself (still cluster 7).
- **`skipLibCheck: true`** added to `tsconfig.json` — suppresses declaration
  conflicts *inside* third-party `.d.ts` (e.g. `@types/chrome` 0.0.203 vs TS 5's
  newer `lib.dom`), not project source. Standard practice; also speeds builds.
- Source fixes: `Promise<void>` type args where `resolve()` is called with no
  value; `location.reload(true)` → `reload()` (non-standard arg removed from
  lib.dom); dropped the removed `Promise.all<T1, T2>` numbered overload; a few
  explicit type annotations for implicit-`any` spots.

**Note:** `ts-loader` 6.2.2 on webpack 4 drives TS 5.9 fine, so the TS upgrade did
**not** require the webpack cluster first. TS 6.0 and `@types/node` 26 remain a
future step (6.0 removes deprecated APIs; worth doing alongside the webpack work).

### 2. Webpack 4 → 5  ·  `ts-loader` 6 → 9  ·  `source-map-loader` 0 → 5  ·  `ajv` 6 → 8 — ✅ DONE

Completed on branch `chore/webpack-5`. Landed webpack **5.108.4**, ts-loader
**9.6.2**, source-map-loader **5.0.0**, and `ajv` **8.20.0**. Verified: every
webpack-built target compiles successfully (client + auth-service-link-handler,
embed + iframe, extension × 6 bundles, native-client reader + share-extension,
content-parser, metadata-parser) and the emitted library globals
(`var contentParser` / `var html` / `var metadataParser`) are preserved.

Turned out **much** smaller than feared because the risky webpack-5 changes
didn't apply here:
- **No Node core-module polyfills needed** — no browser-bundled code imports
  `crypto`/`stream`/`buffer`/etc., so `resolve.fallback` was unnecessary.
- **No `externals` / `target` / `node:` config** anywhere in `build/`.
- **The server is built with `tsc`, not webpack** (`build/targets/Server.js`),
  so there was no `target: 'node'` bundle to migrate.
- `DefinePlugin`, `optimization.minimize`, `output.library` (string shorthand →
  `type: 'var'`), `resolve.extensions`, and the `webpack(config, cb)` /
  `stats.toString()` API in `runWebpack.js` are all still valid in wp5.

Result: **no changes to `configureWebpack.js`, `runWebpack.js`, or any target
config were required** — only the dependency bumps.

Notes:
- `ajv` is kept as an explicit top-level `8.20.0` pin (not removed): webpack's
  `schema-utils@4` / `ajv-keywords@5` need ajv 8, while `request`'s
  `har-validator` still pulls its own nested ajv 6. Removing the top-level pin
  let npm hoist ajv 6 and left `ajv-keywords@5` resolving to an `invalid` ajv 6.
- **Follow-up (dev-env, out of repo scope):** `NODE_OPTIONS=--openssl-legacy-provider`
  was a workaround for webpack 4's md4 hashing on Node 17+. Webpack 5 no longer
  needs it, so it can be dropped from `~/dev-layout.kdl` once verified.

### Also done: `request` → native `fetch` (removed `request` + `@types/request`)

Not a numbered cluster, but a related cleanup: the deprecated `request` library
(unmaintained since 2020, with known transitive advisories) was used in exactly
one place — `fetchJson` in `src/app/server/ServerApi.ts` — so it was replaced
with Node's built-in global `fetch` and both `request` and `@types/request` were
removed. Feasible because the server runs on Node 22 (global `fetch`) and
type-checks with the DOM lib (so `fetch`/`Response`/`RequestInit` are already
typed). Verified against the real API (via the prod proxy):
- `Cookie` header **is** forwarded by Node's undici fetch (auth-critical; tested).
- 200 → resolves parsed JSON; 401 → `reject(['Unauthenticated'])`; 400 → reject
  body; else → reject `[]` — identical to the old `request` contract.

### 3. React 17 → 19  ·  `react-dom` 17 → 19  ·  `@types/react(-dom)` 17 → 19  ·  `react-schemaorg` 1 → 2  ·  `schema-dts` 0 → 2 — ✅ DONE

Completed on branch `chore/react-19`. Landed React **19.2.7**, react-dom
**19.2.7**, `@types/react` **19.2.17**, `@types/react-dom` **19.2.3**,
`react-schemaorg` **2.0.1**, `schema-dts` **2.0.0**. Verified: clean `tsc --noEmit`
on both tsconfigs, a full `gulp build:dev:*` across all 8 targets, and an SSR
runtime smoke (`/`, `/about`, `/faq` all 200 with real rendered markup; the
`renderToString` server path is unchanged and still valid in React 19).

Turned out moderate — only ~19 type errors and 6 entrypoints. Changes made:
- **DOM entrypoints → `createRoot`/`hydrateRoot`** (`react-dom/client`): `app/client`
  (hydrate→`hydrateRoot`, render→`createRoot().render`), plus the imperative
  re-render entrypoints (`extension/content-scripts/reader`,
  `native-client/reader`, `shadowDom/ComponentHost`, `extension/options-page`).
  The re-render ones create the root **once** and reuse it; the removed
  `render(el, container, callback)` commit-callback is preserved with `flushSync`.
  (Fixed a latent bug in `native-client/reader` where a `Promise.all` never
  resolved because `resolve` was shadowed by `callback`.)
  - **Hydration-timing follow-up:** `app/client/main.ts` calls
    `serverApi.initialize()` immediately after the initial render — this flips the
    client `ServerApi` from "serve cached SSR exchanges synchronously" to "fetch
    over the network." React 17's `hydrate`/`render` were synchronous so the initial
    render consumed the cache before `initialize()` ran; React 19's async
    `hydrateRoot`/`createRoot().render()` broke that ordering, so the first render
    saw the API as initialized, rendered loaders, and hydration-mismatched (home
    page content flashed → loader → content). Fixed by wrapping both the hydrate and
    render calls in `flushSync` to restore synchronous-commit ordering.
- **`defaultProps` on function components** (React 19 ignores these) → default
  params, in 6 components (`FormField`, `AotdMetadata`, `AotdScore`, `Star`,
  `StickyNote`, `PostHeader`). Class-component `defaultProps` left as-is (still
  supported).
- **Removed types**: `React.SFC` → `React.FunctionComponent` (6 files);
  `React.Props<{}>` → `React.PropsWithChildren<{}>`; global `JSX.Element` →
  `React.JSX.Element` (@types/react 19 dropped the global `JSX` namespace).
- **Implicit `children` removed** (since React 18 types): added explicit
  `children?: React.ReactNode` to `Dialog`, `Filter`, `ToggleContainer` — which
  cascaded to fix all the `<Dialog>`/`<Filter>` call-site errors.
- **`useRef` needs an initial arg** now: `useRef<T>()` → `useRef<T | null>(null)`,
  return type `MutableRefObject<T>` → `RefObject<T | null>` (`Image.tsx`).
- **`SettingsPage.onOpenDialog`** was narrowly typed `(dialog: ReactNode) => void`;
  React 17's loose `ReactNode` (which included `{}`) hid a real mismatch with
  `WriterAccountControl`, which needs the `DialogRenderer` form. Widened it to the
  real `DialogService.openDialog` union `ReactNode | ((s: SharedState) => ReactNode)`.
- `react-schemaorg` 2 / `schema-dts` 2: **no source changes** — the `<JsonLd<T>>`
  call sites type-check unchanged.

**⚠️ Caveat — recharts:** installed with `--legacy-peer-deps` because recharts
1.8.5 (and react-smooth / react-resize-detector) peer-depend on react `^15||^16`.
It **type-checks** (skipLibCheck) and **builds**, but recharts 1.x uses APIs
React 19 removed at runtime (e.g. `findDOMNode`), so **chart screens are expected
to break at runtime until cluster 4 (recharts 1 → 3)**. The smoke test above
deliberately avoided chart-heavy screens. Do cluster 4 next / together.

### 4. recharts 1 → 3 — ✅ DONE

Completed on branch `chore/recharts-3` (stacked on `chore/react-19`). Landed
recharts **3.9.2**, removed the now-obsolete `@types/recharts` (recharts 3 ships
its own types), and added **`react-is` 19.2.7** as a direct dependency (see
gotcha below). Verified: clean `tsc --noEmit` on both tsconfigs, clean
`gulp build:dev:*`, and an actual **runtime render** of both charts under React 19.

Turned out small — only **2 files** use recharts (`screens/StatsScreen.tsx`
`AreaChart`, `AdminPage/RevenueReport.tsx` `ComposedChart`) and the components we
use (`ResponsiveContainer`, `AreaChart`/`ComposedChart`, `Area`, `Line`, `XAxis`,
`YAxis`, `Tooltip`) plus their props (`dataKey`, `type="monotone"`, `stackId`,
`yAxisId`, `tickFormatter`, `formatter`, chart `onClick`) are **all still valid in
recharts 3**. recharts 3's bundled types accepted the existing JSX unchanged — **no
source edits were needed**, only the dependency swap.

**⚠️ Gotcha — `react-is` peer dep:** recharts 3 declares `react-is` as a
*peerDependency*, which npm does **not** auto-install. Without it webpack fails
with `Can't resolve 'react-is'` — but the `gulp build:dev:browser` task still
**exits 0** despite the webpack compilation error, so it's silent. Charts would
crash at runtime. Fixed by pinning `react-is@19.2.7` as a direct dependency.
(Found only because chart rendering was exercised, not just built — the build's
green exit hid it.)

**Runtime verification:** the chart screens are auth-gated, so rendering was
confirmed by mounting both charts with React 19 + react-dom 19 `createRoot` in a
jsdom DOM: both emit real `recharts-surface` SVGs with area fills, curve paths
(Area + Line), and axis ticks. This resolves the cluster-3 caveat — recharts 3
dropped the `findDOMNode` usage that broke recharts 1 under React 19.

Notes:
- Installed with `--legacy-peer-deps` (consistent with the React 19 tree). recharts
  3 itself peers react `^19`, so the recharts-specific conflict is gone; the flag
  is only still needed for other lingering legacy peers.

### 5. luxon 1 → 3  ·  `@types/luxon` 1 → 3 — ✅ DONE

Completed on branch `chore/luxon-3`. Landed luxon **3.7.2** + `@types/luxon`
**3.7.2** (luxon still relies on the DefinitelyTyped package — it ships no bundled
types). 15 files use luxon (`DateTime`/`Duration`/`Interval`). Verified: clean
`tsc` on both tsconfigs, full `gulp build:dev:*`, luxon-3 runtime behavior of the
changed calls, and app serving 200.

Only **8 real breakages**, both well-known luxon-2 changes:
- **`DateTime.fromObject` zone moved to a 2nd options arg** (6 admin reports):
  `fromObject({ year, month, day, zone: 'utc' })` →
  `fromObject({ year, month, day }, { zone: 'utc' })`. Under luxon 1 the zone lived
  inside the object; luxon 3 rejects it (`'zone' does not exist in DateObjectUnits`)
  and would otherwise silently drop it, producing local-zone instead of UTC dates
  in the report math. Verified at runtime that the 2nd-arg form yields UTC.
- **`DateTime.until()` overloads widened** (`StreakTimer.tsx`): luxon 3 makes
  `DateTime`/`Interval` generic over validity, so `now.until(end)` types as
  `Interval | DateTime<false>` when the endpoint may be invalid (here `now` is
  `DateTime<boolean>` after `setZone`). Switched to the equivalent
  `Interval.fromDateTimes(now, end)`, which returns a plain `Interval`.

`fromString`/`toRelative` (removed/changed in luxon 2) aren't used, so nothing else
needed touching.

### 6. immer 5 → 11 — ✅ DONE

Completed on branch `chore/immer-11`. Landed immer **11.1.11**. 13 files, 18
`produce()` usages. Verified: clean `tsc` on both tsconfigs, `gulp build`, a node
run of the real reducer pattern under immer 11, and app serving 200.

Small in practice:
- **Default export removed** → changed all 13 `import produce from 'immer'` to
  `import { produce } from 'immer'` (immer 8+ dropped the default export; with no
  `esModuleInterop` the default import wouldn't even type-check).
- **Auto-freeze** is now always on (immer 5 skipped freezing in production).
  Audited all 18 usages: every one is the curried-producer form
  `setState(produce((prevState) => { ...mutate draft... }))` — none assign a
  `produce()` result to a variable and mutate it afterward, so nothing trips over
  the frozen output. Confirmed with a node repro of the actual
  merge + `articles.splice()`/`forEach` reducer: produces correctly, freezes the
  result, leaves the base untouched.
- No plugins/advanced APIs used (`enableMapSet`/patches/`immerable`/`original`/
  `current`/`Draft`), so no plugin-enable calls were needed.

### 7. express 4 → 5  ·  `@types/express` 4 → 5 — ✅ DONE

Completed on branch `chore/express-5`. Landed express **5.2.1** + `@types/express`
**5.0.6**. Express is **server-only** (`src/app/server/main.ts`). Verified: clean
`tsc` on both tsconfigs, `gulp build` (server + browser + content-parser), and a
runtime route matrix against the live SSR server.

All breakage was in **route path syntax** (express 5 ships path-to-regexp v8) —
`tsc` can't catch these; path-to-regexp validates at server **startup** and throws,
so runtime testing was essential:
- **Named wildcard required.** The SPA catch-all `server.get('/*', …)` crashed boot
  with `Missing parameter name at index 2: /*`. Fixed to `'/{*splat}'`. Critically,
  the idiomatic `'/*splat'` does **not** match the root path `/` (would 404 the home
  page) — only the brace-wrapped `'/{*splat}'` matches `/` *and* deeper paths
  (verified directly against path-to-regexp).
- **Optional params use brace groups**, not a `?` suffix:
  `'/articles/:sourceSlug/:articleSlug/:commentId?'` → `'…{/:commentId}'`, and
  `'/viewReply/:id?'` → `'/viewReply{/:id}'`. Confirmed both match with and without
  the optional segment (params captured correctly).
- No removed `req`/`res` methods were in use (`req.param`, `res.sendfile`,
  `res.json(status, …)`, `app.del`, etc.), and the render/middleware handlers are
  path-less `server.use(…)`, so nothing else needed changing.

Runtime matrix: `/` → 200 (real home markup), `/version` & `/writers/:slug` → 200,
the article/viewReply routes match with & without the optional segment, and the
existing `redirect()` routes (`/mission`, `/team`, `/privacy-policy`, …) still 302
to their canonical URLs.

### 8. gulp 4 → 5  ·  `gulp-sass` 5 → 6  ·  `sass` 1.32 → 1.101  ·  `del` 6 → 8 — ✅ DONE

Completed on branch `chore/gulp5-esm` (the `del` 5→6.1.1 step landed earlier on
`chore/del-6`). Landed gulp **5.0.1**, gulp-sass **6.0.1**, sass **1.101.0**, del
**8.0.1**, and **migrated the entire `build/` toolchain from CommonJS to ESM**
(24 modules + `gulpfile.js` → `gulpfile.mjs`). Verified: all 8 `gulp build:dev:*`
targets, **and** the live `watch:dev:app` flow (webpack-watch + sass-watch +
tsc-watch server restart) — edited a server file and confirmed the SSR server
restarts, home 200 throughout.

The ESM migration:
- **Scoped ESM to `build/`** via a `build/package.json` `{"type":"module"}`, so the
  24 `build/**/*.js` become ES modules without touching the repo's root module type.
  `gulpfile.js` → `gulpfile.mjs`.
- **Task names contain colons** (`build:dev:app`) which can't be ESM named exports,
  so the gulpfile registers them with `gulp.task(name, fn)` in a loop instead of
  `module.exports` (gulp-cli reads both).
- **CJS-package interop:** default-import-then-destructure for named requires
  (`import gulp from 'gulp'; const { src, dest } = gulp;`) since Node's CJS
  named-export detection is unreliable; explicit `.js` on relative imports and on
  `tsc-watch/client.js` (no `exports` map).
- **del 8** is ESM with `{ deleteAsync, deleteSync }`; replaced `del(…)` →
  `deleteAsync(…)` at all 6 call sites.
- **`__dirname`** (project.js) rebuilt from `import.meta.url`.
- **Two strict-mode-only breakages** ESM surfaced (CommonJS was non-strict):
  - `buildScss.js` had a typo `steam = stream.pipe(clean())` (an implicit global);
    strict mode throws on that, so fixed to `stream` — which also repairs a latent
    bug where prod/stage CSS minification silently never applied.
  - The reader targets `eval()` a `var html = …` bundle and relied on the `var`
    leaking to the enclosing scope; under strict mode it doesn't, so capture eval's
    completion value: `const html = eval(code + '\nhtml')`.
- **Sass** compiles fine on 1.101; it emits dart-sass **deprecation warnings**
  (`@import`, global built-ins) across the `.scss` files but these are warnings, not
  errors — migrating the 173 files to `@use`/`@forward` is a separate future task.

### 9. js-cookie 2 → 3  ·  `@types/js-cookie` 2 → 3 — ✅ DONE

Completed on branch `chore/js-cookie-3`. Landed js-cookie **3.0.8** +
`@types/js-cookie` **3.0.6**. Verified: clean `tsc` on both tsconfigs, `gulp build`
(server/browser/extension), app serving 200.

Turned out to be a **drop-in** — the feared import-style change never materialized:
`@types/js-cookie` 3.0.6 still declares `export = Cookies` (not `export default`),
so the existing `import * as Cookies from 'js-cookie'` (3 files) and
`Cookies.get/set/remove`/`Cookies.CookieAttributes` all still resolve with no
`esModuleInterop`. `getJSON` isn't used. js-cookie 3 dropped `get()`'s implicit
JSON parsing, but every call site here stores/reads plain strings
(`'true'`, a version string) used only for truthiness — no impact. Webpack bundles
the CJS `dist/js.cookie.js` via the `require` export condition, so the UMD
`Cookies` object is intact at runtime. No source changes.

### 10. linkify-it 2 → 5  ·  `@types/linkify-it` 2 → 5 — ✅ DONE

Completed on branch `chore/linkify-it-5`. Landed linkify-it **5.0.2** +
`@types/linkify-it` **5.0.0**. Used in one file (`MarkdownContent.tsx`). Verified:
clean `tsc` on both tsconfigs, `gulp build` (server/browser/embed/extension/
native-client-reader), and a runtime check of the actual matcher.

Drop-in again: linkify-it 5 stays `type: commonjs`, and `@types/linkify-it` 5.0.0
keeps `export = LinkifyIt`, so the existing `import * as linkify from 'linkify-it'`
+ `new linkify({ 'ftp:': null, 'mailto:': null, '//:': null })` + `linkify.Match`
type all compile unchanged. The used API (constructor schemas, `.match()`, and
`Match.{index,lastIndex,url,text}`) is stable across the majors. Ran the exact
config at runtime to confirm normalization is unchanged: `https://…` and fuzzy
`www.…` URLs match with correct offsets/urls, plain text → `null`, multiple links
captured — matching what `MarkdownContent`'s AST-splicing loop expects. No source
changes.

### 11. classnames 2.2 → 2.5  ·  `@types/classnames` 2.2 → 2.3 — ✅ DONE

Completed on branch `chore/classnames-25`. Landed classnames **2.5.1** and
**removed `@types/classnames`** entirely — classnames 2.5 bundles its own types
(`types: ./index.d.ts`), which conflict with the DefinitelyTyped package. Verified:
clean `tsc` on both tsconfigs, full `gulp build:dev:*` (all 8 targets), classnames
runtime output unchanged, app serving 200.

The repo-wide change: 28 files imported `ClassValue` from the now-removed
`classnames/types` subpath. The bundled types also **don't export `ClassValue`** —
the equivalent argument union is now `classNames.Argument`
(`Value | Mapping | ArgumentArray | …`). Migrated all 28 to
`import { type Argument as ClassValue } from 'classnames'`, keeping the local
`ClassValue` name so no other code changed. Importing from `'classnames'` works
without `esModuleInterop` because the bundled `ClassNames` interface declares a
`default` member (which is also why the mixed function-import styles — default,
`import * as`, and `= require` — all still compile). classnames itself is a pure
string-joiner with no behavior change across 2.2 → 2.5.

### 12. @types/chrome 0.0.203 → 0.2.2 — ✅ DONE

Completed on branch `chore/chrome-types`. Landed `@types/chrome` **0.2.2**
(types-only; 16 files use `chrome.*`, 79 references). Verified: clean `tsc` on both
tsconfigs, and `gulp build` (extension + browser + server).

Turned out **far** smaller than feared — the huge version jump produced exactly
**1 type error**, not the anticipated wave across the content scripts:
- `event-page/main.ts`: `chrome.storage.local.get('installationId')` now types its
  result values as `unknown` (was `any`), so the value no longer flowed into the
  `string` `installationId` field. It's stored as a string, so added an
  `as string` assertion. No other MV3 fallout in our usage.

### 13. tsc-watch 4 → 7 — ✅ DONE

Completed on branch `chore/tsc-watch-7`. Landed tsc-watch **7.2.1** (still
CommonJS — no version went ESM-only, so `require('tsc-watch/client')` from the CJS
build scripts is fine). Used in one place: `build/targets/Server.js`, which drives
the dev SSR watcher.

**One-line code change:** tsc-watch 5+ exports the client as a **named** export, so
`const TscWatchClient = require('tsc-watch/client')` →
`const { TscWatchClient } = require('tsc-watch/client')`. Everything else is
unchanged — verified in the v7 source that `new TscWatchClient()`, `.on('success',
…)` (still emitted on *every* successful compile — `emitSuccess → sendSignal('success')`),
`.start(...args)`, and `.kill()` all still exist.

**Validated the actual watch/restart flow** (the whole risk of this cluster), not
just the build: restarted the `web-build` pane onto tsc-watch 7 and confirmed
(a) initial compile launches the SSR server (5001 up, home 200), (b) editing a
server source file triggers a recompile → `'success'` → **server restarts**
(new pid), and (c) reverting triggers another clean restart — 3 relaunches logged,
home 200 throughout. `build:dev:server` also passes (Server.js loads the new
client export cleanly).

### 14. prettier 2 → 3
**Why deferred (intentional):** Prettier is pinned at 2.8.3 **on purpose** — it
now only formats SCSS/HTML (Biome owns everything else). Prettier 3 changed
default formatting, so bumping it would reformat those files for no functional
gain. Revisit only if we want the Prettier 3 style.

---

## Suggested order

1. **TypeScript + @types/node** (cluster 1) — unblocks the most.
2. **Webpack 5 + loaders + ajv** (cluster 2).
3. **React 19 stack** (cluster 3), then **recharts** (4).
4. Independent runtime libs: **luxon** (5), **immer** (6), **express** (7),
   **linkify-it** (10), **js-cookie** (9), **classnames** (11).
5. **Build tooling**: gulp 5 / sass / del (cluster 8), **tsc-watch** (13).
6. **@types/chrome** (12) with any MV3 extension work.

Each cluster should be its own branch/PR with a full `gulp build:dev:*` pass
(and, for runtime libs, exercising the affected screens against the dev server).
