//remove database
// require('dotenv').config();

// const db_name = process.env.DB_NAME || "integration-manager"
// let url = `mongodb://${process.env.MONGO_HOST}/integration-manager`;
// let options = Object.assign({});

// options.useNewUrlParser = true
// options.useUnifiedTopology = true

// if (process.env.MONGO_URL) {
// 	url = process.env.MONGO_URL;
// } else {
// 	if (process.env.MONGO_REPL) { options.replicaSet = process.env.MONGO_REPL; }
// 	if (process.env.MONGO_USER && process.env.MONGO_PWD) {
// 		options = Object.assign(options, {
// 			authSource: 'admin',
// 			auth: { user: process.env.MONGO_USER, password: process.env.MONGO_PWD }
// 		});
// 	}
// }

// module.exports = { url, options, db_name };

