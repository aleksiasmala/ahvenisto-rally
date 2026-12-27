# Tools

Scripts that build the Pinsiö track and the birches, and that test the game. The game does not need them to run.

You need Node.js 22 or newer. Install the packages once:

```sh
cd tools
npm install
```

Downloads, pictures and other temporary files go to `tools/work/`, which git ignores.

## Tests

```sh
npm run check    # everything that can pass or fail, about nine minutes
npm run laps     # rival laps only, no browser, a few seconds
```

`check` tests that:

- the rival gets around both tracks on every surface in every car
- a seed always gives the same random track, many seeds give sound tracks, and the rival gets around some of them
- the seed field, the list of driven tracks and the best times of each seed work
- nothing solid stands on the road and no brook runs over it
- the engine of every car stays louder than the ground and the wind at every speed
- every text has a Finnish translation that fits its place, and changing the language works
- every graphics level and every single setting of the graphics panel draws without errors, in the menu and during a stage
- changing track, season and car in the menu works, a failed download is handled, and memory does not grow
- the stick and the tilt steering give the right values, and the buttons take over when a phone gives no tilt readings
- simulated stick and tilt players finish a stage on both tracks
- a simulated keyboard player finishes a full stage in every car on both tracks in all four conditions, and one random track in each condition, without hitting anything

Single page scripts run through `test/browser.js`, which opens the game in a headless Chrome with an empty profile:

```sh
# pictures into work/shots: 60 m along the track, and trackside at 2440 m
node test/browser.js test/pages/shot.js '{"track":1,"cond":1,"at":[[60],[2440,0,3]]}'

# the cars alone in a studio, quick even without a GPU
node test/browser.js test/pages/car.js '{"cars":["groupb"],"views":["front","rear"]}' --blank

# frame rate at 1080p; run it alone
node test/browser.js test/pages/fps.js '{"track":1,"cond":0}' --size 1920x1167

# several pictures on one sheet: output, columns, width, height, pictures
node test/sheet.js work/sheet.jpg 2 800 406 work/shots/*.jpg
```

`track` is 0 for Ahvenisto, 1 for Pinsiö and 2 for a random track, which also takes a `seed`, such as `"seed":"T21"`. `cond` is 0 midsummer, 1 July, 2 October rain, 3 January snow. `car` is `modern`, `groupb` or `group4`. The comment at the top of each script lists its other arguments.

Chrome is found automatically. Set `CHROME` to the path of another one. The tests were written in WSL with Chrome for Windows. Chromium for Linux works too, without a GPU as well, but then drawing is slow and `fps.js` tells nothing useful. macOS has not been tried.

## Building the Pinsiö track

```sh
npm run fetch     # download the open data, about 145 MB
npm run pinsio    # write data/pinsio.json, tex/pin_det.webp and tex/pin_land.webp
```

`work/preview.jpg` then shows the result as a map. Run `npm run check` afterwards.

`data/pinsio.js` holds the route, the area and the rules for fields, buildings and forest. Heights, roads, fields, water, power lines and buildings come from the National Land Survey of Finland, and the forest from Natural Resources Institute Finland. See [LICENSES.txt](../LICENSES.txt).

## Other builders

| Command | Result |
|---|---|
| `npm run birch` | Grows the two birches and writes `tex/bir*.webp` and `data/birch.json` |
| `node data/manifest.js` | Updates the texture sizes for the loading bar; run it after any change in `tex/` |
| `node data/outline.js` | Prints the track outlines for the menu buttons |
| `node data/tile.js <picture> <name>` | Cuts a menu picture `tex/tile_<name>.webp` from a screenshot |

Set `GAME_DIR` to a copy of the game to try a builder without touching the real files.

The scripts that made the Ahvenisto track, the car, the spectators and the other trees and textures are not here. Their results are in `data/` and `tex/`.
