// require("dotenv").config();

// const db_name = process.env.DB_NAME || "mobile-service";
// let url = `mongodb://${process.env.MONGO_HOST}/${db_name}`;
// let options = Object.assign({});
// if (process.env.MONGO_URL) {
//   url = process.env.MONGO_URL;
// } else {
//   if (process.env.MONGO_REPL) {
//     options.replicaSet = process.env.MONGO_REPL;
//   }
//   if (process.env.MONGO_USER && process.env.MONGO_PWD) {
//     options = Object.assign(options, {
//       authSource: "admin",
//       auth: { user: process.env.MONGO_USER, password: process.env.MONGO_PWD },
//     });
//   }
// }
// module.exports = { url, options, db_name };
