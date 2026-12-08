import axios from 'axios';
import https from 'https';
import { domain } from '../config/nhanh';

module.exports = axios.create({
	baseURL: domain,
	headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
	httpsAgent: new https.Agent({ rejectUnauthorized: false }),
	method: 'POST'
});
