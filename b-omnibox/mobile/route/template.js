import express from 'express';
import access from '../lib/access';
const {v, _v} = require('../config/backendVersion');

module.exports = (app, logger) => {

	let router = express.Router();

	router.route('/template')
		.post(async (req, res) => {
			const user = req.session.user;
			var { versionApi, versionSchema } = user.callcenter
			if(!versionSchema){
				versionSchema = _v
			}
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/template` :
							`/callcenter/${user.idCallcenter}/template`,
					method: 'POST',
					data: req.body,
					params: { versionSchema }, //update version schema database
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/template/:id')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/template/${req.params.id}` :
							`/callcenter/${user.idCallcenter}/template/${req.params.id}`,
					method: 'GET',
					params: { versionSchema }, //update version schema database
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		})
		.delete(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/template/${req.params.id}` :
							`/callcenter/${user.idCallcenter}/template/${req.params.id}`,
					method: 'DELETE',
					params: { versionSchema }, //update version schema database
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/templates/all')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/templates/all` :
							`/callcenter/${user.idCallcenter}/templates/all`,
					method: 'GET',
					//params: req.query
					params: Object.assign(req.query, { versionSchema })
				});
				return res.json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.use(router);

};
