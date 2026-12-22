import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  await page.goto(process.argv[2] || 'http://localhost:5173/icons.html')
  const icons = await page.evaluate(async () => {
    const { miniature, sunshine } = await import('/src/classic/models.ts')
    const T = window.THREE
    const canvas = document.createElement('canvas')
    const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
    r.setSize(256, 256)
    r.setClearColor(0, 0)
    const images = {}
    for (const name of [
      'apiary',
      'pump',
      'wind',
      'mill',
      'hatchery',
      'spire',
      'hub',
      'bulldoze',
      'belt',
      'ship',
    ]) {
      const s = new T.Scene()
      sunshine(s)
      const m = miniature(name)
      s.add(m)
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
      camera.position.set(5, 5, 9)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      const box = new T.Box3()
      m.traverse((o) => {
        if (!o.isMesh) return
        o.updateWorldMatrix(true, false)
        const a = o.geometry.attributes.position
        for (let i = 0; i < a.count; i++)
          box.expandByPoint(
            new T.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).project(camera),
          )
      })
      const size = box.getSize(new T.Vector3()),
        center = box.getCenter(new T.Vector3())
      const half = Math.max(size.x, size.y) * 0.52
      camera.left = center.x - half
      camera.right = center.x + half
      camera.bottom = center.y - half
      camera.top = center.y + half
      camera.updateProjectionMatrix()
      r.render(s, camera)
      images[name] = canvas.toDataURL('image/webp', 0.97).split(',')[1]
    }
    return images
  })
  for (const [name, data] of Object.entries(icons))
    await writeFile('public/art/' + name + '.webp', Buffer.from(data, 'base64'))
} finally {
  await browser.close()
}
