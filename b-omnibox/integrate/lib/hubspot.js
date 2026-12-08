import axios from 'axios';
import https from 'https';
import { CronJob } from 'cron';
import to from 'await-to-js';
import access from './access';
import hubspot from './hubspot';
import developer from '../config/developer';
import host from '../config/host';

module.exports = axios.create({
	baseURL: 'https://api.hubapi.com',
	httpsAgent: new https.Agent({ rejectUnauthorized: false })
});

const rule = '0 0 */4 * * *';

const updateToken = async (item) => {
	if (!item.access_token || !item.refresh_token || !item.renewedAt) {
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