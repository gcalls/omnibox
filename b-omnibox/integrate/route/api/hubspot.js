import to from 'await-to-js';
import hubspot from '../../lib/hubspot';
import express from 'express';
import qs from 'qs';
import Promise from 'bluebird';

module.exports = (app) => {

	const router = express.Router();

	const hasAPIKey = (req, res, next) => {
		return (req.headers['x-hapikey'] || req.headers['x-haccesstoken'])
			? next() : res.status(403).json({ success: false, error: 'Invalid Hubspot API credentials' });
	};

	router.route('/me')
		.get(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/integrations/v1/me`,
				method: 'GET',
				params: { hapikey }
			}) : hubspot.request({
				url: `/integrations/v1/me`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json(error.response.data); }
			return res.json(response.data);
		});

	router.route('/contact')
		.post(async (req, res) => {
			if (!req.body.firstname || !req.body.phone) {
				return res.status(400).json({ success: false, error: 'Invalid input' });
			}
			const properties = ['email', 'firstname', 'lastname', 'website', 'company', 'phone', 'address', 'city', 'state', 'zip'];
			let data = Object.assign({}, { properties: [] });
			for (const key in req.body) {
				if (properties.indexOf(key) > -1) {
					data.properties.push({ property: key, value: req.body[key] });
				}
			}
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/contacts/v1/contact`,
				method: 'POST',
				params: { hapikey },
				data
			}) : hubspot.request({
				url: `/contacts/v1/contact`,
				method: 'POST',
				headers: { 'Authorization': `Bearer ${access_token}` },
				data
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true, result: response.data });
		});

	router.route('/contacts/search')
		.get(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/contacts/v1/search/query`,
				method: 'GET',
				params: {
					hapikey,
					q: req.query.q,
					property: ['phone', 'email', 'firstname', 'lastname', 'company', 'mobilephone', 'hubspot_owner_id', 'lifecyclestage','website','createdate']
				},
				paramsSerializer: (params) => qs.stringify(params, { indices: false })
			}) : hubspot.request({
				url: `/contacts/v1/search/query`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` },
				params: {
					q: req.query.q,
					property: ['phone', 'email', 'firstname', 'lastname', 'company', 'mobilephone', 'hubspot_owner_id', 'lifecyclestage','website','createdate']
				},
				paramsSerializer: (params) => qs.stringify(params, { indices: false })
			}));

			if (error) { return res.status(error.response.status).json(error.response.data); }
			let list = [];
			await Promise.map(response.data.contacts, async (contact) => {
				const owner_id = contact.properties.hubspot_owner_id ? contact.properties.hubspot_owner_id.value : '';
				let owner ={}
				if(owner_id){
					let [err, resp] = await to(hapikey ? hubspot.request({
						url: `/owners/v2/owners/${owner_id}`,
						method: 'GET',
						params: { hapikey }
					}) : hubspot.request({
						url: `/owners/v2/owners/${owner_id}`,
						method: 'GET',
						headers: { 'Authorization': `Bearer ${access_token}` }
					}));
					owner = resp.data.firstName ? Object.assign({}, {
						firstname: resp.data.firstName,
						lastname: resp.data.lastName,
						email: resp.data.email
					}) : undefined;
				}

				let item = Object.assign({}, {
					vid: contact.vid,
					firstname: contact.properties.firstname ? contact.properties.firstname.value : '',
					lastname: contact.properties.lastname ? contact.properties.lastname.value : '',
					email: contact.properties.email ? contact.properties.email.value : '',
					phone: contact.properties.phone ? contact.properties.phone.value : '',
					company: contact.properties.company ? contact.properties.company.value : '',
					mobilephone: contact.properties.mobilephone ? contact.properties.mobilephone.value : '',
					lifecyclestage: contact.properties.lifecyclestage ? contact.properties.lifecyclestage.value : '',
					website:contact.properties.website ? contact.properties.website.value : '',
					createdate:contact.properties.createdate ? contact.properties.createdate.value : '',
					owner
				});
				list.push(item);
			});
			list = list.filter((item) => item.phone.replace(/\D/g, '') === req.query.q || item.mobilephone.replace(/\D/g, '') === req.query.q);
			return res.json({ success: true, result: list });
		});

	router.route('/engagement')
		.post(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/engagements/v1/engagements`,
				method: 'POST',
				params: { hapikey },
				data: req.body
			}) : hubspot.request({
				url: `/engagements/v1/engagements`,
				method: 'POST',
				headers: { 'Authorization': `Bearer ${access_token}` },
				data: req.body
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true, result: response.data });
		});

	router.route('/engagement/:id')
		.get(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/engagements/v1/engagements/${req.params.id}`,
				method: 'GET',
				params: { hapikey }
			}) : hubspot.request({
				url: `/engagements/v1/engagements/${req.params.id}`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true, result: response.data });
		})
		.put(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/engagements/v1/engagements/${req.params.id}`,
				method: 'PATCH',
				params: { hapikey },
				data: req.body
			}) : hubspot.request({
				url: `/engagements/v1/engagements/${req.params.id}`,
				method: 'PATCH',
				headers: { 'Authorization': `Bearer ${access_token}` },
				data: req.body
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true, result: response.data });
		})
		.delete(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/engagements/v1/engagements/${req.params.id}`,
				method: 'DELETE',
				params: { hapikey }
			}) : hubspot.request({
				url: `/engagements/v1/engagements/${req.params.id}`,
				method: 'DELETE',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true, result: response.data });
		});

	router.route('/engagements/associated/contact')
		.get(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/engagements/v1/engagements/associated/CONTACT/${req.query.vid}`,
				method: 'GET',
				params: { hapikey }
			}) : hubspot.request({
				url: `/engagements/v1/engagements/associated/CONTACT/${req.query.vid}`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			const result = Object.assign({}, { result: response.data.results.filter((item) => (item.engagement.type === 'CALL')) });
			return res.json({ success: true, result });
		});

	router.route('/tickets/search')
		.get(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			const {id} = req.query
			const STAGE ={
				"1" :"New" ,
				"2":"Waiting on contact",
				"3":"Waiting on us",
				"4" :"Closed"
			}
			const data= {
				"filters": [
				  {
					"propertyName": "associations.contact",
					"operator": "EQ",
					"value": id
				  }
				],
				"properties": ["hubspot_owner_id","content","id","subject","createdate","hs_pipeline_stage","source_type"],
				"limit": 3,
				//update get ticket newly
				"sorts":[
					{
						"propertyName": "createdate",
						"direction": "DESCENDING"
					}
				]
			}

			try{
				let [error, response] = await to(hapikey ? hubspot.request({
					url: `https://api.hubapi.com/crm/v3/objects/tickets/search`,
					method: 'POST',
					params: { hapikey },
					data
				}) : hubspot.request({
					url: `https://api.hubapi.com/crm/v3/objects/tickets/search`,
					method: 'POST',
					headers: { 'Authorization': `Bearer ${access_token}` },
					data
				}));
			
				if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
				const tickets = response.data.results;
				let result =[]
				for(let i=0;i<tickets.length;i++){
					//get owner name
					let hubspot_owner_id =tickets[i].properties.hubspot_owner_id
					if(hubspot_owner_id){
						let [errorOwner, resOwner] = await to(hapikey ? hubspot.request({
							url: `https://api.hubapi.com/crm/v3/owners/${hubspot_owner_id}`,
							method: 'GET',
							params: { hapikey }
						}) : hubspot.request({
							url: `https://api.hubapi.com/crm/v3/owners/${hubspot_owner_id}`,
							method: 'GET',
							headers: { 'Authorization': `Bearer ${access_token}` }
						}));
						if(resOwner.data){
							tickets[i].properties.hubspot_owner_name = resOwner.data.firstName+' '+resOwner.data.lastName;
						}
					}
					//get stage name
					tickets[i].properties.hs_pipeline_stage = STAGE[tickets[i].properties.hs_pipeline_stage]
					result.push(tickets[i].properties)

				}
				return res.json({ success: true, result });
			}
			catch(err){
				if(error.response)
					return res.status(error.response.status).json({ success: false, error: error.response.data });
				return res.status(500).json({ success: false,error:'Internal Error'})
			}
			
		})
	router.route('/ticket')
		.post(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			if (!req.body.subject) {
				return res.status(400).json({ success: false, error: 'Invalid input' });
			}
			
			let dataBody = [
				{
					name: "subject",
					value: req.body.subject
				},
				{
					name: "content",
					value: req.body.content || ''
				},
				{
					name: "hs_pipeline",
					value: "0"
				},
				{
					name: "hs_pipeline_stage",
					value: "1"
				},
				{
					name: "source_type",
					value: req.body.source_type || "PHONE"
				}
			]
			
			if(req.body.hubspot_owner_id){
				dataBody.push({
					name: "hubspot_owner_id",
					value: req.body.hubspot_owner_id
				})
			}

			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/crm-objects/v1/objects/tickets`,
				method: 'POST',
				params: { hapikey },
				data: dataBody
			}) : hubspot.request({
				url: `/crm-objects/v1/objects/tickets`,
				method: 'POST',
				headers: { 'Authorization': `Bearer ${access_token}` },
				data: dataBody
			}));
			
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }

			const fromObjectId = response.data.objectId;
			let [errorAssociation, responseAssociation] = await to(hapikey ? hubspot.request({
				url: `/crm-associations/v1/associations`,
				method: 'PUT',
				params: { hapikey },
				data: {
					fromObjectId,
					toObjectId: req.body.toObjectId,
					category: 'HUBSPOT_DEFINED',
					definitionId: '16' // ticket to contact
				}
			}) : hubspot.request({
				url: `/crm-associations/v1/associations`,
				method: 'PUT',
				headers: { 'Authorization': `Bearer ${access_token}` },
				data: {
					fromObjectId,
					toObjectId: req.body.toObjectId,
					category: 'HUBSPOT_DEFINED',
					definitionId: '16' // ticket to contact
				}
			}));
			if (errorAssociation) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true, result: response.data });
		});
		
	router.route('/association')
		.post(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			if (!req.body.fromObjectId || !req.body.toObjectId || !req.body.definitionId) {
				return res.status(400).json({ success: false, error: 'Invalid input' });
			}
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/crm-associations/v1/associations`,
				method: 'PUT',
				params: { hapikey },
				data: {
					fromObjectId: req.body.fromObjectId,
					toObjectId: req.body.toObjectId,
					category: 'HUBSPOT_DEFINED',
					definitionId: req.body.definitionId
				}
			}) : hubspot.request({
				url: `/crm-associations/v1/associations`,
				method: 'PUT',
				headers: { 'Authorization': `Bearer ${access_token}` },
				data: {
					fromObjectId: req.body.fromObjectId,
					toObjectId: req.body.toObjectId,
					category: 'HUBSPOT_DEFINED',
					definitionId: req.body.definitionId
				}
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true });
		});

	router.route('/associations')
		.get(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			let { objectId, definitionId } = req.query;
			if (!objectId) {
				return res.status(400).json({ success: false, error: 'Invalid input' });
			}
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/crm-associations/v1/associations/${objectId}/HUBSPOT_DEFINED/${definitionId}`,
				method: 'GET',
				params: { hapikey },
			}) : hubspot.request({
				url: `/crm-associations/v1/associations/${objectId}/HUBSPOT_DEFINED/${definitionId}`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			return res.json({ success: true, result: response.data });
		});

	router.route('/deals/recent')
		.get(async (req, res) => {
			const hapikey = req.headers['x-hapikey'];
			const access_token = req.headers['x-haccesstoken'];
			const { objectId } = req.query;
			if (!objectId) {
				return res.status(400).json({ success: false, error: 'Invalid input' });
			}
			let [error, response] = await to(hapikey ? hubspot.request({
				url: `/crm-associations/v1/associations/${objectId}/HUBSPOT_DEFINED/4`,
				method: 'GET',
				params: { hapikey },
			}) : hubspot.request({
				url: `/crm-associations/v1/associations/${objectId}/HUBSPOT_DEFINED/4`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			const { offset } = response.data;
			const count = response.data.results.length;
			if (count === 0) { return res.json({ success: true, result: { deal: null, count } }); }
			[error, response] = await to(hapikey ? hubspot.request({
				url: `/deals/v1/deal/${offset}`,
				method: 'GET',
				params: { hapikey },
			}) : hubspot.request({
				url: `/deals/v1/deal/${offset}`,
				method: 'GET',
				headers: { 'Authorization': `Bearer ${access_token}` }
			}));
			if (error) { return res.status(error.response.status).json({ success: false, error: error.response.data }); }
			const deal = response.data;
			return res.json({ success: true, result: { deal, count } });
		});

	app.use('/api/hubspot', hasAPIKey, router);

};
