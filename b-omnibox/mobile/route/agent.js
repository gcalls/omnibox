import express from 'express';
import to from 'await-to-js';
import access from '../lib/access';

module.exports = (app, publisher) => {

	let router = express.Router();

	router.route('/agents/all')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			const [err, resp] = await to(access.request({
				url: versionApi ?
						`${versionApi}/callcenter/${user.idCallcenter}/agents/all` :
						`/callcenter/${user.idCallcenter}/agents/all`,
				method: 'GET',
				params: { versionSchema }, //update version schema database
			}));
			let response;
			if (err) {
				response = err.response.data;
				return res.status(err.response.status).json(response);
			}
			if (!resp.data.success && resp.data.error.message === 'Agent not found') {
				response = { success: true, result: [] };
				return res.json(response);
			}
			response = resp.data;
			return res.json(response);
		});

	router.route("/agent/status")
		.put(async (req, res) => {
			let user = req.session.user;
			let data = req.body;

			const { status, device } = data;
			publisher.publish("agentStatusUpdated", JSON.stringify({
				idCallcenter: user.idCallcenter,
				idUser: user._id,
				status,
				device: device
			}))
			res.json({
			  success: true,
			});
		});
	app.use(router);

};