import express from 'express';
import session from 'express-session';
import bodyParser from 'body-parser';
import favicon from 'serve-favicon';
import morgan from 'morgan';
import cors from 'cors';
import port from './config/port';
import schedule from './lib/schedule';
// remove database
// import { MongoClient } from 'mongodb';
// import { url, options, db_name } from './config/mongodb';

import fpt from './lib/fpt';
import integrator from './lib/integrator';
import restore3rd from './lib/restore3rd';
const app = express();

app.use(session({
	secret: process.env.SESSION_SECRET,
	resave: true,
	saveUninitialized: true
}));

app.use(cors());

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

app.use(express.static(`${__dirname}/static`));

// move integration to admin page
//open for authorize OAuth hubspot
app.set('view engine', 'ejs');
app.set('views', './view');

app.use(favicon(`${__dirname}/favicon.ico`));

app.use(morgan('dev'));

// move integration to admin page
// MongoClient.connect(url, options, async (err, client) => {
// 	if (err) { throw err; }
// 	const db = await client.db(db_name);
// 	require('./route/api/integrator')(app, db);
// 	require('./route/api/nhanh')(app);
// 	require('./route/api/vietguy')(app);
// 	require('./route/api/nexmo')(app);
// 	require('./route/api/sapo')(app);
// 	require('./route/api/hubspot')(app);
// 	require('./route/api/mio')(app);
// 	require('./route/api/fpt')(app);
// 	require('./route/third-party/hubspot')(app);
// 	require('./route/third-party/nhanh')(app);
// 	require('./route/third-party/vietguy')(app);
// 	require('./route/third-party/nexmo')(app);
// 	require('./route/third-party/sapo')(app);
// 	require('./route/third-party/fpt')(app);
// 	require('./route/third-party/mio')(app);
// 	require('./route/third-party/integrator')(app);
// 	require('./route/authorize')(app);
// 	require('./route/index')(app, db);
// });

// new integration after move to admin page
require('./route/api/trigger')(app);
require('./route/api/integrator')(app);
require('./route/api/nhanh')(app);
require('./route/api/vietguy')(app);
require('./route/api/nexmo')(app);
require('./route/api/sapo')(app);
require('./route/api/hubspot')(app);
require('./route/api/mio')(app);
require('./route/api/fpt')(app);
require('./route/third-party/hubspot')(app);
require('./route/third-party/nhanh')(app);
require('./route/third-party/vietguy')(app);
require('./route/third-party/nexmo')(app);
require('./route/third-party/sapo')(app);
require('./route/third-party/fpt')(app);
require('./route/third-party/mio')(app);
require('./route/third-party/integrator')(app);
require('./route/authorize')(app);
//disable page integration
// require('./route/index')(app); //back index page with old integration

app.route('*').all((req,res)=>{
	res.json({message: "Gcalls integration"})
})

integrator.refreshAll2();	
schedule.refreshAll();
fpt.refreshAll();
integrator.refreshAll();
restore3rd.check3rdLog();
// b-omnibox/src/server.js gắn app này vào prefix /:sipDomain; chạy riêng: node index.js
export default app;
