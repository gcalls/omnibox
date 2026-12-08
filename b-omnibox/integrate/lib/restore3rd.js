import { CronJob } from "cron";
import to from "await-to-js";
import access from "./access";
import hubspot from "./hubspot";
import developer from "../config/developer";
import host from "../config/host";
import { setTokenRedis } from "./redis";
import integratorLib from "./integrator";
import {
  handleDuration,
  handleStartTimeZoho,
  handleTimeBitrix,
  handleTimeCreate,
  formatDate
} from "./sharedFunction";
import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";
import ObjectsToCsv from "objects-to-csv";

require("dotenv").config();
const util = require("util");

let mailHost = process.env.MAILER_HOST;
let port = process.env.MAILER_PORT;
let user = process.env.MAILER_USER;
let pass = process.env.MAILER_PASS;

let key = process.env.DO_KEY;
let secret = process.env.DO_SECRET;
let endpoint_url = process.env.DO_ENDPOINT;
let bucket = process.env.DO_SPACE;
let region = process.env.DO_REGION;

const scheduleCronTime = process.env.RESTORE_SCHEDULE_TIME;
const scheduleCronHours = process.env.RESTORE_SCHEDULE_HOURS;

const AWS = require("aws-sdk");

const spacesEndpoint = new AWS.Endpoint(`${endpoint_url}`);
AWS.config.update({
  accessKeyId: key,
  secretAccessKey: secret,
  region: region,
});

const storages = new AWS.S3({
  endpoint: spacesEndpoint,
});

let mailHostConfig = {
  host: mailHost,
  port,
  secure: port == 465, // true for 465, false for other ports
  auth: {
    user, // generated ethereal user
    pass, // generated ethereal password
  },
  tls: { rejectUnauthorized: false },
};
console.log("SMTP:", mailHostConfig.host, mailHostConfig.port); // không log user/pass
var smtp = nodemailer.createTransport(mailHostConfig);

smtp.verify(function (error, success) {
  if (error) {
    console.log(error);
  } else {
    console.log("Server is ready to take our messages");
  }
});

let mailTemplate = fs.readFileSync(
  path.join(__dirname, "../template/unsavedContact.html"),
  "utf8"
);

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

if (typeof String.prototype.replaceAll === "undefined") {
  String.prototype.replaceAll = function (match, replace) {
    return this.replace(new RegExp(match, "g"), () => replace);
  };
}

let Total = 0;
let Success = 0;
let Fail = 0;

const handleCreateDirectory = async (filePath) => {
  var dirname = path.dirname(filePath);
  if (!fs.existsSync(dirname)) {
    fs.mkdirSync(dirname, { recursive: true });
  }
};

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

module.exports.check3rdLog = async () => {
  const rule = scheduleCronTime;
  console.log(rule);
  return new CronJob(rule, async () => {
    let [error, response] = await to(
      access.request({
        url: "/callcenters",
        method: "GET",
        params: { versionSchema: process.env.VERSION_SCHEMA },
      })
    );
    if (error) {
      console.log("Get callcenter fail!");
      return;
    }
    const callcenters = response.data.success ? response.data.result : [];
    console.log(callcenters);

    for (let callcenter of callcenters) {
      let idCallcenter = callcenter._id;
      let versionSchema = callcenter.versionSchema || undefined;
      let versionApi = callcenter.versionApi
        ? `api/${callcenter.versionApi}`
        : "";
      let listUser = callcenter.users;
      const userAdmin = listUser.filter((e) => e.role === "admin");
      console.log("Callcenter: ", callcenter.name, "/", idCallcenter);
      if (!idCallcenter) {
        console.log("not found idCallcenter");
        continue;
      }
      let integratorParams = {};
      integratorParams.filter = {
        idCallcenter: idCallcenter,
      };
      let [error2, response2] = await to(
        access.request({
          url: "/integrators",
          method: "GET",
          params: Object.assign(integratorParams, { versionSchema }),
        })
      );
      if (error2) {
        console.log("Get callcenter fail!");
        continue;
      }
      const integrators = response2.data.success ? response2.data.result : [];
      if (integrators.length) {
        integrators = integrators.filter((e) => e.idTemplate);
        integrators = [
          ...new Map(integrators.map((m) => [m.idTemplate, m])).values(),
        ];
      }
      console.log("integrators: ", integrators);
      for (let integrator of integrators) {
        let info = integrator.info || {};
        let logSystemSchedule = info.logSystemSchedule || null;
        if (!!logSystemSchedule) {
          let scheduleTime = logSystemSchedule.scheduleTime;
          let endpoints = logSystemSchedule.endpoints || {};
          // nguyenltb: Disable logssystemCron in Digital Oceans 
          // await restoreLog(
          //   endpoints,
          //   scheduleTime,
          //   idCallcenter,
          //   versionSchema,
          //   versionApi,
          //   userAdmin
          // );
        }
      }
    }
  }).start();
};

