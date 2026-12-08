import express from 'express';
import to from 'await-to-js';
import access from '../lib/access';
const {v, _v} = require('../config/backendVersion');

module.exports = (app, logger) => {

	let router = express.Router();

	router.route('/contact/:contact_id/activities')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { contact_id } = req.params;
			let { page, limit, type } = req.query;
			page = page ? (page < 1 ? 1 : page) : 1;
			limit = limit ? (limit < 10 ? 10 : (limit > 100 ? 100 : limit)) : 10;
			let contact = null;
			let [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${contact_id}` :
						`/callcenter/${user.idCallcenter}/contact/${contact_id}`,
				method: 'GET',
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Contact not found') {
				return res.json({ success: true, result: [], hasMore: false });
			}
			contact = resp.data.result;
			[err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${contact_id}/activities` :
						`/callcenter/${user.idCallcenter}/contact/${contact_id}/activities`,
				method: 'GET',
				params: { page, limit, type, versionSchema }
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success &&
				(resp.data.error.message === 'Activity not found' || resp.data.error.message === 'Contact not found')) {
				return res.json({ success: true, result: [], hasMore: false });
			}
			const hasMore = resp.data.hasMore;
			let list = resp.data.result;
			let agents = [];
			list.map((item) => {
				if (item.type === 'reminder' && agents.indexOf(item.body.remindedAgent) === -1) { agents.push(item.body.remindedAgent); }
				if (agents.indexOf(item.creator) === -1) { agents.push(item.creator); }
			});
			let agent_obj = {};
			const filter = JSON.stringify({ _id: { $in: agents }, deleted: { $in: [true, false] } });
			[, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/agents/all` :
						`/callcenter/${user.idCallcenter}/agents/all`,
				method: 'GET',
				params: { filter, limit: req.query.limit, versionSchema }
			}));
			if (resp.data.success) { resp.data.result.map((item) => agent_obj[item._id] = item); }
			list = list.map((item) => {
				item.contact = contact;
				item.agent = agent_obj[item.creator] || null;
				if (item.type === 'reminder') { item.body.agent = agent_obj[item.body.remindedAgent] || null; }
				return item;
			});
			return res.json({ success: true, result: list, hasMore });
		});

	router.route('/contact/:contact_id/activity')
		.post(async (req, res) => {
			const user = req.session.user;
			var { versionApi, versionSchema } = user.callcenter
			if(!versionSchema){
				versionSchema = _v
			}
			let body = Object.assign({}, req.body, { creator: user._id });
			const { contact_id } = req.params;
			let err, resp;
			if (body.type === 'reminder' && body.body.duedate && body.body.remindedAgent) {
				body.body.duedate = parseInt(body.body.duedate);
				[err, resp] = await to(access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/agent/${body.body.remindedAgent}` :
							`/callcenter/${user.idCallcenter}/agent/${body.body.remindedAgent}`,
					method: 'GET',
					params: { versionSchema }, //update version schema database
				}));
				if (err) { return res.status(err.response.status).json(err.response.data); }
				body.body.remindedEmail = resp.data.result.email;
			}
			[err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${contact_id}/activity` :
						`/callcenter/${user.idCallcenter}/contact/${contact_id}/activity`,
				method: 'POST',
				data: body,
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			return res.json(resp.data);
		});

	router.route('/activities')
		.get(async (req, res, next) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			let response;
			let [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/activities` :
						`/callcenter/${user.idCallcenter}/activities`,
				method: 'GET',
				params: Object.assign({}, req.query, { lookup: true }, { versionSchema })
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Activity not found') {
				return res.json(response = { success: true, result: [] });
			}
			const hasMore = resp.data.hasMore;
			let list = resp.data.result;
			let agents = [];
			list.map((item) => {
				if (item.type === 'reminder' && agents.indexOf(item.body.remindedAgent) === -1) { agents.push(item.body.remindedAgent); }
				if (agents.indexOf(item.creator) === -1) { agents.push(item.creator); }
			});
			let agent_obj = {};
			const filter = JSON.stringify({ _id: { $in: agents }, deleted: { $in: [true, false] } });
			[, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/agents/all` :
						`/callcenter/${user.idCallcenter}/agents/all`,
				method: 'GET',
				params: { filter, limit: req.query.limit, versionSchema }
			}));
			if (resp.data.success) { resp.data.result.map((item) => agent_obj[item._id] = item); }
			list = list.map((item) => {
				item.agent = agent_obj[item.creator] || null;
				if (item.type === 'reminder') { item.body.agent = agent_obj[item.body.remindedAgent] || null; }
				return item;
			});
			return res.json({ success: true, result: list, hasMore });
		});

	router.route('/contact/:contact_id/activity/:activity_id')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { contact_id, activity_id } = req.params;
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}` :
						`/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}`,
				method: 'GET',
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Activity not found') {
				return res.json(response = { success: true, result: null });
			}
			return res.json(resp.data);
		})
		.put(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { contact_id, activity_id } = req.params;
			let [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}` :
						`/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}`,
				method: 'PUT',
				data: req.body,
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Activity not found') {
				return res.json({ success: true });
			}
			[err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}` :
						`/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}`,
				method: 'GET',
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Activity not found') {
				response = { success: true, result: null };
			}
			return res.json(resp.data);
		})
		.delete(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const { contact_id, activity_id } = req.params;
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}` :
						`/callcenter/${user.idCallcenter}/contact/${contact_id}/activity/${activity_id}`,
				method: 'DELETE',
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			if (!resp.data.success && resp.data.error.message === 'Activity not found') {
				return res.json({ success: true });
			}
			return res.json(resp.data);
		});

	router.route('/activity/:id/tags')
		.post(async (req, res) => {
			const user = req.session.user;
			var { versionApi, versionSchema } = user.callcenter
			if(!versionSchema){
				versionSchema = _v
			}
			let { id } = req.params;
			let [err, resp] = await to(access.request({
				method: "POST",
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/activity/${id}/tags` :
						`/callcenter/${user.idCallcenter}/activity/${id}/tags`,
				headers: { "Content-Type": "application/json; charset=utf-8" },
				data: req.body,
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			return res.json(resp.data);
		})
		.delete(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			let { id } = req.params;
			let [err, resp] = await to(access.request({
				method: "DELETE",
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/activity/${id}/tags` :
						`/callcenter/${user.idCallcenter}/activity/${id}/tags`,
				headers: { "Content-Type": "application/json; charset=utf-8" },
				data: req.body,
				params: { versionSchema }, //update version schema database
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			return res.json(resp.data);
		});

	app.use(router);

};