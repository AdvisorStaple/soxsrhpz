# 9. Build & Release

## Prerequisites

- Node.js v22+ and npm.
- Docker (only for local testing with GreenMail).

## Install

```bash
npm install
```

## Develop

```bash
npm run dev        # electron-vite dev server with HMR
npm start          # electron-vite preview (runs the production build)
```

## Quality gates

```bash
npm run lint       # eslint (scripts/** is ignored)
npm run typecheck  # tsc for node + web projects
npm run build      # typecheck + electron-vite build → out/
```

## Packaging

electron-builder config: `electron-builder.yml`. Output goes to `dist/`.

```bash
npm run build:linux   # AppImage + deb + snap
npm run build:win     # NSIS installer  (run on Windows)
npm run build:mac     # dmg             (run on macOS)
```

### Cross-OS notes
- Build each OS target on that OS (or a matching CI runner). Windows NSIS and
  macOS dmg/signing toolchains are not available when building from Linux.
- Verified Linux artifacts produced by this repo:
  - `dist/mail-manager-1.0.0.AppImage` (portable, ~116 MB)
  - `dist/mail-manager_1.0.0_amd64.deb` (~89 MB)
  - `dist/mail-manager_1.0.0_amd64.snap` (~98 MB)
- The shipped `app.asar` was verified to contain the local `runPool` and **zero**
  `pLimit` references.

### Suggested CI (not yet added)
A GitHub Actions matrix (`ubuntu-latest`, `windows-latest`, `macos-latest`)
running `npm ci && npm run build:<target>` and uploading `dist/*` as artifacts
would produce all three platforms automatically. macOS signing/notarization
requires Apple Developer credentials.
