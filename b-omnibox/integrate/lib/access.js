import axios from 'axios';
import https from 'https';
import { domain, username, password } from '../config/access';

const token = 'Bearer ' + new Buffer(`${username}:${password}`).toString('base64');

export default axios.create({
	baseURL: domain,
	headers: { 'Authorization': token },
	httpsAgent: new https.Agent({ rejectUnauthorized: false })
});

