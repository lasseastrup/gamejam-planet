# Pocket Industries

[Play Pocket Industries on GitHub Pages](https://lasseastrup.github.io/gamejam-planet/)

Pilot a little saucer through a garden of factory worlds. Turn nectar and dew into silk, raise wisps and settle four neighboring planets. The twelve field orders lead from one small factory on Bramblewick to the first world you grow yourself.

![A working production line on Bramblewick](docs/pocket-industries.jpg)

## Your first settlement

Every planet starts without industrial buildings or belts. Cottages are part of the scenery. You choose where to found your settlement and draw every connection.

1. Select **Starport** and tap a permanent site on land. The Starport is free and provides four power.
2. Visit **two separate golden flowers** for nectar, a **blue lily** for dew, then a **pink cocoon** to spin silk. Making each item by hand unlocks the machine that automates it. Handmade goods enter your vault. Deliveries by belt earn crowns and count toward delivery orders.
3. Build an **Apiary** near trees, a **Dew pump** in shallow water and a **Silk mill** on land. Claim the first field order.
4. Select **Belt** or press **7**. Draw from the Apiary to the mill and from the pump to the mill. Draw from the mill to the Starport. Reserve crowns for all three belts. Tap the Starport to send your saucer for a crown pickup if you run short. The port recharges in six seconds.
5. The first silk delivery unlocks **Windmills**. Build one for power. After three silk deliveries, tap a **wisp nest** with one silk and one dew to learn the **Hatchery**.
6. Build a Hatchery. Drag from the dew belt to split off a branch to the Hatchery. Redirect the mill’s silk to the Hatchery and draw its output belt to the Starport.
7. Keep zooming out or choose **Star map** to fly out into the Aurora system. Drag to see the orbits from a different angle. Select Lagoon and spend four wisps to settle it. You can fly to any settled planet by selecting it. Your factories keep running while you travel.

Drag to orbit the planet. Scroll or pinch to zoom. Scroll in over a settled world to fly there. Zoom in over empty space or press **Esc** to return to your planet. You can reverse a flight with the scroll wheel. Press **R** to reset the camera on a planet. Select a building to inspect it, enable vault imports, change its route or upgrade it. The production list locates buildings on the far side.

![Five planets orbiting the sun in the Aurora system](docs/aurora.jpg)

## Building rows

Select a machine and tap to build one. An isolated building offers eight nearby positions, wherever the terrain is suitable. Place a neighbor on a dot to set the local grid direction. You can start a separate grid farther away. Hold **Alt** or tap **Snap on** to place freely.

Drag on the surface to preview a row. Start from an existing building to extend its line without paying for the starting building again. Start on a dot beside the line to lay out a parallel row. The count and total price update as you drag. Release to review, then select **Build** or press **Enter**. Drag again to change the row, or cancel with **×** or **Esc**. A red cross marks a blocked site. You need valid sites and enough crowns for the entire row.

With a machine selected, drag from space to orbit. Two fingers can orbit or zoom. The Starport remains a single permanent placement. Belts are always freehand.

## Drawing belts

Drag from a supplier or its name with the **Belt** tool. The dashed line follows your stroke and turns mint over a valid destination. The price updates as you draw. A winding route costs more and takes longer to travel. You only pay for the newly drawn section, once the connection succeeds. **Lightweight rails** research reduces the price by 12% of the base cost per level.

- **Merge** by releasing a belt on an existing line. The two sources share its downstream track.
- **Split** by dragging from a belt to another destination. Each item takes turns between compatible branches with space. A full branch is skipped. A crossing in the middle of your stroke leaves both lines independent.
- **Recycle** a belt section to remove it and any disconnected branches. The construction cost is permanent. Cargo already moving finishes the trip on its original path.

To cross the horizon, lift on open ground, drag elsewhere to orbit and resume drawing from the gold dot. You can also tap the supplier, tap the ground to add one or more bends, then tap a destination. **Redraw** clears a partial drawing. Your previous belt stays in service until you finish its replacement.

## Building unlocks

The tray starts with the Starport alone. Place it to reveal harvests on the globe. The Apiary inherits the first shortcut once you learn it. Belt and Recycle appear as you build your first machines.

| Building   | Unlock                                  | Key |
| ---------- | --------------------------------------- | --- |
| Starport   | Free once per planet                    | 1   |
| Apiary     | Gather nectar                           | 1   |
| Dew pump   | Collect dew                             | 2   |
| Silk mill  | Spin silk                               | 3   |
| Windmill   | Deliver 1 silk                          | 4   |
| Hatchery   | Deliver 3 silk, then raise a wisp       | 5   |
| Seed spire | Settle Honeyvale, then grow a Worldseed | 6   |

## Flying and working by hand

Use **WASD** or drag from the saucer to steer. Release to brake. The camera follows as you fly, even over the poles. Drag elsewhere to orbit independently. **F** brings the saucer back into view. On touchscreens, tap the little saucer icon that appears when the ship is out of sight.

Tap open ground to fly there, or tap a plant to fly over and harvest once. You can also steer close and press **E** or tap your saucer. Wait for the beam to finish. Steering away, choosing a construction tool or pressing **Esc** cancels the pickup without using ingredients. You can still look around while it works.

Plants grow near your Starport. Sparkles mark the next plant to tap. Follow the short task hint, or tap the hint to center the camera on its target. Tap a resource count to find that plant again. Tap your crowns or the power readout for production details.

One harvest makes one item. A spent plant folds down and loses its glow. Tap it to check the time remaining. Flowers and lilies need 24 seconds to regrow, cocoons need 40, wisp nests need 72 and star blossoms need 150. A connected Apiary produces about eight nectar while two wild flowers regrow. Factories continue working while you fly.

The ingredients fly out from the Starport and the result flies home. After settling Honeyvale, tap a **star blossom** with two wisps and three nectar to grow a Worldseed. Plants leave room for your buildings. Finish building or drawing a belt before gathering again.

The planet name opens the star map. Settings contains the field guide, sound, camera reset and Hide HUD controls.

![The saucer collecting dew from a blue lily on Bramblewick](docs/harvest.jpg)

## Factory rules

- An Apiary near trees and a pump in shallow water gain 30% more production speed. Each planet has its own power grid. Demand above capacity slows every machine on that planet.
- A Silk mill uses two nectar and one dew. A Hatchery uses one silk and one dew. A Seed spire uses two wisps and three nectar.
- Each supplier needs one player-built output belt. A gold dot marks an unconnected output. An exclamation mark indicates a missing input. If the destination fills up, the supplier waits for space.
- Use **Belt** again to replace a route or tap **×** beside the output in the machine inspector to disconnect it. Recycling a machine removes its belts and returns stranded goods to the vault without a delivery reward.
- **Long route** wraps a mint-colored belt around the far side of the planet. Starlight doubles every shipment in exchange for four extra power and a longer transit time. Switch it off to restore your drawn path.
- Starports award crowns on delivery and share a vault. Imports let a machine draw missing inputs from the vault. Each frontier planet has a specialty. Production keeps running across all settled worlds during play.
- Spend 4, 10, 18 and 32 wisps respectively to settle Lagoon, Honeyvale, Frostholm and Rosewood. Each starts empty with a free Starport ready to place.
- Research improves all settlements. After Rosewood, five Worldseeds grow another procedurally seeded planet in a climate of your choice. Each new world adds 15% to production speed across the system.

## Controls

| Action                         | Shortcut             |
| ------------------------------ | -------------------- |
| Select an unlocked building    | 1–6                  |
| Draw belts                     | 7                    |
| Recycle                        | 8                    |
| Repeat single placement        | Shift + click        |
| Preview a row                  | Drag on the planet   |
| Confirm a row                  | Enter                |
| Temporarily disable snapping   | Hold Alt             |
| Steer the saucer               | WASD or drag saucer  |
| Fly to a spot                  | Tap open ground      |
| Harvest nearby                 | E or tap saucer      |
| Find your saucer               | F                    |
| Orbit the planet               | Drag or arrow keys   |
| Reset the camera               | R                    |
| Hide or restore controls       | H                    |
| Toggle sound                   | M                    |
| Pause or resume                | Space                |
| Enter the system view          | Zoom out or Star map |
| Cancel flight, tool or panel   | Esc                  |

The speed control cycles factory production between 1×, 2× and 4×. Flight, pickups and regrowth stay at real speed.

## Saves

Each planet remembers the saucer’s last position and the remaining time on its harvests. Earlier saves keep their buildings, belts and unlocked machines. Prism lenses levels carry over to Lightweight rails. To start on an empty planet, choose **Settings → New game**. Download a save before confirming if you want to keep your old settlement.

The game saves to this browser and origin every five seconds and after major changes. Use **Settings → Download save** to move your game to another browser or origin. **Restore from file** validates the version, inventory and belt connections before asking to replace local progress.

The first three minutes away use the live simulation. Longer absences use sampled throughput with a limit for depleted imports. The initial cap is two hours, increasing to twelve with Deep roots research. Offline earnings use normal speed.

## Development

Use Node.js 24 and a browser with WebGL 2.

```sh
npm ci
npm run dev
npm test
npm run build
```

Open the URL Vite prints. The build in `dist/` uses relative paths and can be served from a subdirectory. The main dependencies are TypeScript, Three.js and Vite. Fonts and icons are bundled locally.

For the desktop and touch browser tests, install Chromium once with `npx playwright install chromium`, then run `npm run test:browser`. To use an existing installation, set the `CHROMIUM` environment variable to its executable path. The test starts its own local server against a production build. Set `GAME_SCREENSHOT` to a JPEG path to capture the first production line.

Machine portraits are rendered from the game models. With the Vite development server running on its default port, run `npm run icons` to regenerate the WebP files. For a different port, supply the URL of `icons.html` as the first argument.

## Deployment

Every push to `main` runs the tests and production build. [The Pages workflow](https://github.com/lasseastrup/gamejam-planet/actions/workflows/pages.yml) publishes `dist/` after both pass. To redeploy manually, select **Run workflow** on `main`. Keep **Settings → Pages → Source** set to **GitHub Actions**.

## Where to work

| Module                                           | Responsibility                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| `src/catalog.ts`                                 | Recipes, economies, world bonuses and field orders               |
| `src/sim.ts`                                     | Fixed-step factory model, freight, upgrades and offline progress |
| `src/construction.ts`                            | Local alignment, row previews and purchases                      |
| `src/belts.ts`                                   | Surface stroke smoothing, belt geometry and travel distance      |
| `src/pilot.ts`, `src/saucer.ts`                    | Surface flight, steering, saucer model and tractor beam          |
| `src/forage.ts`, `src/garden.ts`                  | Harvest sites, 3D plants, manual recipes and pickup animation   |
| `src/terrain.ts`                                 | Terrain and placement requirements                               |
| `src/orbit.ts`, `src/planet.ts`, `src/models.ts` | Three.js camera, curved routes, models and rendering             |
| `src/network.ts`                                 | Junctions, prices, routing and cargo paths                       |
| `src/system.ts`, `src/flight.ts`, `src/star.ts`   | Interplanetary flight, hit targets, orbits and the sun           |
| `src/generate.ts`, `src/world.worker.ts`           | Planet generation and background loading                         |
| `src/distance.ts`, `src/effects.ts`               | Distant 3D detail and construction effects                       |
| `src/storage.ts`                                 | Save format and backup validation                                |
| `src/main.ts`, `src/screens.ts`                  | Controls, screen flow and HUD                                    |

The Aurora system draws all visible planets in 3D with a shared WebGL depth buffer. The same perspective camera moves between each planet and the system view. Distant trees and clouds use simpler geometry. The game remembers each planet’s viewing angle for the session.

**High** uses live terrain, oceans, moving clouds and sun shadows. **Low** bakes biome colors at load time. **Auto** also caches the stationary terrain on software WebGL. The factories and cargo remain separate 3D objects in that mode.

## Credits

The generator and rendering modules in `src/tinyplanet/` come from [Lasse Astrup's Tinyplanet](https://github.com/lasseastrup/Tinyplanet/tree/9da3516384503f3bbdc1fa6717b07caea76dfe97). The game uses its Pocket, Isle and Snowglobe presets. The orbit camera adapts Tinyplanet’s GlobeControls to construction, keyboard input and interplanetary travel. Tinyplanet credits the GLSL simplex noise to [webgl-noise](https://github.com/ashima/webgl-noise) and the CPU simplex noise to Stefan Gustavson's public-domain reference.

Interface icons use Lucide. Lilita One, Fredoka and Nunito are bundled through Fontsource.

Third-party license notices are in [THIRD_PARTY_NOTICES.txt](public/THIRD_PARTY_NOTICES.txt).
