// b-omnibox: 1 tiến trình, 1 domain (integrate.gcalls.co), prefix theo SIP domain.
//
//   GET  /healthz                      → kiểm tra sống (CI smoke test, Cloud Run)
//   *    /:sipDomain/mobile/*          → API mobile (m-mobile-service cũ) – đang chuyển Keycloak → Firebase Auth
//   *    /:sipDomain/*                 → integrate (m-integrate-service cũ)
//   *    /*                            → integrate, giữ đường dẫn cũ cho callback OAuth / webhook đã đăng ký với bên thứ ba
import express from 'express';
import integrateApp from '../integrate/app';

const app = express();
app.disable('x-powered-by');

const started = new Date().toISOString();
app.get('/healthz', (req, res) => {
	res.json({ ok: true, service: 'b-omnibox', started, commit: process.env.GIT_COMMIT || null });
});

// SIP domain hợp lệ: chữ thường, số, '-', '.', có ít nhất 1 dấu chấm (vd. gcalls.vn)
const SIP_DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
app.param('sipDomain', (req, res, next, value) => {
	const v = String(value || '').toLowerCase();
	if (!SIP_DOMAIN.test(v)) return next('route');
	req.sipDomain = v;
	next();
});

// Mobile: tạm trả 503 cho tới khi xong micro-task Firebase Auth (thay keycloak.protect + Redis session)
app.use('/:sipDomain/mobile', (req, res) => {
	res.status(503).json({ success: false, message: 'mobile API đang chuyển sang Firebase Authentication', sipDomain: req.sipDomain });
});

app.use('/:sipDomain', integrateApp);
app.use('/', integrateApp);

process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err && err.message ? err.message : err));

const port = Number(process.env.PORT) || 8080;
app.listen(port, () => console.log(`b-omnibox listening on :${port}`));

export default app;
