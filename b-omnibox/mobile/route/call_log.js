import express from "express";
import to from "await-to-js";
import access from "../lib/access";
import Promise from "bluebird";
const {v, _v} = require('../config/backendVersion');

module.exports = (app, logger) => {
  let router = express.Router();

  router.route("/calllog").post(async (req, res) => {
    const user = req.session.user;
    var { versionApi, versionSchema } = user.callcenter;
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

  router.route("/calllogs").get(async (req, res, next) => {
    const user = req.session.user;
    const { versionApi, versionSchema } = user.callcenter;
    let response;
    try {
      const page = req.query.page
        ? req.query.page < 1
          ? 1
          : req.query.page
        : 1;
      const limit = req.query.limit
        ? req.query.limit < 10
          ? 10
          : req.query.limit > 100
          ? 100
          : req.query.limit
        : 10;
      let filter = req.query.filter
        ? req.query.filter == null
          ? {}
          : JSON.parse(req.query.filter)
        : {};
      // filter.idAgent = user._id;
      filter.type = "calllog";
      filter = JSON.stringify(filter);
      // const [err, resp] = await to(access.request({
      // 	url: versionApi ?
      // 			`${versionApi}/callcenter/${user.idCallcenter}/calllogs` :
      // 			`/callcenter/${user.idCallcenter}/calllogs`,
      // 	method: 'GET',
      // 	params: { page, limit, filter }
      // change api from calllog -> activities, versioning api activity
      const [err, resp] = await to(
        access.request({
          url: versionApi
            ? `${versionApi}/callcenter/${user.idCallcenter}/activities`
            : `/callcenter/${user.idCallcenter}/activities`,
          method: "POST",
          data: {
            idAgent: user._id,
            page,
            limit,
            lookup: true,
            query: filter,
          },
          params: { versionSchema }, //update version schema database
        })
      );
      if (err) {
        response = err.response.data;
        return res.status(err.response.status).json(response);
      }
      if (
        !resp.data.success &&
        resp.data.error.message === "Call log not found"
      ) {
        response = { success: true, result: [] };
        return res.json(response);
      }
      let result = resp.data.result.map((data) =>
        Object.assign(data.body, {
          contact: data.contact,
          createdAt: data.createdAt,
        })
      );
      res.json({ success: true, result: result, hasMore: resp.data.hasMore });
      //update remove calllog collection
      // let list = resp.data.result;
      // const hasMore = resp.data.hasMore;
      // let phones = [];
      // list.map((item) => {
      // 	if (phones.indexOf(item.phone) === -1) {
      // 		phones.push(item.phone);
      // 	}
      // });
      // let contact_obj = {};
      // Promise
      // 	.map(phones, async (phone) => {
      // 		const result = await access.request({
      // 			url: `/callcenter/${user.idCallcenter}/contacts/search`,
      // 			method: 'GET',
      // 			params: { q: phone, on: 'phone', mode: 'exact' }
      // 		});
      // 		return result.data.success ? contact_obj[phone] = result.data.result[0] : null;
      // 	})
      // 	.then(() => {
      // 		list = list.map((item) => {
      // 			item.contact = contact_obj[item.phone] || null;
      // 			return item;
      // 		});
      // 		response = { success: true, result: list, hasMore };
      // 		return res.json(response);
      // 	})
      // 	.catch((error) => {
      // 		response = err.response.data;
      // 		return res.status(err.response.status).json(response);
      // 	});
    } catch (error) {
      response = { success: false, error: { message: "Invalid filter query" } };
      return res.status(400).json(response);
    }
  });

  router.route("/calllog/:id").get(async (req, res) => {
    const user = req.session.user;
    let versionApi = user.callcenter.versionApi;
    const [err, resp] = await to(
      access.request({
        //change api calllog -> activity
        // url: versionApi ?
        // 		`${versionApi}/callcenter/${user.idCallcenter}/calllog/${req.params.id}` :
        // 		`/callcenter/${user.idCallcenter}/calllog/${req.params.id}`,
        url: versionApi
          ? `${versionApi}/callcenter/${user.idCallcenter}/activity/${req.params.id}`
          : `/callcenter/${user.idCallcenter}/activity/${req.params.id}`,
        method: "GET",
        params: { versionSchema }, //update version schema database
      })
    );
    let response;
    if (err) {
      response = err.response.data;
      return res.status(err.response.status).json(response);
    }
    if (
      !resp.data.success &&
      resp.data.error.message === "Call log not found"
    ) {
      response = { success: true, result: null };
      return res.json(response);
    }
    response = resp.data;
    return res.json(response);
  });
  
  router.route("/calllogs/phone/:phone").get(async (req, res, next) => {
    const user = req.session.user;
    const { versionApi, versionSchema } = user.callcenter;
    let response;
    let { phone } = req.params;
    let searchParams = req.query;
    try {
      const [err, resp] = await to(
        access.request({
          url: versionApi
            ? `${versionApi}/callcenter/${user.idCallcenter}/phone/${phone}/activities`
            : `/callcenter/${user.idCallcenter}/phone/${phone}/activities`,
          method: "GET",
          params: { searchParams, versionSchema },
        })
      );
      if (err) {
        response = err.response.data;
        return res.status(err.response.status).json(response);
      }
      if (
        !resp.data.success &&
        resp.data.error.message === "Call log not found"
      ) {
        response = { success: true, result: [] };
        return res.json(response);
      }
      let result = resp.data.result;
      if (result.length) {
        result = result.map((data) =>
          Object.assign(data.body, {
            contact: data.contact,
            createdAt: data.createdAt,
          })
        );
      }
      res.json({ success: true, result: result, hasMore: resp.data.hasMore });
    } catch (error) {
      response = { success: false, error: { message: "Invalid filter query" } };
      return res.status(400).json(response);
    }
  });

  app.use(router);
};
