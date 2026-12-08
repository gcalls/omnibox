import axios from "axios";
import express, { response } from "express";
import DataObjectParser from "dataobject-parser";
// import EndpointModel from "../../model/endpoint";
import access from '../../lib/access';
import {getTokenRedis} from '../../lib/redis'
import integratorLib from '../../lib/integrator'
import { versionSchema } from "../../config/access";
// const versionApi = '/api/v1'
const versionApi = '' // update version api in env domain/{version api}
module.exports = (app) => {
    const router = express.Router();
    //remove database
    // const Endpoint = new EndpointModel(db);

    router.route("/:endpoint_name").post(async (req, res) => {
        try {            
            let body = req.body
            const  { versionSchema } = req.query
            console.log("req.body", body);
            const { endpoint_name } = req.params;

            console.log("endpoint_name", endpoint_name);

            // const api = await Endpoint.readByName(endpoint_name);
            // console.log("api", api);

            //get endpoint from 3rd
            let endpoint = await access.request({
				url: `/integration/endpoint/name/${endpoint_name}`,
				method: 'GET',
                params: { versionSchema } //update version schema
			}).then(response => response.data)

            console.log('endpoint', endpoint)
            
            if(!endpoint.success) return res.json({success: false, message: "endpoint not found"})
            let api = endpoint.result
            let { url, method, parameters } = api;
            let data = Object.assign({});
            let params = Object.assign({});
            let headers = Object.assign({});

            //get integrator from 3rd
            let integrator = {}
            if(body.idCallcenter){
                let tokenRedis = await getTokenRedis(`${body.idCallcenter}-${api.idTemplate}`)
                // không log token ra console (Cloud Logging)
                if(tokenRedis){
                    body = Object.assign(body, JSON.parse(tokenRedis))
                }

                let resIntegrator = await access.request({
                    url: `/integrators/?filter={"idCallcenter":"${body.idCallcenter}","idTemplate":"${api.idTemplate}"}`,
                    method: 'GET',
                    params: { versionSchema } //update version schema
                }).then(response => response.data)
                console.log("res integrator", resIntegrator)
                if(resIntegrator.success){
                    integrator = resIntegrator.result[0]
                    body = Object.assign({
                        ...integrator.fields,
                        ...body
                    });
                    console.log("body map", body)
                }
            }

            parameters = DataObjectParser.untranspose(parameters);
            for (let key of Object.keys(parameters)) {
                const location = parameters[key];
                switch (location) {
                    case "query":
                        params[key] = body[key];
                        break;
                    case "body":
                        data[key] = body[key];
                        break;
                    case "header":
                        headers[key] = body[key];
                        break;
                    case "path":
                        url = url.replace(`:${key}`, body[key]);
                        break;
                }
            }
            // headers['Content-Type'] = "application/json"            
            data = Object.keys(data).length > 0 ? DataObjectParser.transpose(data).data() : "";
            const options = Object.assign({}, { url, method, headers, data, params });

            console.log("options", options);
            console.log("parameters", parameters);
            // console.log("params1", req.params);
            const response = await axios.request(options);
            return res.status(response.status).json(response.data);
        } catch (error) {
            console.log("error", error)
            return res.status(500).json({ success: false, error: { message: error.message } });
        }
    });

    //1. api call endpoint in template
    //2. old api handle endpoint
    // router.route("/:template_name/endpoint/:endpoint_name").post(async (req, res) => {
    //     try {      
    //         console.log("template endpoint")      
    //         let body = req.body
    //         console.log("req.body", body);
    //         const { template_name, endpoint_name } = req.params;

    //         console.log("endpoint_name", endpoint_name);

    //         //get endpoint from 3rd
    //         let endpoint = await access.request({
	// 			url: `/integration/${template_name}/endpoint/${endpoint_name}`,
	// 			method: 'GET'
	// 		}).then(response => response.data)

    //         console.log('endpoint', endpoint)
            
    //         if(!endpoint.success) return res.json({success: false, message: "endpoint not found"})
    //         let api = endpoint.result
    //         let { url, method, parameters, hardParams, type } = api;
    //         let data = Object.assign({});
    //         let params = Object.assign({});
    //         let headers = Object.assign({});
            
    //         //get integrator from 3rd
    //         let integrator = {}
    //         if(body.idCallcenter){
    //             let tokenRedis = await getTokenRedis(`${body.idCallcenter}-${api.idTemplate}`)
    //             console.log("token redis", tokenRedis)
    //             if(tokenRedis){
    //                 body = Object.assign(body, JSON.parse(tokenRedis))
    //             }

    //             let resIntegrator = await access.request({
    //                 url: `/integrators/?filter={"idCallcenter":"${body.idCallcenter}","idTemplate":"${api.idTemplate}"}`,
    //                 method: 'GET'
    //             }).then(response => response.data)
    //             console.log("res integrator", resIntegrator)
    //             if(resIntegrator.success){
    //                 integrator = resIntegrator.result[0]
    //                 body = Object.assign({
    //                     ...integrator.fields,
    //                     ...body
    //                 });
    //                 console.log("body map", body)

    //                 //update store token in redis when call endpoint auth
    //                 if(type == 'auth'){      
    //                     console.log("get token new endpoint auth", endpoint_name)                  
    //                     let token = await integratorLib.getToken2(integrator, api)
    //                     return res.json({success: true, result: token})
    //                 }
    //             }
    //         }

    //         parameters = DataObjectParser.untranspose(parameters);
    //         for (let key of Object.keys(parameters)) {
    //             const location = parameters[key];
    //             //update not add value null or undefined in endpoint
    //             if(body[key] !== null && body[key] !== undefined){
    //                 switch (location) {
    //                     case "query":
    //                         params[key] = body[key];
    //                         break;
    //                     case "body":
    //                         data[key] = body[key];
    //                         break;
    //                     case "header":
    //                         headers[key] = body[key];
    //                         break;
    //                     case "path":
    //                         url = url.replace(`:${key}`, body[key]);
    //                         break;
    //                 }
    //             }                
    //         }
            
    //         //hard params
    //         if(hardParams){
    //             !!hardParams['body'] && Object.assign(data, hardParams['body'])
    //         }
            
    //         data = Object.keys(data).length > 0 ? DataObjectParser.transpose(data).data() : "";
    //         const options = Object.assign({}, { url, method, headers, data, params });

    //         console.log("options", options);
    //         console.log("parameters", parameters);
    //         // console.log("params1", req.params);
    //         const response = await axios.request(options)            
    //             //update case token expire -> call api get token -> call endpoint again
    //             .catch(async error => {
    //                 console.log("call endpoint error", error)
    //                 if(integrator && body.idCallcenter){
    //                     let token = await integratorLib.getToken2(integrator, api)
    //                     if(!!token){
    //                         body = Object.assign(body, JSON.parse(token))
    //                         parameters = DataObjectParser.untranspose(parameters);
    //                         for (let key of Object.keys(parameters)) {
    //                             const location = parameters[key];
    //                             //update not add value null or undefined in endpoint
    //                             if(body[key] !== null && body[key] !== undefined){
    //                                 switch (location) {
    //                                     case "query":
    //                                         params[key] = body[key];
    //                                         break;
    //                                     case "body":
    //                                         data[key] = body[key];
    //                                         break;
    //                                     case "header":
    //                                         headers[key] = body[key];
    //                                         break;
    //                                     case "path":
    //                                         url = url.replace(`:${key}`, body[key]);
    //                                         break;
    //                                 }
    //                             }                
    //                         }
                            
    //                         //hard params
    //                         if(hardParams){
    //                             !!hardParams['body'] && Object.assign(data, hardParams['body'])
    //                         }
                            
    //                         data = Object.keys(data).length > 0 ? DataObjectParser.transpose(data).data() : "";
    //                         const options = Object.assign({}, { url, method, headers, data, params });

    //                         console.log("options", options);
    //                         console.log("parameters", parameters);
    //                         // console.log("params1", req.params);
    //                         const response = await axios.request(options)
    //                         return res.status(response.status).json({success: true, data: response.data});
    //                     }
    //                 }
    //             });
    //         console.log("response", response)
    //         return res.status(response.status).json({success: true, data: response.data});
    //     } catch (error) {
    //         console.log("error", error)
    //         return res.status(500).json({ success: false, error: { message: error.message } });
    //     }
    // });

    //new api handle endpoint new integration
    router.route("/:template_name/endpoint/:endpoint_name").post(async (req, res) => {
        let body = req.body        
        const { template_name, endpoint_name } = req.params;
        const { versionSchema } = req.query;
        let result = await integratorLib.handleEndpoint2(template_name, endpoint_name, body, versionSchema)        
        if(!result.success && result.retry){
            //call endpoint again with new token
            console.log("call again", template_name, endpoint_name)
            result = await integratorLib.handleEndpoint2(template_name, endpoint_name, body, versionSchema)
        }
        res.json(result)
    })

    //check log integration
    router.route("/:idCallcenter/checklog").get(async (req, res) => {
        let { versionSchema, data } = req.query; //schema versioning
		let { idCallcenter } = req.params;	  
        console.log("check log",data)    
        let result = await integratorLib.handleCheckLog(idCallcenter,data, versionSchema)
        res.json(result)
    })

    //restore log integration
    router.route("/:idCallcenter/restorelog").post(async (req, res) => {
        let body = req.body        
        const { idCallcenter } = req.params;
        const { templateName } = body;
        const { versionSchema } = req.query;
        let result = await integratorLib.handleRestoreLog(templateName, idCallcenter, body, versionSchema)
        res.json(result)
    })

    app.use("/api/integrator", router);
};
