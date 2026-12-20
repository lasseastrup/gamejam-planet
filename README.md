# Pocket Industries

[Play Pocket Industries on GitHub Pages](https://lasseastrup.github.io/gamejam-planet/)

Grow a garden of factory worlds. Turn nectar and dew into silk, raise a fleet of wisps and send it into orbit to reclaim four neighboring planets. The twelve field orders lead from one small factory on Bramblewick to the first world you grow yourself.

![A working production line on Bramblewick](docs/pocket-industries.jpg)

## Your first settlement

Every planet starts without industrial buildings or belts. Cottages are part of the scenery. You choose where to found your settlement and draw every connection.

1. Select **Starport** and tap a permanent site on land. The Starport is free and provides four power.
2. Place an **Apiary** near trees. Select **Belt** or press **7**, then drag from the Apiary to the Starport. The first nectar delivery unlocks the **Dew pump**.
3. Put a pump in shallow water and draw a belt from it to the Starport. The first dew delivery unlocks the **Silk mill**.
4. Build a mill on land and claim your first field order. Draw new belts from the Apiary and the pump to the mill. Connect the mill to the Starport.
5. The first spool unlocks **Windmills**. Build one to power the next machines. After three spools, add a **Hatchery** on land and another pump on water.
6. Redirect silk and the new pump’s dew to the Hatchery. Draw its output belt to the Starport. Send four wisps to Lagoon from the star map. Hold over spores to concentrate fire. Pulse hits every spore and takes nine seconds to recharge.
7. Once Lagoon is yours, pick a site for its first Starport. Your factories on Bramblewick keep running while you explore.

Drag to orbit the planet. Scroll or pinch to zoom from 0.7× to 1.3×. Press **R** to return to the starting view. Select a building to inspect it, enable vault imports, change its route or upgrade it. The production list locates buildings on the far side.

## Building rows

Select a machine and tap to build one. An isolated building offers eight nearby positions, wherever the terrain is suitable. Place a neighbor on a dot to set the local grid direction. You can start a separate grid farther away. Hold **Alt** or tap **Snap on** to place freely.

Drag on the surface to preview a row. Start from an existing building to extend its line without paying for the starting building again. Start on a dot beside the line to lay out a parallel row. The count and total price update as you drag. Release to review, then select **Build** or press **Enter**. Drag again to change the row, or cancel with **×** or **Esc**. A red cross marks a blocked site. You need valid sites and enough crowns for the entire row.

With a machine selected, drag from space to orbit. Two fingers can orbit or zoom. The Starport remains a single permanent placement. Belts are always freehand.

## Drawing belts

Drag from a supplier or its name with the **Belt** tool. The dashed line follows your stroke and turns mint over a valid destination. A winding route takes longer to travel.

To cross the horizon, lift on open ground, drag elsewhere to orbit and resume drawing from the gold dot. You can also tap the supplier, tap the ground to add one or more bends, then tap a destination. **Redraw** clears a partial drawing. Your previous belt stays in service until you finish its replacement.

## Building unlocks

The tray starts with the Starport alone. After you place one, its shortcut goes to the Apiary. Belt and Recycle appear as you build your first machines.

| Building   | Unlock               | Key |
| ---------- | -------------------- | --- |
| Starport   | Free once per planet | 1   |
| Apiary     | Place the Starport   | 1   |
| Dew pump   | Deliver nectar       | 2   |
| Silk mill  | Deliver dew          | 3   |
| Windmill   | Deliver 1 silk       | 4   |
| Hatchery   | Deliver 3 silk       | 5   |
| Seed spire | Reclaim Honeyvale    | 6   |

## Factory rules

- An Apiary near trees and a pump in shallow water gain 30% more production speed. Each planet has its own power grid. Demand above capacity slows every machine on that planet.
- A Silk mill uses two nectar and one dew. A Hatchery uses one silk and one dew. A Seed spire uses two wisps and three nectar.
- Each supplier needs one player-built output belt. A gold dot marks an unconnected output. An exclamation mark indicates a missing input. If the destination fills up, the supplier waits for space.
- Belts are free. Use **Belt** again to replace a route or tap **×** beside the output in the machine inspector to disconnect it. Cargo already on a belt finishes its journey. Recycling a machine removes its belts and returns stranded goods to the vault without a delivery reward.
- **Long route** wraps a mint-colored belt around the far side of the planet. Starlight doubles every shipment in exchange for four extra power and a longer transit time. Switch it off to restore your drawn path.
- Starports award crowns on delivery and share a vault. Imports let a machine draw missing inputs from the vault. Each frontier planet has a specialty. Production keeps running across all settled worlds during play.
- Victory stations your deployed wisps on the new world. A retreat or defeat returns the fleet intact. Home worlds are safe while you are away.
- Research improves all settlements. After Rosewood, five Worldseeds grow another procedurally seeded planet in a climate of your choice. Each new world adds 15% to production speed across the system.

## Controls

| Action                         | Shortcut            |
| ------------------------------ | ------------------- |
| Select an unlocked building    | 1–6                 |
| Draw belts                     | 7                   |
| Recycle                        | 8                   |
| Repeat single placement        | Shift + click       |
| Preview a row                  | Drag on the planet  |
| Confirm a row                  | Enter               |
| Temporarily disable snapping   | Hold Alt            |
| Orbit the planet               | Drag or arrow keys  |
| Reset the camera               | R                   |
| Hide or restore controls       | H                   |
| Toggle sound                   | M                   |
| Pause or resume                | Space               |
| Orbital pulse                  | Space during battle |
| Cancel a tool or close a panel | Esc                 |

The speed control cycles between 1×, 2× and 4×. Battles run at normal speed.

## Saves

Earlier saves keep their buildings, belts and progress. To start on an empty planet, choose **Settings → New game**. Download a save before confirming if you want to keep your old settlement.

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
| `src/terrain.ts`                                 | Terrain and placement requirements                               |
| `src/orbit.ts`, `src/planet.ts`, `src/models.ts` | Three.js camera, curved routes, models and rendering             |
| `src/battle.ts`, `src/effects.ts`                | Orbital encounters and effects                                   |
| `src/storage.ts`                                 | Save format and backup validation                                |
| `src/main.ts`, `src/screens.ts`                  | Controls, screen flow and HUD                                    |

**High** uses live terrain, oceans, moving clouds and sun shadows. **Low** bakes biome colors at load time. **Auto** also caches the stationary terrain on software WebGL. The factories and cargo remain separate 3D objects in that mode.

## Credits

The generator and rendering modules in `src/tinyplanet/` come from [Lasse Astrup's Tinyplanet](https://github.com/lasseastrup/Tinyplanet/tree/9da3516384503f3bbdc1fa6717b07caea76dfe97). The game uses its Pocket, Isle and Snowglobe presets. The orbit camera adapts Tinyplanet’s GlobeControls to construction, keyboard input and combat. Tinyplanet credits the GLSL simplex noise to [webgl-noise](https://github.com/ashima/webgl-noise) and the CPU simplex noise to Stefan Gustavson's public-domain reference.

Interface icons use Lucide. Lilita One, Fredoka and Nunito are bundled through Fontsource.

Third-party license notices are in [THIRD_PARTY_NOTICES.txt](public/THIRD_PARTY_NOTICES.txt).
