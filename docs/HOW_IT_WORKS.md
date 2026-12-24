# How it works

Where everything is, and how to change it. This mentions people by name, so play the game first.

TypeScript, three.js and Vite. No engine, no framework, no server. `src/main.ts` puts the pieces together and `src/game.ts` runs
them once a frame.

## Where things are

| Folder           | What is in it                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `src/core`       | The clock, saving, small maths, the list of everything that can happen, and what keeps the frame rate up                 |
| `src/world`      | Growing a planet, giving it a face, and scattering grass over it. Runs in a worker                                       |
| `src/render`     | Everything you can see: planets, faces, the sun, the saucer, the pocket, and the film stock it is shot on                |
| `src/play`       | Everything you can do: input, the beam, the camera, things and what they turn into, clouds, tides, the pilot             |
| `src/audio`      | The song as plain facts, the band that plays it, and a noise for everything that happens                                 |
| `src/story`      | One file per chapter, and what they are made of                                                                          |
| `src/ui`         | What is written on the screen: words, field guide, settings, postcards                                                   |
| `src/tinyplanet` | The planet generator and renderer the whole thing stands on                                                              |
| `src/classic`    | Version one, untouched. `src/doorway` is how you get there and back                                                      |
| `dev`            | Pages for looking at one thing at a time, served by `npm run dev`: `dev/face.html`, `dev/things.html`, `dev/listen.html` |

The first line of every file says what it is for.

## One frame

`Game.step` moves the world along and `Game.draw` makes a picture of it. They are separate so that a test, or a film camera, can run
the game at any speed.

1. Input: a pointer, a press, a turn and a zoom, whatever they came from (`play/input.ts`).
2. Planets turn. Each `Place` keeps its things on the ground, its orbits in time and its dawn singing (`play/place.ts`).
3. The camera works out where it would like to be (`play/rig.ts`), and the saucer and beam follow the pointer (`play/hand.ts`).
4. The story, the pilot's opinions, the sound and the interface get their turn.
5. `render/stage.ts` draws it: one HDR scene, then ambient occlusion, focus, sun shafts, bloom, lens and grade.

**One clock runs everything.** The song, the sunrise and the story all read the same bar number (`core/clock.ts`). To put something
on the beat, ask it. A day is as long as the tune and keeps in step with it, but it may be any number of half bars ahead: while
somebody talks it stands still, and afterwards it joins in again where it is (`play/day.ts`). The sun never runs to catch up.

Anything that happens in every frame goes by `dt`, so that a fast screen gets the same game as a slow one: `ease` for getting
somewhere, `drip` for so many a second (`core/util.ts`).

## Fingers

A mouse can point at something before anything is done about it. A finger cannot, so it says what it wants by what it does next
(`play/fingers.ts`): if it moves, it is looking round, whatever was underneath. If it stays, it takes hold. If it leaves again, that
was a tap. What it means for the beam is in the middle part of `play/hand.ts`:

- With nothing on the beam, a tap or a hold picks up what is under the finger. Where the saucer happens to be is nobody's business.
- With something on the beam, a tap says where it should go, and the beam takes it there. Holding on carries it, a thumb's width
  above the finger, so that it can be seen.
- Whatever is about to be picked up gets a ring of stitches round it (`ui/hoop.ts`), and whatever hangs there says what to do next.

Which one of a crowd somebody means is worked out in `play/aim.ts`, in pixels, from the middle of whatever can be seen of each of
them. Anything they could combine with comes before anybody who only happens to be standing there (`Place.partnerFor`).
Whatever is on the beam lands right on top of what somebody is pointing at, if the two go together, by mouse as well: people point
at the top of a tree, and not at the bottom (`aimed`). A tap on the saucer, or on what hangs from it, puts that down right there,
unless something it goes with is sticking out behind it (`peek`).

What goes round is somewhere else by the time anybody has pointed at it. So it counts where it was a moment ago and where it is
about to be, less and less the longer ago that is (`Timing` in `play/hand.ts`). Pointing at nothing, somewhere that it is going to
come past, leaves the beam on until it does, and so does staying there (`lurk` and `tend`).

