const fetch = require("node-fetch");
const path = require('path');
const fs = require('fs');
var CryptoJS = require("crypto-js");
require('dotenv').config()

class CreateConfig {
  apply(compiler) {
    compiler.hooks.beforeCompile.tapAsync('EncryptConfig', async (params, callback) => {

      const callboxConfig = fs.readFileSync('config.json', 'utf8');
      var ciphertext = CryptoJS.AES.encrypt(JSON.stringify(JSON.parse(callboxConfig)), process.env["CONFIG_KEY"]).toString();
      // Ghi đồng bộ: src/index.js import file này, build sạch (chưa có file) không được chạy trước khi ghi xong
      fs.writeFileSync("./callbox-config-encrypt.json", JSON.stringify({ data: ciphertext }));
      callback();
    });
  }
}

module.exports = {
  experiments: {
    outputModule: true,
  },
  output: {
    filename: 'index.js',
    path: path.resolve(__dirname, 'build'),
    library: {
      type: 'module',
    },
  },
  plugins: [new CreateConfig()],
};