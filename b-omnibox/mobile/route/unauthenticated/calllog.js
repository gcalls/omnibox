import express from "express";
import to from "await-to-js";
import access from "../../lib/access";
import Promise from "bluebird";
const {v, _v} = require('../../config/backendVersion');

module.exports = (app, logger) => {
  let router = express.Router();

  router.route("/ua/calllog").post(async (req, res) => {
    const user = req.body.user;
	  delete req.body.user;
    var { versionApi, versionSchema } = user.callcenter
    if(!versionSchema){
      versionSchema = _v
    }
    if (!user.sip) {
      return res
        .status(400)
        .json({ success: false, error: "Sip account not found" });
    }
    let err, resp;
    const sip = user.sip;
    let body = Object.assign({}, req.body, {
      start: parseInt(req.body.start),
      end: parseInt(req.body.end),
      duration: parseInt(req.body.duration),
      idAgent: user._id,
      agent_name: user.fullName,
      sip_uri: `${sip.extension}@${sip.domain}`,
    });
    console.log(`${versionApi}/callcenter/${user.idCallcenter}/contacts/search`)
    if (!body.idContact) {
      [err, resp] = await to(
        access.request({
          url: versionApi
            ? `${versionApi}/callcenter/${user.idCallcenter}/contacts/search`
            : `/callcenter/${user.idCallcenter}/contacts/search`,
          method: "GET",
          params: { q: body.phone, on: "phone", mode: "exact", versionSchema },
        })
      );
      if (err) {
        response = err.response.data;
        return res.status(err.response.status).json(response);
      }
      if (resp.data.success) {
        body.idContact = resp.data.result[0]._id;
      }
    }
    [err, resp] = await to(
      access.request({
        url: versionApi
          ? `${versionApi}/callcenter/${user.idCallcenter}/calllog`
          : `/callcenter/${user.idCallcenter}/calllog`,
        method: "POST",
        data: body,
		params: { versionSchema }, //update version schema database
      })
    );
    let response;
    if (err) {
      response = err.response.data;
      return res.status(err.response.status).json(response);
    }
    response = resp.data;
    res.json(response);
  });

	app.use(router);

};
