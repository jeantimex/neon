# Google Neon Desk Lamp

[Open the interactive Three.js demo](https://jeantimex.github.io/neon/)

[![The illuminated Google neon desk lamp in the Three.js viewer](docs/neon.png)](https://jeantimex.github.io/neon/)

A single continuous tube modeled in Blender. The viewer uses the exported GLB with a custom phosphor shader, soft shadows, and a working rocker switch.

## Reference photo

![The original Google neon desk lamp on a desk beside a mesh pen holder](reference/photo.jpg)

## Controls

- Drag to orbit and pause automatic rotation. Scroll to zoom and right-drag to pan. On touchscreens, pinch or pan with two fingers.
- The first icon toggles rotation. The second turns the lamp around to reveal the switch. The third opens the GitHub repository in a new tab.
- Press the upper half of the switch to turn the lamp on, or the lower half to turn it off. With the viewer focused, Space or Enter also toggles power.
- Reduced motion disables automatic rotation on startup and replaces flicker with a short fade.

## Development

Use Node.js 24 and npm. Run these commands from the repository root.

~~~sh
npm ci
npm run dev
~~~

Run `npm run build` for a type-checked production build and `npm run preview` to test it locally.

## GitHub Pages

From a checkout with push access to the GitHub remote named `origin`, run

~~~sh
npm run deploy
~~~

This rebuilds the viewer and publishes only `dist/` to the `gh-pages` branch. GitHub Pages should serve the root of that branch. Source changes on `main` are committed and pushed separately.

## Model and reference

- `blender/GoogleNeon-Phosphor.blend` contains the lamp, lighting and cameras. The 4K renders are in `blender/renders/`.
- `reference/` contains the [English modeling prompt](reference/prompt.txt), the [Chinese original](reference/prompt.zh-CN.txt), and a copy of the reference photo without EXIF data.
- `public/lamp.glb` contains the lamp geometry. The export script stores phosphor coverage in the `_COATING` vertex attribute for the viewer.

To regenerate the GLB with Blender 5.2, run

~~~sh
blender -b --factory-startup blender/GoogleNeon-Phosphor.blend --python-exit-code 1 -P blender/export.py
~~~
