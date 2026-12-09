import express from 'express';
import to from 'await-to-js';
import access from '../lib/access';
const {v, _v} = require('../config/backendVersion');

module.exports = (app) => {

	let router = express.Router();

	router.route('/contacts')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contacts` :
						`/callcenter/${user.idCallcenter}/contacts`,
				method: 'GET',
				//params: req.query
				params: Object.assign(req.query, { versionSchema })
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Contact not found') {
				return res.json({ success: true, result: [] });
			}
			return res.json(resp.data);
		});

	router.route('/contacts/search')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contacts/search` :
						`/callcenter/${user.idCallcenter}/contacts/search`,
				method: 'GET',
				//params: req.query
				params: Object.assign(req.query, { versionSchema })
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Contact not found') {
				return res.json({ success: true, result: [] });
			}
			return res.json(resp.data);
		});

	router.route('/contact')
		.post(async (req, res) => {
			const user = req.session.user;
			var { versionApi, versionSchema } = user.callcenter
			if(!versionSchema){
				versionSchema = _v
			  }
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact` :
						`/callcenter/${user.idCallcenter}/contact`,
				method: 'POST',
				data: req.body,
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			return res.json(resp.data);
		});

	router.route('/contact/:id')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { id } = req.params;
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${id}` :
						`/callcenter/${user.idCallcenter}/contact/${id}`,
				method: 'GET',
				//params: req.query
				params: Object.assign(req.query, { versionSchema })
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Contact not found') {
				return res.json({ success: true, result: null });
			}
			return res.json(resp.data);
		})
		.put(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { id } = req.params;			
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${id}` :
						`/callcenter/${user.idCallcenter}/contact/${id}`,
				method: 'PUT',
				data: req.body,
				params: { versionSchema }, //update version schema database
			}));			
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Contact not found') {
				return res.json({ success: true, result: null });
			}else if (!resp.data.success) { return res.status(resp.response.status).json(resp.response.data); }
			return res.json(resp.data);
		})
		.delete(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { id } = req.params;
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${id}` :
						`/callcenter/${user.idCallcenter}/contact/${id}`,
				method: 'DELETE',
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Contact not found') {
				return res.json({ success: true });
			}
			return res.json(resp.data);
		});

	app.use(router);

};