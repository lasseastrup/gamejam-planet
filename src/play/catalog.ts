/**
 * Everything you can find, and everything you can make out of it.
 * Plain data, so it can be tested without a screen.
 */
import type { PropKind } from '../tinyplanet/planet/props.ts'
import type { PlanetId } from '../world/cast.ts'

export type Drum =
  | 'kick'
  | 'snare'
  | 'hat'
  | 'wood'
  | 'tom'
  | 'shaker'
  | 'triangle'
  | 'bell'
  | 'clap'
  | 'cowbell'
  | 'baa'
  | 'moo'
  | 'thunder'
  | 'sparkle'
  | 'crash'
  | 'bongo'
export type Voice =
  | 'marimba' | 'xylo' | 'glock' | 'harp' | 'pizz' | 'bass' | 'flute' | 'clarinet' | 'oboe' | 'bassoon' | 'horn' | 'trumpet' | 'mute' | 'trombone'
  | 'tuba' | 'piano' | 'organ' | 'violin' | 'cello' | 'bell' | 'baa' | 'moo' | 'ribbit' | 'hum' | 'synth' // prettier-ignore

export interface Item {
  id: string
  name: string
  joke: string
  /** Height-ish, in planet radii. */
  size: number
  voice: Voice
  drum: Drum
  /** Floats this far off the ground, in planet radii. */
  floats: number
  /** Where it grows, if it can simply be found. */
  from: PlanetId | null
  /** Moves about by itself. */
  animal: boolean
}

