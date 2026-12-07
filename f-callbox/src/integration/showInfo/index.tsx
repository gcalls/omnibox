import { faClone, faEye, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import React, { useEffect, useState } from 'react';
import { useToasts } from 'react-toast-notifications';
import { gdebug } from '../../lib/gdebug';
import { apiIntegration, apiIntegration2, createContact, searchContact2, updateContact } from '../../services/gcalls.service';
import { handleDuration } from '../../services/sharedFunction';
import { infoTableCss } from '../../lib/gUtils';
import { gConst } from '../../lib/gConst';
// TODO: import icon

let gUserData: any = localStorage.getItem(gConst.STORAGE_GCALLS_USER);
gUserData = JSON.parse(gUserData);
let parrentHostname: any = localStorage.getItem(gConst.STORAGE_PARRENT_HOST_NAME) || '';
let parrentUrl = localStorage.getItem(gConst.STORAGE_PARRENT_URL) || '';
let parrentPathname = localStorage.getItem(gConst.STORAGE_PARRENT_PATH_NAME) || '';
let parrentHostname2 = 'https://' + parrentHostname;

declare const window: Window &
  typeof globalThis & {
    sforce: any;
  };
type Props = {
  data: any;
  number: String;
  toggleShowHideProfile: any;
  handleGetIframe: any;
};
let integrator = gUserData?.integrator[parrentHostname];

let iframeFormatData = gUserData?.integrator[parrentHostname]?.iframe;
let handleTicketData = gUserData?.integrator[parrentHostname]?.info?.handleTicket;
let handleCreateFunction = gUserData?.integrator[parrentHostname]?.info?.handleCreate;


if (!!integrator && !Array.isArray(integrator)) {
  integrator = [integrator];
}

const FRESHDESK_STATUS_TICKET = {
  2: 'Open',
  3: 'Pending',
  4: 'Resolved',
  5: 'Closed',
  6: 'Overdue',
};

const STATUS_ORDER_PANCAKE ={
  "0": "Mới",
  "1": "Đã xác nhận",
  "2": "Đã gửi hàng",
  "3": "Đã nhận",
  "4": "Đang hoàn",
  "5": "Đã hoàn",
  "6": "Đã huỷ",
  "7": "Đã xoá",
  "8": "Đang đóng hàng",
  "9": "Chờ chuyển hàng",
  "11": "Chờ hàng",
  "12": "Chờ in",
  "13": "Đã in",
  "15": "Hoàn 1 phần"
}

// iframeFormatData = [
//   {
//     col: '4',
//     label: 'Account Info',
//     objectName: 'Accounts',
//     arrayData: '',
//     fields: [
//       {
//         Name: 'Account_Name',
//         quickOpenUrl: {
//           Url: ':originCrm/crm/:codeCrm/tab/Accounts/:AccountId',
//           replaceData: [
//             {
//               ':AccountId': 'data?.Accounts[0][0]?.id',
//             },
//             {
//               ':originCrm': 'parrentHostname2',
//             },
//             {
//               ':codeCrm': "parrentPathname?.split('/')[2]",
//             },
//           ],
//         },
//       },
//       {
//         Type: 'Account_Type',
//       },
//       {
//         'Annual Rev.': 'Annual_Revenue',
//       },
//       {
//         Owner: 'Owner',
//       },
//     ],
//   },
//   {
//     col: '4',
//     label: 'Contact Info',
//     objectName: 'Contacts',
//     arrayData: '',
//     fields: [
//       {
//         Name: 'Full_Name',
//         quickOpenUrl: {
//           Url: ':originCrm/crm/:codeCrm/tab/Contacts/:ContactId',
//           replaceData: [
//             {
//               ':ContactId': 'data?.Contacts[0][0]?.id',
//             },
//             {
//               ':originCrm': 'parrentHostname2',
//             },
//             {
//               ':codeCrm': "parrentPathname?.split('/')[2]",
//             },
//           ],
//         },
//       },
//       {
//         Title: 'Title',
//       },
//       {
//         Department: 'Department',
//       },
//       {
//         Owner: 'Owner',
//       },
//     ],
//   },
//   {
//     col: '4',
//     label: 'Lead Info',
//     objectName: 'Leads',
//     arrayData: '',
//     fields: [
//       {
//         Name: 'Full_Name',
//         quickOpenUrl: {
//           Url: ':originCrm/crm/:codeCrm/tab/Leads/:LeadId',
//           replaceData: [
//             {
//               ':LeadId': 'data?.Leads[0][0]?.id',
//             },
//             {
//               ':originCrm': 'parrentHostname2',
//             },
//             {
//               ':codeCrm': "parrentPathname?.split('/')[2]",
//             },
//           ],
//         },
//       },
//       {
//         Source: 'Lead_Source',
//       },
//       {
//         Status: 'Lead_Status',
//       },
//       {
//         Owner: 'Owner',
//       },
//     ],
//   },
// ];
// handleCreateFunction = [
//   {
//     label: "Contacts",
//     templateName: 'zoho',
//     endpointName: 'create_object_zoho',
//     data: {
//       object: 'Contacts',
//       data: [
//         {
//           Last_Name: ':Name',
//           Phone: ':Phone',
//         },
//       ],
//     },
//     replaceData: [
//       {
//         ':Name': 'objectValue?.contactName',
//       },
//       {
//         ':Phone': 'iframeData?.phone',
//       },
//     ],
//     inputElm: [
//       {
//         id: 'contactName',
//         type: 'input',
//         placeholder: 'Name',
//       },
//     ],
//   },
//   {
//     label: "Leads",
//     templateName: 'zoho',
//     endpointName: 'create_object_zoho',
//     data: {
//       object: 'Leads',
//       data: [
//         {
//           Last_Name: ':Name',
//           Phone: ':Phone',
//         },
//       ],
//     },
//     replaceData: [
//       {
//         ':Name': 'objectValue?.leadName',
//       },
//       {
//         ':Phone': 'iframeData?.phone',
//       },
//     ],
//     inputElm: [
//       {
//         id: 'leadName',
//         type: 'input',
//         placeholder: 'Name',
//       },
//     ],
//   },
// ];
function ShowInfo({ data, number, toggleShowHideProfile, handleGetIframe }: Props) {
  const { addToast } = useToasts();
    
  useEffect(() => {
    // console.log('change Iframe', data)
    if (!!data && !!data.crmContact && !!data.crmContact.length) {
      let subjectValue = 'Call to ' + data.crmContact[0].firstname;
      let subject: any = document.getElementById('subject-ticket');
      subject.value = subjectValue;
    }

  // auto-fill (cấu hình inputElm trên portal) -
  // if input element have value - it's will set default formated email and password
  // example 
  // "inputElm": [
  //   {
  //     "id": "userName",
  //     "type": "input",
  //     "placeholder": "Name",
  //     "value": "randomName"
  //   },
  //   {
  //     "id": "userEmail",
  //     "type": "input",
  //     "placeholder": "Email",
  //     "value": "randomEmail"
  //   }
  // ],
  
  if(data){
    // review
    let direction = localStorage.getItem(gConst.STORAGE_DIRECTION)
    const phoneNumber = data?.phone;
    const randomEmail = `${phoneNumber}@dummymail.com`;
    const randomName = `${direction} ${phoneNumber}`;
    data.randomEmail = randomEmail
    data.randomName = randomName
  }

    
  }, [JSON.stringify(data)]);

  function sumArray(arr:any){

    let total = 0;
  
    for(let i = 0; i<arr.length ; i++){
  
        total += arr[i];
    }
    return total;
  }

  function getText(text:any){
    return text;
  }

  function isEmptyObject(object: any) {
    for (const property in object) {
      if (object[property] !== '') {
        return false;
      }
    }
    return true;
  }

  function handleFieldValue(value: any) {
    return value || '---';
  }

  function addZero(i: any) {
    if (i < 10) {
      i = '0' + i;
    }
    return i;
  }

  function handleTimeCreate(time: any, onlyDate: any) {
    let today = new Date();
    let createdAt = new Date(time);
    let date = addZero(createdAt.getDate());
    let hour = addZero(createdAt.getHours());
    let minutes = addZero(createdAt.getMinutes());
    let month_vi = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
    let month_en = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    let vi_month = month_vi[createdAt.getMonth()];
    let en_month = month_en[createdAt.getMonth()];
    let year = createdAt.getFullYear();
    if (onlyDate) {
      return date + '/' + vi_month + '/' + year;
    }
    return date + '/' + vi_month + '/' + year + ' - ' + hour + ':' + minutes;
  }

  function handleToggleBox(e: any) {
    let inputBox = e.currentTarget.nextSibling;
    let spanIcon = e.currentTarget.firstChild;

    if (inputBox.classList.contains('hide-item')) {
      inputBox.classList.remove('hide-item');
      spanIcon.innerText = '-';
    } else {
      inputBox.classList.add('hide-item');
      spanIcon.innerText = '+';
    }
  }

  async function handleCreateTicket(e: any, data: any, iframeData: any) {
    try {
      let spinner = e.currentTarget.firstChild;
      let button = e.currentTarget;
      spinner.classList.remove('hide-item');
      button.disabled = true;
      let templateName = data.templateName;
      let endpointName = data.endpointName;
      let quickOpenUrl = data.quickOpenUrl;

      let reqData: any = data.data;
      reqData = JSON.stringify(reqData);

      let objectValue: any = {};

      if (!!data.inputElm && !!data.inputElm.length) {
        for (let i = 0; i < data.inputElm.length; i++) {
          let val: any = document.getElementById(data.inputElm[i].id);
          val = val?.value;
          objectValue[data.inputElm[i].id] = val;
        }
      }

      if (!!data.replaceData && !!data.replaceData.length) {
        for (let i = 0; i < data.replaceData.length; i++) {
          try {
            let key = Object.keys(data.replaceData[i])[0];
            let value = data.replaceData[i][key];
            let replaceVal = '';
            try {
              replaceVal = eval(value) || '';
            } catch (error) {
              gdebug(1,"Error: ", error);
            }
            reqData = reqData.replaceAll(key, replaceVal);
          } catch (error) {
            gdebug(1,"Error: ", error);
          }
        }
      }

      reqData = JSON.parse(reqData);
      apiIntegration(reqData, templateName, endpointName, async function (res: any, err: any) {
        if (!err) {
          spinner.classList.add('hide-item');
          button.disabled = false;
          if (!!res.success) {
            addToast('Success!', {
              appearance: 'success',
              autoDismiss: true,
            });
            if (!!quickOpenUrl) {
              let url = quickOpenUrl.Url;
              if (!!quickOpenUrl.replaceData && !!quickOpenUrl.replaceData.length) {
                for (let i = 0; i < quickOpenUrl.replaceData.length; i++) {
                  try {
                    let key = Object.keys(quickOpenUrl.replaceData[i])[0];
                    let value = quickOpenUrl.replaceData[i][key];
                    let replaceVal = '';
                    try {
                      replaceVal = eval(value) || '';
                    } catch (error) {
                      gdebug(1,"Error: ", error);
                    }
                    url = url.replaceAll(key, replaceVal);
                  } catch (error) {
                    gdebug(1,"Error: ", error);
                  }
                }
              }
              window.open(url, '_blank');
            }
          } else {
            addToast('Fail!', {
              appearance: 'error',
              autoDismiss: true,
            });
          }
        } else {
          spinner.classList.add('hide-item');
          button.disabled = false;
          addToast('Fail!', {
            appearance: 'error',
            autoDismiss: true,
          });
        }
      });
    } catch (error) {
      gdebug(1,"Error: ", error);
    }
  }

  async function handleCreateContact(e: any, data: any, iframeData: any) {

    try {
      let spinner = e.currentTarget.firstChild;
      let button = e.currentTarget;
      let boxForm = button.parentElement.parentElement.parentElement;
      spinner.classList.remove('hide-item');
      button.disabled = true;

      let templateName = data.templateName;
      let endpointName = data.endpointName;
      let quickOpenUrl = data.quickOpenUrl;
      let responseData = data?.responseData;
      let objectName =   data?.objectName;
      
      let reqData: any = data.data;
      reqData = JSON.stringify(reqData);

      let objectValue: any = {};

      if (!!data.inputElm && !!data.inputElm.length) {
        for (let i = 0; i < data.inputElm.length; i++) {
          let val: any = document.getElementById(data.inputElm[i].id);
          val = val?.value;
          objectValue[data.inputElm[i].id] = val;
        }
      }

      if (!!data.replaceData && !!data.replaceData.length) {
        for (let i = 0; i < data.replaceData.length; i++) {
          try {
            let key = Object.keys(data.replaceData[i])[0];
            let value = data.replaceData[i][key];
            let replaceVal = '';
            try {
              replaceVal = eval(value) || '';
            } catch (error) {
              gdebug(1,"Error: ", error);
            }
            reqData = reqData.replaceAll(key, replaceVal);
          } catch (error) {
            gdebug(1,"Error: ", error);
          }
        }
      }

      reqData = JSON.parse(reqData);

      apiIntegration(reqData, templateName, endpointName, async function (res: any, err: any) {
        if (!err) {
          spinner.classList.add('hide-item');
          button.disabled = false;
          if (!!res.success) {
            addToast('Success!', {
              appearance: 'success',
              autoDismiss: true,
            });
            boxForm.classList.add('hide-item');
            // const reloadDataInterval = setInterval(()=>{
            //   if(!!iframeData.isEmpty) {
            //   } else {
            //     console.log("Clear")
            //     clearInterval(reloadDataInterval);
            //   }
            // }, 10000);
            if (responseData && objectName) {
              // in case : need to get Obj after create
              let itemResponseData = res.data;
              let ObjectItem : any = [];
              if (Array.isArray(responseData) && responseData.length) {
                let ObjectItem1 : any = {};
                for (const item3 of responseData) {
                  let key = Object.keys(item3)[0];
                  let value = item3[key];
                  value = 'itemResponseData?.' + value;

                  ObjectItem1[key] = eval(value);
                }
                ObjectItem.push(ObjectItem1);
              }
              iframeData[objectName] = [];
              iframeData[objectName].push(ObjectItem);
            } 


            if (!!quickOpenUrl) {
              let url = quickOpenUrl.Url;
              if (!!quickOpenUrl.replaceData && !!quickOpenUrl.replaceData.length) {
                for (let i = 0; i < quickOpenUrl.replaceData.length; i++) {
                  try {
                    let key = Object.keys(quickOpenUrl.replaceData[i])[0];
                    let value = quickOpenUrl.replaceData[i][key];
                    let replaceVal = '';
                    try {
                      replaceVal = eval(value) || '';
                    } catch (error) {
                      gdebug(1,"Error: ", error);
                    }
                    url = url.replaceAll(key, replaceVal);
                  } catch (error) {
                    gdebug(1,"Error: ", error);
                  }
                }
              }
              window.open(url, '_blank');
            }
          } else {
            addToast('Fail!', {
              appearance: 'error',
              autoDismiss: true,
            });
          }
        } else {
          spinner.classList.add('hide-item');
          button.disabled = false;
          addToast('Fail!', {
            appearance: 'error',
            autoDismiss: true,
          });
        }
      });
    } catch (error) {
      gdebug(1,"Error: ", error);
    }
  }

  async function handleChangeTab(e: any, data: any) {
    let button = e.currentTarget;
    let iframe = document.getElementById(data);
    let listButton = document.querySelectorAll('.nav-iframe-ext-item');
    let listFrame = document.querySelectorAll('.info-person');
    if (iframe) {
      if (listButton?.length) {
        listButton.forEach((e) => {
          e.classList.remove('nav-iframe-ext-item-active');
        });
      }
      if (listFrame?.length) {
        listFrame.forEach((e) => {
          e.classList.add('hidden');
        });
      }
      button.classList.add('nav-iframe-ext-item-active');
      iframe.classList.remove('hidden');
    }
  }

  return (
    <div id="infoContact" className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}>
      <div className="info-header">
        View Profile
        <span className="closeIframe" onClick={() => toggleShowHideProfile()}>
          x
        </span>
      </div>
      <div className="body-iframe-ext">
        <div className="nav-iframe-ext">
          {!!integrator &&
            integrator.map((elm: any, i: any) => {
              return (
                <div className={i == 0 ? 'nav-iframe-ext-item nav-iframe-ext-item-active' : 'nav-iframe-ext-item'} onClick={(e) => handleChangeTab(e, elm.templateName)}>
                  {elm.templateName === 'bitrixselfhost' ? 'Bitrix24' : elm.templateName}
                </div>
              );
            })}
          {/* <div className="nav-iframe-ext-item nav-iframe-ext-item-active" onClick={(e)=>handleChangeTab(e,'gosu')}>Gosu</div>
          <div className="nav-iframe-ext-item"  onClick={(e)=>handleChangeTab(e,'freshdesk')}>freshdesk</div> */}
        </div>

        <div className="info-iframe-ext block-info">

          {!!integrator &&
            integrator.map((elm: any, i: any) => {
              iframeFormatData = elm?.iframe;
              handleTicketData = elm?.info?.handleTicket;
              handleCreateFunction = elm?.info?.handleCreate;
              return (
                <div className={i == 0 ? 'info-person' : 'info-person hidden'} id={elm.templateName}>
                  {!!data && (!!data?.isEmpty || !!data[elm.templateName]?.isEmpty) && !!handleCreateFunction && !!handleCreateFunction.length
                    ? handleCreateFunction.map((box: any, i: any) => {
                        return (
                          <div className="block-info add-ticket" key={i}>
                            <div className={`add-ticket-detail`}>
                              <label>{box.label}</label>
                              {!!box.inputElm && !!box.inputElm.length
                                ? box.inputElm.map((elm: any, j: any) => {
                                    switch (elm.type) {
                                      case 'textarea':
                                        if(elm.value){
                                          return <textarea className="textarea-subject" value={data[elm.value]} id={elm.id} placeholder={elm.placeholder} rows={3} key={j} style={{ margin: '5px 0' }}></textarea>;
                                        }else{
                                          return <textarea className="textarea-subject" id={elm.id} placeholder={elm.placeholder} rows={3} key={j} style={{ margin: '5px 0' }}></textarea>;
                                        }
                                        break;

                                      default:
                                        if(elm.value){
                                          return <input className="input-subject" value={data[elm?.value] || ""} placeholder={elm.placeholder} id={elm.id} key={j} />;
                                        }else {
                                          return <input className="input-subject" placeholder={elm.placeholder} id={elm.id} key={j} />;
                                        }
                                        break;
                                    }
                                  })
                                : null}
                              <div className="send-ticket-outer">
                                <span style={{ fontSize: '13px', paddingRight: '10px' }}>{data?.phone}</span>
                                <button id="btn-send-ticket" onClick={(e) => handleCreateContact(e, box, data)}>
                                  <FontAwesomeIcon id="IconSpinner" className="hide-item" icon={faSpinner} />
                                  Save
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    : null}
                    {/* ------------------------------------------------------------------------------------------------------------------------------------------ */}
                  {!!data && !!iframeFormatData && iframeFormatData.length ? (
                    iframeFormatData.map((e: any, i: any) => {
                      let quickOpenUrl: any = null;
                      if (!!e.quickOpenUrl) {
                        quickOpenUrl = e?.quickOpenUrl?.Url || null;
                        try {
                          if (!!quickOpenUrl && !!e?.quickOpenUrl?.replaceData?.length) {
                            let replaceData = e?.quickOpenUrl?.replaceData || [];
                            for (let i = 0; i < replaceData.length; i++) {
                              try {
                                let key = Object.keys(replaceData[i])[0];
                                let value = replaceData[i][key];
                                let replaceVal = eval(value) || '';
                                quickOpenUrl = quickOpenUrl.replaceAll(key, replaceVal);
                              } catch (error) {
                                quickOpenUrl = null;
                              }
                            }
                          } else {
                            quickOpenUrl = null;
                          }
                        } catch (error) {
                          quickOpenUrl = null;
                        }
                      }

                      return (
                        <div className="block-info info-general">
                          <div className="info-name-person">
                            <span className="name-person" style={{ fontSize: '14px' }}>
                              {e.label}{' '}
                            </span>
                            <div className="info-right-icon">
                              {!!quickOpenUrl ? (
                                <span onClick={() => window.open(quickOpenUrl, '_blank')}>
                                  <FontAwesomeIcon icon={faEye} />
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="infoDetail" id={'info-detail-' + e.label}>
                            {e.arrayData ? (
                              !!data[e.arrayData] && !!data[e.arrayData].length ? (
                                data[e.arrayData].map((g: any, j: any) => {
                                  if (j < 3)
                                    return (
                                      <div className="infoDetail-group">
                                        {e.fields &&
                                          e.fields.length &&
                                          e.fields.map((f: any, index: any) => {
                                            let key = Object.keys(f)[0];
                                            let value;
                                            let openUrl = f?.quickOpenUrl?.Url || null;
                                            let colWidth = f?.colWidth || null;
                                            let Wrap = f?.Wrap || null;
                                            let Eval = f?.Eval || null;

                                            if (!!Eval) {
                                              value = eval(f[Object.keys(f)[0]]);
                                            }else {
                                              value = g[0][f[Object.keys(f)[0]]];
                                            }

                                            let flexCol = 100 / e.col;
                                            if (!!colWidth) {
                                              flexCol = 100 / colWidth;
                                            }
                                            let itemStyle: any = {
                                              flexBasis: `${flexCol}%`,
                                            };
                                            if (!!openUrl) {
                                              try {
                                                if (!!openUrl && !!f?.quickOpenUrl?.replaceData?.length) {
                                                  let rlData = f?.quickOpenUrl?.replaceData || [];
                                                  for (let i = 0; i < rlData.length; i++) {
                                                    try {
                                                      let key = Object.keys(rlData[i])[0];
                                                      let vl = rlData[i][key];
                                                      let replaceVal = eval(vl) || '';
                                                      openUrl = openUrl.replaceAll(key, replaceVal);
                                                    } catch (error) {
                                                      openUrl = null;
                                                    }
                                                  }
                                                } else {
                                                  openUrl = null;
                                                }
                                              } catch (error) {
                                                openUrl = null;
                                              }
                                            }
                                            return (
                                              <div style={itemStyle}>
                                                <label>{key}</label>
                                                {!!openUrl ? (
                                                  <a title={value} href={openUrl} target="_blank" style={!!Wrap ? { color: 'blue', textDecoration: 'underline', whiteSpace: 'normal' } : { color: 'blue', textDecoration: 'underline' }}>
                                                    {value}
                                                  </a>
                                                ) : (
                                                  <p title={value ? value : '---'} style={!!Wrap ? { whiteSpace: 'normal' } : {}}>
                                                    {' '}
                                                    {value ? value : '---'}{' '}
                                                  </p>
                                                )}
                                              </div>
                                            );
                                          })}
                                      </div>
                                    );
                                })
                              ) : (
                                <div className="infoDetail-group">
                                  {e.fields &&
                                    e.fields.length &&
                                    e.fields.map((f: any, index: any) => {
                                      return (
                                        <div style={{ flexBasis: `${100 / e.col}%` }}>
                                          <label>{Object.keys(e.fields[index])[0]}</label>
                                          <p title="---"> --- </p>
                                        </div>
                                      );
                                    })}
                                </div>
                              )
                            ) : !!data[e.objectName] && !!data[e.objectName].length ? (
                              <div className="infoDetail-group">
                                {e.fields &&
                                  e.fields.length &&
                                  e.fields.map((f: any, index: any) => {
                                    let key = Object.keys(e.fields[index])[0];
                                    let value;
                                    let openUrl = f?.quickOpenUrl?.Url || null;
                                    let colWidth = f?.colWidth || null;
                                    let Wrap = f?.Wrap || null;
                                    let Eval = f?.Eval || null;

                                    if (!!Eval) {
                                      value = eval(e.fields[index][Object.keys(e.fields[index])[0]]);
                                    }else {
                                      value = data[e.objectName][0][0][e.fields[index][Object.keys(e.fields[index])[0]]];
                                    }
                                    let flexCol = 100 / e.col;
                                    if (!!colWidth) {
                                      flexCol = 100 / colWidth;
                                    }
                                    let itemStyle: any = {
                                      flexBasis: `${flexCol}%`,
                                    };
                                    if (!!openUrl) {
                                      try {
                                        if (!!openUrl && !!f?.quickOpenUrl?.replaceData?.length) {
                                          let rlData = f?.quickOpenUrl?.replaceData || [];
                                          for (let i = 0; i < rlData.length; i++) {
                                            try {
                                              let key = Object.keys(rlData[i])[0];
                                              let vl = rlData[i][key];
                                              let replaceVal = eval(vl) || '';
                                              openUrl = openUrl.replaceAll(key, replaceVal);
                                            } catch (error) {
                                              openUrl = null;
                                            }
                                          }
                                        } else {
                                          openUrl = null;
                                        }
                                      } catch (error) {
                                        openUrl = null;
                                      }
                                    }
                                    return (
                                      <div style={itemStyle}>
                                        <label>{key}</label>
                                        {!!openUrl ? (
                                          <a title={value} href={openUrl} target="_blank" style={!!Wrap ? { color: 'blue', textDecoration: 'underline', whiteSpace: 'normal' } : { color: 'blue', textDecoration: 'underline' }}>
                                            {value}
                                          </a>
                                        ) : (
                                          <p title={value ? value : '---'} style={!!Wrap ? { whiteSpace: 'normal' } : {}}>
                                            {' '}
                                            {value ? value : '---'}{' '}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                              </div>
                            ) : (
                              <div className="infoDetail-group">
                                {e.fields &&
                                  e.fields.length &&
                                  e.fields.map((f: any, index: any) => {
                                    return (
                                      <div style={{ flexBasis: `${100 / e.col}%` }}>
                                        <label>{Object.keys(e.fields[index])[0]}</label>
                                        <p title="---"> --- </p>
                                      </div>
                                    );
                                  })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="block-info info-general">
                      <div className="info-name-person">{/* <span className="name-person"> --- </span> */}</div>
                      <div className="info-detail"></div>
                    </div>
                  )}
                  {!!data && !!data.latestCall ? (
                    <div className="block-info info-calllog">
                      <label className="text-underline">Latest Call</label>
                      {!!data.latestCall ? (
                        <div className="info-detail infoDetail-group">
                          <div style={{ flexBasis: '25%' }}>
                            <label>Time</label>
                            <p title={!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}>{!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}</p>
                          </div>
                          <div style={{ flexBasis: '25%' }}>
                            <label>Status</label>
                            <p title={!!data.latestCall.body ? data.latestCall.body.status : '---'}>{!!data.latestCall.body ? data.latestCall.body.status : '---'}</p>
                          </div>
                          <div style={{ flexBasis: '25%' }}>
                            <label>Duration</label>
                            <p title={!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}>{!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}</p>
                          </div>
                          <div style={{ paddingRight: 0, flexBasis: '25%' }}>
                            <label>Agent</label>
                            <p title={!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}>{!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}</p>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="block-info info-calllog">
                      <label className="text-underline">Latest Call</label>
                      <div className="info-detail infoDetail-group">
                        <div style={{ flexBasis: '25%' }}>
                          <label>Time</label>
                          <p title="---"> --- </p>
                        </div>
                        <div style={{ flexBasis: '25%' }}>
                          <label>Status</label>
                          <p title="---"> --- </p>
                        </div>
                        <div style={{ flexBasis: '25%' }}>
                          <label>Duration</label>
                          <p title="---"> --- </p>
                        </div>
                        <div style={{ flexBasis: '25%' }}>
                          <label>Agent</label>
                          <p title="---"> --- </p>
                        </div>
                      </div>
                    </div>
                  )}
                  {!!data && !!handleTicketData && !!handleTicketData.length
                    ? handleTicketData.map((box: any, i: any) => {
                        return (
                          <div className="block-info add-ticket" key={i}>
                            <button className="btn-add-ticket" onClick={(e) => handleToggleBox(e)}>
                              <span>+</span> {box.label}
                            </button>
                            <div className={`add-ticket-detail hide-item`}>
                              <label>{box.label}</label>
                              {!!box.inputElm && !!box.inputElm.length
                                ? box.inputElm.map((elm: any, j: any) => {
                                    switch (elm.type) {
                                      case 'textarea':
                                        return <textarea className="textarea-subject" id={elm.id} placeholder={elm.placeholder} rows={3} key={j} style={{ margin: '5px 0' }}></textarea>;
                                        break;

                                      default:
                                        return <input className="input-subject" placeholder={elm.placeholder} id={elm.id} key={j} />;
                                        break;
                                    }
                                  })
                                : null}
                              <div className="send-ticket-outer">
                                <button id="btn-send-ticket" onClick={(e) => handleCreateTicket(e, box, data)}>
                                  <FontAwesomeIcon id="IconSpinner" className="hide-item" icon={faSpinner} />
                                  Save
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    : null}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

export default ShowInfo;
