# little guy

A stick figure who walks on the text of your web page.

![little guy walking over bold text, doing a cartwheel, climbing a grappling hook rope, then getting picked up and thrown](demo/walk.gif)

**[Try the demo](https://mapuchuu.github.io/little-guy/demo/)**

He walks on the real tops of the letters, climbs between lines, throws a grappling hook, cartwheels, and goes ragdoll if you throw him. You can give him your face.

Made for [mapuchu.com](https://mapuchu.com).

## Install

```html
<script src="https://cdn.jsdelivr.net/gh/mapuchuu/little-guy@1/little-guy.min.js" defer></script>
```

That's it. One file, no dependencies, 23 KB gzipped.

## Options

On the script tag, or in `littleGuy.init()` if you add `data-manual`:

```html
<script src="little-guy.min.js" data-size="1.5" data-head="me.png" data-disable="hook" defer></script>
```

```js
littleGuy.init({ size: 1.5, head: "me.png", behaviors: { hook: false } });
```

| Option | Default | |
| --- | --- | --- |
| `selector` | headings, `p`, `li`, `blockquote`, `dt`, `dd`, `figcaption` | What he walks on |
| `color` | text color | |
| `size` | `1` | About 38px tall. `0.5` to `3` |
| `head` | none | An image for his head |
| `headSize` | `1` (`1.6` with an image) | |
| `headShape` | `"auto"` | `"circle"` or `"cutout"` |
| `energy` | `0.5` | `0` to `1`. How much he walks |
| `adventure` | `0.5` | `0` to `1`. How often he climbs, jumps and so on |
| `everyLine` | `true` | `false`: only stands where his head fits |
| `draggable` | `true` | |
| `reducedMotion` | `"respect"` | `"ignore"` to move even when the visitor asked for less motion |
| `zIndex` | `9999` | |

Data attributes use the kebab-case name, like `data-head-size`.

**Your face:** a picture cut out on a see-through background is drawn whole. Anything else is cropped to a circle.

**Turning things off:** `behaviors: { name: false }` or `data-disable="name, name"`. Names: `climb`, `jump`, `hook`, `cartwheel`, `sprint`, `trip`, `sit`, `hopOff`, `fidget`, `cursor`, `swing`, `ragdoll`, `slide`, `dizzy`, `panic`, `startle`, `brace`, `dropIn`.

## Telling him what to do

```js
const guy = littleGuy.init();
await guy.walkTo("#signup");
guy.say("Over here!");
```

`walkTo(target)`, `sit(seconds)`, `jump()`, `cartwheel()`, `hook()`, `sprint()`, `wave(seconds)`, `say(text, seconds)`

Each returns a promise: `true` when done, `false` if he couldn't.

Also `set(options)`, `state()`, `pause()`, `resume()`, `refresh()`, `destroy()`.

**Events:** `guy.on("land", (e) => ...)`. There's one for each thing he does: `land`, `jump`, `climb`, `hook`, `cartwheel`, `sprint`, `skid`, `trip`, `swing`, `ragdoll`, `slide`, `dizzy`, `fidget`, `startle`, `brace`, `edge`, `sit`, `wave`, `say`, `arrive`, `grab`, `throw`, `mode`.

## How it works

He draws each letter off screen and scans where the ink starts, so he knows the real shape of the text. His feet stay planted on the letters while he walks. He picks what to do next at random, weighted by `energy`, `adventure` and how tired he is. He's drawn on one canvas over the page and doesn't change anything on it.

## Building

`./build.sh` makes `little-guy.min.js` (needs Node). `test/check.js` has the tests.

## License

MIT
