// Workbench: a contact sheet of every model.
import { items } from '../src/play/catalog'
import { geometryOf, missing } from '../src/play/models'
import { Studio } from '../src/render/studio'

const q = new URLSearchParams(location.search)
const size = Number(q.get('size') ?? 128)
const ids = q.has('ids') ? q.get('ids')!.split(',') : [...Object.keys(items), 'hat', 'big', 'rose', 'drill', 'crate', 'parcel']
const part = q.has('part') ? q.get('part')!.split('/').map(Number) : [0, 1]
const mine = ids.filter((_, i) => i % part[1] === part[0])
const cols = Number(q.get('cols') ?? Math.floor(innerWidth / size))
const studio = new Studio(size * 2)
const canvas = document.querySelector('canvas')!
canvas.width = cols * size
canvas.height = Math.ceil(mine.length / cols) * size
const c = canvas.getContext('2d')!
c.fillStyle = '#4d7db8'
c.fillRect(0, 0, canvas.width, canvas.height)
c.font = '11px sans-serif'
c.fillStyle = '#fff'
let tris = 0
mine.forEach((id, i) => {
  try {
    const g = geometryOf(id)
    tris += g.getAttribute('position').count / 3
    studio.toy.uniforms.uObj.value.set(Number(q.get('sing') ?? 0), 0, 0, 0)
    c.drawImage(studio.pose(g), (i % cols) * size, Math.floor(i / cols) * size, size, size)
    c.fillText(id, (i % cols) * size + 4, Math.floor(i / cols) * size + 12)
  } catch (e) {
    console.log(id, String(e))
  }
})
console.log('missing', missing().join(' ') || 'none', 'average triangles', Math.round(tris / mine.length))
;(window as never as { ready: boolean }).ready = true