const table = `
tree       | Tree              | Been here ages. Loves it.                      | .125 | marimba  | wood     | bram
pine       | Pine              | Pining.                                        | .125 | xylo     | wood     | bram
rock       | Rock              | Hard to put into words.                        | .075 | bass     | kick     | bram
flower     | Flower            | Opens at nine.                                 | .075 | glock    | triangle | bram
mushroom   | Mushroom          | A fun guy. Sorry.                              | .075 | pizz     | bongo    | bram
sheep      | Sheep             | Mostly jumper.                                 | .085 | baa      | baa      | bram   | animal
cow        | Cow               | Outstanding in her field.                      | .11  | moo      | cowbell  | bram   | animal
cloud      | Cloud             | Light, with a chance of falling.               | .11  | harp     | shaker   | bram   | floats .16
oak        | Great Oak         | Two trees with a shared vision.                | .21  | marimba  | tom
cottage    | Cottage           | Comes with a neighbour.                        | .115 | piano    | snare
apple      | Apple Tree        | Keeps doctors at a distance.                   | .14  | marimba  | wood
treehouse  | Treehouse         | Planning permission pending.                   | .17  | clarinet | wood
woolly     | Wool Tree         | Nobody asked. Everybody is warm.               | .14  | hum      | shaker
willow     | Weeping Willow    | It's fine. It's just like that.                | .16  | cello    | shaker
cowtree    | Cow, Up a Tree    | Nobody saw her climb.                          | .19  | moo      | cowbell
stones     | Standing Stones   | They've been on their feet all day.            | .13  | bass     | tom
gnome      | Garden Gnome      | Fishing for compliments.                       | .08  | bassoon  | clap
stool      | Toadstool         | The toad is out.                               | .09  | pizz     | bongo
statue     | Statue of a Sheep | For services to grass.                         | .12  | cello    | kick
fountain   | Fountain          | A rock with ambitions.                         | .11  | harp     | sparkle
hive       | Beehive           | Can't talk. Busy.                              | .09  | violin   | shaker
hippie     | Flower Child      | Shears are just, like, a construct.            | .09  | baa      | triangle |        | animal
rainbow    | Rainbow           | No gold. We looked.                            | .17  | harp     | sparkle
buttercup  | Buttercup         | Smells lovely. Kicks.                          | .115 | moo      | cowbell  |        | animal
bouncer    | Bouncy Mushroom   | Please do not eat the trampoline.              | .11  | pizz     | tom
oddsheep   | Suspicious Sheep  | Can see music.                                 | .09  | baa      | bongo    |        | animal
frog       | Frog              | It got damp. He arrived.                       | .07  | ribbit   | bongo    |        | animal
lamb       | Lamb              | No questions, please.                          | .055 | baa      | triangle |        | animal
cloudsheep | Cloud Sheep       | Grazes on the sky.                             | .1   | hum      | baa      |        | animal | floats .18
committee  | The Committee     | Agenda item one: grass.                        | .13  | moo      | clap     |        | animal
thunder    | Thundercloud      | In a mood.                                     | .13  | synth    | thunder  |        | floats .18
milkshake  | Milkshake         | Left out in the weather.                       | .1   | flute    | bell
village    | Village           | Everybody knows everybody. It's a nightmare.   | .17  | bell     | snare
tower      | Tower             | Let down your hair, etc.                       | .19  | horn     | tom
tearoom    | Tea Room          | The scones are structural.                     | .115 | piano    | bell
damphouse  | Mushroom House    | Damp, but charming.                            | .115 | clarinet | bongo
knitwear   | Knitwear Shop     | One size: sheep.                               | .125 | hum      | clap
dairy      | Dairy             | Opens very early.                              | .12  | oboe     | cowbell
windmill   | Windmill          | Big fan.                                       | .17  | flute    | shaker
town       | Town Hall         | Open Tuesdays, 2:00 to 2:05.                   | .24  | bell     | crash
campfire   | Campfire          | Only knows one song.                           | .075 | harp     | wood
crystal    | Crystal           | Hums in D. Everything hums in D.               | .13  | glock    | sparkle
bakery     | Bakery            | Smells like Sunday.                            | .125 | piano    | clap
balloon    | Hot-Air Balloon   | Full of itself.                                | .2   | flute    | shaker   |        | floats .24
soup       | Soup of the Day   | Which day is not specified.                    | .08  | bassoon  | bongo
rocket     | Rocket            | The village voted. It was close.               | .2   | synth    | crash
observatory| Observatory       | They've seen you. They waved.                  | .15  | glock    | sparkle
palm       | Palm              | On holiday since 1.                            | .15  | marimba  | wood     | lagoon
shell      | Shell             | You can hear yourself in it.                   | .07  | harp     | triangle | lagoon
fish       | Lamp Fish         | Bright, for a fish.                            | .08  | flute    | bongo    | lagoon | animal | floats .05
lighthouse | Lighthouse        | One very good idea.                            | .22  | horn     | bell
merino     | Mer-ino           | Half sheep, half fish, all attitude.           | .1   | baa      | baa      |        | animal
boat       | Boat              | Unsinkable. We haven't checked.                | .12  | clarinet | wood
castle     | Sandcastle        | Has already asked for a moat.                  | .12  | trumpet  | snare
pearl      | Pearl             | An oyster's pet moon.                          | .075 | glock    | sparkle
hermit     | Hermit Crab       | Works from home.                               | .1   | bassoon  | wood     |        | animal
snail      | Snail             | Will be with you shortly.                      | .08  | tuba     | kick     |        | animal
island     | Desert Island     | Already has a man with a beard.                | .14  | marimba  | shaker
oasis      | Oasis             | Not a mirage. We poked it.                     | .13  | harp     | sparkle
coconut    | Coconut           | Full of milk. Don't ask.                       | .07  | xylo     | wood
hammock    | Hammock           | Occupied.                                      | .15  | hum      | shaker
cactus     | Cactus            | Needs a hug. Can't have one.                   | .12  | xylo     | clap     | honey
camel      | Camel             | Two humps. One opinion.                        | .13  | bassoon  | tom      | honey  | animal
pricklamb  | Pricklamb         | Hug with care.                                 | .09  | baa      | clap     |        | animal
bloom      | Desert Bloom      | Once every hundred years. You're welcome.      | .13  | trumpet  | triangle
saloon     | Saloon            | It goes quiet when you walk in.                | .13  | piano    | snare
caravan    | Caravan           | Two humps, four humps, six humps, more.        | .15  | tuba     | tom      |        | animal
pyramid    | Pyramid           | A very confident heap.                         | .16  | trombone | kick
sphinx     | Sphinx            | Asks riddles. The answer is always sheep.      | .15  | oboe     | baa
royalhive  | Royal Hive        | By appointment.                                | .13  | violin   | shaker
snow       | Snowball          | Looking for a hill.                            | .07  | glock    | hat      | frost
penguin    | Penguin           | Overdressed.                                   | .085 | clarinet | clap     | frost  | animal
snowman    | Snowman           | Doing his best.                                | .13  | flute    | hat
igloo      | Igloo             | Nowhere to plug anything in.                   | .11  | bell     | kick
alaska     | Baa-ked Alaska    | Serves eight.                                  | .1   | baa      | hat      |        | animal
icecream   | Ice Cream         | Straight from the source.                      | .12  | glock    | bell
huddle     | Huddle            | Swapping gossip. And heat.                     | .12  | hum      | clap     |        | animal
proposal   | Proposal          | He has chosen a really good pebble.            | .1   | violin   | sparkle  |        | animal
airmail    | Flying Penguin    | He always said.                                | .1   | flute    | clap     |        | animal | floats .2
swan       | Swan              | Furious, elegantly.                            | .1   | oboe     | triangle | rose   | animal
butterfly  | Butterfly         | Ex-caterpillar. Never mentions it.             | .07  | violin   | shaker   | rose   | animal | floats .1
gramophone | Gramophone        | Remembers every word.                          | .1   | mute     | snare    | rose
hearts     | Sweethearts       | They're making that shape again.               | .12  | violin   | sparkle  |        | animal
flutter    | Flying Sheep      | Believed in itself.                            | .1   | baa      | baa      |        | animal | floats .17
theatre    | Theatre           | Every seat has a restricted view.              | .17  | trumpet  | crash
opera      | Opera Cow         | It isn't over until she moos.                  | .13  | moo      | crash    |        | animal
disco      | Disco Sheep       | Night fever. Day grass.                        | .09  | baa      | hat      |        | animal
`

