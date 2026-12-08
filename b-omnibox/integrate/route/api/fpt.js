import express from 'express';
import { client } from '../../lib/fpt';

module.exports = (app) => {

	const router = express.Router();

	const hasCredentials = (req, res, next) => {
		return (req.headers['x-fpt-accesstoken'])
			? next() : res.status(403).json({ success: false, error: 'Invalid FPT SMS API credentials' });
	};

	router.route('/push-brandname-otp')
		.post(async (req, res) => {
			const access_token = req.headers['x-fpt-accesstoken'];
			const { session_id, brand, phone, message } = req.body;
			if (!session_id || !brand || !phone || !message) { res.status(400).json({ success: false, error: 'Invalid input' }); }
			const data = {
				access_token, session_id,
				BrandName: brand,
				Phone: phone,
				Message: new Buffer(message).toString('base64')
			};
			try {
				const response = await client.request({
					url: '/api/push-brandname-otp',
					method: 'POST',
					data
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.use('/api/fpt', hasCredentials, router);

};
