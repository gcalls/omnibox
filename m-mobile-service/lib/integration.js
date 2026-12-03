const axios = require('axios');
const https = require('https');
const config = require('../config/integration');

var instance = axios.create({
	baseURL: config.host,
	httpsAgent: new https.Agent({ rejectUnauthorized: false })
});

module.exports = instance;
