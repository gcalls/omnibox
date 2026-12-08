import jwt from 'jsonwebtoken';
import key from '../config/jwt';
import redis from 'redis';
import Promise from 'bluebird';
import { storage_url, passwordRedis } from '../config/redis';
import { defaultVersionApi } from '../config/host'
Promise.promisifyAll(redis);
const redisClient = redis.createClient(storage_url, {
	password: passwordRedis
});
import MobileDetect from 'mobile-detect';
import access from '../lib/access';

const versionApi = defaultVersionApi ? `/api/${defaultVersionApi}` : ""

module.exports = {
	isLoggedIn: async (req, res, next) => {
		const session_token = req.headers['x-sessiontoken'];
		// let idDev = req.headers['x-sessiondev']
		if (!session_token) { return res.status(401).json({ success: false, error: { message: 'Invalid access' } }); }
		const decoded = jwt.verify(session_token, key);
		let user_data = await redisClient.getAsync(`user-${decoded.idUser}`);
		if (!user_data) { return res.status(401).json({ success: false, error: { message: 'Invalid session' } }); }
		user_data = JSON.parse(user_data);
		let compared_token = '';
		if (req.device.type === 'desktop') {
			compared_token = user_data.tokens['extension'];
		} else if (req.device.type === 'phone' || req.device.type === 'tablet') {
			const md = new MobileDetect(req.headers['user-agent']);
			if (md.os() === 'iOS') {
				compared_token = user_data.tokens['ios'];
			} else if (md.os() === 'AndroidOS') {
				compared_token = user_data.tokens['android'];
			} else {
				compared_token = user_data.tokens['other'];
			}
		}
		if (session_token !== compared_token) { return res.status(401).json({ success: false, error: { message: 'Invalid session' } }); }
		let callcenter_data = await redisClient.getAsync(`mobile-callcenter-${decoded.idCallcenter}`);
		callcenter_data = JSON.parse(callcenter_data);
		// format version api
		decoded.callcenter.versionApi = decoded.callcenter.versionApi ? `/api/${decoded.callcenter.versionApi}` : null
		let result = { ...decoded, ...user_data, ...callcenter_data };		
		delete result.tokens;		
		//dev				
		// if(!!idDev){
		// 	console.log('session user id', decoded.idUser)
		// 	let dev_data = await redisClient.getAsync(`web-user-${decoded.idUser}-dev-${idDev}`)
		// 	if(!!dev_data) req.session.dev = dev_data
		// 	result.status = dev_data
		// 	result.idDev = idDev
		// }	

		req.session.user = result;
		return next();
	},
	isNotLoggedIn: (req, res, next) => {
		return !req.headers['x-sessiontoken'] ? next() : res.status(402).json({ success: false, error: { message: 'Invalid access' } });
	},

	//get session user with keycloak
	checkSession: async (req, res, next) => {		
		const {idUser} = req.kauth.grant.access_token.content
		if(!idUser) return res.status(400).json({success:false, error: { message: 'User not found' } })

		let user_data = await redisClient.getAsync(`user-${idUser}`);

		let isGetSession = req.originalUrl.includes('/session') //get user from data with api get session

		if (!user_data || isGetSession) { 
			let userRes = await access.request({
				url: `${versionApi}/user/${idUser}` //add default version api	
			}).then(response => response.data)
			if(userRes.success){

				const { idCallcenter, _id, fullName, role, accessPermission, sip,isActive, email, callcenter } = userRes.result;
				if (isActive===false){
				    return res.status(400).json({ success: false,active:false });
				}								
				let callcenter_data = await redisClient.getAsync(`mobile-callcenter-${idCallcenter}`);
				callcenter_data = callcenter_data ? JSON.parse(callcenter_data) : Object.assign({});				
				['hubspot', 'nhanh', 'vietguy', 'sapo', 'integrator', 'fpt', 'mio'].map((item) => callcenter_data[item] = userRes[item]);
				callcenter_data.callcenter = callcenter //get api version
				await redisClient.setAsync(`mobile-callcenter-${idCallcenter}`, JSON.stringify(callcenter_data));
				let user_data = await redisClient.getAsync(`user-${_id}`);
				user_data = user_data ? JSON.parse(user_data) : {};
				user_data = Object.assign(user_data, { fullName, email, role, accessPermission, sip, idCallcenter, idUser, _id: idUser, createdAt: Date.now(), sessiontype: {} });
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
					if (user_data.sessiontype[sessiontype]) { io.emit(_id, { type: 'disconnect', device: sessiontype }); }
					user_data.sessiontype[sessiontype] = true;
				}
				await redisClient.setAsync(`user-${_id}`, JSON.stringify(user_data));

				//dev
				// let idDev = new Date().getTime()
				// console.log("user id", _id)
				// await redisClient.setAsync(`web-user-${_id}-dev-${idDev}`, 'off')

				// format version api				
				callcenter_data.callcenter.versionApi = callcenter_data.callcenter.versionApi ? `/api/${callcenter_data.callcenter.versionApi}` : null				
				const session = Object.assign({}, callcenter_data, user_data);								
				// console.log("session data", session)
				req.session.user = session;
				return next()
			}
		}
		user_data = JSON.parse(user_data);
		
		let callcenter_data = await redisClient.getAsync(`mobile-callcenter-${user_data.idCallcenter}`);		
		callcenter_data = JSON.parse(callcenter_data);
		
		// format version api
		callcenter_data.callcenter.versionApi = callcenter_data.callcenter.versionApi ? `/api/${callcenter_data.callcenter.versionApi}` : null
		let result = { ...user_data, ...callcenter_data };
		delete result.tokens;
		
		//dev				
		// if(!!idDev){
		// 	console.log('session user id', decoded.idUser)
		// 	let dev_data = await redisClient.getAsync(`web-user-${decoded.idUser}-dev-${idDev}`)
		// 	if(!!dev_data) req.session.dev = dev_data
		// 	result.status = dev_data
		// 	result.idDev = idDev
		// }			
		req.session.user = result;
		return next();
	},
};