export const items: Record<string, Item> = {}
for (const line of table.trim().split('\n')) {
  const [id, name, joke, size, voice, drum, from, ...flags] = line.split('|').map((s) => s.trim())
  const float = flags.find((f) => f.startsWith('floats'))
  items[id] = {
    id,
    name,
    joke,
    size: Number(size),
    voice: voice as Voice,
    drum: drum as Drum,
    from: (from || null) as PlanetId | null,
    animal: flags.includes('animal'),
    floats: float ? Number(float.split(' ')[1]) : 0,
  }
}

const mixes = `
oak=tree+tree cottage=tree+rock apple=tree+flower treehouse=tree+mushroom woolly=tree+sheep willow=tree+cloud cowtree=tree+cow
stones=rock+rock gnome=rock+flower stool=rock+mushroom statue=rock+sheep fountain=rock+cloud
hive=flower+flower hippie=flower+sheep rainbow=flower+cloud buttercup=flower+cow
bouncer=mushroom+mushroom oddsheep=mushroom+sheep frog=mushroom+cloud
lamb=sheep+sheep cloudsheep=sheep+cloud committee=sheep+cow thunder=cloud+cloud milkshake=cow+cloud
village=cottage+cottage tower=cottage+rock tearoom=cottage+flower damphouse=cottage+mushroom knitwear=cottage+sheep dairy=cottage+cow windmill=cottage+cloud
town=village+village campfire=tree+thunder crystal=stones+thunder bakery=cottage+campfire balloon=campfire+cloud soup=campfire+mushroom rocket=town+campfire observatory=tower+cloud
lighthouse=fish+rock merino=fish+sheep boat=tree+shell castle=shell+rock pearl=shell+shell hermit=shell+cottage snail=shell+mushroom
island=palm+rock oasis=palm+cloud coconut=palm+cow hammock=palm+palm
pricklamb=cactus+sheep bloom=cactus+flower saloon=cactus+cottage caravan=camel+camel pyramid=stones+rock sphinx=pyramid+sheep royalhive=hive+flower
snowman=snow+snow igloo=snow+cottage alaska=snow+sheep icecream=snow+cow huddle=penguin+penguin proposal=penguin+rock airmail=penguin+cloud
hearts=swan+swan flutter=butterfly+sheep theatre=gramophone+cottage opera=gramophone+cow disco=gramophone+sheep
`

const key = (a: string, b: string) => (a < b ? a + '+' + b : b + '+' + a)
/** Things that count as something simpler when nothing better fits. */
const alias: Record<string, string> = {
  pine: 'tree',
  palm: 'tree',
  cactus: 'tree',
  lamb: 'sheep',
  snow: 'cloud',
  oak: 'tree',
  apple: 'tree',
}
const book = new Map<string, string>()
/** What each made thing is made of. */
export const recipe: Record<string, [string, string]> = {}
for (const m of mixes.trim().split(/\s+/)) {
  const [result, pair] = m.split('=')
  const [a, b] = pair.split('+')
  book.set(key(a, b), result)
  recipe[result] = [a, b]
}

