require('dotenv').config();

module.exports = {
	storage_url: `redis://${process.env.REDIS_HOST}`,
	subscription_url: `redis://${process.env.REDIS_SUBSCRIPTION_HOST}`,
	passwordRedis: process.env.REDIS_PASSWORD
};
