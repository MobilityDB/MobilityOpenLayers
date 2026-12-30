// Check the data path of the page in Node, through the functions the page uses
// (meos.js/viewer):
// - every trip of public/data/trips.hexwkb is read, and the position the page
//   draws at the first and last timestamps of a trip is the first and last
//   coordinates of the trip's MF-JSON, a second way to read the same instants;
// - the moving features of a MobilityAPI collection, given as the
//   TemporalGeometrySequence documents MobilityAPI answers (the MF-JSON of each
//   sequence with its id, the features in pages of a hundred), read back as the
//   same trips.
//
//   node tools/check_trips.ts [path-of-a-trips.hexwkb]

import { readFileSync } from 'node:fs';
import { initMeos, type TGeomPoint } from 'meos.js';
import { positionAt, tgeompointsFromCollection, tgeompointsFromHexWKB } from 'meos.js/viewer';

const DATA = process.argv[2] ?? new URL('../public/data/trips.hexwkb', import.meta.url);

await initMeos();
let failures = 0;
const fail = (what: string) => { failures++; console.log(`FAILED: ${what}`); };

const trips = tgeompointsFromHexWKB(readFileSync(DATA, 'utf8'));
const same = (a: [number, number] | null, b: number[]) =>
	a !== null && Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

trips.forEach((trip: TGeomPoint, i: number) => {
	if (trip.SRID() !== 4326)
		fail(`trip ${i}: SRID ${trip.SRID()}, not 4326`);
	const mf = JSON.parse(trip.asMFJSON(0, 0, 15, null));
	const seqs = mf.sequences ?? [mf];
	const first = seqs[0].coordinates[0];
	const lastSeq = seqs[seqs.length - 1].coordinates;
	const last = lastSeq[lastSeq.length - 1];
	if (!same(positionAt(trip, trip.startTimestamptz()), first))
		fail(`trip ${i}: the position at its first timestamp`);
	if (!same(positionAt(trip, trip.endTimestamptz()), last))
		fail(`trip ${i}: the position at its last timestamp`);
	if (!(first[0] > -180 && first[0] < 180 && first[1] > -90 && first[1] < 90))
		fail(`trip ${i}: a position outside longitude and latitude`);
});

/* The documents a MobilityAPI collection answers for the same trips */
const docs = new Map<string, unknown>();
const PAGE = 100;
for (let from = 0; from < trips.length; from += PAGE) {
	const features = trips.slice(from, from + PAGE).map((_, i) => ({ id: from + i + 1 }));
	const page = (after: number) => `/collections/c/items${after ? `?after=${after}` : ''}`;
	const next = from + PAGE < trips.length ? [{ rel: 'next', href: page(from + PAGE) }] : [];
	docs.set(page(from), { features, links: next });
}
trips.forEach((trip, i) => {
	const mf = JSON.parse(trip.asMFJSON(0, 0, 15, null));
	const members = (mf.sequences ?? [mf]).map((s: object, k: number) =>
		({ ...mf, sequences: undefined, ...s, type: 'MovingPoint', id: k + 1 }));
	docs.set(`/collections/c/items/${i + 1}/tgsequence`,
		{ type: 'TemporalGeometrySequence', geometrySequence: members });
});
const fromApi = await tgeompointsFromCollection('', 'c', async url => {
	if (!docs.has(url)) throw new Error(`no document for ${url}`);
	return docs.get(url);
});
if (fromApi.length !== trips.length)
	fail(`${fromApi.length} trips read from the collection, ${trips.length} in the file`);
fromApi.forEach((trip, i) => {
	if (i < trips.length && trip.asText() !== trips[i].asText())
		fail(`trip ${i}: read from the collection as another trip`);
});

console.log(`${trips.length} trips from the file, ${fromApi.length} from the collection; ` +
	`${failures} failed`);
process.exit(failures ? 1 : 0);
