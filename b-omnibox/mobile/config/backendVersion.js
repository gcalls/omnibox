const dotenv = require('dotenv');

dotenv.config();

module.exports = {
	_v: process.env.VERSION_SCHEMA,
	v: process.env.VERSION_API,
};
