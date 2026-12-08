import to from 'await-to-js';
import axios from 'axios';
import express from 'express';
import https from 'https';
import Promise from 'bluebird';

module.exports = (app) => {

	const router = express.Router();

	const hasAPIKey = (req, res, next) => {
		return (req.headers['x-sapo-access-token'] && req.headers['x-sapo-tenant'])
			? next() : res.status(403).json({ success: false, error: 'Invalid Sapo API credentials' });
	};

	router.route('/customers')
		.get(async (req, res) => {
			const token = req.headers['x-sapo-access-token'];
			const tenant = req.headers['x-sapo-tenant'];
			let [error, response] = await to(axios.request({
				url: `https://${tenant}.mysapogo.com/admin/customers.json`,
				method: 'GET',
				params: req.query,
				headers: { 'X-Sapo-Access-Token': token },
				httpsAgent: new https.Agent({ rejectUnauthorized: false })
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	router.route('/customers/note')
		.post(async (req, res) => {
			console.log('/customers/note', req.body)
			const {customerId ,accountId, content} = req.body;
			const token = req.headers['x-sapo-access-token'];
			const tenant = req.headers['x-sapo-tenant'];
			let [error, response] = await to(axios.request({
				url: `https://${tenant}.mysapogo.com/admin/customers/${customerId}/notes.json`,
				method: 'POST',
				headers: { 'X-Sapo-Access-Token': token, 'X-Sapo-AccountId': accountId },
				data: { content },
				httpsAgent: new https.Agent({ rejectUnauthorized: false })
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	router.route('/accounts')
		.get(async (req, res) => {
			const token = req.headers['x-sapo-access-token'];
			const tenant = req.headers['x-sapo-tenant'];
			let [error, response] = await to(axios.request({
				url: `https://${tenant}.mysapogo.com/admin/accounts.json`,
				method: 'GET',
				params: req.query,
				headers: { 'X-Sapo-Access-Token': token },
				httpsAgent: new https.Agent({ rejectUnauthorized: false })
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	router.route('/accounts/:id')
		.get(async (req, res) => {
			const token = req.headers['x-sapo-access-token'];
			const tenant = req.headers['x-sapo-tenant'];
			let [error, response] = await to(axios.request({
				url: `https://${tenant}.mysapogo.com/admin/accounts/${req.params.id}.json`,
				method: 'GET',
				headers: { 'X-Sapo-Access-Token': token },
				httpsAgent: new https.Agent({ rejectUnauthorized: false })
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	router.route('/orders')
		.get(async (req, res) => {
			const token = req.headers['x-sapo-access-token'];
			const tenant = req.headers['x-sapo-tenant'];
			let [error, response] = await to(axios.request({
				url: `https://${tenant}.mysapogo.com/admin/orders.json`,
				method: 'GET',
				params: req.query,
				headers: { 'X-Sapo-Access-Token': token },
				httpsAgent: new https.Agent({ rejectUnauthorized: false })
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	app.use('/api/sapo', hasAPIKey, router);

};
