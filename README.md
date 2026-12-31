# bike3d

[![Pages](https://github.com/glandais/bike3d/actions/workflows/pages.yml/badge.svg)](https://github.com/glandais/bike3d/actions/workflows/pages.yml)

A 3D track or road bike in the browser, built entirely by code: choose each of
its parts, change its geometry, put a rider on it, shift gears and watch the chain
move link by link.

**[Open the live demo](https://glandais.github.io/bike3d/)**

[![A road bike with its rider and its settings](docs/road.jpg)](https://glandais.github.io/bike3d/#8VXG)

It runs on computers and phones, in any browser with WebGL 2.

## Features

### Bikes

Ten real track and road bikes, with the geometry of their published charts, and
drawn like the real ones: frame, fork, seatpost, cockpit. Two custom bikes, one for
the track and one for the road, are a base for your own. The paint can be changed.

![The ten bikes](docs/bikes.jpg)

### Configurator

The **Parts** tab lists what is on the bike. Each part opens the ones which fit,
with its settings, while the camera goes closer to it.

- Frame and fork, handlebar, stem, saddle, seatpost, wheels, crankset, pedals;
  groupset, cassette and rear derailleur on the road; gear and chain on the track
- The parts are the ones of the ten bikes and of the custom ones. What does not fit
  is listed apart, with the reason: a quill stem, a seat tube with its own shape, no brake
  levers, a cog too big for the derailleur…
- Another frame keeps the parts which fit it, and tells which ones it replaced
- The 2×12 Di2 groupsets of Shimano share their cranksets, cassettes and rear
  derailleurs, and so do the 2×12 AXS ones of SRAM

![Choice of a handlebar](docs/parts.jpg)

### Geometry

- The bike is rebuilt live from its stack, reach, angles, chainstay, fork,
  tires and cranks
- Saddle height, from the bottom bracket to the top of the saddle
- Cockpit: spacers, length and angle of the stem, width, reach and flare of the
  bar; a drop bar, a flat bar, or a stem and a bar in one piece of carbon. Each
  bike only offers what its frame accepts
- Wheelbase, trail, front center and other deduced values, with warnings when
  something does not fit
- A **?** beside each field explains it, and what each dimension does to the
  handling of the bike
- Housings and hoses routed like on the real bikes, which bend like elastic rods
  and lie on the frame: when it changes, they are cut again

![Geometry of a bike, with the help of a field](docs/geometry.jpg)

### Rider

The **Rider** tab puts a cyclist on the bike, who sits on the saddle, holds the bar
and pedals, whatever the dimensions.

![Positions of the rider](docs/rider.jpg)

- Hands on the tops, on the hoods or in the drops; on the hoods with level
  forearms, or with the forearms on the tops; and on the grips of a flat bar
- The trunk leans more or less, as far as the arms allow it, and the elbows
  follow
- Usual positions: touring, courier, endurance, sport, drops, aero
- The height which suits the saddle, or another one; the bend of the knees tells
  whether the saddle is well set
- Helmet, glasses, jersey with its zip and its pockets, shorts and socks;
  the bands of the clothes have the color of the bike
- The body sits on the chosen saddle: its flesh takes the shape of the top, and
  the thighs go around the nose
- Shoes which suit the pedals: after the Shimano RC910 with SPD-SL ones, its
  RX910 with lugs with SPD ones, and without a cleat in toe clips

### Drivetrain

The chain is simulated physically on every bike: mass, stiffness, friction and
contact with the teeth. The tension of both runs is shown beside the speed, and
**Chain load and geometry lines**, in the **Simulation** tab, colors each link by
the force it carries. The frame and the wheels can be hidden, to see it better.

#### Road

- 15 groupsets of Shimano, SRAM and Campagnolo, from 2×8 to 2×13 and 1×13, with
  their chainrings and cassettes
- Sprung cage of the rear derailleur, and freewheel
- Shifts simulated link by link: the derailleurs push the chain sideways, and it
  climbs or falls where the teeth match, without going through the others
- GPS computer on the handlebar, after the Garmin Edge 520, with the speed, the
  cadence, the distance and the power of the legs, without wind
- Rear derailleurs shaped after the real ones, with their cable, wire or battery

![Rear derailleurs](docs/derailleurs.jpg)

![Rear derailleur and cassette on the bike](docs/derailleur.jpg)

#### Fixed gear

- Chainring, sprocket, number of links and wear of the chain; skid patches
- The wheel slides in the track ends to tighten the chain; **Tighten** also
  changes the number of links when that is not enough

![Chain of the track bike](docs/chain.jpg)

### Cadence, or power and slope

With **Effort**, in the **Simulation** tab, the rider either holds a cadence on
the flat, or gives a power on a slope: the speed then comes from the gear, the
weight, the air and the tires, with the inertia of the bike and of its wheels.

- The legs push up to 115 rpm: then a road bike freewheels, and a fixed gear is
  held back, which pulls the lower run
- A gear too hard for the slope stops the bike
- The road bike can shift by itself, to keep a good cadence

### Chainring finder

For the track bike, in the page **Gear and chain** of the **Parts** tab:
chainrings, sprockets and chains which fit a chainstay, so that several gears work
with a single chain. A click puts a gear on the bike.

![Chainring finder](docs/finder.jpg)

### Photos and videos

The camera button, or `C`, only leaves the bike and a frame: 16:9, 3:2, 1:1, 4:5
or 9:16.

- Photo: a long exposure up to 4K (.png), with soft shadows and a depth of field;
  the wheels are blurred when the bike rides
- Video: up to 1080p (.mp4, or .webm when the browser cannot), of a whole turn
  around the bike in 5 to 30 s, which loops, or with the camera moved by hand. The
  gears, the cadence and the slow motion still work meanwhile

![Photo mode](docs/photo.jpg)

### Export

The **Export** tab of the settings makes files of the bike as it is shown.

The DXF drawing is in mm at 1:1: side, front, rear and top views in first-angle
projection, without the hidden lines. The parts, the axes and the dimensions have
their own layers. The dimensions of the geometry and the overall sizes can be left
out.

The glTF model (.glb) is in metres, with its materials. Each part is a node, and
the wheels, the cranks and the pedals turn around their own origin.

### Sharing

The address of the page always describes what is shown: bike, parts, rider,
drivetrain, gear, camera, display and finder. The link button copies it. Only what
differs from the closest known bike is written, so a link is short: `#A` is a
Specialized Tarmac, and the default bike, the Look 875, needs nothing.

### Languages

English and French: the one of the browser at first, then the one chosen with
**Language**, in the **Simulation** tab. It is not in the shared links.

## Controls

| Action                    | Control                         |
| ------------------------- | ------------------------------- |
| Turn around the bike      | Drag                            |
| Move the view             | Right button, or two fingers    |
| Turn around another point | Double click on the bike        |
| Zoom                      | Mouse wheel or pinch            |
| Harder, easier gear       | `↑`, `↓` (road bike)            |
| Small, big chainring      | `←`, `→` (road bike)            |
| Views, in their order     | `1` to `8`                      |
| Follow a link             | **Chain** view                  |
| Pause                     | `P` or `Space`                  |
| Slow motion               | **Time** slider                 |
| Exact value               | Click on the number of a slider |
| Photos and videos         | `C`, `Esc` to leave             |
| Undo, redo                | `Ctrl+Z`, `Ctrl+Shift+Z`        |
| These shortcuts           | `?`                             |

## Development

Needs Node 22.18 or later.

```sh
npm install
npm run dev        # local server
npm test           # SLOW=1 npm test: every case of the chain, 4 minutes
npm run typecheck
npm run build      # type check and build to dist/
npm run preview    # local server of dist/
```

Made with [three.js](https://threejs.org/), TypeScript and
[Vite](https://vite.dev/). No 3D model of a bike is loaded: each part is computed,
in mm. Only the body of the rider is a model, see [credits](#credits).

`src/main.ts` starts the site and links all that follows.

**State and rules**, without any rendering

- `src/state.ts`: state of the site
- `src/geometry.ts`: 2D geometry of the bike
- `src/presets.ts`, `src/groupsets.ts`: real bikes, and road drivetrains of the
  market
- `src/parts.ts`: the parts which can be chosen, and what fits together
- `src/cockpit.ts`: stems and bars, and what each bike accepts; `src/saddle.ts`:
  saddle height; `src/rider.ts`: positions and height of the rider
- `src/share/`: state of the site in a link; the links already shared have to stay
  valid
- `src/finder/`: chainring finder

**Simulation**: `src/sim/`

- `fixed.ts` puts the chain of `dynamics/` on the track bike, `road/` the one of the
  road bike, with the derailleurs and the shifts; both have the same solver
- `effort.ts` is what the rider and the slope do
- `simulation.ts` runs them in a worker, beside the page

**3D parts**: `src/bike/`

- `track/` and `road/`, then the real bikes: each one has its own directory,
  `metal/` and `carbon/` have what they share
- `sculpt.ts` makes the forged and moulded parts from distance fields, and
  `stand-ins.ts` the lighter meshes which are drawn instead of the parts
- `rider/`: position (`pose.ts`), palms on each bar (`grips.ts`), on which the
  fingers then close (`mhr/fingers.ts`), helmet (`helmet.ts`), whose straps lie on
  the skin (`skull.ts`), glasses (`gear.ts`), and shoes (`shoes.ts`), cut in layers
  by `peel.ts`
- `rider/mhr/`: the body: its skeleton, the inverse kinematics which put it on the
  bike, and its skin. `node tools/rider/bake.ts <folder of humanLab>` makes its
  file from the ones of Human Lab, and cuts the clothes in the skin

**Image and page**

- `src/view/`: studio, camera, long exposure when nothing moves. `assembly.ts`
  builds a new bike part after part; for 60 images per second on a phone,
  `lighter.ts` merges the meshes and `resolution.ts` draws fewer pixels when the
  phone is too slow; `frame.ts` and `film.ts` are for the photos and the videos
- `src/ui/`: controls, undo and layout. `configurator.ts` shows the parts,
  `progress.ts` tells what is computed, and `panel.ts` keeps the panels apart, and
  tells the camera what they hide
- `src/cad/`: `outlines.ts` finds the visible lines of the meshes, `drawing.ts`
  places the views and their dimensions, `dxf.ts` writes the file; `model.ts` makes
  the glTF model
- `src/i18n/`: texts of the site, a file for each language; a missing text does not
  compile

Pushes to `main` are tested, then deployed on GitHub Pages by
[GitHub Actions](.github/workflows/pages.yml).

## Credits

The body of the rider is [MHR](https://github.com/facebookresearch/MHR), copyright
Meta Platforms, Inc., as prepared by
[Human Lab](https://github.com/ndr3svt/humanLab) of Andres Villa Torres: both are
under the [Apache License 2.0](public/licenses/Apache-2.0.txt), and were
[modified](public/licenses/NOTICE.txt). This person does not exist.

## Related projects

bike3d merges two earlier projects:

- [bikegeometry](https://github.com/glandais/bikegeometry): 2D geometry of a bike
  ([demo](https://glandais.github.io/bikegeometry/))
- [bikegearing](https://github.com/glandais/bikegearing): drivetrain simulator
  and chainring finder ([demo](https://glandais.github.io/bikegearing/))

Not affiliated with the makers of the bikes and groupsets, whose names are used
only to describe them. Values which they do not publish are assumed.
