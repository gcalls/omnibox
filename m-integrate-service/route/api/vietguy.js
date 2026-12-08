import vietguy from '../../lib/vietguy';
import express from 'express';

module.exports = (app) => {

	const router = express.Router();

	const hasCredentials = (req, res, next) => {
		return (req.query.u && req.query.pwd && req.query.from)
			? next() : res.status(403).json({ success: false, error: 'Invalid Vietguy API credentials' });
	};

	router.route('/sms')
		.get(async (req, res) => {
			if (!req.query.phone || !req.query.sms) { res.status(400).json({ success: false, error: 'Invalid input' }); }
			try {
				const response = await vietguy.request({
					url: '/api/',
					method: 'GET',
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});

	app.use('/api/vietguy', hasCredentials, router);

};