Nothing written on the screen takes touches, except for buttons. The card about something new is the one exception, and only for a
tap, once it has been there long enough to be seen: `Hand.onTop` asks it. Whatever hangs on the beam stays there meanwhile.

## Nobody should have to wait

Whatever takes longer than a picture is made before anybody needs it, while they are still at the front door
(`Company.beforehand`). The planets are made in a worker (`world/worker.ts`). Things that need the page itself are generators that
yield now and then, and `slowly` runs those a few milliseconds at a time (`core/slowly.ts`). Whoever cannot wait gets the rest
`atOnce`. Inside a scene, `bits` does the same between two pictures (`story/runner.ts`).

A graphics card only takes something in when it first has to draw it, and then everything stops for a moment. So the paint is
prepared in the background, seen or not (`Stage.prepare`), and whatever turns up later is drawn once beforehand, very small, in a
corner where nobody looks (`Stage.introduce`).

Being there early costs memory, so anything built from parts shares its corners instead of being a heap of loose triangles
(`render/kit.ts`).

## A lot of anything

One shape in many places is one `InstancedMesh`. When there are thousands of them, each gets one of four versions of itself in
every picture, depending on how many pixels it is across, and those out of sight get none (`Neighbours.look` in
`render/outside.ts`). The further ones go into the haze, which has to be exactly the colour of the sky behind it, by day and by
night: both ask the same few lines (`MORNING_GLSL` in `render/big.ts`).

## Quality

`render/tiers.ts` has the five tiers. `render/guess.ts` picks one by the name of the graphics card, or by timing some sums if it will
not say. `core/governor.ts` then trades resolution for speed while you play, and moves down a tier if that is not enough. If the
card gives up altogether, the game moves down a tier and starts again where it was (`main.ts`).

Phones and tablets get the same five, without the parts that nobody can see on a screen that size (`tierOf` in `render/tiers.ts`).
Memory is what matters there. A phone closes a page that uses too much of it, without telling the page, and then opens it again: if
that starts with the same picture, nobody ever gets back in. So whoever is playing leaves a note, and takes it away again when they
leave (`core/goodbye.ts`). If the note is still there the next time, they were thrown out, and the game starts with a lighter
picture and says so at the door (`render/choose.ts`).

Add `?tier=AAAAA` to the address to insist. Other switches: `?new` starts again, `?silent` leaves the sound out, and `?dev` puts the
game (`g`), the director (`d`) and the company (`c`) on `window`.

## Writing a scene

A scene is a generator function. Yield a number to wait that many seconds, a function to wait until it says true, or another scene to
play it first (`story/runner.ts`). The `Director` has everything else:

```ts
function* cold(d: Director): Beat {
  const p = d.place('frost')
  const hats = () => p.things.filter((t) => t.id === 'hat')
  yield d.scene(p, { dist: 3.2, yaw: 0.1 }, d.lines('f11', 'f12'))
  yield d.ask({
    who: 'F',
    text: 'hat',
    done: () => hats().length > 0,
    hints: ['Sheep and cottage make a knitwear shop. Bram has both.'],
    solve: () => p.spawn('hat', p.dry(0.4, 0.85), { awake: true }),
  })
}
```

- `d.once('name', …)` plays something once per save, so a chapter can be left in the middle and picked up again.
- `d.scene(…)` takes the camera and stops the sun where it is; after dark there is a lamp (`story/lamp.ts`). From nearby the camera
  moves over, and from anywhere else the picture melts into the new one (`Stage.melt`). A scene that needs a time of day of its own
  says so: `{ light: 0.66 }`, or `'day'` for any, as long as it is light. To let it get later while somebody is looking: `d.later`.
- `d.film(…)` hands you the camera. `story/shots.ts` has close-ups, two-shots and low angles that know where the light is, and go round whatever is in the way.
- `d.cue(bar)` waits until the band gets there, and hurries it along if it would take too long.
- `story/beep.ts` decides what the pilot thinks of it all. It listens to everything and rarely needs telling.
- A hint that is only true with a mouse is written once for each: `['Click on Frost.', 'Tap Frost.', 'Point at Frost, and press A.']`
  (`story/advice.ts`). A test reads them all.
