require('dotenv').config();

module.exports = {
	host: process.env.HOST,
	port: process.env.PORT,
	websocket: process.env.WEBSOCKET,
	defaultRealm: process.env.KC_DEFAULT_REALM,
	defaultVersionApi: process.env.DEFAULT_VERSION_API
};
