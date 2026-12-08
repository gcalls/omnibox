import axios from 'axios';
import https from 'https';
import fs from 'fs';
import path from 'path';
import { domain } from '../config/fpt';
import { CronJob } from 'cron';
import access from './access';
import to from 'await-to-js';
import Promise from 'bluebird';
import DataObjectParser from "dataobject-parser";
import crypto from 'crypto'; //md5 for nhanh.vn
import MD5 from 'crypto-js/md5';
import {getTokenRedis, setTokenRedis} from "./redis"
import { defaultVersionSchema } from '../config/access';
import { calcTime, formatDate, handleDuration, handleStartTimeZoho, handleTimeBitrix, handleTimeCreate } from './sharedFunction';
const dotenv = require('dotenv');
dotenv.config();

const util = require("util");
const versionApi = ''
// case response error endpoint
const errorList = JSON.parse(fs.readFileSync(path.join(__dirname, '../errorList.json')))

const rule = '*/55 * * * *';
// const rule = '* * * * *';

module.exports.getToken = getToken;
module.exports.Testing = Testing;
module.exports.refreshOne = refreshOne;

const getToken = async (link) => {
	try {
        let response = ''
        if(link.startsWith("[POST]")){
            link = link.slice(6);
            response = await axios.post(link)
            .then((response) => (response.data));
        }else{
            response = await axios.get(link)
            .then((response) => (response.data));
        }

		return ({ access_token: response.access_token, refresh_token: response.refresh_token || "", retrievedAt: Date.now(), renewedAt: Date.now() + 1000 * 3300 });
	} catch (error) {
		return Promise.reject(error);
	}
};

const Testing = async () => {
	try {
        //var a='abc';
		return ({ description:'zzz' });
	} catch (error) {
		return Promise.reject(error);
	}
};

const refreshOne = async (item) => {
	const job = new CronJob(rule, async () => {
		let [error, response] = await to(access.request({
			url: `/integrator/${item._id}`,
			method: 'GET',
            params: { versionSchema: defaultVersionSchema } //update version schema
        }));
        if (error) { return; }
        
 		if (response.data.success) {
            let token         = item.token.trim()
            let field         = item.fields;
            var data = await getToken(response.data.result.token);
            var pos = token.lastIndexOf("refresh_token")+14;
            token = token.slice(0, pos);
            token = token +  data.refresh_token;
            field.Authorization = field.AuthorizationTag +  ' ' + data.access_token;
            data = ({fields:field,token:token});
            //console.log('DATA==',data);
			return access.request({
				url:  `/integrator/${item._id}`,
				method: 'PUT',
				data,
                params: { versionSchema: defaultVersionSchema } //update version schema
            })
		}
	});
	return job.start();
};

module.exports.refreshAll = async () => {
    //setInterval(async function() {
        let [error, response] = await to(access.request({
			url: `integrators/`,
			method: 'GET',
            params: { versionSchema: defaultVersionSchema } //update version schema
		}));
        if (error) {
            return Promise.reject(error);
        }
        const integrators = response.data.success ? response.data.result : [];
        
        // Với mỗi tích hợp => ta lấy
        integrators.map(async (integra) => {
            if (integra.token){
                let token = integra.token;
                token = token.trim();
                let id = integra._id;
                let field = integra.fields;
                let data = await getToken(token);
                if(data.refresh_token){
                    let pos = token.lastIndexOf("refresh_token")+14;
                    token = token.slice(0, pos);
                    token = token +  data.refresh_token;
                }
                field.Authorization = field.AuthorizationTag +  ' ' + data.access_token;
                data = ({fields:field,token});
                await access.request({
                    url:  `/integrator/${id}`,
                    method: 'PUT',
                    data,
                    params: { versionSchema: defaultVersionSchema } //update version schema
                })
                return refreshOne(integra);
            };
        });
}

