import express from 'express';
import access from '../lib/access';
const {v, _v} = require('../config/backendVersion');

module.exports = (app, logger) => {

	let router = express.Router();

	router.route('/contactgroups')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/contactgroups` :
							`/callcenter/${user.idCallcenter}/contactgroups`,
					method: 'GET',
					//params: req.query
					params: Object.assign(req.query, { versionSchema })
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/contactgroups/search')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/contactgroups/search` :
							`/callcenter/${user.idCallcenter}/contactgroups/search`,
					method: 'GET',
					//params: req.query
					params: Object.assign(req.query, { versionSchema })
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/contactgroup/:id/contacts')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { id } = req.params;
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts` :
							`/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts`,
					method: 'GET',
					//params: req.query
					params: Object.assign(req.query, { versionSchema })
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		})
		.post(async (req, res) => {
			const user = req.session.user;
			var { versionApi, versionSchema } = user.callcenter
			if(!versionSchema){
				versionSchema = _v
			  }
			const { id } = req.params;
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts` :
							`/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts`,
					method: 'POST',
					data: req.body,
					params: { versionSchema }
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		})
		.delete(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { id } = req.params;
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts` :
							`/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts`,
					method: 'DELETE',
					data: req.body,
					params: { versionSchema }
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/contactgroup/:id/contacts/search')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { id } = req.params;
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts/search` :
							`/callcenter/${user.idCallcenter}/contactgroup/${id}/contacts/search`,
					method: 'GET',
					//params: req.query
					params: { versionSchema }
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.use(router);

};
