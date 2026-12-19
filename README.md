# little guy

A small stick figure who walks on the text of your web page.

![little guy walking over a line of bold text](demo/walk.gif)

He stands on the actual tops of the letters, not on the boxes around them. Each foot stays planted on a letter until he lifts it, and he lifts it higher to step over capitals and tall letters. He turns round at the end of a line, sits on the edge, climbs up and down between lines, jumps, and drops through. He looks at your cursor when it comes near. You can pick him up by the head and throw him.

You can give him a picture for a head, turn his habits on and off, and tell him where to go and what to say.

See him on the [demo page](https://mapuchuu.github.io/little-guy/demo/), or open `demo/index.html` in a browser.

## Use

Copy `little-guy.min.js` into your site and add one line:

```html
<script src="little-guy.min.js" defer></script>
```

He drops in from the top of the screen and lands on the first line of text he finds.

## Options

Set them on the script tag:

```html
<script src="little-guy.min.js" data-selector="article p, article h2" data-size="1.5" defer></script>
```

Or start him yourself:

```html
<script src="little-guy.min.js" data-manual defer></script>
<script>
  addEventListener("DOMContentLoaded", () => {
    littleGuy.init({ selector: "article p, article h2", color: "#c33" });
  });
</script>
```

| Option | Data attribute | Default | |
| --- | --- | --- | --- |
| `selector` | `data-selector` | headings, `p`, `li`, `blockquote`, `dt`, `dd`, `figcaption` | Which elements he can walk on. |
| `color` | `data-color` | the text color | Any CSS color. |
| `size` | `data-size` | `1` | `1` is about 38px tall. From `0.5` to `3`. |
| `reducedMotion` | `data-reduced-motion` | `"respect"` | If the visitor has asked for less motion, he sits still on the end of a line. Set to `"ignore"` to let him walk anyway. |
| `draggable` | `data-draggable` | `true` | Set to `false` if he shouldn't be picked up. |
| `zIndex` | `data-z-index` | `9999` | |
| `head` | `data-head` | none | A picture for his head: an image URL, an `<img>` or a `<canvas>`. The middle square of it is cut into a circle. |
| `headSize` | `data-head-size` | `1`, or `1.6` with a picture | How big his head is. A bigger head needs more room between lines. |
| `energy` | `data-energy` | `0.5` | From `0` to `1`. Low and he mostly stands and sits. High and he mostly walks. |
| `adventure` | `data-adventure` | `0.5` | From `0` to `1`. How often he climbs, jumps and hops off the end of a line. |
| `behaviors` | `data-disable` | all on | See below. |

### Behaviors

Each of his habits can be turned off:

```js
littleGuy.init({ behaviors: { climb: false, hopOff: false } });
```

```html
<script src="little-guy.min.js" data-disable="climb, hop-off" defer></script>
```

| Behavior | What it is |
| --- | --- |
| `climb` | Climbs up to the line above and down to the line below. |
| `jump` | Jumps up to a line above. (From the bottom of the page he always jumps back up, or he'd be stuck there.) |
| `sit` | Sits on the end of a line. |
| `hopOff` | Hops off the end of a line. |
| `cursor` | Turns and looks at the cursor. |
| `dropIn` | Drops in from the top of the screen at the start. Off, he's standing on the first line already. |

## Telling him what to do

`littleGuy.init()` returns him:

```js
const guy = littleGuy.init();

await guy.walkTo("#signup");  // an element, a selector, or { x, y } on the page
guy.wave();
guy.say("Over here!");
```

| Method | |
| --- | --- |
| `walkTo(target, { stay })` | Walks along his line to the target, or jumps to it if it's on another line. `stay` is how many seconds he waits there before going back to his own business. |
| `sit(seconds)` | Walks to the nearer end of his line and sits on it. |
| `jump()` | Jumps up to a line above if there's one near, or hops on the spot. |
| `wave(seconds)` | Waves. |
| `say(text, seconds)` | Shows a speech bubble over his head. Without `seconds`, it stays up longer for longer text. |

Each one returns a promise. It gives `true` when he's done it, and `false` if he couldn't (no room for him on that line, say) or something stopped him: being picked up, or another one of these. `say` works alongside the others. With reduced motion, everything but `say` gives `false` straight away.

He does one thing at a time. While he's doing it he doesn't wander off or turn to look at the cursor. Afterwards he carries on as before.

### Events

```js
guy.on("land", (e) => console.log("landed on", e.element));
```

| Event | Detail |
| --- | --- |
| `mode` | `{ mode, was }`. Any change in what he's doing: `walk`, `idle`, `sit`, `crouch`, `air`, `land`, `climb`, `held`. |
| `land` | `{ element }`, the element he landed on, or `null` for the bottom of the page. |
| `jump` | |
| `climb` | `{ direction, element }`, `"up"` or `"down"`. |
| `edge` | `{ element }`. He's reached the end of a line. |
| `sit` | `{ element }` |
| `arrive` | He's got to where `walkTo` sent him. |
| `wave`, `say` | `say` gives `{ text }`. |
| `grab`, `throw` | `throw` gives `{ vx, vy }`. |

`on()` returns a function that removes the listener. `off(name, fn)` does the same.

### The rest

- `set(options)`: change `behaviors`, `energy`, `adventure`, `color`, `head` or `headSize` while he runs.
- `state()`: what he's doing (`mode`), where he is (`x`, and `y` at his feet), the `element` he's standing on, which way he's `facing`, how `tired` he is, and whether he's `busy` with something you asked.
- `pause()` and `resume()`.
- `refresh()`: measure the text again. He does this on his own when the page resizes or fonts load. Call it if you change the page in some other way.
- `destroy()`: take him off the page.

Calling `init()` again replaces him. `littleGuy.destroy()` removes him.

## Where he can walk

He only stands where his head fits. If the line above is too close, he drops through to the next line down. Most body text is set too tight for him, so he tends to walk on headings, list items and the last line of each paragraph. At size 1 he needs a gap of about 40px between one line and the next. A smaller `size` lets him use more of the page.

At the bottom of the page he looks around for a while and then jumps back up.

## How it works

The browser gives you a box for each character, and the top of that box sits above the letter. So he draws each character once off screen and scans it column by column to find where the ink starts. That gives the real outline of the text: an "h" is tall over its stem and short over its shoulder. The result is cached per font and character.

Walking, each foot picks a spot on a letter, at the line's usual letter height when it can, and stays exactly there while the body passes over it. Then it lifts, swings in an arc that clears the letters under it, and lands a stride ahead. The hips ride as high as the planted feet allow, on a spring, so the body dips and rises a little with each step. The legs are worked out from the hip and foot positions (two-bone IK).

Left to himself, he picks what to do next each time he finishes something: stand, look around, walk on, turn round, climb, or jump. At the end of a line he sits, turns back, climbs down or hops off. Each is a weighted random choice. `energy` and `adventure` set the weights, and two things he keeps track of move them as he goes. He gets tired as he walks, so after a while he sits down more, and resting takes the tiredness away. The longer he's on one line, the more likely he is to leave it.

Everything is drawn on one canvas that scrolls with the page. Nothing on the page changes and nothing blocks clicks, except on him.

## Build

`little-guy.js` is the source. To rebuild the minified file (needs Node):

```sh
./build.sh
```

`test/check.js` steps him by hand for a long time and checks for things like NaN, a planted foot sliding, or a joint jumping between frames. How to run it is at the top of the file.

## License

MIT