const getToken2 = async (integrator, endpointData) => {
	try {        
        //get endpoint from 3rd
        let endpoint = Object.assign({}, endpointData)
        if(!endpointData){
            let endpointRes = await access.request({
                url: `/integration/endpoints/?filter={"idTemplate":"${integrator.idTemplate}", "type":"auth"}`,
                method: 'GET',
                params: { versionSchema: defaultVersionSchema } //update version schema
            }).then(response => response.data)
            console.log('endpoint', endpointRes)
            if(!endpointRes.success || endpointRes.result.length == 0) return false
            endpoint = endpointRes.result[0]
        }
        
        let api = endpoint
        let { url, method, parameters, response, header, hardParams } = api;
        let data = Object.assign({});
        let params = Object.assign({});
        let headers = Object.assign({});        
        parameters = DataObjectParser.untranspose(parameters);
        for (let key of Object.keys(parameters)) {
            const location = parameters[key];            
            switch (location) {
                case "query":
                    params[key] = integrator.fields[key];
                    break;
                case "body":
                    data[key] = integrator.fields[key];
                    break;
                case "header":
                    headers[key] = integrator.fields[key];
                    break;
                case "path":
                    url = url.replace(`:${key}`, integrator.fields[key]);
                    break;
            }
        }

        if(integrator.get_token_fields){
            for (let key of Object.keys(parameters)) {
                const location = parameters[key];            
                switch (location) {
                    case "body":
                        data[key] = integrator.get_token_fields[key];
                        break;
                    case "header":
                        headers[key] = integrator.get_token_fields[key];
                        break;
                }
            }
        }

        console.log("integrator.get_token_fields", integrator.get_token_fields)

    


        //hard params
        if(hardParams){            
            !!hardParams['body'] && Object.assign(data, hardParams['body'])
            !!hardParams['query'] && Object.assign(params, hardParams['query'])            
            !!hardParams['headers'] && Object.assign(headers, hardParams['headers'])            
        }
        
        data = DataObjectParser.transpose(data).data();

        //update content-type application/x-www-form-urlencoded
        if(headers['Content-Type'] === 'application/x-www-form-urlencoded'){
            let param = new URLSearchParams()
            for(let key in data){
                param.append(key, data[key])
            }            
            data = param.toString()            
        }
       
        const options = Object.assign({}, { url, method, headers, data, params });
        // console.log("options", options);        

        // Check saleforce demo or prod
        //  if (options.url === process.env.TEST_DOMAIN_INTEGRATOR_SALEFORCE) {
        //     options.url = process.env.TEST_DOMAIN_SALEFORCES
        // }

        const resultEndpoint = await axios.request(options).then(response => response.data);
        // console.log("get endpoint", endpointData)
        console.log("result endpoint", resultEndpoint,response['access_token'])

        //old flow get access token and token type
        // let token = ""        
        // for (let key of Object.keys(response)) {
        //     const location = response[key];            
        //     console.log("location", location, key, resultEndpoint[key])
        //     switch (location) {
        //         case "token":
        //             token += resultEndpoint[key];
        //             break;
        //         case "token_type":
        //             token = resultEndpoint[key] ? resultEndpoint[key] + " " + token : key + " " + token;
        //             break;                
        //     }
        // }
        
        //new flow map access_token and token_type 
        let token = resultEndpoint[response['token_type']] ?
                        resultEndpoint[response['token_type']] + " " + resultEndpoint[response['access_token']] :
                        response['token_type'] +" " + resultEndpoint[response['access_token']]

        //update case auth with refresh token
        if(response['refresh_token']){
            console.log("update refresh token", endpoint.name)
            let refresh_token = resultEndpoint[response['refresh_token']]
            access.request({
                url:  `/integrator/${integrator._id}`,
                method: 'PUT',
                data: { refresh_token: refresh_token },
                params: { versionSchema: defaultVersionSchema } //update version schema
            })
        }
                

        let auth = {}
        console.log("get token", endpoint.name, token.trim())
        console.log("endpoint name", endpoint.name)
        console.log("token", token.trim())
        console.log("header", header)
        if(header){            
            auth[header] = token.trim()
            setTokenRedis(`${integrator.idCallcenter}-${endpoint.idTemplate}`, JSON.stringify(auth))
            return auth
        }
        setTokenRedis(`${integrator.idCallcenter}-${endpoint.idTemplate}`, token.trim())
        return token
	} catch (error) {
        console.log("error", error)
        return false
		// return Promise.reject(error);
	}
};
module.exports.getToken2 = async (integrator, endpoint) => {
    return getToken2(integrator, endpoint)
}
const refreshOne2 = async (item, endpoint) => {    

    let response = await access.request({
        url: `${versionApi}/integrator/${item._id}`, //update api versioning
        method: 'GET',
        params: { versionSchema: defaultVersionSchema } //update version schema
    }).then(response => response.data)
    .catch(error => error)
    // console.log("response refreshOne2", response)        
    if (!response.success) return {error: "get integrator error"}
    
    await getToken2(response.result, endpoint)

	const job = new CronJob(rule, async () => {
		let response = await access.request({
			url: `${versionApi}/integrator/${item._id}`, //update api versioning
			method: 'GET',
            params: { versionSchema: defaultVersionSchema } //update version schema
        }).then(response => response.data)
        .catch(error => error)
        // console.log("response", response)        
 		if (!response.success) return {error: "get integrator error"}
        
        await getToken2(response.result, endpoint)
        
	});
	return job.start();
};

module.exports.refreshAll2 = async () => {
    
    let response = await access.request({
        url: `${versionApi}/integration/endpoints/?filter={"type":"auth"}`, //update api versioning
        method: 'GET',        
        params: { versionSchema: defaultVersionSchema } //update version schema
    }).then(response => response.data)

    if (!response.success) {
        return {error: "error get auth"}
    }
    
    const endpoints = response.success ? response.result : [];
    
    // Với mỗi tích hợp => ta lấy
    endpoints.map(async (endpoint) => {
        let response = await access.request({
            url: `${versionApi}/integrators/?filter={"idTemplate":"${endpoint.idTemplate}"}`, //update api versioning
            method: 'GET',       
            params: { versionSchema: defaultVersionSchema } //update version schema 
        }).then(response => response.data)                
        if(response.success){
            let integrators = response.result
            integrators.map(async(integrator) => {
                console.log("integrator", integrator.templateName)
                return refreshOne2(integrator, endpoint)
            })
        }        
    });
}

