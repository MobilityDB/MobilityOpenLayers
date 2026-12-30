# MobilityOpenLayers

The OpenLayers viewer of the MobilityDB ecosystem: moving objects drawn over OpenStreetMap, each
position computed by [MEOS.js](https://github.com/MobilityDB/MEOS.js) at the clock of the page.

The page holds every trip as a MEOS.js temporal point and asks MEOS for its position at each tick
of the clock (`positionAt` of `meos.js/viewer`); it computes no position of its own. The trips come
from one of two sources:

- **A file** — `public/data/trips.hexwkb`, one trip per line in hex WKB, SRID 4326.
- **A MobilityAPI collection** — with `?cid=<collection>`, the moving features of that collection of
  [MobilityAPI](https://github.com/MobilityDB/MobilityAPI), read from its `tgsequence` resources.

## Run

```bash
npm run meosjs      # vendor/meos.js, some minutes the first time
npm install
npm run data        # writes public/data/trips.hexwkb from MobilityDB's BerlinMOD trips
npm run dev         # serves the page; open the address it prints
```

The page uses a MEOS.js newer than its last release, which `npm run meosjs` builds with Docker into
`vendor/meos.js`, once for each commit `tools/build_meosjs.sh` names.

`npm run data` reads `meos/examples/data/berlinmod_trips.csv` of MobilityDB (SRID 3857) and has
MEOS.js transform it once to SRID 4326. `node tools/prepare_trips.mjs <path-or-url>` reads another
file of the same layout.

To show a MobilityAPI collection, open the page with `?cid=<collection>`. The dev and preview
servers proxy `/collections` to MobilityAPI at `http://localhost:8088`, or at `MFAPI_ORIGIN`:

```bash
MFAPI_ORIGIN=http://localhost:8088 npm run dev
```

## Check

```bash
npm test            # every trip of the file decodes and positionAt answers its first and
                    # last positions as its MF-JSON states them; the same trips, given as
                    # the documents a MobilityAPI collection answers, read back as the same
                    # trips (no server needed)
npm run build       # type-checks and builds the page into dist/
```
