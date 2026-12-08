import axios from 'axios';
import https from 'https';

const host = 'http://cloudsms.vietguys.biz:8088';

module.exports = axios.create({
	baseURL: host,
	httpsAgent: new https.Agent({ rejectUnauthorized: false })
});
