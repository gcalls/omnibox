import express from 'express';
import access from '../lib/access';
module.exports = (app, logger) => {

	let router = express.Router();

	router.route('/contactfields/all')
		.get(async (req, res) => {
			const user = req.session.user;
			const { versionApi, versionSchema } = user.callcenter
			try {
				const response = await access.request({
					url: versionApi ?
							`${versionApi}/callcenter/${user.idCallcenter}/contactfields/all` :
							`/callcenter/${user.idCallcenter}/contactfields/all`,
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
