// b-omnibox – điểm vào: dotenv → babel-register (mã cũ dùng import/export) → src/server.js
require('dotenv').config();
require('babel-register');
require('babel-polyfill');
require('./src/server');
