// Smoke test: gọi /healthz (BASE_URL mặc định http://localhost:8080)
const base = process.env.BASE_URL || 'http://localhost:8080';
(async () => {
	for (let i = 0; i < 30; i++) {
		try {
			const r = await fetch(`${base}/healthz`, process.env.ID_TOKEN ? { headers: { Authorization: `Bearer ${process.env.ID_TOKEN}` } } : {});
			const j = await r.json();
			if (r.ok && j.ok) { console.log('healthz OK', JSON.stringify(j)); process.exit(0); }
			console.log('healthz', r.status);
		} catch (e) { console.log('chờ server…', e.message); }
		await new Promise((s) => setTimeout(s, 2000));
	}
	console.error('healthz FAIL'); process.exit(1);
})();
