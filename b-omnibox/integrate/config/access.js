import dotenv from 'dotenv';

dotenv.config();
const domain = process.env.ACCESS_SERVICE_DOMAIN,
	username = process.env.ACCESS_SERVICE_USERNAME,
	password = process.env.ACCESS_SERVICE_PASSWORD,
	defaultVersionSchema = process.env.VERSION_SCHEMA //version schema database

export { domain, username, password, defaultVersionSchema };
