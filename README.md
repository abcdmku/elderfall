# Elderfall

[Play Elderfall on GitHub Pages](https://abcdmku.github.io/elderfall/)

Elderfall is a 3D kingdom builder and tower defense game. Lay roads for your porters, power workshops with mana and defend the ancient Nexus. Seal all eight portals and plant a World Seed to reclaim the continent.

Use a current browser with **WebGL 2** and GPU acceleration enabled.

## Your first settlement

1. Your **Farm** already produces food and grain. Select trees or stone inside your border and place a Lumber Camp or Quarry within 2½ tiles.
2. Hover over the wave timer or choose an Arrow Tower from the Defense menu to see the enemy approach. Build beside the route so attackers stay in range.
3. Supply a Smelter from an Iron Mine. Research **Water power** to unlock the Forge, which turns iron ingots and wood into steel.
4. Select a workshop to see its haul route. Pave busy routes and build beside them. To reuse a road tile, select **Remove road** first. The gatehouse entrance stays clear. Use **Keep in stock** to adjust production. Targets include goods in storage, deliveries in transit and batches with supplies already committed. You can spend goods once porters deliver them to the Nexus.
5. Scout with a hero and build Claim Stones just inside your border. Research **Expeditions** to harvest regional materials with Field Camps.

## Controls

| Action | Input |
| --- | --- |
| Select a building, deposit or unit, or place a structure | Click or tap |
| See more actions for a selection | Choose Details in the bottom bar |
| Inspect open land | Press and hold, then release |
| Pan | Drag, use WASD or tap a location on the world map |
| World map | Select Elderfall at the top, then Portals, or press M |
| Check supplies, mana or citizens | Tap the counter at the top. Select All stock or Details for the full breakdown |
| Track deliveries | Select a Warehouse → View deliveries |
| Zoom | Mouse wheel or pinch |
| Open a construction category, then choose a visible building | Tap or press 1–6. Swipe the strip for more buildings |
| Place repeatedly | Shift-click, or drag for roads and walls |
| Center on the Nexus / research / mana grid | H / R / G |
| Select Fireball / Frost Nova / Regrowth | Q / E / F or tap the spell. Tap a target or drag to aim and release |
| Pause or resume | Space |
| Cancel / close / open the game menu when idle | Esc |

The game keeps running while you inspect buildings, manage heroes or choose research. Use the pause control or Space to plan during a battle.

The game autosaves every 12 seconds. The gear menu has three manual slots. Starting a new campaign replaces the autosave and preserves manual saves and hero progression. Saves use browser `localStorage` and stay with that site and browser profile. Clearing site data removes them.

## Reclaiming the continent

- Research **Rift walking** and claim the ground beneath a portal. Between battles, spend 60 mana, four Enchanted Stone and two Spell Components to seal it.
- Hunt titans at claimed portals or defeat wave bosses for Divine Sparks. Reserve four sparks for the ending. World shaping research costs two, and the World Garden needs two more.
- Use the Artifact Foundry to make Artifact Components. After researching **World shaping**, supply the Celestial Altar with those components, Void Essence, Ancient Relics and Primordial Essence to craft a Celestial Core.
- Deliver the core, six Living Wood and two Divine Sparks to the World Garden. Once the World Seed reaches the Nexus, seal any remaining portals, defeat the last attackers and select **Plant World Seed** at the Nexus.

## Run locally

With a current Node.js LTS release and npm installed, run these commands from the repository root.

```sh
npm ci
npm start
```

Open [localhost:4173](http://localhost:4173/). The browser loads native ES modules directly, with no bundling or build step.

### Tests and performance

```sh
npm test
node tools/stress.js
npx playwright install chromium
node tools/browser-test.js
node tools/arrival-test.js
node tools/inspect-test.js
```

The Node tests cover individual systems and a campaign through victory. The headless stress test measures simulation time with 3,000 enemies and 3,000 projectiles. The Playwright test checks WebGL, placement, production, research, combat and saves in isolated Chromium storage. It loads local files directly or accepts a deployed game URL as its first argument.

Run `node tools/ui-atlas.js review` to capture the game at 320 × 568, 390 × 650, 844 × 390 and 1440 × 900. The script uses an isolated Playwright context and a seeded game. Screenshots, comparison sheets and overflow findings are saved under `tmp/review/`. For a quicker pass, append one or more of `phone`, `small`, `wide` and `desktop`.

### Architecture and hosting

- [World](src/world.js) generates terrain from a seed and computes shared weighted routes for land haulers.
- [Catalog](src/catalog.js) defines recipes, buildings, technologies, biomes, heroes and spells.
- [Simulation](src/game.js) advances the kingdom, resolves battles and serializes campaign state independently of the browser.
- [Valley](src/valley.js) renders the Three.js scene. [View](src/view.js) draws map overlays and [audio](src/audio.js) synthesizes effects with Web Audio.
- [Character animation](src/art/motion.js) samples eight poses per action. Each instance blends adjacent poses on the GPU. Keep the vertex order consistent across poses and match each walk cycle to its stride in [company.js](src/art/company.js).

The HUD uses transparent WebP atlases. After changing models or reordering the catalog, regenerate the affected atlases with Chromium installed and commit the updated images.

```sh
node tools/supplies.js
node tools/building-icons.js
node tools/portraits.js
```

To self-host, serve `index.html`, the root CSS files, `src/`, `assets/` and `vendor/` over HTTP with their relative paths intact. GitHub Pages can publish the repository root directly.

## Credits

[Three.js](vendor/three-LICENSE.txt) and [Phosphor Icons](assets/phosphor-LICENSE.txt) use the MIT License. [Cinzel](assets/cinzel-LICENSE.txt) and [Source Sans 3](assets/source-sans-3-LICENSE.txt) use the SIL Open Font License 1.1.