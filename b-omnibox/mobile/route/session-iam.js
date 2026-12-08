import express from 'express';

import MobileDetect from 'mobile-detect';
import { checkSession } from '../middleware/auth';

module.exports = (app, publisher, io) => {

	let router = express.Router();

	router.route('/session')
		.get( checkSession,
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
					// user.integrator[key] = true;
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
			
			//online agent api			
			let user_data = await publisher.getAsync(`agent-callcenter-${user.idCallcenter}`);
			let status = 'online';
			if(!!user_data){
				user_data = JSON.parse(user_data)
				if(user_data.length > 0){
					let index = user_data.findIndex( x => x._id === user._id)

					if(index !== -1 && user_data[index].status && user_data[index].status != 'offline') {
						status = user_data[index].status
					}
				}
			}

			const sip = user.sip;

			return res.json({
				success: true, 
				result: {
					...user,
					sip: sip,
					status: status
				}
			});
			

			// if (req.device.type === 'desktop') {
			// 	return res.json({
			// 		success: true, result: {
			// 			...user,
			// 			sip: user.accessPermission.indexOf('extension') === -1 ? null : sip
			// 		}
			// 	});
			// } else if (req.device.type === 'phone' || req.device.type === 'tablet') {
			// 	const md = new MobileDetect(req.headers['user-agent']);
			// 	if (md.os() === 'iOS') {
			// 		return res.json({
			// 			success: true, result: {
			// 				...user,
			// 				sip: user.accessPermission.indexOf('ios') === -1 ? null : sip
			// 			}
			// 		});
			// 	} else if (md.os() === 'AndroidOS') {
			// 		return res.json({
			// 			success: true, result: {
			// 				...user,
			// 				sip: user.accessPermission.indexOf('android') === -1 ? null : sip
			// 			}
			// 		});
			// 	}
			// }

			// console.log("user session", user)
			// if(user.idDev=='null'){
			// 	let idDev = new Date().getTime()
			// 	console.log("new devId", idDev)
			// 	await publisher.setAsync(`web-user-${user._id}-dev-${idDev}`, 'off')
			// 	req.session.dev = 'off'
			// 	user.idDev = idDev
			// 	user.status = 'off'
			// }
			
			// return res.json({ success: true, result: user });
		});


	router.route('/signout')
		.post(
			checkSession,
			async (req, res) => {
				let user = Object.assign({}, req.session.user);				
				req.session.user = null;				
				let user_data = await publisher.getAsync(`user-${user._id}`);
				if (!user_data) { return res.json({ success: true }); }
				user_data = JSON.parse(user_data);				
				if (req.device.type === 'desktop') {
					delete user_data.sessiontype['extension'];
				} else if (req.device.type === 'phone' || req.device.type === 'tablet') {
					const md = new MobileDetect(req.headers['user-agent']);
					if (md.os() === 'iOS') {
						delete user_data.sessiontype['ios'];
					}
					if (md.os() === 'AndroidOS') {
						delete user_data.sessiontype['android'];
					}
				}
				await (Object.keys(user_data.sessiontype).length === 0) ?
					publisher.delAsync(`user-${user._id}`) : publisher.setAsync(`user-${user._id}`, JSON.stringify(user_data));

				//online agent api			
				let allUser = await publisher.getAsync(`agent-callcenter-${user.idCallcenter}`);						
				if(!!allUser){
					allUser = JSON.parse(allUser)
					if(allUser.length > 0){
						let index = allUser.findIndex( x => x._id === user._id)
						if(index !== -1){				
							allUser[index].online = false;
							await publisher.setAsync(`agent-callcenter-${user.idCallcenter}`,JSON.stringify(allUser));
						}
					}				
				}

				return res.json({ success: true });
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

	app.use(router);

};