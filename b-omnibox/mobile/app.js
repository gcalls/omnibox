import express from 'express';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import device from 'express-device';
import session from 'express-session';
// import { MongoClient } from 'mongodb';// disable mongo
import redis from 'redis';
import cors from 'cors';
import http from 'http';
import Promise from 'bluebird';
import path from 'path';
import fs from 'fs';
// import Keycloak from 'keycloak-connect'; //IAM service
import KeycloakMultiRealm from 'keycloak-connect-multirealm';
import logger from './config/logger';
import { url, options, db_name } from './config/mongodb';// disable mongo
import { storage_url, subscription_url, passwordRedis } from './config/redis';
import { host, port, websocket, defaultRealm } from './config/host';
import { isLoggedIn, checkSession } from './middleware/auth';
require('dotenv').config();

const app = express();
const server = http.createServer(app);

//keycloak
const memoryStore = new session.MemoryStore()
const kcConfig = JSON.parse(fs.readFileSync(path.resolve(__dirname, './keycloak.json'), 'utf-8'))

// const keycloak = new Keycloak({store: memoryStore}, 'keycloak.json')
const keycloak = new KeycloakMultiRealm({store: memoryStore}, kcConfig) //keycloak multi realm

//override functions get realm name
keycloak.getRealmNameFromRequest = (req) => {    
  console.log("get realm name")
	if(req.query.tenant){		
		req.session.tenant = encodeURIComponent(req.query.tenant)
		return req.query.tenant
	}
	if(req.session.tenant) return req.session.tenant	  
	return defaultRealm
    // return req.originalUrl.split('/')[1];
}

Promise.promisifyAll(redis);

const subscriber = redis.createClient(subscription_url, {
  password: passwordRedis
});
const publisher = redis.createClient(storage_url, {
  password: passwordRedis
});

const sessionMiddleware = session({
  // Giá trị nằm trong .env (copy từ 1config/env/*.env bằng 1config/cp.sh), không hardcode trong repo public
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: true
});

app.use(cors());

app.use(sessionMiddleware);

const io = require('socket.io')(server, {
  transports: ['websocket'],
  pingTimeout: 5000,
  path: process.env.CALLBOX_DEMO_PATH ? "/mobilesocket" : ""
});



app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

app.use(device.capture());

app.use(morgan('short', { stream: logger.stream }));

//keycloak
app.use(keycloak.middleware())
require('./route/unauthenticated/auth_keycloak')(app)
require('./route/unauthenticated/calllog')(app)
require('./route/unauthenticated/integration')(app)
require('./route/unauthenticated/nexmo')(app)

app.use((req,res,next)=>{
  req.headers.authorization ? next() : res.status(401).send("Access denied")
})

app.use(keycloak.protect())
app.use(checkSession)

// require('./route/session')(app, publisher, io); // disable session, use use session keycloak
// app.use(isLoggedIn); use auth keycloak
require('./route/session-iam')(app, publisher, io);
require('./route/contact')(app);
require('./route/contact_field')(app);
require('./route/contact_group')(app);
require('./route/activity')(app);
require('./route/call_log')(app);
require('./route/agent')(app, publisher);
require('./route/template')(app);
require('./route/integration')(app);
require('./lib/pubsub')(publisher, subscriber, io);
publisher.keysAsync('mobile-callcenter-*').then(async (keys) => {
  await Promise.map(keys, async (key) => {
    const idCallcenter = key.split('-')[1];
    let data = await publisher.getAsync(key);
    data = JSON.parse(data);
    for (let idUser in data.status) {
      let userStatus = data.status[idUser];
      await Promise.map(userStatus.sockets || [], async (socket) => {
        await publisher.delAsync(socket);
        publisher.publish('socketDisconnected', JSON.stringify({ idCallcenter, idUser, idSocket: socket }));
      });
      userStatus.sockets = [];
      data.status[idUser] = userStatus;
    }
    return publisher.setAsync(key, JSON.stringify(data));
  });
})

publisher.keys('callcenter-*', async (err, keys) => {
	await Promise.map(keys, async (key) => {	
		const idCallcenter = key.split('-')[1];
		let callcenterData = await publisher.getAsync(key);
		callcenterData = JSON.parse(callcenterData);
		await Promise.map(Object.keys(callcenterData), async (idUser) => {
			console.log("Restart server handle disconnect idUser", idUser);
			let webSocketIds = (callcenterData[idUser].sockets || []).filter((item) => (item.device !== 'web'));
			if (webSocketIds.length > 0) {
				let idSocket = webSocketIds[0]['idSocket'];
        console.log("Restart server handle disconnect idSocket ", idSocket);
				callcenterData[idUser].sockets = callcenterData[idUser].sockets.filter((item) => (item.device === 'web'));
				publisher.setAsync(key, JSON.stringify(callcenterData));
				return publisher.publish('socketDisconnected', JSON.stringify({ idCallcenter, idUser, idSocket, device: webSocketIds[0]['device'] }));
			}
		});
	})
  server.listen(port, () => console.log(`Server has started listening on port ${port}...`));
})

export default app;
