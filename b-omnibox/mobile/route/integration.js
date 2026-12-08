import express from 'express';
import to from 'await-to-js';
import integration from '../lib/integration';
import { withHubspot, withSapo, withVietguy, withMio, withFpt } from '../middleware/integration';
const {v, _v} = require('../config/backendVersion');

module.exports = (app) => {

	let router = express.Router();
	router.route('/hubspot/engagement')
		.post(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/engagement`,
					method: 'POST',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					},
					data: req.body
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		})
	router.route('/hubspot/engagement/:id')
		.get(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/engagement/${req.params.id}`,
					method: 'GET',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					}
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		})
		.put(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			let [err, resp] = await to(integration.request({
				url: `/api/hubspot/engagement/${id}`,
				method: 'GET',
				headers: {
					"x-hapikey": hubspot.hapikey || '',
					'x-haccesstoken': hubspot.access_token || ''
				}
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			let info = resp.data.result.metadata.body;
			info = `${info}</br>${body}`;
			const data = { engagement: { id }, metadata: { body: info } };
			[err, resp] = await to(integration.request({
				url: `/api/hubspot/engagement/${id}`,
				method: 'PUT',
				headers: {
					"x-hapikey": hubspot.hapikey || '',
					'x-haccesstoken': hubspot.access_token || ''
				},
				data
			}));
			if (err) { return res.status(err.response.status).json(err.response.data); }
			return res.json(resp.data);
		});

	router.route('/hubspot/contacts/search')
		.get(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/contacts/search`,
					method: 'GET',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					},
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/hubspot/contact')
		.post(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/contact`,
					method: 'POST',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					},
					data: req.body
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/hubspot/tickets')
		.get(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/tickets/search?id=${req.query.id}`,
					method: 'GET',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					}
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});
	
	router.route('/hubspot/ticket')
		.post(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/ticket`,
					method: 'POST',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					},
					data: req.body
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});
	
	router.route('/hubspot/association')
		.post(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/association`,
					method: 'POST',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					},
					data: req.body
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	router.route('/hubspot/deals/recent')
		.get(withHubspot, async (req, res) => {
			const hubspot = req.session.user.hubspot;
			try {
				const response = await integration.request({
					url: `/api/hubspot/deals/recent`,
					method: 'GET',
					headers: {
						"x-hapikey": hubspot.hapikey || '',
						'x-haccesstoken': hubspot.access_token || ''
					},
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/integrator/search')
		.get(async (req, res) => {
			try {
				const { host, phone } = req.query;
				const integrator = req.session.user.integrator[host];
				const endpoint_name = `search_contact_${integrator.integrator}`;
				const data = Object.assign({
					...integrator.fields,
					q: phone || ''
				});
				const response = await integration.request({
					url: `/api/integrator/${endpoint_name}`,
					method: 'POST',
					data
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});

	app.route('/integrator/:endpoint')
		.post(async (req, res) => {
			try {
			    console.log('/integrator/:endpoint');
				const { host } = req.query;
				var { versionSchema } = req.session.user.callcenter
				if(!versionSchema){
					versionSchema = _v
				}
				const integrator = req.session.user.integrator[host];
				const endpoint_name = req.params.endpoint;
				const data = Object.assign({
					...integrator.fields,
					...req.body
				});
				console.log('host',host)
				console.log("integrator", integrator)
				console.log("endpoint name", endpoint_name)
				console.log("data", data)
				const response = await integration.request({
					url: `/api/integrator/${endpoint_name}`,
					method: 'POST',
					data,
					params: { versionSchema }
				});
				// console.log("response", response)
				return res.status(response.status).json(response.data);
			} catch (error) {
			    console.log('errr',error.message)
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});

	//new integrator
	//update call endpoint in template
	app.route('/integration/:template_name/endpoint/:endpoint_name')
		.post(async (req, res) => {
			const traceId = "TRACEID:" + Date.now() + Math.random().toString(36).slice(2);
			try {			    
				var { versionSchema } = req.session.user.callcenter
				if(!versionSchema){
					versionSchema = _v
				}
				const { template_name, endpoint_name } = req.params;
				const data = Object.assign({
					...req.body,					
				});
				data.idCallcenter = req.session.user.idCallcenter
				console.log("endpoint data", traceId, template_name, endpoint_name, data)
				// console.log('host',host)				
				// console.log("endpoint name", endpoint_name)
				// console.log("data", data)
				const response = await integration.request({
					url: `/api/integrator/${template_name}/endpoint/${endpoint_name}`,
					method: 'POST',
					data,
					params: { versionSchema }
				});
				// console.log("response", response)
				console.log("done", traceId)
				return res.status(response.status).json(response.data);
			} catch (error) {
			    console.log('errr', traceId, error.message)
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});

	app.route('/vietguy/sms')
		.post(withVietguy, async (req, res) => {
			const { account, password, brand } = req.session.user.vietguy;
			const params = Object.assign({}, { u: account, pwd: password, from: brand }, req.body);
			try {
				const response = await integration.request({
					url: '/api/vietguy/sms',
					method: 'GET',
					params
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/nhanh/customer/search')
		.get(async (req, res) => {
			const nhanh = req.session.user.nhanh;
			if (!nhanh || !nhanh.apiUsername || !nhanh.secretKey) {
				return res.status(401).json({ success: false, error: { message: 'Not integrated with Nhanh' } });
			}
			try {
				const response = await integration.request({
					url: '/api/nhanh/customer/search',
					method: 'GET',
					headers: {
						'x-secretkey': nhanh.secretKey,
						'x-apiusername': nhanh.apiUsername
					},
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/sapo/customers')
		.get(withSapo, async (req, res) => {
			const sapo = req.session.user.sapo;
			try {
				const response = await integration.request({
					url: `/api/sapo/customers`,
					method: 'GET',
					headers: {
						"x-sapo-tenant": sapo.tenant,
						'x-sapo-access-token': sapo.token
					},
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});
	
	app.route('/sapo/customers/note')
		.post(withSapo, async (req, res) => {
			const sapo = req.session.user.sapo;
			try {
				const response = await integration.request({
					url: `/api/sapo/customers/note`,
					method: 'POST',
					headers: {
						"x-sapo-tenant": sapo.tenant,
						'x-sapo-access-token': sapo.token
					},
					params: req.query,
					data: req.body
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/sapo/accounts')
		.get(withSapo, async (req, res) => {
			const sapo = req.session.user.sapo;
			try {
				const response = await integration.request({
					url: `/api/sapo/accounts`,
					method: 'GET',
					headers: {
						"x-sapo-tenant": sapo.tenant,
						'x-sapo-access-token': sapo.token
					},
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/sapo/accounts/:id')
		.get(withSapo, async (req, res) => {
			const sapo = req.session.user.sapo;
			try {
				const response = await integration.request({
					url: `/api/sapo/accounts/${req.params.id}`,
					method: 'GET',
					headers: {
						"x-sapo-tenant": sapo.tenant,
						'x-sapo-access-token': sapo.token
					}
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/sapo/orders')
		.get(withSapo, async (req, res) => {
			const sapo = req.session.user.sapo;
			try {
				const response = await integration.request({
					url: `/api/sapo/orders`,
					method: 'GET',
					headers: {
						"x-sapo-tenant": sapo.tenant,
						'x-sapo-access-token': sapo.token
					},
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/mio/get-investor-by-phone')
		.get(withMio, async (req, res) => {
			const mio = req.session.user.mio;
			try {
				const response = await integration.request({
					url: `/api/mio/get-investor-by-phone`,
					method: 'GET',
					headers: {
						"x-mio-clientid": mio.client_id,
						'x-mio-securesecret': mio.secure_secret
					},
					params: req.query
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.route('/fpt/push-brandname-otp')
		.post(withFpt, async (req, res) => {
			let { brandname } = req.body;
			const { fpt } = req.session.user;
			const credentials = brandname ? fpt[brandname] : fpt[Object.keys(fpt)[0]];
			if (!credentials) {
				return res.status(400).json({ success: false, error: { message: 'Invalid brandname' } });
			}
			const { access_token, brand, session_id } = credentials;
			try {
				const response = await integration.request({
					url: `/api/fpt/push-brandname-otp`,
					method: 'POST',
					headers: { 'x-fpt-accesstoken': access_token },
					data: Object.assign({}, { brand, session_id, ...req.body })
				});
				return res.status(response.status).json(response.data);
			} catch (error) {
				return res.status(error.response.status).json(error.response.data);
			}
		});

	app.use(router);

};
