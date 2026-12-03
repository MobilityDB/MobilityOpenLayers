import { defineConfig } from 'vite';

// The page calls a MobilityAPI tier same-origin when ?cid= names a collection;
// the dev server proxies its paths to the tier (default http://localhost:8088,
// override with MFAPI_ORIGIN).
const origin = process.env.MFAPI_ORIGIN ?? 'http://localhost:8088';

export default defineConfig({
	server: { proxy: { '/collections': { target: origin, changeOrigin: true } } },
	preview: { proxy: { '/collections': { target: origin, changeOrigin: true } } },
	// meos.js ships its own wasm, resolved at runtime
	optimizeDeps: { exclude: ['meos.js'] },
});
