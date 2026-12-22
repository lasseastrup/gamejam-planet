import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  belongs,
  combine,
  fullName,
  items,
  made,
  mods,
  natural,
  products,
  recipe,
} from '../src/play/catalog.ts'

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
