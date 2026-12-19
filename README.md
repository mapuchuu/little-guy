# little guy

Add a little guy to your website, or any page you visit.

![little guy doing a cartwheel, climbing a grappling hook rope, getting thrown and tumbling, then jumping up to swing from the cursor](demo/walk.gif)

<a href="https://mapuchuu.github.io/little-guy/demo/"><img src="https://img.shields.io/badge/Try_the_demo-e8590c?style=for-the-badge" alt="Try the demo" height="44"></a> <a href="https://mapuchu.com"><img src="https://img.shields.io/badge/See_it_on_my_portfolio-222222?style=for-the-badge" alt="See it on my portfolio" height="44"></a>

Fully adjustable behavior, including: walking on the real tops of letters, climbing between lines, throwing grappling hooks, cartwheeling, and ragdolling if thrown. You can also customize him with a PNG of your head.

<img src="demo/options.png" alt="Five versions of him: the default drawn head, a photo of a face as his head, the face with a yellow hard hat, a red figure, and a bigger drawn head" width="700">

**On any page you visit:** drag the bookmarklet from the demo page to your bookmarks bar, then click it on any site. Click it again to take him off.

<a href="https://mapuchuu.github.io/little-guy/demo/#anywhere"><img src="https://img.shields.io/badge/Get_the_bookmarklet-1971c2?style=for-the-badge" alt="Get the bookmarklet" height="44"></a>

Originally made for [mapuchu.com](https://mapuchu.com).

## Install

On your website, add one script tag:

```html
<script src="https://cdn.jsdelivr.net/gh/mapuchuu/little-guy@main/little-guy.min.js" defer></script>
```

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
| `hat` | none | `"hardhat"`, or an image to sit on his head |
| `energy` | `0.5` | `0` to `1`. How much he walks |
| `adventure` | `0.5` | `0` to `1`. How often he climbs, jumps and so on |
| `start` | first line in view | an element or selector for the line he drops onto |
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

**Measuring the text.** A `TreeWalker` visits the text nodes in each matching element, and `Range.getClientRects()` gives each glyph's box. Glyph boxes are font-metric boxes, not ink, so each `(font, character)` pair is also drawn once at 4x on an offscreen canvas. The alpha channel is scanned column by column for the first pixel with ink. That gives a height profile above the baseline, which is cached per glyph. Each line becomes a platform: `{ l, r, y, base, segs: [{ l, r, top }] }`, where `segs` are runs of roughly equal ink height. Platforms are cached per element in a `WeakMap`, keyed on its size and text. An element that only moved has its platforms shifted. Elements within a screen of the viewport are measured right away, and the rest in 6 ms slices from `requestIdleCallback`. A `ResizeObserver` and a `MutationObserver` schedule a re-measure for the next frame, and `document.fonts.ready` clears the cache.

**Walking.** Each foot is either planted at a fixed page coordinate on the ink surface or swinging. A swing goes from the lift point to a target one stride ahead, arcing over the highest ink in between. The hip height is a damped spring tracking the surface under him. Knees come from two-bone IK (law of cosines) between the hip and the planted foot.

**Deciding.** He's a state machine (`walk`, `idle`, `sit`, `climb`, `air`, `hook`, `cartwheel`, `held`, `tumble`, …). When a state ends, the next one is a weighted random pick. `energy` and `adventure` scale those weights, and fatigue and boredom (time on the same line) shift them as he goes. Each behavior is gated by `behaviors`. Calls like `walkTo()` queue a task that takes over until it resolves.

**Getting somewhere.** `walkTo()` (and clicking a line in the demo) sets a goal: a line and a spot on it with room to stand. He plans one move at a time. The options are: a hop up (up to 140 px) or down (up to 240 px), a climb over the end of a line 22 to 66 px above, or the hook for a line 150 to 420 px above. Each one is scored by how much closer it leaves him: vertical distance, plus half the horizontal, plus the walk to the launch spot, plus an extra cost for slow moves like the hook. He picks at random among the moves near the best score, does it, and plans again from wherever he lands. If no move gets him closer, or it takes more than 14 moves or 40 s, the promise resolves `false`.

**Physics.** Jumps are ballistic, with the flight time solved so the arc lands on the target platform. A throw takes its velocity from the last 80 ms of pointer movement. On landing, horizontal speed picks the outcome: under 70 px/s he lands, above that he slides, and above 560 px/s he ragdolls.

**Drawing.** One canvas, absolutely positioned in the document so it scrolls with the page, scaled by `devicePixelRatio`, with `pointer-events: none`. Grabbing is a hit test against his body from document-level pointer listeners. The loop runs on `requestAnimationFrame` with `dt` capped at 50 ms, and stops when he's still under reduced motion.

## Building

`./build.sh` makes `little-guy.min.js` (needs Node). `test/check.js` has the tests.

## License

MIT