- An `ask` needs a `solve`: what a robot would do. The test that plays the whole story uses it, so nothing can be left impossible.

## Adding a line

Lines live in `src/story/script.txt`: an id, who says it, the face they say it with, the words, and optionally how to perform it.
Recordings and the time of every word come from `scripts/voice`:

```sh
pip install numpy scipy soundfile pyworld faster-whisper
export ELEVENLABS_API_KEY=…
python scripts/voice/record.py f24     # only that line; without an id, everything new
python scripts/voice/process.py        # trims, levels, finds the words and the lips, packs public/voice
```

A line without a recording still works. It appears at reading speed, and its mouth moves.

## Adding a thing

One row in the table in `src/play/catalog.ts`: name, joke, size, instrument, drum and where it is found. If it is made of other
things, add the pair to the recipes below the table. Then give it a shape in `src/play/models.ts`, out of balls, lumps and tubes
(`render/kit.ts`). The field guide, the portrait, the sound, the hats and the party all follow by themselves.

What lies about on a world before anybody arrives is in the same file (`loose`), and so is what hides under the trees (`hiding`).
When something has been used up, more of it turns up, so nobody can run out of what the story asks for.

When somebody in the story asks for something that takes something in particular, their `ask` says what, in `needs`. If there is
none of it in plain sight, one comes over, whatever has become of all the others (`fetch` in `play/life.ts`). `homing` is for
anything that should come down again even if it is let go of in space.

What grows on a planet is scenery until somebody picks it up. A rock works on it all the same, and so does jelly, and anything that
goes with rocks works on the ones that have always been there (`Place.suits`). Nothing else does, or nobody could put down a sheep
in a wood.

## Adding a picture to the album

One row in `src/story/moments.ts`: what is written under it, which line to take it after, the first thing that has not happened yet,
and the last thing worth staying for, both by the names given to `d.once`. When the line depends on the music, the scene can call
`g.album.take('…')` itself. Everybody is put where they were at that point, and a card comes up when it is over. A new `d.once` in a
chapter belongs in the list at the bottom of the same file, in the order it happens. A test says so if it is forgotten.

The pictures are taken while people play, so they are of their own evening (`src/play/album.ts`). `public/art/then` has one of each
for anybody whose own is missing.

## Changing the band

`src/audio/theory.ts` is the song: chords, and who sings which note when. `src/audio/score.ts` is what everybody plays under it, with
one style per planet. The instruments were packed from the VSCO 2 Community Edition with `scripts/audio/pack.py`. The singing is
spoken takes tuned to the notes with `scripts/voice/takes.py`, `sing.py` and `choir.py`, so a change to the tune needs those run
again.

## Tests

|                                   |                                                                                                                                                                  |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                        | The song, the catalogue, the script, saving, phones and the frame rate, without a browser. Version one's tests too                                               |
| `node tests/browser.mjs [part …]` | A real browser against `dist/`: `opening`, `door`, `panels`, `album`, `sound`, `hole`, `dark`, `thrown`, `again`, `fingers`, `orbit`, `stuck`, `steady`, `story` |
| `node tests/classic/browser.mjs`  | Version one, by mouse and by touch                                                                                                                               |

`story` plays the whole game from the first line to the credits, with a robot answering every request. `again` closes the page in the
middle and looks whether everything is still possible. `fingers` is a phone, and touches it the way people do. `orbit` catches what
goes round, late, early and not at all. `stuck` throws away everything the story needs, and goes on with whatever is in sight.
`steady` looks about all the time, and minds being swung round.

## Saves

`pocket-industries-2` in `localStorage`. Version one keeps its own save under its old name, and neither touches the other's.

While somebody is being shown a picture from the album, the save is that moment, and the real evening is looked after in `kept`.
`before()` goes there and `home()` comes back, with nothing changed but the volume. The pictures are heavy, so each has a key of its
own, `pocket-industries-2-album-…`, and is written once.

When the browser has no room left, `writeSave()` takes pictures down until there is, the player's own last. When it keeps nothing at
all, the save goes on `window.name`, so that turning the page (the album, the hole, a lost graphics card) still works.
