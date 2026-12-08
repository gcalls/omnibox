import to from 'await-to-js';
import nhanh from '../../lib/nhanh';
import express from 'express';
import qs from 'qs';
import crypto from 'crypto';

module.exports = (app) => {

	const router = express.Router();

	const hasAPIKey = (req, res, next) => {
		return (req.headers['x-apiusername'] && req.headers['x-secretkey'])
			? next() : res.status(403).json({ success: false, error: 'Invalid Nhanh API credentials' });
	};

	router.route('/customer/search')
		.get(async (req, res) => {
			const apiUsername = req.headers['x-apiusername'];
			const secret = req.headers['x-secretkey'];
			const data = JSON.stringify({ mobile: req.query.mobile || '' });
			let checksum = crypto.createHash('md5').update(`${secret}${data}`).digest('hex');
			checksum = crypto.createHash('md5').update(`${checksum}${data}`).digest('hex');
			let [error, response] = await to(nhanh.request({
				url: `/api/customer/search`,
				data: qs.stringify({ version: '1.0', apiUsername, data, checksum })
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	app.use('/api/nhanh', hasAPIKey, router);

};
