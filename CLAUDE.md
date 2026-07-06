# CLAUDE.md — readup-web

Guidance for working in this repository. Keep this file current when the structure changes.

## What this is

**Readup** (formerly *reallyread.it*) is a social reading platform. This repo is the shared
front-end/client codebase: a **multi-product monorepo** that builds the website, a browser
extension, an embeddable comments widget, and the JS bundles injected into the native iOS/desktop
apps. Licensed AGPL-v3 (headers in every source file).

**Tech stack:** TypeScript 5.9 + React 19; Node/Express 5 server (Bunyan logging); build via
**Gulp 5 orchestrating Webpack 5** (`ts-loader`) + `gulp-sass`. Lint/format: Biome (JS/TS) +
Prettier (`.scss`/`.html` only). Dev via VSCode devcontainer (`.devcontainer/`).

## The core mental model: independently-versioned products

One repo produces several products, each with its own semantic version under
`package.json` → `it.reallyread.version`:

| Product | Source entry | Notes |
|---|---|---|
| `app` (website) | `src/app/server/main.ts`, `src/app/client/main.ts` | Express server + browser React SPA |
| `embed` | `src/embed/main.ts` | Shadow-DOM comments/reader widget (+ an iframe sub-build) |
| `extension` | `src/extension/…` | Multi-browser WebExtension (chrome/firefox/safari), per-browser manifests |
| `nativeClient.reader` | `src/native-client/reader/main.ts` | Reader JS injected into native app webviews; CSS/fonts/SVG all inlined into one self-contained bundle |
| `nativeClient.shareExtension` | `src/native-client/share-extension/main.ts` | Small parser bundle for the native share extension |
| `contentParser` / `metadataParser` | `src/common/…` | Standalone parser libraries |

`src/common/` is shared by **all** products — the largest and most central directory
(contentParsing, reading, reader-app UI, models, services, messaging, styles, svg).

## `src/` layout

- `app/` — the website: `client/` (browser SPA), `server/` (Express + `Config.ts`), `common/`
  (isomorphic app code, `serverApi/`, `templates/`, `components/`).
- `common/` — shared library used by every product (see above).
- `embed/` — embeddable widget + `iframe/` sub-build.
- `extension/` — WebExtension: `common/`, `content-scripts/`, `event-page/`, `options-page/`,
  per-browser `manifest.*.json`.
- `native-client/` — `reader/` and `share-extension/` bundles injected into native app webviews.

## Build system

`gulpfile.mjs` registers tasks named `{clean|build|watch|run}:{dev|stage|prod}:{product}`.
Shared machinery: `build/createBuild.js` (webpack + scss + static assets + templates),
`build/configureWebpack.js`, `build/project.js` (`getOutPath` → `bin/{env}/…`); per-product
targets in `build/targets/*.js`. **All output goes to `bin/{env}/…`.** Bundle filenames embed the
product version. `publish-app.ps1` packages `bin/prod/app` for deployment.

## Server/URL configuration (build-time)

There is no runtime host config. Each product has `config.{dev,prod}.json` files that
`build/configureWebpack.js` injects via webpack `DefinePlugin` as `window.reallyreadit.*.config`;
the active env is chosen by *which gulp task runs*. Hosts:

- prod: `readup.org` (web), `api.readup.org` (API), `static.readup.org` (static/CDN)
- dev: `dev.readup.org`, `api.dev.readup.org` (or `prodproxy.dev.readup.org`), `static.dev.readup.org`

Note: `native-client/reader/config.*.json` defines only `webServer`/`staticServer` — **no
`apiServer`** (the native reader talks through the native app host, not the API directly).

## Relationship to readup-ios

The native app consumes the built `native-client` (and browser `extension`) bundles — copied in by
hand, not a submodule or build step:

- `native-client/reader` build → `readup-ios/IosApp/reader.js`
- `native-client/share-extension` build → `readup-ios/ShareExtension/share-extension.js`
- browser `extension` reader bundle → `readup-ios/SafariExtension/Resources/`

Sync workflow (see `readme.md`): build the prod `native-client` product, copy the bundle into the
ios repo, then bump the matching `Readup*ScriptVersion` plist key there. The ios app also fetches
newer versions at runtime (OTA) from the static server.
