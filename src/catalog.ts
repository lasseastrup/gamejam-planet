export const goods = ['coin', 'nectar', 'dew', 'silk', 'wisp', 'seed'] as const
export type Item = (typeof goods)[number]
export type Stock = Record<Item, number>
export type Cost = Partial<Stock>
export type Kind = 'hub' | 'apiary' | 'pump' | 'wind' | 'mill' | 'hatchery' | 'spire'
export type Direction = [number, number, number]

export const labels: Record<Item, string> = {
  coin: 'Crowns',
  nectar: 'Nectar',
  dew: 'Dew',
  silk: 'Silk',
  wisp: 'Wisps',
  seed: 'Worldseeds',
}
export const tint: Record<Item, string> = {
  coin: '#ffcc4c',
  nectar: '#ff9131',
  dew: '#53eafa',
  silk: '#fa8ace',
  wisp: '#93ffc8',
  seed: '#fff393',
}
export const value: Stock = { coin: 1, nectar: 2, dew: 2, silk: 8, wisp: 16, seed: 70 }
export const stock = (): Stock => ({ coin: 0, nectar: 0, dew: 0, silk: 0, wisp: 0, seed: 0 })

export interface Spec {
  name: string
  gold: number
  draw: number
  period: number
  output?: Item
  needs: Cost
  text: string
  unlock: number
}
export const machines: Record<Kind, Spec> = {
  hub: {
    name: 'Starport',
    gold: 0,
    draw: -4,
    period: 0,
    needs: {},
    unlock: 0,
    text: 'All deliveries here earn crowns and enter the shared vault. Tap the port for a bonus.',
  },
  apiary: {
    name: 'Apiary',
    gold: 35,
    draw: 1,
    period: 3,
    output: 'nectar',
    needs: {},
    unlock: 0,
    text: 'Gathers nectar on land. Build near trees for a 30% bonus.',
  },
  pump: {
    name: 'Dew pump',
    gold: 45,
    draw: 1,
    period: 3,
    output: 'dew',
    needs: {},
    unlock: 0,
    text: 'Place on water to condense dew. Shallow coasts give 30% more.',
  },
  wind: {
    name: 'Windmill',
    gold: 50,
    draw: -6,
    period: 0,
    needs: {},
    unlock: 0,
    text: 'Adds 6 power. Works on land and at sea. Low power slows the entire planet.',
  },
  mill: {
    name: 'Silk mill',
    gold: 80,
    draw: 2,
    period: 5,
    output: 'silk',
    needs: { nectar: 2, dew: 1 },
    unlock: 0,
    text: 'Spins luminous silk. Connect an apiary and a dew pump to feed it.',
  },
  hatchery: {
    name: 'Hatchery',
    gold: 160,
    draw: 3,
    period: 8,
    output: 'wisp',
    needs: { silk: 1, dew: 1 },
    unlock: 1,
    text: 'Hatches wisps from silk and dew. Bring wisps into orbit to reclaim planets.',
  },
  spire: {
    name: 'Seed spire',
    gold: 800,
    draw: 6,
    period: 24,
    output: 'seed',
    needs: { wisp: 2, nectar: 3 },
    unlock: 3,
    text: 'Grows worldseeds. Send them into the void to grow new worlds.',
  },
}
export const kinds = Object.keys(machines) as Kind[]
export const realms = [
  { name: 'Bramblewick', type: 'Woodland', bonus: 'Balanced production', cost: 0, waves: 0 },
  { name: 'Lagoon', type: 'Archipelago', bonus: 'Double dew', cost: 4, waves: 2 },
  { name: 'Honeyvale', type: 'Amber groves', bonus: 'Double nectar', cost: 10, waves: 3 },
  { name: 'Frostholm', type: 'Glacier', bonus: 'Double silk', cost: 18, waves: 4 },
  { name: 'Rosewood', type: 'Orchid forest', bonus: 'Double wisps', cost: 32, waves: 5 },
]

export const studies = [
  { name: 'Queen bees', text: 'Apiaries gather 25% faster.', icon: 'nectar', cost: { coin: 80, nectar: 12 } },
  { name: 'Cloud catchers', text: 'Pumps collect 25% faster.', icon: 'dew', cost: { coin: 80, dew: 12 } },
  {
    name: 'Flying shuttle',
    text: 'All processing runs 25% faster.',
    icon: 'silk',
    cost: { coin: 150, silk: 5 },
  },
  {
    name: 'Trade winds',
    text: 'Earn 25% more on every delivery.',
    icon: 'coin',
    cost: { dew: 20, nectar: 20 },
  },
  {
    name: 'Prism lenses',
    text: 'Wisps deal 25% more damage in orbit.',
    icon: 'wisp',
    cost: { silk: 8, coin: 180 },
  },
  {
    name: 'Deep roots',
    text: 'Add two hours of production while away.',
    icon: 'seed',
    cost: { nectar: 30, dew: 25, silk: 4 },
  },
] as const

export const orders = [
  ['First threads', 'Build a Silk mill on land.', 1, 70],
  ['Bundles of light', 'Deliver 3 silk to the Starport.', 3, 110],
  ['Little lanterns', 'Build a Hatchery on land.', 1, 125],
  ['First flight', 'Deliver 4 wisps to the Starport.', 4, 150],
  ['Across the blue', 'Reclaim Lagoon from the star map.', 1, 220],
  ['Island life', 'Build 3 machines on Lagoon.', 3, 275],
  ['A better way', 'Buy 3 research levels.', 3, 350],
  ['Amber skies', 'Reclaim Honeyvale.', 1, 450],
  ['Seed of a star', 'Build a Seed spire on land.', 1, 550],
  ['Cold frontier', 'Reclaim Frostholm.', 1, 700],
  ['Last bloom', 'Reclaim Rosewood.', 1, 1200],
  ['The world garden', 'Grow a new planet from the star map.', 1, 2000],
] as const
