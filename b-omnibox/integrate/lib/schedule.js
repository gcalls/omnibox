import { CronJob } from 'cron';
import to from 'await-to-js';
import access from './access';
import hubspot from './hubspot';
import developer from '../config/developer';
import host from '../config/host';
import {setTokenRedis} from './redis'
const rule = '0 0 */4 * * *';

const updateToken = async (item) => {
	//old integration
	// if (!item.access_token || !item.refresh_token || !item.renewedAt) {
	// 	return { success: false };
	// }

	//format new integration
	if (!item.refresh_token) {
		return { success: false };
	}

	let [error, response] = await to(hubspot.request({
		url: '/oauth/v1/token',
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
		params: {
			grant_type: 'refresh_token',
			client_id: developer.client_id,
			client_secret: developer.client_secret,
			redirect_uri: `${host}/authorize/callback`,
			refresh_token: item.refresh_token
		}
	}));
	if (error) { return; }
	const { refresh_token, access_token } = response.data;
	const retrievedAt = Date.now();
	const renewedAt = retrievedAt + 1000 * 3600 * 5;
	const data = Object.assign({}, { access_token, refresh_token, retrievedAt, renewedAt });
	[error, response] = await to(access.request({
		url: `/hubspot/${item._id}`,
		method: 'PUT',
		data
	}));
	if (error) return { success: false };

	//set access_token hubspot
	if(item.idTemplate)
		await setTokenRedis(`${item.idCallcenter}-${item.idTemplate}`, JSON.stringify({Authorization: `Bearer ${access_token}`}))

	return { success: true };
};

const refreshOne = (item) => {
	if (item.access_token && item.refresh_token && item.renewedAt) {
		const job = new CronJob(rule, async () => {
			let [error, response] = await to(access.request({
				url: `/hubspot/${item._id}`,
				method: 'GET'
			}));
			if (error) { return; }
			if (response.data.success) { return updateToken(response.data.result); }
		});
		return job.start();
	}
};

module.exports.refreshOne = refreshOne;

module.exports.refreshAll = async () => {
	let [error, response] = await to(access.request({
		url: '/hubspots',
		method: 'GET'
	}));
	if (error) { return; }
	const hubspots = response.data.success ? response.data.result : [];
	return hubspots.map(async (item) => {
		if (item.access_token && item.refresh_token && item.renewedAt) {
			await updateToken(item);
			return refreshOne(item);
		}
	});
};
