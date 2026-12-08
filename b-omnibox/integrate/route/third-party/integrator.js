import to from 'await-to-js';
import access from '../../lib/access';
import express from 'express';

module.exports = (app) => {

	const router = express.Router();

	router.route('/')
		.post(async (req, res) => {
			const { idCallcenter, integrator, fields } = req.body;
			if (!idCallcenter || !integrator || !fields) {
				return res.status(400).json({ success: false, error: 'Invalid input' });
			}
			let [error, response] = await to(access.request({
				url: `/callcenter/${idCallcenter}/integrator`,
				method: 'POST',
				data: req.body
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	router.route('/:id')
		.get(async (req, res) => {
			let [error, response] = await to(access.request({
				url: `/integrator/${req.params.id}`,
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
				url: `/integrator/${req.params.id}`,
				method: 'PUT',
				data
			}));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			return res.json(response.data);
		})
		.delete(async (req, res) => {
			let [error, response] = await to(access.request({
				url: `/integrator/${req.params.id}`,
				method: 'DELETE'
			}));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			return res.json(response.data);
		});

	app.use('/integrator', router);

};
