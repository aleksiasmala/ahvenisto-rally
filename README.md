# Ahvenisto Rally

A rally game that runs in the browser, on two real Finnish places and on any number of invented ones:

- **Ahvenisto**: the 2.8 km motor circuit in Hämeenlinna
- **Pinsiö**: 6.0 km of gravel village roads (Virtasentie, Rajalantie, Pinsiöntie)
- **Random track**: about 3 to 6 km of invented gravel roads with their own hills, fields, farms and lakes, drawn from a seed. The same seed always gives the same track, so a track can be driven again or given to a friend. The menu lists the last 40 driven tracks, and every seed has its own best times

Each track can be driven in four conditions: midsummer, July, October night rain and January snow. The game is in English and Finnish; it starts in Finnish if the browser does, and the switch is in the top right corner of the menu.

There are three rally cars, all invented. Each has its own handling, engine sound, rival and record times:

| Car | Drive | Power | Character |
|---|---|---|---|
| **Modern** | Four-wheel | 415 hp | Grips well and forgives mistakes |
| **Group B 1985** | Four-wheel, turbo | 540 hp | Short and restless; the turbo wakes up late and all at once |
| **Group 4 1978** | Rear-wheel, no turbo | 270 hp | Light, revs to 9000 rpm and corners sideways |

![Pinsiö in July](docs/pinsio-july.webp)
![Pinsiö in January](docs/pinsio-january.webp)
![Ahvenisto at midsummer](docs/ahvenisto-midsummer.webp)

Play it at https://claude.ai/artifact/WmgaZDQC43RdtfAZsaJT9U

## Run it locally

There is nothing to build or install. The game loads its files over HTTP, so opening `index.html` directly from disk does not work. Start any static web server in this folder instead:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. You need a browser with WebGL2 and an internet connection, because three.js comes from cdnjs.

## Controls

| | Keyboard | Controller |
|---|---|---|
| Steer | Arrow keys or A / D | Left stick |
| Throttle, brake | Arrow keys or W / S | Right and left trigger |
| Handbrake | Space | Cross or A |
| Camera | C | Triangle or Y |
| Recover (3 second penalty) | R | |
| Pause | Esc | |
| FPS counter, also in the pause menu | F | |
| Shift, manual gearbox | Q / E | Shoulder buttons |

Touch screens have three ways to steer. Choose one in the menu or during a pause; the game remembers it.

- **Buttons**: arrows and pedals on the screen
- **Stick**: press the circle and slide the finger up for throttle, down for brake and sideways to steer
- **Tilt**: hold the phone sideways and turn it like a steering wheel, with the pedals under your thumbs. Browsers give tilt readings only to pages opened over HTTPS

## Graphics

There are five levels, from Low to Overkill. **Adjust** in the menu and **Advanced graphics** in the pause menu open every setting behind them, such as the view distances of trees, grass and shadows. The picture changes as you move them, and your own settings are kept as a sixth level, Custom.

## Files

| Path | Contents |
|---|---|
| `index.html`, `css/` | Page, menus and HUD |
| `js/game.js` | Game loop, menus, conditions, timing and rival |
| `js/lang.js` | Finnish texts and the language switch. English texts stay where they are used and work as the keys |
| `js/physics.js` | Car physics, the table of cars and the computer driver |
| `js/touch.js` | Touch controls: buttons, stick and tilt |
| `js/track.js`, `js/road.js` | Track geometry: the circuit, and the Pinsiö road that extends it |
| `js/stage.js` | Invents a random track from a seed, in the same form as the Pinsiö data |
| `js/world.js`, `js/country.js` | Scenery: Ahvenisto, and the fields, farms and forest of Pinsiö and the random tracks |
| `js/flora.js` | Trees, grass and flowers |
| `js/gfx.js`, `js/fx.js` | Rendering, dust, spray and weather |
| `js/look.js` | Graphics settings: what each level sets, and the panel where every setting can be changed |
| `js/overkill.js` | The heavier effects: soft shadows, ambient occlusion with bounced light, contact shadows and temporal anti-aliasing |
| `js/car.js`, `js/classics.js` | The modern car and what all cars share, and the two older cars |
| `js/audio.js` | Sound, with an engine voice for each car |
| `data/`, `tex/` | Track data, models and textures |
| `tools/` | Tests and the scripts that build the Pinsiö track, see [tools/README.md](tools/README.md) |

## Sources and licences

The game uses open data and models from OpenStreetMap, the National Land Survey of Finland, Natural Resources Institute Finland, Poly Haven, Microsoft Rocketbox and Khronos, among others. [LICENSES.txt](LICENSES.txt) lists them all with their terms; keep that file with any copy of the game.

Crews and sponsors are invented. The game is not affiliated with the circuit. The roads in Pinsiö are ordinary public roads, so race only in the game.
