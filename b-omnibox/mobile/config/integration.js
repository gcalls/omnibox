const dotenv = require('dotenv');

dotenv.config();

module.exports = { host: process.env.INTEGRATION_MANAGER_HOST };
