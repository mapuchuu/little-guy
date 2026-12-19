# little guy

A small stick figure who lives on the text of your web page.

![little guy walking over bold text, doing a cartwheel, climbing a grappling hook rope, then getting picked up and thrown](demo/walk.gif)

He walks on the actual tops of the letters, not the boxes around them, so he steps up over capitals and down again. He climbs between lines, throws a grappling hook, does cartwheels, and flops over if you throw him too hard. You can give him your own face.

**[Try the demo](https://mapuchuu.github.io/little-guy/demo/)**

I made him for my own site, [mapuchu.com](https://mapuchu.com), and then pulled him out into this so anyone can put him on theirs.

## Add him to your site

One line, anywhere in the page:

```html
<script src="https://cdn.jsdelivr.net/gh/mapuchuu/little-guy@1/little-guy.min.js" defer></script>
```

Or download `little-guy.min.js` and host it yourself. It's one file with no dependencies, 58 KB (23 KB gzipped).

He drops in from the top of the screen and lands on the first line of text he finds. That's all you need. Everything below is optional.

To try him on any site without changing it, use the bookmarklet on the [demo page](https://mapuchuu.github.io/little-guy/demo/).

## What he does

On his own:

- Walks along a line and turns round at the end
- Sits on the last letter of a line, legs hanging over
- Climbs up to the line above or down to the one below
- Jumps up between lines and hops off the ends
- Throws a grappling hook up to a line too high to jump to, and climbs the rope
- Cartwheels, sprints, skids to a stop at the edge and teeters there
- Trips over his own feet now and then
- Stretches, scratches, dances, taps his foot, sneezes and yawns while he waits
- Gets tired after a lot of walking, and bored of a line he's been on too long
- Jumps back up if he ends up at the bottom of the page

With you:

- Turns to look at your cursor when it comes near
- Jumps up and grabs the cursor if you hold it just over his head, swings, and flips off
- Can be picked up by the head. He kicks for a bit, then gives up and hangs there
- Can be thrown. A hard throw makes him slide along the line, see stars, or flop over like a ragdoll
- Hops back if you click right next to him
- Braces himself if you scroll the page hard

## Options

Put them on the script tag:

```html
<script src="little-guy.min.js" data-size="1.5" data-head="me.png" data-disable="hook, cartwheel" defer></script>
```

Or start him yourself:

```html
<script src="little-guy.min.js" data-manual defer></script>
<script>
  addEventListener("DOMContentLoaded", () => {
    littleGuy.init({ size: 1.5, head: "me.png", behaviors: { hook: false } });
  });
</script>
```

| Option | Data attribute | Default | |
| --- | --- | --- | --- |
| `selector` | `data-selector` | headings, `p`, `li`, `blockquote`, `dt`, `dd`, `figcaption` | Which elements he walks on. |
| `color` | `data-color` | the text color | Any CSS color. |
| `size` | `data-size` | `1` | `1` is about 38px tall. `0.5` to `3`. |
| `head` | `data-head` | none | A picture for his head. See below. |
| `headSize` | `data-head-size` | `1`, or `1.6` with a picture | |
| `headShape` | `data-head-shape` | `"auto"` | `"circle"` or `"cutout"`. See below. |
| `energy` | `data-energy` | `0.5` | `0` to `1`. Low and he mostly stands and sits. High and he mostly walks. |
| `adventure` | `data-adventure` | `0.5` | `0` to `1`. How often he climbs, jumps, cartwheels and the rest. |
| `everyLine` | `data-every-line` | `true` | He walks on every line, his head poking up past the one above. Set to `false` and he only stands where his head fits, dropping through lines set close together. |
| `behaviors` | `data-disable` | all on | Turn single habits off. See below. |
| `draggable` | `data-draggable` | `true` | `false` and he can't be picked up. |
| `reducedMotion` | `data-reduced-motion` | `"respect"` | If the visitor has asked for less motion, he sits still on the end of a line. `"ignore"` lets him move anyway. |
| `zIndex` | `data-z-index` | `9999` | |

### Your face as his head

```js
littleGuy.init({ head: "me.png" });
```

Any image URL, `<img>` or `<canvas>` works. There are two ways it gets drawn:

- A photo of your head cut out on a see-through background (a PNG or WebP) is drawn whole, keeping its shape. That's what the demo uses.
- Any other picture has its middle square cut into a circle.

He picks one by checking whether the picture's corners are see-through. Set `headShape` to force one. The head is small, so a tight crop of a face works best.

### Turning things off

```js
littleGuy.init({ behaviors: { hook: false, cartwheel: false } });
```

```html
<script src="little-guy.min.js" data-disable="hook, cartwheel" defer></script>
```

| Name | What it is |
| --- | --- |
| `climb` | Climbing up and down between lines |
| `jump` | Jumping up to a line above |
| `hook` | The grappling hook |
| `cartwheel` | Cartwheels |
| `sprint` | Sprinting, skidding and teetering at the edge |
| `trip` | Tripping |
| `sit` | Sitting on the end of a line |
| `hopOff` | Hopping off the end of a line |
| `fidget` | Stretching, dancing, sneezing and the rest |
| `cursor` | Looking at the cursor |
| `swing` | Grabbing the cursor and swinging |
| `ragdoll` | Flopping after a hard throw |
| `slide` | Sliding along the line after a throw |
| `dizzy` | Seeing stars after a hard landing |
| `panic` | Kicking when picked up |
| `startle` | Hopping back from a click |
| `brace` | Bracing on a hard scroll |
| `dropIn` | Dropping in from the top at the start. Off, he's already standing on the first line. |

## Telling him what to do

`littleGuy.init()` gives you him back:

```js
const guy = littleGuy.init();

await guy.walkTo("#signup");
guy.wave();
guy.say("Over here!");
```

| | |
| --- | --- |
| `walkTo(target)` | Walks to an element, a selector, or an `{ x, y }` point on the page. If it's on another line, he jumps there. |
| `sit(seconds)` | Walks to the nearer end of his line and sits. |
| `jump()` | Jumps up to a line above, or hops on the spot. |
| `cartwheel()` | Does a cartwheel, if there's room on his line. |
| `hook()` | Throws the grappling hook up to a line too high to jump to and climbs it, if there's one in reach. |
| `sprint()` | Sprints and skids to a stop, if his line is long enough. |
| `wave(seconds)` | Waves. |
| `say(text, seconds)` | Shows a speech bubble. |

Each returns a promise that gives `true` when he's done it, or `false` if he couldn't. That happens when there's no room for him there, or when something stopped him, like being picked up or another request. He does one thing at a time, then goes back to what he was doing. `say` can happen alongside the others.

Also:

- `set(options)` changes options while he runs, e.g. `guy.set({ head: "me.png", energy: 0.9 })`. Everything but `size` can change.
- `state()` tells you what he's doing, where he is, which element he's standing on, and how tired he is.
- `pause()`, `resume()` and `destroy()`.
- `refresh()` measures the text again from scratch. He notices when the page resizes, its text changes or fonts load, so you shouldn't need it.

### Events

```js
guy.on("land", (e) => console.log("landed on", e.element));
```

`land`, `jump`, `climb`, `hook`, `cartwheel`, `sprint`, `skid`, `trip`, `swing`, `ragdoll`, `slide`, `dizzy`, `fidget`, `startle`, `brace`, `edge`, `sit`, `wave`, `say`, `arrive`, `grab`, `throw`. There's also `mode`, which fires on every change of what he's doing.

`on()` returns a function that removes the listener.

## How it works

The browser gives you a box for each letter, and the top of that box sits well above the letter itself. So he draws each character once off screen and scans it column by column to find where the ink starts. That gives the real outline of the text: an "h" is tall over its stem and short over its shoulder.

Each foot picks a spot on a letter and stays exactly there while his body passes over it, then lifts, swings over whatever is in the way and lands a stride ahead. His hips ride on a spring, and his knees are worked out from where his hips and feet are.

When he's left alone, he picks what to do next at random each time he finishes something. `energy` and `adventure` set the odds, and how tired and bored he is shifts them as he goes.

Measuring every letter is the slow part, so he measures the text near the screen first and the rest in small pieces while the browser is idle. After that he only measures what changed. On a long article he's ready in about 15 ms on a laptop.

He's drawn on a single canvas that scrolls with the page. Nothing on your page is changed, and he doesn't block clicks except on himself.

## Building and testing

`little-guy.js` is the source. `./build.sh` makes `little-guy.min.js` (needs Node).

`test/check.js` runs him for a long time with the frames stepped by hand, checking for things like a planted foot sliding or a joint jumping between frames. How to run it is at the top of the file.

## License

MIT
