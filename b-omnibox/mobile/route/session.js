import express from 'express';
import to from 'await-to-js';
import MobileDetect from 'mobile-detect';
import access from '../lib/access';
import { isLoggedIn, isNotLoggedIn } from '../middleware/auth';
import { validateEmail, validatePassword } from '../lib/validate';
import jwt from 'jsonwebtoken';
import key from '../config/jwt';
import { host } from '../config/webphone';

module.exports = (app, publisher, io) => {

	let router = express.Router();

	router.route('/signin')
		.post(
			isNotLoggedIn,
			async (req, res) => {
				const { email, password } = req.body;
				let response;
				if (!validateEmail(email)) {
					response = { success: false, error: { message: 'Invalid email' } };
					return res.status(400).json(response);
				}
				if (!validatePassword(password)) {
					response = { success: false, error: { message: 'Invalid password' } };
					return res.status(400).json(response);
				}
				let [err, resp] = await to(access.request({
					url: '/signin',
					method: 'POST',
					data: { email, password }
				}));
				if (err) {
					response = err.response.data;
					return res.status(err.response.status).json(response);
				}
				response = resp.data;
				const { idCallcenter, _id, fullName, role, accessPermission, sip,isActive, callcenter } = response.result;
				if (isActive === false || callcenter.isActive === false){
					//update block login callcenter deactivate
					return res.status(400).json({ success: false,active:false });
				}

				let payload = Object.assign({}, { _id, idCallcenter, idUser: _id, createdAt: Date.now(), callcenter });
				const session_token = jwt.sign(payload, key);
				let callcenter_data = await publisher.getAsync(`mobile-callcenter-${idCallcenter}`);
				callcenter_data = callcenter_data ? JSON.parse(callcenter_data) : Object.assign({});
				['hubspot', 'nhanh', 'vietguy', 'sapo', 'integrator', 'fpt', 'mio'].map((item) => callcenter_data[item] = response[item]);
				await publisher.setAsync(`mobile-callcenter-${idCallcenter}`, JSON.stringify(callcenter_data));
				let user_data = await publisher.getAsync(`user-${_id}`);
				user_data = user_data ? JSON.parse(user_data) : {};
				user_data = Object.assign(user_data, { fullName, email, role, accessPermission, sip });
				user_data.tokens = user_data.tokens || {};
				let sessiontype;
				if (req.device.type === 'desktop') {
					sessiontype = 'extension';
				} else if (req.device.type === 'phone' || req.device.type === 'tablet') {
					const md = new MobileDetect(req.headers['user-agent']);
					if (md.os() === 'iOS') {
						sessiontype = 'ios';
					} else if (md.os() === 'AndroidOS') {
						sessiontype = 'android';
					} else {
						sessiontype = 'other';
					}
				}
				if (sessiontype) {
					if (user_data.tokens[sessiontype]) { io.emit(_id, { type: 'disconnect', device: sessiontype }); }
					user_data.tokens[sessiontype] = session_token;
				}
				await publisher.setAsync(`user-${_id}`, JSON.stringify(user_data));

				//dev
				// let idDev = new Date().getTime()
				// console.log("user id", _id)
				// await publisher.setAsync(`web-user-${_id}-dev-${idDev}`, 'off')

				const session = Object.assign({}, payload, callcenter_data, user_data);				

				req.session.user = session;
				response = { success: true, result: { _id: session_token, idUser: _id } };
				return res.json(response);
			});

	router.route('/session')
		.get(
			isLoggedIn,
			async (req, res) => {
				let user = Object.assign({}, req.session.user);
				if (user.hubspot) { user.hubspot = { portalId: user.hubspot.portalId, checkIncoming:user.hubspot.checkIncoming||'false' } }
				if (user.integrator) {
					const smsIntegrators = ['infobip'];
					Object.keys(user.integrator).map((key) => {
						const integrator = user.integrator[key];
						if (smsIntegrators.indexOf(integrator.integrator) >= 0) {
							user[integrator.integrator] = { host: key };
							delete user.integrator[key];
							return;
						}
						// user.integrator[key] = true;//format integration
						delete user.integrator[key].fields		
						// Update multi integrator		
						user.integrator[key] = (user.integrator[key].idTemplate || Array.isArray(user.integrator[key]))? user.integrator[key] : true;
					});
				}
				if (user.vinhtin) { user.vinhtin = true; }
				if (user.vietguy) { user.vietguy = true; }
				if (user.nhanh) { user.nhanh = { storeId: user.nhanh.storeId }; }
				if (user.sapo) { user.sapo = { tenant: user.sapo.tenant }; }
				if (user.fpt) { user.fpt = { brands: Object.keys(user.fpt) }; }
				if (user.mio) { user.mio = true; }
				delete user.tokens;
				delete user.callcenter.apikey; //not response api to client
				const sip = user.sip;
				if (req.device.type === 'desktop') {
					return res.json({
						success: true, result: {
							...user,
							sip: user.accessPermission.indexOf('extension') === -1 ? null : sip
						}
					});
				} else if (req.device.type === 'phone' || req.device.type === 'tablet') {
					const md = new MobileDetect(req.headers['user-agent']);
					if (md.os() === 'iOS') {
						return res.json({
							success: true, result: {
								...user,
								sip: user.accessPermission.indexOf('ios') === -1 ? null : sip
							}
						});
					} else if (md.os() === 'AndroidOS') {
						return res.json({
							success: true, result: {
								...user,
								sip: user.accessPermission.indexOf('android') === -1 ? null : sip
							}
						});
					}
				}
				// console.log("user session", user)
				// if(user.idDev=='null'){
				// 	let idDev = new Date().getTime()
				// 	console.log("new devId", idDev)
				// 	await publisher.setAsync(`web-user-${user._id}-dev-${idDev}`, 'off')
				// 	req.session.dev = 'off'
				// 	user.idDev = idDev
				// 	user.status = 'off'
				// }

				return res.json({ success: true, result: user });
			});
	//dev
	// router.route('/change-device')
	// 	.post(
	// 		isLoggedIn,
	// 		async (req, res) => {
	// 			let { status } = req.body				
	// 			let user = req.session.user
				
	// 			if(!user.idDev) return res.json({success: false, msg: "Device not register"})
	// 			if(status !== 'on' && status !== 'off') return res.json({success: false, msg: "status invalid"})
	// 			if(status == 'on'){
	// 				publisher.keys(`web-user-${user._id}-dev-*`, (err, keys)=>{
	// 					keys.forEach(async (key)=>{
	// 						console.log(key)
	// 						if(!key.includes(user.idDev)){
	// 							await publisher.setAsync(key,'off')
	// 						}else{
	// 							await publisher.setAsync(`web-user-${user._id}-dev-${user.idDev}`, status)
	// 						}
								
	// 					})					
	// 				})
	// 			}else{
	// 				await publisher.setAsync(`web-user-${user._id}-dev-${user.idDev}`, status)
	// 			}
								
	// 			return res.json({success: true, status})
				
	// 		});
	// router.route('/device')
	// 	.get(
	// 		isLoggedIn,
	// 		async (req, res) => {				
	// 			let user = req.session.user
				
	// 			if(!user.idDev) return res.json({success: false, msg: "Device not register"})				
				
	// 			let status = await publisher.getAsync(`web-user-${user._id}-dev-${user.idDev}`)
	// 			return res.json({success: true, status})
				
	// 		});

	router.route('/signout')
		.post(
			isLoggedIn,
			async (req, res) => {
				const session_token = req.headers['x-sessiontoken'];
				const decoded = jwt.verify(session_token, key);
				const { _id } = decoded;
				req.session.user = null;
				let user_data = await publisher.getAsync(`user-${_id}`);
				if (!user_data) { return res.json({ success: true }); }
				user_data = JSON.parse(user_data);
				if (req.device.type === 'desktop') {
					delete user_data.tokens['extension'];
				} else if (req.device.type === 'phone' || req.device.type === 'tablet') {
					const md = new MobileDetect(req.headers['user-agent']);
					if (md.os() === 'iOS') {
						delete user_data.tokens['ios'];
					}
					if (md.os() === 'AndroidOS') {
						delete user_data.tokens['android'];
					}
				}
				await (Object.keys(user_data.tokens).length === 0) ?
					publisher.delAsync(`user-${_id}`) : publisher.setAsync(`user-${_id}`, JSON.stringify(user_data));
				return res.json({ success: true });
			});

	router.route('/forgetpassword')
		.post(
			isNotLoggedIn,
			async (req, res) => {
				const { email } = req.body;
				let response;
				if (!validateEmail(email)) {
					response = { success: false, error: { message: 'Invalid email' } };
					return res.status(400).json(response);
				}
				let [err, resp] = await to(access.request({
					url: '/confirm',
					method: 'POST',
					data: { email, type: 'forgetpassword' },
					params: { host }
				}));
				if (err) {
					response = err.response.data;
					return res.status(err.response.status).json(response);
				}
				response = resp.data;
				return res.json(response);
			});

	app.use(router);

};