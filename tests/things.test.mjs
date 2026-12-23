import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import {
  becomes,
  belongs,
  combine,
  fullName,
  hiding,
  items,
  loose,
  made,
  mods,
  natural,
  products,
  recipe,
} from '../src/play/catalog.ts'
import { tiers } from '../src/render/tiers.ts'

// The planet generator leaves the endings off, as browsers' tools let it.
registerHooks({
  resolve(name, from, next) {
    return next(name.startsWith('.') && !/\.[a-z]+$/.test(name) ? name + '.ts' : name, from)
  },
})
const { generateWorld } = await import('../src/world/generate.ts')

const models = readFileSync(new URL('../src/play/models.ts', import.meta.url), 'utf8')

test('everything can be made, starting from what grows', () => {
  const have = new Set(natural)
  for (let more = true; more;) {
    more = false
    for (const id of made)
      if (!have.has(id) && recipe[id].every((p) => have.has(p))) {
        have.add(id)
        more = true
      }
  }
  assert.deepEqual(
    Object.keys(items).filter((id) => !have.has(id)),
    [],
  )
  assert.equal(Object.keys(items).length + mods.length > 80, true)
})

test('the order does not matter, and nothing makes itself', () => {
  for (const a of Object.keys(items))
    for (const b of Object.keys(items)) {
      const c = combine(a, b)
      assert.equal(c, combine(b, a), a + ' and ' + b)
      assert.ok(c !== a && c !== b, `${a} and ${b} make ${c}`)
      if (c) assert.ok(items[c], c)
    }
  for (const id of made) assert.equal(combine(...recipe[id]), id)
})

test('everything has a shape, a name, a joke and a home', () => {
  const names = new Set()
  for (const i of [...Object.values(items), ...Object.values(products)]) {
    // Electricity comes in clouds.
    const model = i.id === 'electric' ? 'thunder' : i.id
    assert.match(models, new RegExp(`\\b${model}(\\(|: | = \\()`), 'nothing draws ' + i.id)
    assert.ok(i.name && i.joke, i.id)
    assert.ok(i.joke.length <= 48, `${i.id}: "${i.joke}" is too long for its card`)
    assert.ok(i.size > 0.03 && i.size < 0.3, i.id)
  }
  for (const i of Object.values(items)) {
    assert.ok(!names.has(i.name), i.name + ' is used twice')
    names.add(i.name)
    assert.match(belongs(i.id), /^(bram|lagoon|honey|frost|rose)$/, i.id)
  }
})

test('what somebody is wearing goes in the right order', () => {
  assert.equal(fullName('sheep', ['rose', 'big', 'electric']), 'Enormous Electric Lovestruck Sheep')
  assert.equal(fullName('sheep', []), 'Sheep')
})

/** What somebody is asked to put on something else, or to carry off, and on which world. */
const wanted = {
  bram: ['tree', 'rock', 'sheep', 'flower', 'mushroom', 'cow'],
  lagoon: ['fish', 'rock', 'shell'],
  honey: ['royalhive', 'cactus', 'rock', 'camel'],
  frost: ['snow'],
  rose: ['swan', 'butterfly', 'gramophone'],
}
test('whatever grows can really be picked up somewhere, at the lowest quality as well', () => {
  // The weather sees to these, and the story.
  const all = new Set(['cloud', 'penguin'])
  for (const name of ['A', 'AA'])
    for (const id of Object.keys(wanted)) {
      const { sets } = generateWorld(id, tiers[name].frequency, tiers[name].props).props
      const here = new Set(Object.keys(loose[id]))
      for (const s of sets)
        if (s.count) for (const h of s.kind === 'bush' ? hiding[id] : [becomes[s.kind]]) here.add(h)
      for (const h of here) all.add(h)
      for (const w of wanted[id]) assert.ok(here.has(w), `no ${w} on ${id} at quality ${name}`)
    }
  assert.deepEqual(
    natural.filter((id) => !all.has(id)),
    [],
  )
})
test('nothing hides in a bush, or lies about, that is not in the guide', () => {
  for (const id of Object.keys(wanted)) {
    for (const h of hiding[id]) assert.ok(items[h]?.from, h)
    for (const [k, where] of Object.entries(loose[id])) {
      assert.ok(items[k], k)
      // In plain view, or no more than a turn away.
      for (const [lon, lat] of where) assert.ok(Math.abs(lon) <= Math.PI && Math.abs(lat) < 0.8, k)
    }
  }
  // The first thing anybody is asked to make takes a rock, and there is one on the side they are looking at.
  assert.ok(loose.bram.rock.some(([lon, lat]) => Math.cos(lon) * Math.cos(lat) > 0.6))
})
