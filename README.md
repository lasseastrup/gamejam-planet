# Pocket Industries

You are the newest and smallest employee of Pocket Industries. There is a quiet little planet, an X, and a drill. It is a
perfectly ordinary job.

[Play it here](https://lasseastrup.github.io/gamejam-planet/). It takes about half an hour, start to finish, and it is much
better with the sound on.

**If you have not played it yet, stop reading at the first screwdriver.** Nothing above it gives anything away.

![Somebody very small, looking at you](docs/hello.jpg)

## How to play

You can do one thing: pick something up and put it down somewhere else. It turns out to be enough.

|                   | Mouse               | Touch                          | Keyboard       | Gamepad     |
| ----------------- | ------------------- | ------------------------------ | -------------- | ----------- |
| Pick up, put down | Press, hold, let go | Tap it, tap where it should go |                | A           |
| Carry             | Press and drag      | Hold, then drag                |                | A, held     |
| Look round        | Drag empty space    | Swipe, anywhere                | WASD or arrows | Right stick |
| Nearer, further   | Scroll              | Pinch                          | E, Q           | Triggers    |
| Next line         |                     |                                | Space          | X           |
| Hurry up          |                     |                                | Hold Space     | Hold X      |
| Map               | The button          | The button                     | M              | B           |
| Field guide       | The button          | The button                     | G              | Y           |
| Take a picture    | The button          | The button                     | P              | Back        |
| Settings          | The button          | The button                     | Esc            | Start       |
| A hint            |                     |                                | H              |             |
| Fill the screen   |                     |                                | F              |             |

On a touch screen, swiping only ever looks round, whatever is under your finger, and whatever is on the beam comes along. A ring
of stitches shows what you are about to pick up.

Anything you let go of in space goes round and round. To get it back, tap or click on it, or anywhere it is about to come past:
the beam waits for it.

It saves by itself, in your browser. Settings are on the label, along with subtitles, bigger words and a calm mode with less
shaking, fewer flashes and no flying about.

Picture quality runs from A to AAAAA. It picks one that suits your computer, and trades sharpness for speed if it guessed
wrong. AAAAA wants a serious graphics card. On a phone, every one of them brings only what a phone can carry. It needs WebGL 2.

🪛

## What is in here

A story in ten chapters, told by a handful of planets, one star and a telephone, with 326 recorded lines. A song that everybody
knows a bit of. A sampled orchestra that plays whatever you put on the ground, whenever the morning reaches it. 88 things to find
or make, and six ways to change each of them. Free play afterwards, with visitors, and an album for showing somebody else the best
bits while your own evening waits. And a good deal that you will not see unless you go and look.

- [docs/DESIGN.md](docs/DESIGN.md): what it is about, and why it is the way it is. **It gives everything away.**
- [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md): where everything is in the code, and how to change it.
- [docs/CLASSIC.md](docs/CLASSIC.md): the manual for version one, the original factory game. It is still in the build, unchanged,
  at `classic.html`.

## Development

Use Node.js 24 and a browser with WebGL 2.

```sh
npm ci
npm run dev
npm test
npm run build
```

Open the URL Vite prints. The build in `dist/` uses relative paths and can be served from a subdirectory. Everything it needs is
in the build: no accounts, no servers, no network once it has loaded.

For the browser tests, install Chromium once with `npx playwright install chromium`, then run `npm run test:browser`. To use a
browser you already have, set `CHROMIUM` to its path. One of the tests plays the whole game from the first line to the credits,
so it takes a while. `node tests/browser.mjs opening door` runs only those parts; the others are `panels`, `album`, `sound`,
`hole`, `dark` and `story`.

Every push to `main` runs the tests and publishes `dist/` to GitHub Pages
([workflow](https://github.com/lasseastrup/gamejam-planet/actions/workflows/pages.yml)). Keep **Settings → Pages → Source** set to
**GitHub Actions**.

## Credits

The planets are grown and drawn with [Lasse Astrup's Tinyplanet](https://github.com/lasseastrup/Tinyplanet/tree/9da3516384503f3bbdc1fa6717b07caea76dfe97),
in `src/tinyplanet/`, which has since been given faces, tides, rain and a sun that goes round. Tinyplanet credits the GLSL simplex
noise to [webgl-noise](https://github.com/ashima/webgl-noise) and the CPU simplex noise to Stefan Gustavson's public-domain
reference.

The band is the [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios, whose upright piano and
organ were recorded by Simon Dalzell of Ivy Audio. The voices were made with ElevenLabs, and the singing was tuned from them, one
note at a time. Lilita One, Fredoka, Nunito and Gaegu are bundled through Fontsource. Icons are from Lucide. It is drawn with
three.js.

Third-party license notices are in [THIRD_PARTY_NOTICES.txt](public/THIRD_PARTY_NOTICES.txt).
