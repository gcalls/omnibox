import axios from "axios";
import express from "express";
import DataObjectParser from "dataobject-parser";
import access from '../../lib/access';
import {getTokenRedis} from '../../lib/redis'
import {auth} from '../../middleware/auth'
import integrator from '../../lib/integrator';
import salesforce from '../../integration/salesforce/index'
module.exports = (app) => {
    const router = express.Router();

    router.route("/calllog").post(async (req, res) => {
        try {            
            console.log("req.body", req.body)
            let data = req.body
            let integrators = []
            let endpoints = []
            if(!data.idCallcenter) return res.json({success: false, message: "Invalid idCallcenter"})

            //get all endpoint of callcenter type trigger post data
            let resIntegrators = await access({
                url: `/callcenter/${data.idCallcenter}/integrator`                
            }).then(response => response.data)
            if(!resIntegrators.success) return res.json({success: false, message: "Integrator not found"})
            integrators = resIntegrators.result

            let idsTemp = integrators.map(data => data.idTemplate)
            console.log("idsTemp", idsTemp)
            let filter = {
                idTemplate: {$in: idsTemp},
                type: "post_data"
            }
            let resEndpoint = await access({
                url: `/integration/endpoints/?filter=${JSON.stringify(filter)}`
            }).then(response => response.data)
            if(!resEndpoint.success) return res.json({success: false, message: "Not found endpoint post data"})
            endpoints = resEndpoint.result
            
            for(let endpoint of endpoints){
                let task = await salesforce.createTask(data, "")
                console.log("task", task)
                let result = integrator.handleEndpoint(endpoint.name, {data: task, idCallcenter: data.idCallcenter})
                console.log("result endpoint", result)
            }

            return res.json({success: true})
        } catch (error) {
            console.log("error", error)
            return res.status(500).json({ success: false, error: { message: error.message } });
        }
    });

    app.use("/api/trigger", auth, router);
};