async function restoreLog(
  endpoints,
  scheduleTime,
  idCallcenter,
  versionSchema,
  versionApi,
  userAdmin
) {
  let { getId, saveLog } = endpoints;
  let scheduleHours = scheduleTime || 12;
  scheduleHours = scheduleCronHours;
  let listUnsavedContact = [];
  // const rule = `0 0 */${scheduleHours} * * *`;
  // const rule = "0 * * * * *";

  if (!!saveLog.length) {
    // const job = new CronJob(rule,
    // async () => {
    console.log("In cron ", getId, saveLog);
    let fromDate = Date.now() - scheduleHours * 60 * 60 * 1000;
    let toDate = Date.now();
    let dataFilter = {
      type: "calllog",
      createdAt: { $gte: fromDate, $lte: toDate },
      "body.agent_name": "system.gcalls",
      // "body.status": { $in: ["success", "connected"] }
    };
    console.log(dataFilter);
    let [error, response] = await to(
      access.request({
        url: `/callcenter/${idCallcenter}/activities`,
        method: "GET",
        params: {
          query: JSON.stringify(dataFilter),
          all: true,
          versionSchema,
        },
      })
    );
    if (error) {
      console.log("Get calllog fail!");
      return;
    }
    const listCalllog = response.data.success ? response.data.result : [];
    console.log("Total: ", listCalllog.length);
    Total = listCalllog.length;
    Success = 0;
    Fail = 0;
    if (!!listCalllog.length) {
      for (let calllog of listCalllog) {
        let retryLength = 0;
        do {
          try {
            await createOneLog(
              calllog,
              endpoints,
              idCallcenter,
              versionSchema,
              listUnsavedContact
            );
            await timer(2000);
          } catch (e) {
            await timer(2000);
            console.log(`Fail - Call Again`, e);
            retryLength++;
            if (retryLength > 5) {
              break;
            }
            continue;
          }
          break;
        } while (true);
      }
    }
    console.log(
      "List Calllog With Unsaved CRM Contact: ",
      listUnsavedContact.length
    );
    if (listUnsavedContact.length) {
      listUnsavedContact = listUnsavedContact.map((e) => {
        let createdAt = e.createdAt;
        e = e.body;
        let tags = [];
        if (Array.isArray(e.tags))
          e.tags.map((item) => {
            tags.push(item.name);
          });
        e = {
          Source: handleCaller(
            e.agent_name,
            e.name,
            e.direction,
            e.idAgent,
            "source",
            e.pbxCustom
          ),
          Destination: handleCaller(
            e.agent_name,
            e.name,
            e.direction,
            e.idAgent,
            "destination",
            e.pbxCustom
          ),
          Phone: e.phone,
          Extension: e.sip_uri
            ? e.sip_uri.slice(0, e.sip_uri.indexOf("@"))
            : "",
          Direction: apitalizeFirstLetter(e.direction),
          Status: apitalizeFirstLetter(e.status),
          Time: handleTimeCreatee({ time: createdAt }),
          Duration: handleDurationn(e.duration),
          Note: e.text ? e.text : "",
          Tags: tags.join(", "),
          HotLine: e.hotline ? e.hotline : "",
          Press: e.press ? e.press : "",
          CallRate: e.callrate ? e.callrate : "",
          UUID: e.uuid ? e.uuid : "",
          Record: e.recordUrl ? e.recordUrl : "",
        };
        return e;
      });
      const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      let year = new Date().getFullYear();
      let month = months[new Date().getMonth()];
      let day = new Date().getDate();
      let hours = new Date().getHours();
      let minute = new Date().getMinutes();

      const csv = new ObjectsToCsv(listUnsavedContact);
      console.log(listUnsavedContact, csv);
      let csvPath =
        "./logSystemCron/" +
        idCallcenter +
        "-" +
        year +
        "-" +
        month +
        "-" +
        day +
        "-" +
        hours +
        "-" +
        minute +
        ".csv";
      let csvFile =
        "logSystemCron/" +
        idCallcenter +
        "-" +
        year +
        "-" +
        month +
        "-" +
        day +
        "-" +
        hours +
        "-" +
        minute +
        ".csv";
      
      await handleCreateDirectory(csvPath);
      await csv.toDisk(csvPath);
      await storages
        .putObject({
          Bucket: `${bucket}`,
          Body: fs.readFileSync(csvPath),
          Key: csvFile,
          ContentType: "text/csv",
          ACL: "public-read",
        })
        .promise()
        .then(async (res) => {
          fs.unlinkSync(csvPath);
          console.log(`Remove Csv ${csvPath}`);

          let linkCsv =
            "https://grecord.sgp1.digitaloceanspaces.com/" + csvFile;
          console.log(`Upload csv succeeded ${csvFile}- ${linkCsv}`, res);
          console.log("Admin", userAdmin);
          let to = userAdmin.length ? userAdmin[0].email : "";
          if (!to) {
            return console.log("Empty admin", to);
          }
          let domainGcalls = process.env.GCALLS_DOMAIN || "gcalls.co";
          let supportDomainGcalls = `support@${domainGcalls}`;
          let subject = `System Log`;
          let body = mailTemplate
            .replace("{{link1}}", linkCsv)
            .replace("{{gcalls_domain}}", domainGcalls)
            .replace("{{gcalls_domain_label}}", domainGcalls)
            .replace("{{titleRecord}}", subject);
          var mailOption = {
            from: `"Gcalls System Log" <${mailHostConfig.auth.user}>`,
            to,
            subject,
            html: body,
          };
          smtp.sendMail(mailOption, (error, response) => {
            if (error) {
              console.log("EMAIL ERR: ", mailOption, error, response);
            } else {
              console.log("EMAIL RES: ", response);
              console.log("done", idCallcenter);
            }
          });
          smtp.close();
        })
        .catch((err) => {
          console.log("Upload csv failed:", err);
        });
    }
    // };
    // );
    // return job.start();
  } else {
    console.log("Endpoint not found");
  }
}

