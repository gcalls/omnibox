import express from 'express';
import to from 'await-to-js';
import access from '../lib/access';
import hubspot from '../lib/hubspot';
import developer from '../config/developer';
import host from '../config/host';
import schedule from '../lib/schedule';
import {setTokenRedis} from "../lib/redis"
import axios from 'axios';

module.exports = (app) => {

	const router = express.Router();

	router.route('/')
		.get(async (req, res) => {
			const query = `?client_id=${developer.client_id}`
				+ `&scope=${['contacts', 'tickets'].join('%20')}`
				+ `&redirect_uri=${host}/authorize/callback`;
			return res.redirect(`https://app.hubspot.com/oauth/authorize${query}`);
		})
		.post(async (req, res) => {
			const { email, password, refresh_token, access_token } = req.body;
			let [error, response] = await to(access.request({
				url: '/signin',
				method: 'POST',
				data: { email, password }
			}));
			if (error) {
				return res.status(error.response.status).json(error.response.data);
			}
			const idCallcenter = response.data.result.idCallcenter;
			[error, response] = await to(hubspot.request({
				url: `/integrations/v1/me`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const retrievedAt = parseFloat(req.body.retrievedAt);
			const renewedAt = retrievedAt + 1000 * 3600 * 5;
			const description = `OAuth by ${email}`;
			const portalId = response.data.portalId
			const data = Object.assign({}, { access_token, refresh_token, description, retrievedAt, renewedAt, portalId });

			//disable old integration hubspot
			// [error, response] = await to(access.request({
			// 	url: `/callcenter/${idCallcenter}/hubspot`,
			// 	method: 'POST',
			// 	data
			// }));

			//format new integrator for hubspot
			let resTemplate = await access.request({
				url: `/integration/templates/?filter={"name":"hubspot"}`				
			}).then(response => response.data)
			
			if(resTemplate.success && resTemplate.result.length > 0){
				let resHubspot = await access.request({
					url: `/callcenter/${idCallcenter}/integrator`,
					method: 'POST',
					data: {
						idTemplate: resTemplate.result[0]._id,
						description,
						fields: {
							refresh_token,
							hapikey: "",
							redirect_uri: `${host}/authorize/callback`
						},
						info: {
							portalId
						}
					}
				}).then(response => response.data)
				if(!resHubspot.success) return res.json({success: false, error: resHubspot.error})

				await setTokenRedis(`${idCallcenter}-${resTemplate.result[0]._id}`, JSON.stringify({Authorization: `Bearer ${access_token}`}))
				schedule.refreshOne(resHubspot);
				return res.json(resHubspot)
			}			

			//disable old integration hubspot
			// if (error) {
			// 	return res.status(error.response.status).json(error.response.data);
			// }
			// res.json(response.data);
			// schedule.refreshOne(response.data.result);
		});

	router.route('/callback')
		.get(async (req, res) => {
			let [error, response] = await to(hubspot.request({
				url: '/oauth/v1/token',
				method: 'POST',
				headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
				params: {
					grant_type: 'authorization_code',
					client_id: developer.client_id,
					client_secret: developer.client_secret,
					redirect_uri: `${host}/authorize/callback`,
					code: req.query.code
				}
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			const { refresh_token, access_token } = response.data;
			return res.render('authorize', { refresh_token, access_token, retrievedAt: Date.now() });
		});

	router.route('/sapo')
		.get(async (req, res) => {
			const { code, hmac, tenant, timestamp } = req.query;
			const tenantInfo = tenant.split('.');
			try {
				const response = await axios.request({
					url: `https://${tenant}/admin/oauth/access_token`,
					method: 'POST',
					data: {
						client_id: process.env.SAPO_CLIENT_ID,
						client_secret: process.env.SAPO_CLIENT_SECRET,
						code
					}
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.use('/authorize', router);

};
