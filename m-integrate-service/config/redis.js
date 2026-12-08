require('dotenv').config();

module.exports = {
	storage_url: `redis://${process.env.REDIS_HOST}`,	
	passwordRedis: process.env.REDIS_PASSWORD
};