/** What two things make, or null when they would rather not. */
export function combine(a: string, b: string): string | null {
  const direct = book.get(key(a, b))
  if (direct) return direct
  const a2 = alias[a] ?? a,
    b2 = alias[b] ?? b
  const loose = book.get(key(a2, b)) ?? book.get(key(a, b2)) ?? book.get(key(a2, b2)) ?? null
  // Two big trees do not make a small one.
  return loose === a || loose === b ? null : loose
}
/** Anything with a door, or a chimney, or both. */
const built = new Set(
  'cottage treehouse village tower tearoom damphouse knitwear dairy windmill town bakery observatory campfire soup balloon rocket'.split(
    ' ',
  ),
)
export const indoors = (id: string) => built.has(id)
/** Whose page it belongs on: wherever the furthest-travelled part of it came from. */
export function belongs(id: string): PlanetId {
  const it = items[id]
  if (id === 'pyramid' || id === 'sphinx' || id === 'royalhive') return 'honey'
  if (it?.from) return it.from
  const r = recipe[id]
  if (!r) return 'bram'
  const [a, b] = r.map(belongs)
  return a === 'bram' ? b : a
}
/** What a piece of scenery turns out to be. */
export const becomes: Record<PropKind, string> = {
  conifer: 'pine',
  broadleaf: 'tree',
  jungle: 'tree',
  palm: 'palm',
  cactus: 'cactus',
  bush: 'bush',
  rock: 'rock',
  house: 'cottage',
  tower: 'tower',
}
type Spots = [lon: number, lat: number][]
/** What lies about on each world before anybody arrives, and where. When it has all been used, more turns up. */
export const loose: Partial<Record<PlanetId, Record<string, Spots>>> = {
  bram: {
    sheep: [[1.25, 0.2], [2.3, -0.15], [-1.7, 0.25], [-2.35, -0.2]],
    cow: [[1.55, -0.2], [-1.3, -0.25], [2.6, 0.5]],
    rock: [[0.42, 0.66], [-0.66, -0.56], [1.95, 0.2], [-2.2, -0.45]],
  },
  lagoon: {
    shell: [[0.95, -0.35], [-1.1, 0.35], [1.8, 0.1], [-2, -0.3]],
    fish: [[1.3, 0.2], [-1.5, -0.1]],
    rock: [[0.85, 0.42], [-0.9, -0.3]],
  },
  honey: {
    camel: [[1.2, 0.1], [-1.4, 0.3]],
    royalhive: [[0.98, -0.32]],
  },
  frost: {
    snow: [[1.02, 0.34], [-1.12, -0.3], [2.1, 0.1]],
  },
  rose: {
    swan: [[1.2, 0.05], [-1.4, 0.2]],
    butterfly: [[0.8, 0.5], [-0.9, 0.45], [2.2, 0.2]],
    gramophone: [[-1.05, -0.3]],
  },
} // prettier-ignore
/** And what is hiding in the bushes. */
export const hiding: Partial<Record<PlanetId, string[]>> = {
  bram: ['flower', 'mushroom', 'flower', 'sheep', 'mushroom'],
  lagoon: ['shell', 'mushroom', 'flower', 'shell', 'flower'],
  honey: ['flower', 'mushroom', 'flower', 'sheep', 'mushroom'],
  frost: ['snow', 'mushroom', 'snow', 'sheep', 'snow'],
  rose: ['flower', 'butterfly', 'flower', 'mushroom', 'butterfly'],
}

export const natural = Object.values(items)
  .filter((i) => i.from)
  .map((i) => i.id)
export const made = Object.keys(recipe)

/** One thing that changes any other thing. They stack. */
export type Mod = 'hat' | 'bubble' | 'big' | 'ice' | 'rose' | 'electric'
export interface Product {
  id: Mod
  name: string
  joke: string
  size: number
  from: string
  /** Goes in front of the name of whatever wears it. */
  prefix: string
}
export const products: Record<Mod, Product> = {
  hat: {
    id: 'hat',
    name: 'Woolly Hat',
    joke: 'Improves anybody.',
    size: 0.07,
    from: 'Knitwear Shop',
    prefix: 'Cosy',
  },
  bubble: {
    id: 'bubble',
    name: 'Bubble',
    joke: 'Handle with care. Or don’t.',
    size: 0.1,
    from: 'Lagoon',
    prefix: 'Floating',
  },
  big: {
    id: 'big',
    name: 'Royal Jelly',
    joke: 'Makes everything more so.',
    size: 0.07,
    from: 'Royal Hive',
    prefix: 'Enormous',
  },
  ice: {
    id: 'ice',
    name: 'Ice',
    joke: 'Keeps things fresh. Including grudges.',
    size: 0.08,
    from: 'Frostholm',
    prefix: 'Frozen',
  },
  rose: {
    id: 'rose',
    name: 'Rose',
    joke: 'You know what this means.',
    size: 0.07,
    from: 'Rosewood',
    prefix: 'Lovestruck',
  },
  electric: {
    id: 'electric',
    name: 'Thundercloud',
    joke: 'In a mood.',
    size: 0.13,
    from: 'two clouds',
    prefix: 'Electric',
  },
}
export const mods = Object.keys(products) as Mod[]
/** Order the words sit in: "Enormous Electric Lovestruck Sheep". */
const order: Mod[] = ['big', 'electric', 'ice', 'bubble', 'rose', 'hat']
export const fullName = (id: string, on: Iterable<Mod>) => {
  const have = new Set(on)
  return [
    ...order.filter((m) => have.has(m)).map((m) => products[m].prefix),
    items[id]?.name ?? products[id as Mod]?.name ?? id,
  ].join(' ')
}