async function createOneLog(
  calllog,
  endpoints,
  idCallcenter,
  versionSchema,
  listUnsavedContact
) {
  const calllog_info = { ...calllog };
  const { start, direction, phone } = calllog_info.body;
  const handleTimeCreate2 = handleTimeCreate;
  const handleDuration2 = handleDuration;
  const handleTimeBitrix2 = handleTimeBitrix;
  const formatDate2 = formatDate;

  let agentName = calllog_info.body.agent_name;

  let startTimeZoho = handleStartTimeZoho(start);
  let se_module = "$se_module";

  const directionCustom = direction === "outgoing" ? "Outbound" : "Inbound";
  const directionEnum = direction === "outgoing" ? 2 : 1;
  const subjectTitle =
    direction === "outgoing" ? "Call to " + phone : "Call from " + phone;
  const subjectTitle2 = `[Gcalls] ${agentName} - ${directionCustom} - ${phone}- Time: ${handleTimeCreate(
    start,
    false
  )} - Hotline: ${calllog_info.body.hotline ? calllog_info.body.hotline : ""
    }`;
  const phoneTitle =
    direction === "outgoing"
      ? "made a phone call to " + phone
      : "received a call from " + phone;
  const TextContent = `[${agentName}] ${phoneTitle} - Time: ${handleTimeCreate(
    start,
    false
  )} - Direction: ${directionCustom} - Hotline: ${calllog_info.body.hotline ? calllog_info.body.hotline : ""
    } - Record URL: ${calllog_info.body.playing_recordings_url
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
    `Caller: ${calllog_info.body.direction === "incoming"
      ? calllog_info.body.destination
      : agentName
    } - ` +
    `Callee: ${calllog_info.body.direction === "incoming"
      ? agentName
      : calllog_info.body.destination
    } - ` +
    `Status: ${calllog_info.body.status} - ` +
    `Duration: ${calllog_info.body.duration} - ` +
    `Record URL: ${calllog_info.body.playing_recordings_url
      ? calllog_info.body.playing_recordings_url
      : ""
    }</p>`;
  
  let CallStatus     = calllog_info.body.status == "connected" || calllog_info.body.status == "success" ? "Answered" : "Unanswered";
  let CallStatusText = CallStatus === "Answered" ? "successful" : "missed";
  
  function checkValue(type, cases, val1, rval1, rval2) {
    let value = "";
    switch (cases) {
      case "ie":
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
      case "eval":
        try {
          let returnVal = eval(value);
          return returnVal;
        } catch (error) {
          return "";
        }

        break;

      default:
        return value;
        break;
    }
  }
  let { getId, saveLog } = endpoints;
  let getIdData = {};
  let saveLogData = {};
  if (!!getId && !!getId.length) {
    for (let e of getId) {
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
      let templateName = e.templateName;
      let endpointName = e.endpointName;
      let arrayResponse = e.arrayResponse;
      let responseData = e.responseData;
      let checkIndexLength = e.checkIndexLength;
      // console.log("dataSearch :", dataSearch);
      dataSearch.idCallcenter = idCallcenter;

      let response = await integratorLib.handleEndpoint2(
        templateName,
        endpointName,
        dataSearch,
        versionSchema
      );
      if (!response.success && response.retry) {
        //call endpoint again with new token
        console.log("call again", templateName, endpointName);
        response = await integratorLib.handleEndpoint2(
          templateName,
          endpointName,
          dataSearch,
          versionSchema
        );
      }
      // console.log(util.inspect(response, false, null, true));
      if (response.data) {
        try {
          let item = response.data;
          if (responseData) {
            getIdData[objectName] = [];
            if (Array.isArray(responseData) && responseData.length) {
              let ObjectItem1 = {};
              for (const item3 of responseData) {
                let key = Object.keys(item3)[0];
                let value = item3[key];
                value = "item." + value;

                let checkIndexOf = value.lastIndexOf(".", checkIndexLength);
                let checkValue = value;
                if (checkIndexLength < 1) {
                  checkIndexOf = 99;
                }
                if (templateName == "zoho") {
                  checkIndexOf = -1;
                }
                if (checkIndexOf > 0) {
                  checkValue = checkValue.slice(0, checkIndexOf);
                  // console.log(checkValue);
                  if (!eval(checkValue)) {
                    // console.log(eval(checkValue));
                    Fail++;
                    console.log("Contact Crm not found!");
                    console.log(
                      "Total: ",
                      Total,
                      " /Success: ",
                      Success,
                      " /Fail: ",
                      Fail
                    );
                    listUnsavedContact.push(calllog);
                    return;
                  }
                }

                ObjectItem1[key] = eval(value);
              }
              getIdData[objectName].push(ObjectItem1);
            }
          } else {
            getIdData[objectName] = [];
            getIdData[objectName].push(item);
          }
        } catch (error) {
          Fail++;
          console.log(1, "Error ", error);
        }
      }
    }
    // let templateName = getId[0].templateName;
    // if (templateName == "zoho") {
    //   if (
    //     !getIdData.ContactZoho &&
    //     !getIdData.LeadZoho &&
    //     !getIdData.AccountZoho
    //   ) {
    //     // console.log(eval(checkValue));
    //     Fail++;
    //     console.log("Contact Crm not found!");
    //     console.log("Total: ", Total, " /Success: ", Success, " /Fail: ", Fail);
    //     listUnsavedContact.push(calllog);
    //     return;
    //   }
    // }
  }

  console.log("getIdData :", util.inspect(getIdData, false, null, true));
  for (let f of saveLog) {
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

      let templateName = f.templateName;
      let endpointName = f.endpointName;

      data.idCallcenter = idCallcenter;
      console.log(util.inspect(data, false, null, true));

      const result = await integratorLib.handleEndpoint2(
        templateName,
        endpointName,
        data,
        versionSchema
      );
      console.log(3, "Create ticket ", util.inspect(result, false, null, true));
      if (!result.success) {
        Fail++;
        console.log("Total: ", Total, " /Success: ", Success, " /Fail: ", Fail);
        continue;
      }
      await timer(1000);
    } catch (error) {
      console.log(1, "Error: ", error);
    }
    Success++;
    console.log("Total: ", Total, " /Success: ", Success, " /Fail: ", Fail);
  }
}
