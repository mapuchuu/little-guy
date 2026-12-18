# little guy

A small stick figure who walks on the text of your web page.

![little guy walking over a line of bold text](demo/walk.gif)

He stands on the actual tops of the letters, not on the boxes around them. Each foot stays planted on a letter until he lifts it, and he lifts it higher to step over capitals and tall letters. He turns round at the end of a line, sits on the edge, climbs up and down between lines, jumps, and drops through. He looks at your cursor when it comes near. You can pick him up by the head and throw him.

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

`littleGuy.init()` returns an object with:

- `pause()` and `resume()`
- `refresh()`: measure the text again. He does this on his own when the page resizes or fonts load. Call it if you change the page in some other way.
- `destroy()`: take him off the page.

Calling `init()` again replaces him. `littleGuy.destroy()` removes him.

## Where he can walk

He only stands where his head fits. If the line above is too close, he drops through to the next line down. Most body text is set too tight for him, so he tends to walk on headings, list items and the last line of each paragraph. At size 1 he needs a gap of about 40px between one line and the next. A smaller `size` lets him use more of the page.

At the bottom of the page he looks around for a while and then jumps back up.

## How it works

The browser gives you a box for each character, and the top of that box sits above the letter. So he draws each character once off screen and scans it column by column to find where the ink starts. That gives the real outline of the text: an "h" is tall over its stem and short over its shoulder. The result is cached per font and character.

Walking, each foot picks a spot on a letter, at the line's usual letter height when it can, and stays exactly there while the body passes over it. Then it lifts, swings in an arc that clears the letters under it, and lands a stride ahead. The hips ride as high as the planted feet allow, on a spring, so the body dips and rises a little with each step. The legs are worked out from the hip and foot positions (two-bone IK).

Everything is drawn on one canvas that scrolls with the page. Nothing on the page changes and nothing blocks clicks, except on him.

## Build

`little-guy.js` is the source. To rebuild the minified file (needs Node):

```sh
./build.sh
```

`test/check.js` steps him by hand for a long time and checks for things like NaN, a planted foot sliding, or a joint jumping between frames. How to run it is at the top of the file.

## License

MIT
