// Bản phát hành CDN: sdk.gcalls.co/callpack/
//   jssip.js     → biến toàn cục `Calllog` (JsSIP + lõi SDK, không có storage)
//   firestore.js → `CallpackFirestore`, tự đăng ký `Calllog.storages.firestore` (nạp sau jssip.js)
//   couchdb.js   → `CallpackCouchDB`,   tự đăng ký `Calllog.storages.couchdb`   (nạp sau jssip.js)
// Chạy: npm run build:cdn → dist/callpack/
const path = require('path');
const TerserPlugin = require('terser-webpack-plugin');

const lib = (name) => ({ name, type: 'var', export: 'default' });

module.exports = {
  mode: 'production',
  target: 'web',
  entry: {
    jssip: { import: './src/cdn/jssip.js', library: lib('Calllog') },
    firestore: { import: './src/cdn/firestore.js', library: lib('CallpackFirestore') },
    couchdb: { import: './src/cdn/couchdb.js', library: lib('CallpackCouchDB') },
  },
  output: {
    filename: '[name].js',
    path: path.resolve(__dirname, 'dist/callpack'),
    clean: true,
  },
  performance: { hints: false },
  optimization: {
    minimize: true,
    minimizer: [
      new TerserPlugin({
        parallel: true,
        extractComments: false,
        terserOptions: { output: { ascii_only: true } },
      }),
    ],
  },
};
