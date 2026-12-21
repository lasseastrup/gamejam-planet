import * as T from 'three'
import type { Layout } from './flight'
import { NOISE_GLSL } from './tinyplanet/render/shaders/noise'

// A molten photosphere with a translucent corona. Both are part of the
// scene, so planets can pass in front of the light and its orbital tracks.
function star() {
  const clock = { value: 0 }
  const vertexShader = `
    varying vec3 pos;
    void main(){
      pos=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`
  const core = new T.Mesh(
    new T.SphereGeometry(0.69, 56, 36),
    new T.ShaderMaterial({
      uniforms: { time: clock },
      vertexShader,
      fragmentShader: `
      ${NOISE_GLSL}
      varying vec3 pos;
      uniform float time;
      void main(){
        vec3 n=normalize(pos);
        float light=max(0.,dot(n,normalize(cameraPosition-pos)));
        vec3 field=n*4.+vec3(time*.1,0.,0.);
        float granules=snoise(field+snoise(field*1.6-time*.1)*.52)*.5+.5;
        float filaments=abs(snoise(field*2.7+granules+time*.07));
        float hot=.57*light+.17*granules+.08*filaments+.08;
        vec3 color=mix(vec3(1.,.43,.04),vec3(1.,.93,.36),smoothstep(.05,.64,hot));
        color+=vec3(.0,.08,.51)*smoothstep(.56,1.,hot);
        color+=vec3(0.,.31,.23)*pow(1.-light,4.);
        gl_FragColor=vec4(color,1.);
      }`,
    }),
  )
  const corona = new T.Mesh(
    new T.SphereGeometry(2.46, 48, 32),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
      blending: T.AdditiveBlending,
      uniforms: { time: clock },
      vertexShader,
      fragmentShader: `
      varying vec3 pos;
      uniform float time;
      void main(){
        vec3 ray=normalize(pos-cameraPosition);
        vec3 edge=cameraPosition-ray*dot(ray,cameraPosition);
        float h=max(0.,length(edge)-.69);
        float a=atan(edge.y,edge.x);
        float spikes=pow(.5+.5*cos(a*22.+sin(a*7.+time)+time*.35),3.);
        float flame=exp(-h*(16.-8.*spikes))*(.8+spikes*.6);
        float glow=exp(-h*2.5)*.49;
        gl_FragColor=vec4(1.,.57+.23*flame,.13,(flame+glow)*(1.-smoothstep(1.2,1.74,h)));
      }`,
    }),
  )
  core.add(corona)
  return { core, clock }
}

const tau = Math.PI * 2
export class Orrery {
  readonly scene = new T.Scene()
  readonly sun = star()
  private rings: T.LineLoop<T.BufferGeometry, T.LineBasicMaterial>[] = []
  private comet = new T.Mesh(
    new T.SphereGeometry(0.034, 10, 8),
    new T.MeshBasicMaterial({ color: 0xbfeaff, transparent: true }),
  )
  private lights: T.Mesh[] = []
  constructor() {
    this.scene.add(this.sun.core)
  }
  arrange(system: Layout) {
    this.rings.forEach((r) => {
      this.scene.remove(r)
      r.geometry.dispose()
      r.material.dispose()
    })
    for (const light of this.lights) this.scene.remove(light)
    this.lights = []
    this.rings = system.paths.map((path) => {
      const points = Array.from({ length: 240 }, (_, k) => path.point((tau * k) / 240))
      const ring = new T.LineLoop(
        new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({ transparent: true, depthWrite: false }),
      )
      const light = this.comet.clone()
      this.lights.push(light)
      this.scene.add(ring, light)
      return ring
    })
  }
  update(system: Layout, lit: number, time: number, alpha: number, spread: number) {
    this.sun.clock.value = time
    this.comet.material.opacity = alpha
    for (const [i, ring] of this.rings.entries()) {
      ring.scale.set(spread, spread, 1)
      ring.material.color.setHex(i === lit ? 0x87ffdf : 0x9abff8)
      ring.material.opacity = alpha * (i === lit ? 0.7 : 0.33)
      const point = system.paths[i].point(i * 4.85 + time * (0.17 - 0.016 * Math.min(i, 5)))
      this.lights[i].position.set(point.x * spread, point.y * spread, point.z)
    }
  }
}
