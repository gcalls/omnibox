const express = require('express');
const axios = require('axios');
import { defaultVersionApi } from '../../config/host'
import access from '../../lib/access';
const versionApi = defaultVersionApi ? `/api/${defaultVersionApi}` : ""


module.exports = (app, logger) => {
  const router = express.Router();


  router.route('/fogetPasswordKeycloak').post(async (req, res) => {
    try {
      // let {realm, email} = req.body;

      let result = await 
        access.request({
          url: `${versionApi}/user/resetPassword`,
          method: "POST",
          data: req.body,
        }).then((response) => (response.data));

      if(!result.success)  return res.json({ success: false });
      return res.json({ success: true });
    } catch (error) {
      console.error('Error:', error);
      return res.status(500).json({ success: false, error: "Invalid access"});
    }
  });

  //-------------------------------------------------------------------------------------------------------
  app.use(router);
};

// /auth/admin/realms/gcallstest/users/f6a7f25c-9da6-440b-8924-43adbdf1a116/execute-actions-email
// /admin/realms/gcallstest/users/f6a7f25c-9da6-440b-8924-43adbdf1a116/execute-actions-emai