import express from 'express';
import to from 'await-to-js';
import integration from '../../lib/integration';
const {v, _v} = require('../../config/backendVersion');

module.exports = (app) => {

	let router = express.Router();
    
	//new integrator ua
	app.route('/ua/integration/:template_name/endpoint/:endpoint_name')
		.post(async (req, res) => {
			try {			 
				const user = req.body.user;
	  			delete req.body.user;   
				var { versionSchema } = user.callcenter
				if(!versionSchema){
					versionSchema = _v
				}
				const { template_name, endpoint_name } = req.params;
				const data = Object.assign({
					...req.body,					
				});
				data.idCallcenter = user.idCallcenter
				// console.log('host',host)				
				// console.log("endpoint name", endpoint_name)
				// console.log("data", data)
				const response = await integration.request({
					url: `/api/integrator/${template_name}/endpoint/${endpoint_name}`,
					method: 'POST',
					data,
					params: { versionSchema }
				});
				if(!response.success) {
					return res.status(400).json(response.data);
				}
				// console.log("response", response)
				return res.status(response.status).json(response.data);
			} catch (error) {
			    console.log('errr',error.message)
				return res.status(500).json({ success: false, error: { message: error.message } });
			}
		});

	app.use(router);

};
