import express from 'express';
import to from 'await-to-js';
import access from '../lib/access';
import admin from '../config/admin';
import EndpointModel from '../model/endpoint';
import DataObjectParser from 'dataobject-parser';
import Promise from 'bluebird';
import axios from 'axios';

module.exports = (app, db) => {

	const router = express.Router();
	
	const signedIn = (req, res, next) => req.session.user ? next() : res.redirect('/signin');
	// const Endpoint = new EndpointModel(db);

	router.route('/')
		.get(signedIn, async (req, res) => {
			//huspot
			let [error, response] = await to(access.request({
				url: '/hubspots',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const hubspots = response.data.success ?
				response.data.result.map((item) => ({ ...item, retrievedAt: new Date(item.retrievedAt), renewedAt: new Date(item.renewedAt) }))
				: [];
			//nhanh
			[error, response] = await to(access.request({
				url: '/nhanhs',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const nhanhs = response.data.success ? response.data.result : [];
			//vietguy
			[error, response] = await to(access.request({
				url: '/vietguys',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const vietguys = response.data.success ? response.data.result : [];
			//mio
			[error, response] = await to(access.request({
				url: '/mios',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const mios = response.data.success ? response.data.result : [];
			//FPT
			[error, response] = await to(access.request({
				url: '/fpts',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const fpts = response.data.success ? response.data.result : [];
			//others
			[error, response] = await to(access.request({
				url: '/integrators',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const integrators = response.data.success ? response.data.result : [];
			//sapo
			[error, response] = await to(access.request({
				url: '/sapos',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const sapos = response.data.success ? response.data.result : [];
			//nexmo
			[error, response] = await to(access.request({
				url: '/nexmos',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const nexmos = response.data.success ? response.data.result : [];
			
			//remove data endpoint
			// let endpoints = await Endpoint.queryByFields({});
			// endpoints = endpoints.map((endpoint) => ({
			// 	...endpoint,
			// 	parameters: DataObjectParser.untranspose(endpoint.parameters)
			// }));

			[error, response] = await to(access.request({
				url: '/integration/endpoints/?all=true',
				method: 'GET'
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const endpoints = response.data.success ? response.data.result : [];

			return res.render('index', { hubspots, nhanhs, vietguys, integrators, sapos, endpoints, mios, fpts, nexmos });
		});


	router.route('/signin')
		.get((req, res) => res.render('signin'))
		.post(async (req, res) => {
			const { username, password } = req.body;
			if (!username || !password) { return res.status(400).json({ success: false }); }
			if (username !== admin.username || password !== admin.password) { return res.status(400).json({ success: false }); }
			req.session.user = { username, password };
			return res.json({ success: true });
		});

	//1. move integration to admin page
	//2. back old integration to test api versioning
	router.route('/endpoint')
		.post(async (req, res) => {
			try {
				const { parameters } = req.body;
				const data = Object.assign({}, req.body, { parameters: DataObjectParser.transpose(parameters).data() });
				// const result = await Endpoint.create(data);
				//call access save endpoint in 3rd
				let result = await access.request({
					url: '/integration/endpoint',
					method: 'POST',
					data
				}).then(response => response.data)
				return res.json({ success: true, result });
			} catch (error) {
				return res.status(400).json({ success: false, error: error.message });
			}
		});

	router.route('/endpoint/:id')
		.put(async (req, res) => {
			try {
				const { parameters } = req.body;
				const data = Object.assign({}, req.body, { parameters: DataObjectParser.transpose(parameters).data() });
				// const result = await Endpoint.update(req.params.id, data);
				//call access save endpoint in 3rd
				let result = await access.request({
					url: `/integration/endpoint/${req.params.id}`,
					method: 'PUT',
					data
				}).then(response => response.data)
				return res.json({ success: true, result });
			} catch (error) {
				return res.status(400).json({ success: false, error: error.message });
			}
		})
		.delete(async (req, res) => {
			try {
				// await Endpoint.delete(req.params.id);
				//call access save endpoint in 3rd
				let result = await access.request({
					url: `/integration/endpoint/${req.params.id}`,
					method: 'DELETE'					
				}).then(response => response.data)
				return res.json({ success: true, result });
			} catch (error) {
				return res.status(400).json({ success: false, error: error.message });
			}
		});

	
	// router.route('/getToken')
	// 	.post(async (req,res) => {
	// 		var token = req.body.token;
	// 		await axios.get(token)
	// 		.then(function (response) {
	// 			return res.json({success: true,result : response.data.access_token});
	// 		})
	// 		.catch(function (error) {
	// 			return res.status(400).json({ success: false, error: error.message });
	// 		});
	// 	})
	
	// router.route('/getFieldsIntegrator')
	// 	.post(async (req,res) => {
	// 		var id = req.body.id;
	// 		var uri = 'integrator/'+id;

	// 		let [error, response] = await to(access.request({
	// 			url: uri,
	// 			method: 'GET'
	// 		}));
	// 		if (error) {
	// 			return res.status(error.response.status).json(error.response.data);
	// 		}
	// 		const integrators = response.data.success ? response.data.result : [];
	// 		return res.json({success: true,result : integrators});
	// 	})

	app.use(router);

};
