/**
 * MobilityOpenLayers: the trips of a file (public/data/trips.hexwkb, written by
 * tools/prepare_trips.mjs) or, with ?cid=<collection>, the moving features of a
 * MobilityAPI collection, drawn over OpenStreetMap with OpenLayers. MEOS.js
 * holds every trip as a temporal point and computes its position at the clock;
 * the page moves the clock and draws what MEOS answers.
 */

import 'ol/ol.css';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import OSM from 'ol/source/OSM';
import MultiPoint from 'ol/geom/MultiPoint';
import { Circle, Fill, Stroke, Style } from 'ol/style';
import { getVectorContext } from 'ol/render';
import { boundingExtent } from 'ol/extent';
import { useGeographic } from 'ol/proj';
import { initMeos, type TGeomPoint } from 'meos.js';
import { positionAt, tgeompointsFromCollection, tgeompointsFromHexWKB } from 'meos.js/viewer';

/* MEOS.js counts a timestamp in microseconds from the start of 2000 UTC */
const EPOCH_MS = Date.UTC(2000, 0, 1);
const toMs = (us: bigint) => EPOCH_MS + Number(us) / 1000;

const statusEl = document.getElementById('status')!;
const clockEl = document.getElementById('clock')!;
const scrub = document.getElementById('scrub') as HTMLInputElement;
const playBtn = document.getElementById('play')!;
const speedSlider = document.getElementById('speed') as HTMLInputElement;

async function loadTrips(): Promise<TGeomPoint[]> {
	const cid = new URLSearchParams(location.search).get('cid');
	if (cid)
		return tgeompointsFromCollection('', cid);
	const url = `${import.meta.env.BASE_URL}data/trips.hexwkb`;
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}; run "npm run data" first`);
	return tgeompointsFromHexWKB(await res.text());
}

async function main() {
	useGeographic();
	statusEl.textContent = 'loading MEOS…';
	await initMeos();
	statusEl.textContent = 'reading trips…';
	const trips = await loadTrips();
	const spans = trips.map(t => [t.startTimestamptz(), t.endTimestamptz()] as const);
	const start = spans.reduce((m, s) => (s[0] < m ? s[0] : m), spans[0][0]);
	const end = spans.reduce((m, s) => (s[1] > m ? s[1] : m), spans[0][1]);
	const length = end - start;
	statusEl.textContent = `${trips.length} trips`;

	const map = new Map({
		target: 'map',
		layers: [new TileLayer({ source: new OSM() })],
		view: new View({ center: [0, 0], zoom: 2 }),
	});
	const firsts = trips.map((t, i) => positionAt(t, spans[i][0]))
		.filter((c): c is [number, number] => c !== null);
	if (firsts.length)
		map.getView().fit(boundingExtent(firsts), { padding: [60, 60, 60, 60] });

	/* An empty layer whose rendering draws the positions of the clock */
	const positions = new VectorLayer({ source: new VectorSource() });
	map.addLayer(positions);
	const style = new Style({
		image: new Circle({
			radius: 4,
			fill: new Fill({ color: 'rgba(23, 120, 190, 0.9)' }),
			stroke: new Stroke({ color: 'white', width: 1 }),
		}),
	});

	let clock = start;
	let playing = true;
	let last = performance.now();
	playBtn.addEventListener('click', () => {
		playing = !playing;
		playBtn.textContent = playing ? 'pause' : 'play';
	});
	scrub.addEventListener('input', () => {
		clock = start + (length * BigInt(scrub.value)) / 1000n;
	});

	positions.on('postrender', event => {
		const now = performance.now();
		if (playing) {
			clock += BigInt(Math.round((now - last) * 1000 * Number(speedSlider.value)));
			if (clock > end) clock = start;
		}
		last = now;
		scrub.value = String(length > 0n ? ((clock - start) * 1000n) / length : 0n);
		clockEl.textContent = new Date(toMs(clock)).toISOString()
			.replace('T', ' ').replace(/\.\d+Z$/, ' UTC');
		const coords: [number, number][] = [];
		trips.forEach((trip, i) => {
			if (clock < spans[i][0] || clock > spans[i][1]) return;
			const c = positionAt(trip, clock);
			if (c) coords.push(c);
		});
		const context = getVectorContext(event);
		context.setStyle(style);
		context.drawGeometry(new MultiPoint(coords));
		map.render();
	});
	map.render();
}

main().catch(err => {
	statusEl.textContent = String(err);
	console.error(err);
});