module.exports.handleEndpoint = async (endpoint_name, param)=>{
    try {            
        let body = param
        console.log("body", body);
        
        console.log("endpoint_name", endpoint_name);

        //get endpoint from 3rd
        let endpoint = await access.request({
            url: `/integration/endpoint/name/${endpoint_name}`,
            method: 'GET',
            params: { versionSchema: defaultVersionSchema } //update version schema
        }).then(response => response.data)

        // console.log('endpoint', endpoint)
        
        if(!endpoint.success) return {success: false, message: "endpoint not found"}
        let api = endpoint.result
        let { url, method, parameters, hardParams } = api;
        let data = Object.assign({});
        let params = Object.assign({});
        let headers = Object.assign({});

        //get integrator from 3rd
        let integrator = {}
        if(body.idCallcenter){
            let tokenRedis = await getTokenRedis(`${body.idCallcenter}-${api.idTemplate}`)
            // console.log("token redis", tokenRedis)
            if(tokenRedis){
                body = Object.assign(body, JSON.parse(tokenRedis))
            }

            let resIntegrator = await access.request({                
                url: `${versionApi}/integrators/?filter={"idCallcenter":"${body.idCallcenter}","idTemplate":"${api.idTemplate}"}`, //update api versioning
                method: 'GET',
                params: { versionSchema: defaultVersionSchema } //update version schema
            }).then(response => response.data)
            // console.log("res integrator", resIntegrator)
            if(resIntegrator.success){
                integrator = resIntegrator.result[0]
                body = Object.assign({
                    ...integrator.fields,
                    ...body
                });
                // console.log("body map", body)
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

        //hard params
        if(hardParams){
            !!hardParams['body'] && Object.assign(data, hardParams['body'])
        }

        if(headers['Authorization'].startsWith("Bearer Basic ")){
            headers['Authorization'].replace("Bearer ", "")         
        }

        // headers['Content-Type'] = "application/json"            
        data = Object.keys(data).length > 0 ? DataObjectParser.transpose(data).data() : "";
        const options = Object.assign({}, { url, method, headers, data, params });

        // console.log("options", options);
        // console.log("parameters", parameters);
        // console.log("params1", req.params);
        const response = await axios.request(options);
        return {success: true, result: response.data};
    } catch (error) {
        console.log("error", error)
        return { success: false, error: { message: error.message } };
    }
}

//handle endpoint new integration
const handleEndpoint2 = async (templateName, endpointName, param, versionSchema)=>{
    const traceId = "TRACEID:" + Date.now() + Math.random().toString(36).slice(2);
    try {            
        let body = param
        console.log("body", traceId, body, templateName, endpointName)
        
        //get endpoint from 3rd        
        let endpoint = await access.request({
            url: `/integration/${templateName}/endpoint/${endpointName}`,
            method: 'GET',
            params: { versionSchema: versionSchema ? versionSchema : defaultVersionSchema } //update version schema
        }).then(response => response.data)
        
         // console.log('endpoint', endpoint)

        let message = "endpoint not found";
         
        if(endpoint.message){
            message = endpoint.message
         }

        if(!endpoint.success) return {success: false, message: message}
        let api = endpoint.result
        let { url, method, parameters, deep_parameters, hardParams, type } = api;
        let data = Object.assign({});
        let params = Object.assign({});
        let headers = Object.assign({});

        function isJSON(str) {
            try {
                JSON.parse(str);
            } catch (e) {
                return false;
            }
            return true;
        }

        function randomString(length){
            let result = '';
            const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
            const charactersLength = characters.length;
            let counter = 0;
            while (counter < length) {
                result += characters.charAt(Math.floor(Math.random() * charactersLength));
                counter += 1;
            }
            return result;
        }



        //get integrator from 3rd
        let integrator = {}
        if(body.idCallcenter){
            let tokenRedis = await getTokenRedis(`${body.idCallcenter}-${api.idTemplate}`)
            console.log("token redis", tokenRedis)
            if(tokenRedis && isJSON(tokenRedis)){ 
                body = Object.assign(body, JSON.parse(tokenRedis))
            }
                
            let resIntegrator = await access.request({
                url: `/integrators/?filter={"idCallcenter":"${body.idCallcenter}","idTemplate":"${api.idTemplate}"}`,
                method: 'GET',
                params: { versionSchema: versionSchema ? versionSchema : defaultVersionSchema } //update version schema
            }).then(response => response.data)
            console.log("res integrator", traceId, resIntegrator)
            if(!resIntegrator.success) return { success: false, error: resIntegrator.error }

            integrator = resIntegrator.result[0]
            if(integrator && integrator.replace_field_names && integrator.replace_field_names.access_token){
                tokenRedis = `{"${integrator.replace_field_names.access_token}": "${tokenRedis}"}`
                body = Object.assign(body, JSON.parse(tokenRedis))
            }else{
                console.log("no replace_field_names.access_token")
            }
            console.log("post-processing token redis", tokenRedis)
            // if (integrator.fields.domain === process.env.TEST_INTEGRATOR_FIELDS_DOMAIN ) integrator.fields.domain = process.env.TEST_INSTANCE_URL_FIELDS_DOMAIN
            body = Object.assign({
                ...integrator.fields,
                ...body
            });
            // body = Object.assign({
            //     ...body,
            //     ...body.data[0]
            // })
            // console.log("body map", body)
            //update auth md5
            
            Object.keys(body).forEach(key => {
                if(body[key][0] !== "=") return body[key]
                let temp = body[key]    
                let algorithm = temp.split("(")[0]
                let str = temp.split("(")[1].slice(0, -1)
                let listInput = str.split(":")
                listInput.shift()        
                listInput.forEach(input => {
                    str = str.replace(":"+input, body[input])
                })
                //console.log("al", listInput, str)
                switch (algorithm) {
                    case "=md5":
                        body[key] = MD5(str).toString();
                        break;
                    default: body[key]; break;
                }                
            })
            
            //update store token in redis when call endpoint auth
            if(type == 'auth'){      
                console.log("get token new endpoint auth", traceId, endpointName)                  
                let token = await getToken2(integrator, api)
                return {success: true, result: token}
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
                    headers[key] = body[key] ? body[key] : ""; //fix value undefine call api error
                    break;
                case "path":
                    url = url.replace(`:${key}`, body[key]);
                    break;
            }
        }
        // deep_parameters = DataObjectParser.untranspose(deep_parameters); 
        //deep_parameters overrides all data[key]
        // const location = deep_parameters;
        console.log("deep_parameters", deep_parameters)
        function replacePlaceholders(obj, replacements) {
            if (typeof obj === 'string') {
              return obj.startsWith(':') ? replacements[obj.slice(1)] : obj.startsWith('function.') ? eval(replacements[obj.replace("function.","")]) : obj;
            }
            if (Array.isArray(obj)) {
              return obj.map(item => replacePlaceholders(item, replacements));
            }
            if (typeof obj === 'object') {
              return Object.fromEntries(
                Object.entries(obj).map(([key, value]) => [key, replacePlaceholders(value, replacements)])
              );
            }
            return obj;
          }
          
        //   deep_parameters = '{"body":{"request_id": ":request_id", "message": {"channel": ":channel", "from": ":from", "to": ":to", "content": {"text": ":text", "msg_type": ":msg_type", "sms_type": ":sms_type"}}}}';
        //   body = {"request_id": "id", "channel": "sms", "from": "smsSender", "to": "you", "text": "test", "msg_type": "text", "sms_type": "CSKH"}
          if (deep_parameters && deep_parameters.includes('body')) {
            const result = replacePlaceholders(JSON.parse(deep_parameters), body);
            console.log(JSON.stringify(result));
          
            // var data = JSON.parse(result);
            console.log("deep_parameters result.body", result.body);
          
            data = result.body
          
          }

        //hard params
        if(hardParams){
            !!hardParams['body'] && Object.assign(data, hardParams['body'])
            !!hardParams['query'] && Object.assign(params, hardParams['query'])            
            !!hardParams['headers'] && Object.assign(headers, hardParams['headers'])
        }

        // headers['Content-Type'] = "application/json"            
        data = Object.keys(data).length > 0 ? DataObjectParser.transpose(data).data() : "";

        //custom code for Nhanh.vn        
        if(integrator.templateName == 'nhanhv1'){
            let { secretKey, mobile } = data
            let d = JSON.stringify({ mobile: mobile || "" })
            let checksum = crypto.createHash('md5').update(`${secretKey}${d}`).digest('hex');
			checksum = crypto.createHash('md5').update(`${checksum}${d}`).digest('hex');
            delete data.secretKey
            delete data.mobile
            data.data = d            
            data.checksum = checksum
        }

        //custom code for mio
        if(integrator.templateName == 'mio'){
            let { client_id, secure_secret, cell_phone } = data
            if (!cell_phone) return { success: false, error: 'Invalid input' }
            const hash = crypto.createHash('sha256').update(`${client_id}${cell_phone}${secure_secret}`).digest('hex');
            data.hash = hash
            delete data.secure_secret
        }

        //update content-type application/x-www-form-urlencoded
        if(headers['Content-Type'] === 'application/x-www-form-urlencoded'){
            let param = new URLSearchParams()
            for(let key in data){
                param.append(key, data[key])
            }            
            data = param.toString()            
        }

        if(headers['Authorization'].startsWith("Bearer Basic ")){
            headers['Authorization'].replace("Bearer ", "")         
        }
        
        const options = Object.assign({}, { url, method, headers, data, params });

        console.log("options", traceId, options);
        // console.log("parameters", parameters);
        // console.log("params1", req.params);        

        const result = await axios.request(options)
            .then(response => response.data)
            .catch(error => { 
                console.log("error", traceId, error.response.data)
                return { error: error }
            })
        
        let check = true
        if(!result.error){
            //if data response include in error list, it will call get auth to get token and retry call endpoint again
            errorList.map((value) =>{            
                Object.keys(value).map(key => {                    
                    if(result[key] === value[key]){
                        check = false
                    }
                })
            })            
        }

        if(!check || !!result.error){
            console.log("handle endpoint failed, check result", traceId, check)
            console.log("refresh token", traceId, integrator.templateName)
            let token = await getToken2(integrator)            
            return token ? {success: false, error: { message: "call endpoint error, refresh token success" }, retry: true } :
                        {success: false, error: { message: "call endpoint error, refresh token failed or token error" }, retry: false }
        }
        console.log("done", traceId)
        return {success: true, data: result };
    } catch (error) {
        console.log("handleEndpoint2 error", traceId, error)
        return { success: false, error: { message: error.message } };
    }
}

module.exports.handleEndpoint2 = async (templateName, endpointName, param, versionSchema)=> {
    return handleEndpoint2(templateName, endpointName, param, versionSchema)
}

//handle check 3rd log
module.exports.handleCheckLog = async (idCallcenter,data, versionSchema)=>{
    try {
        data = JSON.parse(data)
        console.log("data", data);
        console.log("idCallcenter", idCallcenter);
        console.log("versionSchema", versionSchema);

        function checkValue(type, cases, val1, rval1, rval2) {
            let value = '';
            switch (cases) {
                case 'ie':
                try {
                    value = eval(val1) ? rval1 : rval2;
                } catch (error) {
                    value = rval2;
                }
                break;
        
                default:
                break;
            }
            switch (type) {
                case 'eval':
                return eval(value);
                break;
        
                default:
                return value;
                break;
            }
        }

        let resIntegrator = await access.request({                
            url: `/integrators/?filter={"idCallcenter":"${idCallcenter}"}`,
            method: 'GET',
            params: { versionSchema: versionSchema ? versionSchema : defaultVersionSchema } 
        }).then(response => response.data)
        let listResult = [];
        if(resIntegrator.success){
            let res = resIntegrator.result;
            if(res.length){
                for(let i=0; i < res.length; i++){
                    let {host, templateName, info, _id} = res[i];
                    if(!templateName || !host || host === templateName || !info){
                        continue;
                    }
                    //Only check sf
                    if(templateName !== 'salesforce'){
                        continue;
                    }
                    let {cdrConfig} = info;
                    if(!cdrConfig){
                        continue;
                    }

                    let { checkApi } = cdrConfig;

                    try {
                        if (checkApi && checkApi.length) {
                            let checkDatas = [];
                            let dFLength = checkApi.length;
                            let i = 0;
                            await (async () => {
                                while (i < dFLength) {
                                    let checkData = {}
                                    let e = checkApi[i];
                                    let dataSearch = e.data || '';
                                    if (!!dataSearch) {
                                        dataSearch = JSON.stringify(dataSearch);
                            
                                        let replaceData = e.replaceData;
                            
                                        if (!!replaceData && !!replaceData.length) {
                                            for (let i = 0; i < replaceData.length; i++) {
                                                try {
                                                    let key = Object.keys(replaceData[i])[0];
                                                    let value = replaceData[i][key];
                                                    let replaceVal = '';
                                                    try {
                                                        replaceVal = eval(value);
                                                    } catch (error) {
                                                        console.log("Error ", error)
                                                    }
                                                    dataSearch = dataSearch.replaceAll(key, replaceVal);
                                                } catch (error) {
                                                    console.log("Error ", error)
                                                }
                                            }
                                        }
                                        dataSearch = JSON.parse(dataSearch);
                                    }

                                    dataSearch.idCallcenter = idCallcenter;
                        
                                    let objectName = e.objectName;
                                    let endpointName = e.endpointName;
                                    let responseData = e.responseData;
                                    let response = await handleEndpoint2(templateName, endpointName,dataSearch,versionSchema);
                                    console.log("response: ",response.data)
                                    if (response.data) {
                                        try {
                                            if (responseData) {
                                                let item = response.data;
                                                if (Array.isArray(responseData) && responseData.length) {
                                                    for (const item3 of responseData) {
                                                        let key = Object.keys(item3)[0];
                                                        let value = item3[key];
                                                        value = 'item.' + value;
                                
                                                        !!eval(value) && (checkData[key] = eval(value));
                                                    }
                                                }
                                            }
                                        } catch (error) {
                                            console.log("Error ", error)
                                        }
                                    }
                                    if(Object.keys(checkData).length > 0){
                                        let objTemp = {};
                                        objTemp[objectName] = checkData;
                                        checkDatas.push(objTemp);
                                    }
                                    i++;
                                    // await timeout(1000);
                                }
                                console.log(checkDatas,checkDatas.length)
                                if(checkDatas.length){
                                    listResult.push({
                                        _id,
                                        host,
                                        templateName,
                                        error: '',
                                        data: checkDatas
                                    })
                                }else {
                                    listResult.push({
                                        _id,
                                        host,
                                        templateName,
                                        error: 'Not found',
                                        data: null
                                    })
                                }
                            })();
                        }
                    } catch (error) {
                        console.log("Error ", error)
                        listResult.push({
                            _id,
                            host,
                            templateName,
                            error: 'Error',
                            data: null
                        })
                    }
                }
            }
        }
        console.log("listResult",listResult)
        let result = {
            listResult
        };
        
        return {success: true, data: result };
    } catch (error) {
        console.log("error check log", error)
        return { success: false, error: { message: error.message } };
    }
}

//handle restore 3rd log
module.exports.handleRestoreLog = async (templateName, idCallcenter, body, versionSchema)=>{
    try {
        console.log("templateName", templateName);
        console.log("idCallcenter", idCallcenter);
        console.log("body", body);
        console.log("versionSchema", versionSchema);
        let data = body;
        // đổi host bản ghi âm (vd. host PBX cũ -> host record), cấu hình ở .env; không khai báo thì giữ nguyên
        const { RECORD_DOMAIN_OLD, RECORD_DOMAIN_NEW } = process.env;
        if (RECORD_DOMAIN_OLD && RECORD_DOMAIN_NEW && data.recordings_url) {
            data.recordings_url = data.recordings_url.replace(RECORD_DOMAIN_OLD, RECORD_DOMAIN_NEW);
        }
        data.playing_recordings_url = data.recordings_url.replace("download.php","play.php")

        const calllog_info = { body: data };
        
        const handleTimeCreate2 = handleTimeCreate;
        const handleDuration2 = handleDuration;
        const handleTimeBitrix2 = handleTimeBitrix;
        const formatDate2 = formatDate;
    
        
    
        let startTimeZoho = handleStartTimeZoho(calllog_info.body.start);
        let se_module = "$se_module";

        const result = {
            data: null,
            error: "Restore Fail"
        };

        let resIntegrator = await access.request({                
            url: `/integrators/?filter={"idCallcenter":"${idCallcenter}","_id":"${body.idIntegrator}"}`,
            method: 'GET',
            params: { versionSchema: versionSchema ? versionSchema : defaultVersionSchema } 
        }).then(response => response.data)

        console.log("resIntegrator",resIntegrator)

        if(!resIntegrator.success){
            result.error = 'Integrator not found'
            return {success: true, data: result };
        }
        let res = resIntegrator.result;
        let integrator = res[0];

        let {host, templateName, info, _id} = integrator;
        if(!templateName || !host || host === templateName || !info){
            result.error = 'Require more info'
            return {success: true, data: result };
        }
        //Only check sf
        if(templateName !== 'salesforce'){
            result.error = 'Require more info'
            return {success: true, data: result };
        }
        let {cdrConfig} = info;
        if(!cdrConfig){
            result.error = 'Require more info'
            return {success: true, data: result };
        }
        
        let { listUser, getData,getOwner, restoreData, requireObjectId, requireOwnerId } = cdrConfig;

        if(!getData || !restoreData){
            result.error = 'Config not found'
            return {success: true, data: result };
        }

        let listAgent = await access.request({
            method: "GET",
            url: versionApi ?
                `${versionApi}/callcenter/${idCallcenter}/agents/all` :
                `/callcenter/${idCallcenter}/agents/all`,
            headers: {
                "Content-Type": "application/json; charset=utf-8"
            },
            params: { versionSchema: versionSchema ? versionSchema : defaultVersionSchema } 
        }).then(response => response.data)    
        console.log("listAgent ",listAgent)     
        if(listAgent.success){
            for(let i=0;i<listAgent.result.length;i++){
                if(listAgent.result[i].sip){
                    let sipUrl = listAgent.result[i].sip.extension+"@"+listAgent.result[i].sip.domain
                    sipUrl = sipUrl.split(':')[0]
                    console.log("sipUrl", sipUrl, "sip_uri", body.sip_uri)
                    if(sipUrl==body.sip_uri){
                        body.idAgent = listAgent.result[i]._id
                        body.agent_name = listAgent.result[i].fullName
                        body.email = listAgent.result[i].email
                    }
                }
            }
        }
        console.log("body data ",body) 
        if(!body.idAgent) {
            result.error = 'Agent not found'
            return {success: true, data: result };
        }

        let IdUser = ""
        let UserName = body.agent_name
        let getUserData = {}
        // getOwner = [
        //     {
        //       "objectName": "User",
        //       "endpointName": "query_object_salesforce",
        //       "responseData": [
        //         {
        //           "IdUser": "records[0].Id"
        //         },
        //         {
        //           "UserName": "records[0].Name"
        //         }
        //       ],
        //       "data": {
        //         "data": "Name,Id,Email",
        //         "object": "User",
        //         "field_phone": "Email",
        //         "phone": "{email}"
        //       },
        //       "replaceData": [
        //         {
        //           "{email}": "data.email2"
        //         }
        //       ]
        //     }
        //   ]
          data.email2 = data.email.replace("+","%2B")
          console.log(data.email2)
        if(getOwner && getOwner.length){
            //Api get owner here
            for (let e of getOwner) {
                let dataSearch = e.data || "";
                if (!!dataSearch) {
                  dataSearch = JSON.stringify(dataSearch);
          
                  let replaceData = e.replaceData;
          
                  if (!!replaceData && !!replaceData.length) {
                    for (let i = 0; i < replaceData.length; i++) {
                      try {
                        let key = Object.keys(replaceData[i])[0];
                        let value = replaceData[i][key];
                        let replaceVal = "";
                        try {
                          replaceVal = eval(value);
                        } catch (error) {
                          console.log(1, "Error ", error);
                        }
                        dataSearch = dataSearch.replaceAll(key, replaceVal);
                      } catch (error) {
                        console.log(1, "Error ", error);
                      }
                    }
                  }
                  dataSearch = JSON.parse(dataSearch);
                }
          
                let endpointName = e.endpointName;
                let responseData = e.responseData;
                // console.log("dataSearch :", dataSearch);
                dataSearch.idCallcenter = idCallcenter;
          
                let response = await handleEndpoint2(
                  templateName,
                  endpointName,
                  dataSearch,
                  versionSchema
                );
                if (!response.success && response.retry) {
                  //call endpoint again with new token
                  console.log("call again", templateName, endpointName);
                  response = await handleEndpoint2(
                    templateName,
                    endpointName,
                    dataSearch,
                    versionSchema
                  );
                }
                console.log(util.inspect(response, false, null, true));
                if (response.data) {
                  try {
                    let item1 = response.data;
                    if (responseData) {
                      if (Array.isArray(responseData) && responseData.length) {
                        for (const item3 of responseData) {
                          let key = Object.keys(item3)[0];
                          let value = item3[key];
                          value = "item1." + value;
                          !!eval(value) && (getUserData[key] = eval(value));
                        }
                      }
                    }
                  } catch (error) {
                    console.log(1, "Error ", error);
                  }
                }
              }
            !!getUserData.IdUser && (IdUser = getUserData.IdUser);
            !!getUserData.UserName && (UserName = getUserData.UserName);
        }else{
            if(listUser && listUser.length){
                for(let i = 0; i < listUser.length; i++){
                    if(listUser[i].email === body.email) {
                        IdUser = listUser[i].id;
                        UserName = listUser[i].name;
                    }
                }
            }
        }
        
        console.log("IdUser: ",IdUser)
        console.log("UserName: ",UserName)
        if(!IdUser && !!requireOwnerId) {
            result.error = 'User not found'
            return {success: true, data: result };
        }

        let getIdData = {};
        let restoreResponse = [];
        if(getData.length){
            for (let e of getData) {
                let dataSearch = e.data || "";
                if (!!dataSearch) {
                  dataSearch = JSON.stringify(dataSearch);
          
                  let replaceData = e.replaceData;
          
                  if (!!replaceData && !!replaceData.length) {
                    for (let i = 0; i < replaceData.length; i++) {
                      try {
                        let key = Object.keys(replaceData[i])[0];
                        let value = replaceData[i][key];
                        let replaceVal = "";
                        try {
                          replaceVal = eval(value);
                        } catch (error) {
                          console.log(1, "Error ", error);
                        }
                        dataSearch = dataSearch.replaceAll(key, replaceVal);
                      } catch (error) {
                        console.log(1, "Error ", error);
                      }
                    }
                  }
                  dataSearch = JSON.parse(dataSearch);
                }
          
                let objectName = e.objectName;
                let endpointName = e.endpointName;
                let responseData = e.responseData;
                // console.log("dataSearch :", dataSearch);
                dataSearch.idCallcenter = idCallcenter;
          
                let response = await handleEndpoint2(
                  templateName,
                  endpointName,
                  dataSearch,
                  versionSchema
                );
                if (!response.success && response.retry) {
                  //call endpoint again with new token
                  console.log("call again", templateName, endpointName);
                  response = await handleEndpoint2(
                    templateName,
                    endpointName,
                    dataSearch,
                    versionSchema
                  );
                }
                console.log(util.inspect(response, false, null, true));
                if (response.data) {
                  try {
                    let item = response.data;
                    if (responseData) {
                      if (Array.isArray(responseData) && responseData.length) {
                        for (const item3 of responseData) {
                          let key = Object.keys(item3)[0];
                          let value = item3[key];
                          value = "item." + value;
                          console.log("bbbbb",value, eval(value))
                          !!eval(value) && (getIdData[key] = eval(value));
                        }
                      }
                    }
                  } catch (error) {
                    console.log(1, "Error ", error);
                  }
                }
              }
        }
        console.log("getIdData: ",getIdData)
        if(Object.keys(getIdData).length === 0 && !!requireObjectId){
            result.error = 'Object not found'
            return {success: true, data: result };
        }

        if(restoreData.length){
            function checkValue(type, cases, val1, rval1, rval2) {
                let value = '';
                switch (cases) {
                    case 'ie':
                    try {
                        value = eval(val1) ? rval1 : rval2;
                    } catch (error) {
                        value = rval2;
                    }
                    break;
            
                    default:
                    break;
                }
                console.log("xxxxxxxxxxx",value,eval(value))
                switch (type) {
                    case 'eval':
                    return eval(value);
                    break;
            
                    default:
                    return value;
                    break;
                }
            }

            const { start, direction, phone } = calllog_info.body;
            let agentName = calllog_info.body.agent_name;
        
            const directionCustom = direction === "outgoing" ? "Outbound" : "Inbound";
            const directionEnum = direction === "outgoing" ? 2 : 1;
            const subjectTitle =
            direction === "outgoing" ? "Call to " + phone : "Call from " + phone;
            const subjectTitle2 = `[Gcalls] ${agentName} - ${directionCustom} - ${phone}- Time: ${handleTimeCreate(
            start,
            false
            )} - Hotline: ${
            calllog_info.body.hotline ? calllog_info.body.hotline : ""
            }`;
            const phoneTitle =
            direction === "outgoing"
                ? "made a phone call to " + phone
                : "received a call from " + phone;
            const TextContent = `[${agentName}] ${phoneTitle} - Time: ${handleTimeCreate(
            start,
            false
            )} - Direction: ${directionCustom} - Hotline: ${
            calllog_info.body.hotline ? calllog_info.body.hotline : ""
            } - Record URL: ${
            calllog_info.body.playing_recordings_url
                ? calllog_info.body.playing_recordings_url
                : ""
            }`;
            const HtmlContent = `<b>[${agentName}] ${phoneTitle}</b><br>Time: ${handleTimeCreate(
            start,
            false
            )} <br>Direction: ${directionCustom}`;
        
            const disposition = {
            connected: "f240bbac-87c9-4f6e-bf70-924b57d47db7",
            success: "f240bbac-87c9-4f6e-bf70-924b57d47db7",
            busy: "9d9162e7-6cf3-4944-bf63-4dff82258764",
            "no-answer": "73a0d17f-1163-4015-bdd5-ec830791da20",
            rejected: "73a0d17f-1163-4015-bdd5-ec830791da20",
            missed: "73a0d17f-1163-4015-bdd5-ec830791da20",
            canceled: "73a0d17f-1163-4015-bdd5-ec830791da20",
            };
            const infoHubspot =
            `<p>Direction: ${calllog_info.body.direction} - ` +
            `Caller: ${
                calllog_info.body.direction === "incoming"
                ? calllog_info.body.destination
                : agentName
            } - ` +
            `Callee: ${
                calllog_info.body.direction === "incoming"
                ? agentName
                : calllog_info.body.destination
            } - ` +
            `Status: ${calllog_info.body.status} - ` +
            `Duration: ${calllog_info.body.duration} - ` +
            `Record URL: ${
                calllog_info.body.playing_recordings_url
                ? calllog_info.body.playing_recordings_url
                : ""
            }</p>`;

            let sipNumber = calllog_info.body.sip_uri.split("@")[0]

            let time           = calcTime(start,'+7')
            let ActivityDate   = formatDate(new Date(start));
            let CallStatus     = calllog_info.body.status == "connected" || calllog_info.body.status == "success" ? "Answered" : "Unanswered";
            let CallStatusText = CallStatus === "Answered" ? "successful" : "missed";
          
            let CallType = 'Outbound';
            if (direction === "incoming") {
              CallType = 'Inbound'
            }

            // let info_gcalls = {
            //     CallDurationInSeconds:    duration,
            //     CallDisposition:          CallStatus,        
            //     Gcalls_Call_Type__c:      CallType,
            //     Gcalls_Customer_Phone__c: phone,
            //     Gcalls_End_Time__c:       new Date(end),
            //     Gcalls_Start_Time__c:     new Date(start),
            //     Gcalls_Waiting_Time__c:   waitingTime/1000,    
            //     Gcalls_URL_Recorder__c: recordings_url ? recordings_url.replace(recordDomainOld,recordDomainNew) : "",
            //     Description: "R"
            // }
        
            let minuate = time.getMinutes()
            if (minuate < 10 ) {
                minuate = '0' + minuate
            }

            // let task = {
            //     Subject:      `[Gcalls] ${UserName} (${sipNumber}) has a ${CallStatusText} ${CallType} call at ${time.getHours() + ":" + minuate}`,
            //     Type:         'Call',
            //     Status:       'Completed',
            //     OwnerId:      IdUser,
            //     ActivityDate,
            //     WhoId: checkValue('eval','ie','getIdData.LeadId','getIdData.LeadId','getText("")'),  
            //     WhatId: checkValue('eval','ie','getIdData.OpportunityId','getIdData.OpportunityId','getText("")'),
            // }

            // task = Object.assign({}, task, info_gcalls);  

            for (let f of restoreData) {
                try {
                  let data = JSON.stringify(f.data);
                  let replaceData = f.replaceData;
            
                  if (!!replaceData && !!replaceData.length) {
                    for (let i = 0; i < replaceData.length; i++) {
                      try {
                        let key = Object.keys(replaceData[i])[0];
                        let value = replaceData[i][key];
                        let replaceVal = "";
                        try {
                          replaceVal = eval(value);
                        } catch (error) {
                          console.log(1, "Error: ", error);
                        }
                        data = data.replaceAll(key, replaceVal);
                      } catch (error) {
                        console.log(1, "Error: ", error);
                      }
                    }
                  }
                  data = JSON.parse(data);
            
                  let endpointName = f.endpointName;
            
                  data.idCallcenter = idCallcenter;
                  console.log("restore data: ",data);

                  if(templateName === "salesforce"){
                    data = {...data,
                        Gcalls_End_Time__c:new Date(calllog_info.body.end),
                        Gcalls_Start_Time__c:new Date(calllog_info.body.start),
                    }
                  }
            
                  const result = await handleEndpoint2(
                    templateName,
                    endpointName,
                    data,
                    versionSchema
                  );
                  console.log(3, "Create log ", util.inspect(result, false, null, true));
                  if (result.success) {
                    restoreResponse.push(result);
                  }
                  await timer(1000);
                } catch (error) {
                  console.log(1, "Error: ", error);
                }
                if(restoreResponse.length){
                    result.data = restoreResponse
                    result.error = ""
                }
              }
        }
        
        return {success: true, data: result };
    } catch (error) {
        console.log("error restore log", error)
        return { success: false, data: { error: "Restore Fail" } };
    }
}



function getText(text) {
    return text;
  }
  
function handleTimeCreatee({ time, message, locale }) {
let createdAt = time ? new Date(time) : new Date();
let date = addZero(createdAt.getDate());
let hour = addZero(createdAt.getHours());
let minutes = addZero(createdAt.getMinutes());
let seconds = addZero(createdAt.getSeconds());
let weekday_vi = [
    "Chủ nhật",
    "Thứ 2",
    "Thứ 3",
    "Thứ 4",
    "Thứ 5",
    "Thứ 6",
    "Thứ 7",
];
let weekday_en = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
];
let month_vi = [
    "01",
    "02",
    "03",
    "04",
    "05",
    "06",
    "07",
    "08",
    "09",
    "10",
    "11",
    "12",
];
let month_en = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];
let day_vi = weekday_vi[createdAt.getDay()];
let day_en = weekday_en[createdAt.getDay()];
let vi_month = month_vi[createdAt.getMonth()];
let en_month = month_en[createdAt.getMonth()];
let year = createdAt.getFullYear();
switch (message) {
    case "timeCalllog":
    return date + "/" + vi_month + "/" + year + " - " + hour + ":" + minutes;
    case "activities":
    if (locale === "en")
        return (
        day_en +
        ", " +
        en_month +
        " " +
        date +
        ", " +
        year +
        " at " +
        hour +
        ":" +
        minutes
        );
    return (
        day_vi +
        " ngày " +
        date +
        "/" +
        vi_month +
        "/" +
        year +
        " vào lúc " +
        hour +
        ":" +
        minutes
    );
    case "timeline":
    if (isToday(createdAt)) {
        if (locale === "en") return "Today";
        return "Hôm nay";
    }
    if (locale === "en")
        return day_en + ", " + en_month + " " + date + ", " + year;
    return day_vi + " ngày " + date + "/" + vi_month + "/" + year;
    case "getdays":
    return date + "/" + vi_month + "/" + year;
    case "calllog_export":
    return (
        date +
        "/" +
        vi_month +
        "/" +
        year +
        " - " +
        hour +
        ":" +
        minutes +
        ":" +
        seconds
    );
    default:
    return date + "/" + vi_month + "/" + year + " - " + hour + ":" + minutes;
}
}

function timer(ms) {
console.log(`waiting ${ms} ms...`);
return new Promise((res) => setTimeout(res, ms));
}

function handleCaller(agent_name, name, direction, idAgent, type, pbxCustom) {
let agent = [];
if (type === "destination") {
    if (direction === "incoming") {
    return agent_name;
    }
    return name;
} else {
    if (direction === "outgoing") {
    return agent_name;
    }
    return name;
}
}

function addZero(i) {
if (i < 10) {
    i = "0" + i;
}
return i;
}

function apitalizeFirstLetter(string) {
return string.charAt(0).toUpperCase() + string.slice(1);
}

function handleDurationn(time) {
var minutes = "0" + Math.floor(time / 60);
var seconds = "0" + (time - minutes * 60);
return minutes.substr(-2) + ":" + seconds.substr(-2);
}

function formatAreaCode(phone,areaCode) {
    let firstNumber = phone.slice(0,1)
    if(firstNumber == '0') {
        phone = phone.slice(1)
    }
    if(!!areaCode){
        phone = areaCode + phone;
    }
    console.log("formatAreaCode: ",phone)
    return phone
}