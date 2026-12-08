require('babel-register');
require('babel-polyfill');
// Chạy riêng integrate (không qua b-omnibox/src/server.js)
const port = require('./config/port');
require('./app').default.listen(port, () => console.log(`Integration manager listening on port ${port}`));
