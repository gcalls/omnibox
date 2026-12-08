import axios from 'axios';
import https from 'https';
import { domain } from '../config/fpt';
import { CronJob } from 'cron';
import access from './access';
import to from 'await-to-js';

const rule = '0 0 */23 * * *';

const client = axios.create({
	baseURL: domain,
	httpsAgent: new https.Agent({ rejectUnauthorized: false })
});

const getToken = async (item) => {
	try {
		const { client_id, client_secret, scope, session_id } = item;
		const response = await client.request({
			url: '/oauth2/token',
			method: 'POST',
			data: { grant_type: 'client_credentials', client_id, client_secret, scope, session_id }
		}).then((response) => (response.data));
		return ({ access_token: response.access_token, retrievedAt: Date.now(), renewedAt: Date.now() + 1000 * 3600 * 23 });
	} catch (error) {
		return Promise.reject(error);
	}
};

const refreshOne = async (item) => {
	const job = new CronJob(rule, async () => {
		let [error, response] = await to(access.request({
			url: `/fpt/${item._id}`,
			method: 'GET'
		}));
		if (error) { return; }
		if (response.data.success) {
			const data = await getToken(response.data.result);
			return access.request({
				url: `/fpt/${item._id}`,
				method: 'PUT',
				data
			});
		}
	});
	return job.start();
};

module.exports.client = client;

module.exports.getToken = getToken;

module.exports.refreshOne = refreshOne;

module.exports.refreshAll = async () => {
	let [error, response] = await to(access.request({
		url: '/fpts',
		method: 'GET'
	}));
	if (error) { return; }
	const fpts = response.data.success ? response.data.result : [];
	return fpts.map(async (item) => {
		const { client_id, client_secret, scope, session_id } = item;
		if (client_id && client_secret && scope && session_id) {
			const data = await getToken(item);
			await access.request({
				url: `/fpt/${item._id}`,
				method: 'PUT',
				data
			});
			return refreshOne(item);
		}
	});
};
