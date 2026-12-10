---
title: Resize Plugin
description: Use the ResizePlugin in PixiJS to make your application responsive to window or element size changes.
category: app
---

# Resize Plugin

The {@link ResizePlugin} auto-resizes PixiJS applications. It watches the window or an element for size changes and adjusts the renderer to match.

Useful for:

- Making the canvas responsive to the browser window
- Fitting to container elements
- Handling layout changes without manual resize calls

PixiJS includes this plugin by default when initializing an {@link Application}. You can also register it manually for custom setups.

---

## Usage

```ts
import { Application } from 'pixi.js';

const app = new Application();

await app.init({
  width: 800,
  height: 600,
  resizeTo: window,
});
```

### Default behavior

- The `ResizePlugin` is installed automatically with `Application.init()`.
- When `resizeTo` is set, the renderer adjusts to match the target (`window` or `HTMLElement`).
- Resizing is throttled with `requestAnimationFrame` to avoid performance issues during rapid resize events.
- You can trigger a resize manually with `app.resize()` or cancel a scheduled resize with `app.cancelResize()`.

### Manual registration

If you're managing extensions manually:

```ts
import { extensions, ResizePlugin } from 'pixi.js';

extensions.add(ResizePlugin);
```

### Custom resize target

Resize the canvas to fit a specific element instead of the window:

```ts
await app.init({
  resizeTo: document.getElementById('game-container'),
});
```

The renderer takes the size of the element's content box, so its padding stays outside the canvas. Following an element also gives the canvas `display: block`, unless you've set an inline `display` on it. An inline canvas sits on the text baseline and leaves a small gap below it, which would make an element sized by its content grow on every resize.

#### Layout requirements

The element's size must come from the page layout, not from the canvas inside it. A fixed size such as `600px` or `100vh`, or `position: absolute; inset: 0` inside a sized parent, works as is. A `flex: 1` item or a grid `1fr` row can't shrink below its content, so once the canvas fills it, the element grows with the layout but never shrinks back. A border or margin on the canvas, or a `resolution` above 1 without `autoDensity`, makes the canvas's box larger than the size it was given, and such an element then grows without end. Let it shrink with `min-width: 0; min-height: 0`:

```css
#game-container {
  flex: 1;
  min-width: 0;
  min-height: 0;
}
```

### Changing the resize target at runtime

You can reassign `resizeTo` after initialization:

```ts
app.resizeTo = window;                                      // resize to window
app.resizeTo = document.getElementById('game-container');    // resize to an element
app.resizeTo = null;                                         // disable auto-resize
```

Setting `resizeTo` removes the previous listener and attaches a new one to the given target. Setting it to `null` removes the listener entirely; the canvas stays at its current size until you resize it manually with `app.resize()` or set a new `resizeTo` target.

### Queuing and canceling resizes

The plugin throttles resize events so only one resize fires per animation frame:

```ts
app.queueResize();   // schedule a resize for the next frame
app.cancelResize();  // cancel a pending resize
```

The plugin queues a resize itself whenever the target changes size. You only need these methods when triggering resizes from your own code.

---

## How it works

When the `resizeTo` target is `window`, the plugin listens for the window's `resize` event and reads `innerWidth` and `innerHeight`. For an `HTMLElement`, it watches the element with a `ResizeObserver`, so it also catches layout changes that don't resize the window, and reads the element's content box: `clientWidth` and `clientHeight` minus padding. The plugin resizes the renderer to those dimensions, then renders a frame at the new size.

Views added with {@link Application#addView} take their own `resizeTo` option, which works the same way but resizes and redraws only that view's canvas.

---

## API reference

- {@link ResizePlugin}
- {@link ResizePluginOptions}
