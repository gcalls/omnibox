// import config from '../config.json';

import {getConfig} from './configEncrypt';
import { gConst } from '../lib/gConst';

const config = getConfig();

// require('dotenv').config()

let serverName = localStorage.getItem(gConst.STORAGE_GCALLS_SERVER) ? localStorage.getItem(gConst.STORAGE_GCALLS_SERVER) : (process.env["REACT_APP_GCALLS_MOBILE"] || gConst.DEFAULT_MOBILE_DOMAIN);

const mobileDomain = config[serverName]?.mobileDomain;
const recordHost = config[serverName]?.recordHost;



export default { 
    mobileDomain,
    recordHost,
}
// module.exports = {
//     mobileDomain,
//     recordHost
// }