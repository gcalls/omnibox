import mio from '../../lib/mio';
import express from 'express';
import crypto from 'crypto';
import qs from 'qs';

module.exports = (app) => {

	const router = express.Router();

	const hasCredentials = (req, res, next) => {
		return (req.headers['x-mio-clientid'] && req.headers['x-mio-securesecret'])
			? next() : res.status(403).json({ success: false, error: 'Invalid Mio API credentials' });
	};

	router.route('/get-investor-by-phone')
		.get(async (req, res) => {
			const { cell_phone } = req.query;
			if (!cell_phone) { res.status(400).json({ success: false, error: 'Invalid input' }); }
			const client_id = req.headers['x-mio-clientid'];
			const secure_secret = req.headers['x-mio-securesecret'];
			const hash = crypto.createHash('sha256').update(`${client_id}${cell_phone}${secure_secret}`).digest('hex');
			try {
				const response = await mio.request({
					url: '/api-get-investor-by-phone',
					data: qs.stringify({ client_id, cell_phone, hash })
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});

	app.use('/api/mio', hasCredentials, router);

};
