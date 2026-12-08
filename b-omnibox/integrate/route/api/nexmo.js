import express, { response } from 'express';
const Vonage = require('@vonage/server-sdk');
import access from '../../lib/access';
import to from 'await-to-js';
import { defaultVersionSchema } from '../../config/access';

module.exports = (app) => {

	const router = express.Router();

	const hasCredentials = (req, res, next) => {
		return (req.query.apikey && req.query.apisecret && req.query.brand || req.query.text)
			? next() : res.status(403).json({ success: false, error: 'Invalid Nexmo API credentials' });
	};

	router.route('/sms')
		.get(async (req, res) => {
			if (!req.query.phone || !req.query.sms) { res.status(400).json({ success: false, error: 'Invalid input' }); }
			let from = req.query.brand;
			let to = req.query.phone;
			let text = req.query.sms;
			try {
				const vonage = new Vonage({
					apiKey: req.query.apikey,
					apiSecret: req.query.apisecret
				})
				vonage.message.sendSms(from, to, text, (err, responseData) => {
					if (err) {
						console.log(err);
					} else {
						if(responseData.messages[0]['status'] === "0") {
							console.log(responseData,"Message sent successfully.");
							return res.status(200).json(responseData.messages[0]['status']);
						} else {
							console.log(`Message failed with error: ${responseData.messages[0]['error-text']}`);
							return res.status(400).json(`${responseData.messages[0]['status']}`);
						}
					}
				})
			} catch (error) {
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});

	router.route('/inbound-sms')
		.get(async (req, res) => {
			// let title1 = "Status:";
			let title2 = "SMS content:";
			// let smsStatus = "Success!";
			let smsBody = req.query.text;
			let from = req.query.msisdn;
			let receive = req.query.to;
			let apikey = req.query['api-key'];

			let text = `${title2} "${smsBody}" `;
			let type = 'note';
			let creator;
			let isSMS = true;
			let SMSStatus = 'inbound'

			let idCallcenter = req.query['idCallcenter'] || '';
			let idContact;

			let params = { phone: from, versionSchema: defaultVersionSchema }

			console.log("Request : ",apikey , from, receive, text)

			if (!idCallcenter) {
				try {
					let [error, response] = await to(access.request({
						url: `/nexmos`
					}));
					if (error) {
						return res.status(error.response.status).json(error.response.data);
					}
					console.log("list sms nexmo: ", response.data.result);
					let listSmsNexmo = response.data.result;
					if(listSmsNexmo.length > 0){
						let i;
						for(i=0;i<listSmsNexmo.length;i++){
							if(listSmsNexmo[i].apikey === apikey){
								idCallcenter = listSmsNexmo[i].idCallcenter
								break;
							};
						}
						console.log("idCallcenter : ", idCallcenter);
					}
				} catch (error) {
					return res.status(500).json({ success: false, error: { message: error.message } });
				}
			}

			try {
				let [error, response] = await to(access.request({
					url: `/callcenter/${idCallcenter}/phone`,
					params: params
				}));
				if(response.data.result !== null){
					console.log("Contact1: ",response.data.result)
					idContact = response.data.result._id
				}else{
					let data = {
						firstName : from,
						lastName : "",
						phone : from,
						email : "",
						gender : "unknown",
						avatar : ""
					}
					let [error1, resp1] = await to(access.request({
						url: `/callcenter/${idCallcenter}/contact`,
						method: "POST",
						data,
						params: { versionSchema: defaultVersionSchema },
					}));
					console.log("Contact2: ",resp1.data.result)
					
					idContact = resp1.data.result._id
				}
				if (error) {
					return res.status(error.response.status).json(error.response.data);
				}
				
			} catch (error) {
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
			console.log("Id Contact: ",idContact)
			let activityParams = { idContact, isSMS: true, versionSchema: defaultVersionSchema }
			try {
				let [error, response] = await to(access.request({
					url: `/callcenter/${idCallcenter}/contact/${idContact}/activities`,
					params: activityParams
				}));
				if(response.data.success !== false){
					if(response.data.result.length > 0){
						console.log("activity list1: ", response.data.result)
						creator = response.data.result[0].creator
					}
				}else{
					let activityParams = { idCallcenter, fullName: 'system.gcalls' }
					let [err, resp] = await to(access.request({
						url: `/user/search`,
						params: activityParams
					}));
					console.log("activity list2: ",resp.data.result);
					if (!!resp.data.result && resp.data.result.length > 0) {
						console.log("activity list2: ",resp.data.result);
						creator = resp.data.result[0]._id;
					} else return res.status(err.response.status).json(err.response.data);
				}
				if (error) {
					return res.status(error.response.status).json(error.response.data);
				}
				console.log('Creator : ',creator);
			} catch (error) {
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
			let data = {type, text, creator, isSMS, SMSStatus}
			console.log("data send: ", data, "/", idCallcenter, "/", idContact);
			try {
				let [error, response] = await to(access.request({
					url: `/callcenter/${idCallcenter}/contact/${idContact}/activity`,
					method: 'POST',
					headers: { "Content-Type": "application/json" },
					data,
					params: { versionSchema: defaultVersionSchema },
				}));
				if (error) {
					return res.status(error.response.status).json(error.response.data);
				}
				return res.status(200).json(response.data);
			} catch (error) {
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});


	app.use('/api/nexmo', hasCredentials, router);

};
