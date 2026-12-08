import to from 'await-to-js';
import access from '../../lib/access';
import express from 'express';
import { getToken, refreshOne } from '../../lib/fpt';

module.exports = (app) => {

	const router = express.Router();

	router.route('/')
		.post(async (req, res) => {
			const { idCallcenter, client_id, client_secret, session_id, scope, brand } = req.body;
			if (!idCallcenter || !client_id || !client_secret || !session_id || !scope || !brand) {
				return res.status(400).json({ success: false, error: 'Invalid input' });
			}
			let [error, response] = await to(getToken(req.body));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			const data = Object.assign({}, req.body, response);
			[error, response] = await to(access.request({
				url: `/callcenter/${idCallcenter}/fpt`,
				method: 'POST',
				data
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			res.json(response.data);
			refreshOne(response.data.result);
		});

	router.route('/:id')
		.get(async (req, res) => {
			let [error, response] = await to(access.request({
				url: `/fpt/${req.params.id}`,
				method: 'GET'
			}));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			if (!response.data.success) {
				return res.json(response.data);
			}
			const { idCallcenter } = response.data.result;
			[error, response] = await to(access.request({
				url: `/callcenter/${idCallcenter}/agents/all`,
				method: 'GET'
			}));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			return res.json(response.data);
		})
		.put(async (req, res) => {
			let error, response;
			let data = Object.assign({}, req.body);
			[error, response] = await to(access.request({
				url: `/fpt/${req.params.id}`,
				method: 'PUT',
				data
			}));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			const newdata = response.data.result;
			[error, response] = await to(getToken(newdata));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const newtoken = response;
			[error, response] = await to(access.request({
				url: `/fpt/${req.params.id}`,
				method: 'PUT',
				data: newtoken
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			res.json(response.data);
			refreshOne(response.data.result);
		})
		.delete(async (req, res) => {
			let [error, response] = await to(access.request({
				url: `/fpt/${req.params.id}`,
				method: 'DELETE'
			}));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			return res.json(response.data);
		});

	app.use('/fpt', router);

};
