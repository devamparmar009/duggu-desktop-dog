# Developing Duggu

Electron app. The dog is a canvas of transparent WebP frame sequences, a small behaviour engine and a Windows-only desktop-click check.

```
app/
  main.js            window strip above the taskbar, tray menu, global click hook
  win-desktop.js     Windows only: is the pointer over the bare desktop? (koffi + user32.dll)
  preload.js         bridge between main and the page
  renderer/pet.js    behaviour engine (platform neutral)
  renderer/boot.js   wires mouse, settings and tray commands to the engine
  assets/            frames/<clip>/NNNN.webp, clips.json, bark.wav, icons
tools/               how the frames were made from green-screen videos
docs/                README image
```

## Run it

```bash
cd app
npm install
npx electron .          # the strip appears above your dock or taskbar; Quit from the tray
```

On macOS and Linux the app runs, but clicks on the desktop are not detected (only Windows is supported). Set `DUGGU_ANYWHERE=1` to treat every click as a desktop click while testing.

To try the behaviour in a normal browser, serve this folder and open `app/renderer/index.html?bg&size=0.13`. Any click moves him.

## Build the Windows installer

Works from macOS, Linux or Windows.

```bash
cd app
npm install
npm run installer       # writes dist/installer/Duggu-Setup.exe
```

If downloads from GitHub are slow, set `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/` and `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/` first.

Notes: `koffi` must stay on 2.x (3.x ships no prebuilt Windows binary). npm 11 blocks install scripts, so if Electron's binary is missing run `node node_modules/electron/install.js`.

## Make frames from new videos

`tools/build_sprites.py` turns green-screen videos in `reference/videos/` into the frames, `tools/analyze_sprites.py` finds loops and hold poses, and `tools/make_icons.py` makes the icons. The source videos are not part of this repository.

## Behaviour

- Open-area click on Windows: `uiohook-napi` reports every left click, `win-desktop.js` checks the window under the pointer (`Progman`, `WorkerW` or the desktop icon list). Clicks on anything else are ignored.
- Known limit: a click on a desktop icon also counts.
