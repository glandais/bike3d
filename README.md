# bike3d

A 3D track or road bike (three.js, TypeScript), merging
[bikegeometry](https://github.com/glandais/bikegeometry) and
[bikegearing](https://github.com/glandais/bikegearing):

- **Geometry**: the bike is rebuilt live from its stack, reach, angles...
- **Road drivetrain**: groupsets of the market, shifts link by link, with the
  up and down arrows (cassette), left and right (chainrings)
- **Presets**: ten real track and road bikes, from their published charts
- **Fixed gear chain**: simulation of the chain of the track bike, link by link
- **Chainring finder**: chainrings, sprockets and chains which fit a chainstay;
  a click puts them on the bike

```sh
npm install
npm run dev     # local server
npm test        # Node >= 22.18; SLOW=1 npm test: every case of the chain, 4 minutes
npm run build   # type check and build to dist/
```

- `src/geometry.ts`: 2D geometry of the bike, without any rendering
- `src/presets.ts`: real bikes
- `src/groupsets.ts`: road drivetrains of the market
- `src/sim/`: drivetrains. `fixed.ts` puts the chain of `dynamics/` on the track
  bike, link by link: mass, stiffness, contact with the teeth, friction. `road/`
  has the derailleurs, and the chain which goes from a sprocket to another
- `src/finder/`: chainring finder
- `src/bike/`: procedural 3D parts, `track/` and `road/`, in mm
- `src/view/`: studio, camera
- `src/main.ts`, `src/state.ts`, `src/ui/`: state and controls

Pushes to `main` are deployed by GitHub Actions (Settings > Pages > Source: GitHub Actions).
