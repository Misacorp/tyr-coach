# Pictures by Stoke Games

Everything here comes from the official [GameData repository](https://github.com/StokeGames/GameData), commit `0ec03c80f4a6340b38cd838f47b928a29efcd2b8` (CL 43446). All originals were checked against the hashes in that repository.

| Folder | Source | What we did |
|---|---|---|
| `banners` | `assets/images/maps/lobby` | Scaled to 640 pixels and compressed |
| `maps` | `assets/images/maps/minimap` | Compressed. `ikarus-only` is left out |
| `tanks` | `assets/images/vehicles` | Empty space around the tank left out, scaled to 160 pixels, compressed |
| `tops` | `assets/models/vehicles/*-visual.glb` | Drawn from straight above, hull and turret apart, 20 metres across |

```sh
node scripts/stoke.mjs <copy of GameData>
node scripts/tops.mjs <copy of GameData> <folder with three 0.188 installed>
```

The game has no pictures from above, so `tops` shows its 3D models. **This is our reading of the license:** it allows displaying the models and technical changes for display, but no derivative works. Ask Stoke Games before a public launch, together with the question about the name. Without `tops` the map can still show the pictures in `tanks`, which do not turn.

They belong to Stoke Games. The [license](LICENSE) allows Tyr-related projects to show, bundle and compress them. The main conditions:

- Keep `LICENSE` with the pictures, in the repository, on a website and inside a single file.
- Do not edit, recolor or combine them into new pictures. Cropping or fading at the edge happens on screen only, never in the file.
- Do not offer them on their own, and never suggest that Stoke Games endorses Tyr Coach.
- Stoke Games can end the license with 30 days notice. The app must keep working without the pictures. `src/tanks.ts` still holds our own symbols for that case.

This is a summary, not legal advice. The license text counts. The code of Tyr Coach is separate from these files.
