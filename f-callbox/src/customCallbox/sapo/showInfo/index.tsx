import { faClone, faEye, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import React, { useEffect } from 'react';
import { useToasts } from 'react-toast-notifications';
import {
  apiIntegration,
  apiIntegration2,
  createContact,
  searchContact2,
  updateContact,
} from '../../../services/gcalls.service';
import { handleDuration } from '../../../services/sharedFunction';
import { infoTableCss } from '../../../lib/gUtils';
import { gConst } from '../../../lib/gConst';
// TODO: import icon

let gUserData: any = localStorage.getItem(gConst.STORAGE_GCALLS_USER);
gUserData = JSON.parse(gUserData);
let parrentHostname: any = localStorage.getItem(gConst.STORAGE_PARRENT_HOST_NAME) || '';

declare const window: Window &
  typeof globalThis & {
    sforce: any;
  };
type Props = {
  data: any;
  number: String;
  toggleShowHideProfile: any;
};
let iframeData = gUserData?.integrator[parrentHostname]?.iframe;
// let iframeData = [
//   {
//     col: '3',
//     label: 'Contacts',
//     objectName: '',
//     arrayData: 'contacts',
//     fields: [
//       { VID: 'vid' },
//       { 'First Name': 'firstname' },
//       { Lastname: 'lastname' },
//       { Email: 'email' },
//       { Phone: 'phone' },
//       { Company: 'company' },
//       { Mobilephone: 'mobilephone' },
//       { Lifecyclestage: 'lifecyclestage' },
//       { Website: 'website' },
//       { Createdate: 'createdate' },
//     ],
//   },
//   {
//     col: '2',
//     objectName: 'info_cs',
//     label: 'Info CS',
//     arrayData: '',
//     fields: [{ UserName: 'UserName' }],
//   },
//   {
//     col: '4',
//     label: 'Info Ticket',
//     objectName: 'info_ticket',
//     arrayData: '',
//     fields: [
//       { RID: 'rid' },
//       { Subtitle: 'subtitle' },
//       { Status: 'status' },
//       { Created: 'created' },
//     ],
//   },
// ];
function ShowInfo({ data, number, toggleShowHideProfile }: Props) {
  const { addToast } = useToasts();
  const [showAddTicketBox, setShowAddTicketBox] = React.useState<any>(false);
  useEffect(() => {
    // console.log('change Iframe', data)
    if (!!data && !!data.crmContact && !!data.crmContact.length) {
      let subjectValue = 'Call to ' + data.crmContact[0].firstname;
      let subject: any = document.getElementById('subject-ticket');
      subject.value = subjectValue;
    }
  }, [JSON.stringify(data)]);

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

  function getIframeData(field: any, arrayData: any, index: any) {
    let value = field;
    let itemaData = null;

    let checkValue = value.split('.');
    let ObjectKey = data;
    if (!!arrayData && index > -1) {
      if (!data || !data[arrayData]) {
        return null;
      } else {
        ObjectKey = data[arrayData][0][index];
      }
    }
    if (checkValue && checkValue.length) {
      checkValue.forEach((check: any, i: any) => {
        if (!ObjectKey || !ObjectKey[check]) {
          return;
        } else {
          if (i < checkValue.length - 2) {
            ObjectKey = ObjectKey[check];
          } else {
            if (checkValue.length > 1) {
              itemaData = ObjectKey[check][checkValue[checkValue.length - 1]];
            } else {
              itemaData = ObjectKey[check];
            }
          }
        }
      });
      return itemaData;
    } else {
      return null;
    }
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
    let month_en = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    let vi_month = month_vi[createdAt.getMonth()];
    let en_month = month_en[createdAt.getMonth()];
    let year = createdAt.getFullYear();
    if (onlyDate) {
      return date + '/' + vi_month + '/' + year;
    }
    return date + '/' + vi_month + '/' + year + ' - ' + hour + ':' + minutes;
  }

  function handleToggleBox() {
    setShowAddTicketBox(!showAddTicketBox);
  }

  return (
    <div
      id="infoContact"
      className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}
    >
      <div className="info-header">
        View Profile
        <span className="closeIframe" onClick={() => toggleShowHideProfile()}>
          x
        </span>
      </div>
      <div className="info-person">
        {!!data && !!iframeData && iframeData.length ? (
          iframeData.map((e: any, i: any) => {
            return (
              <div className="block-info info-general">
                <div className="info-name-person">
                  <span className="name-person">{e.label} </span>
                  <div className="info-right-icon"></div>
                </div>
                <div className="infoDetail" id={'info-detail-' + e.label}>
                  {e.arrayData ? (
                    !!data[e.arrayData] && !!data[e.arrayData].length ? (
                      data[e.arrayData].map((g: any, j: any) => {
                        if (j < 2){
                          if(g[0])
                          return (
                            <div className="infoDetail-group">
                              {e.fields &&
                                e.fields.length &&
                                e.fields.map((f: any, index: any) => {
                                  return (
                                    <div style={{ flexBasis: `${100 / e.col}%` }}>
                                      <label>{Object.keys(f)[0]}</label>
                                      <p
                                        title={
                                          g[0][f[Object.keys(f)[0]]]
                                            ? g[0][f[Object.keys(f)[0]]]
                                            : '---'
                                        }
                                      >
                                        {' '}
                                        {g[0][f[Object.keys(f)[0]]]
                                          ? g[0][f[Object.keys(f)[0]]]
                                          : '---'}{' '}
                                      </p>
                                    </div>
                                  );
                                })}
                            </div>
                          );
                        } 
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
                          if(data[e.objectName][0][0])
                          return (
                            <div style={{ flexBasis: `${100 / e.col}%` }}>
                              <label>{Object.keys(e.fields[index])[0]}</label>
                              <p
                                title={
                                  data[e.objectName][0][0][
                                    e.fields[index][Object.keys(e.fields[index])[0]]
                                  ]
                                    ? data[e.objectName][0][0][
                                        e.fields[index][Object.keys(e.fields[index])[0]]
                                      ]
                                    : '---'
                                }
                              >
                                {' '}
                                {data[e.objectName][0][0][
                                  e.fields[index][Object.keys(e.fields[index])[0]]
                                ]
                                  ? data[e.objectName][0][0][
                                      e.fields[index][Object.keys(e.fields[index])[0]]
                                    ]
                                  : '---'}{' '}
                              </p>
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
            <div className="info-name-person">
              <span className="name-person"> --- </span>
            </div>
            <div className="info-detail"></div>
          </div>
        )}
        {!!data && !!data.latestCall ? (
          <div className="block-info info-calllog">
            <label className="text-underline">Latest Call</label>
            {!!data.latestCall ? (
              <div className="info-detail">
                <div style={{ flexBasis: '35%' }}>
                  <label>Time</label>
                  <p
                    title={
                      !!data.latestCall.createdAt
                        ? handleTimeCreate(data.latestCall.createdAt, false)
                        : '---'
                    }
                  >
                    {!!data.latestCall.createdAt
                      ? handleTimeCreate(data.latestCall.createdAt, false)
                      : '---'}
                  </p>
                </div>
                <div style={{ flexBasis: '20%' }}>
                  <label>Status</label>
                  <p title={!!data.latestCall.body ? data.latestCall.body.status : '---'}>
                    {!!data.latestCall.body ? data.latestCall.body.status : '---'}
                  </p>
                </div>
                <div style={{ flexBasis: '20%' }}>
                  <label>Duration</label>
                  <p
                    title={
                      !!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'
                    }
                  >
                    {!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}
                  </p>
                </div>
                <div style={{ paddingRight: 0, flexBasis: '25%' }}>
                  <label>Agent</label>
                  <p title={!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}>
                    {!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="block-info info-calllog">
            <label className="text-underline">Latest Call</label>
            <div className="info-detail">
              <div style={{ flexBasis: '35%' }}>
                <label>Time</label>
                <p title="---"> --- </p>
              </div>
              <div style={{ flexBasis: '20%' }}>
                <label>Status</label>
                <p title="---"> --- </p>
              </div>
              <div style={{ flexBasis: '20%' }}>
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
      </div>
    </div>
    // (!!data) ?
    //     (!!data.crmContact && !!data.crmContact.length)?
    //         <div className="info-person">
    //             <div className="block-info info-general">
    //                 <div className="info-name-person">
    //                     <span className="name-person">{data.crmContact[0].firstname + ' ' + data.crmContact[0].lastname} </span>
    //                     <div className="info-right-icon">
    //                     </div>
    //                 </div>
    //                 <div className="info-detail">
    //                 </div>
    //                 <div className="info-detail">
    //                 </div>
    //             </div>
    //             <div className="block-info info-calllog">
    //                 <label className="text-underline">Latest Call</label>
    //                 {
    //                     !!data.latestCall ?
    //                         <div className="info-detail">
    //                             <div style={{ flexBasis: '35%' }}>
    //                                 <label>Time</label>
    //                                 <p title={!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}>{!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}</p>
    //                             </div>
    //                             <div style={{ flexBasis: '20%' }}>
    //                                 <label>Status</label>
    //                                 <p title={!!data.latestCall.body ? data.latestCall.body.status : '---'}>{!!data.latestCall.body ? data.latestCall.body.status : '---'}</p>
    //                             </div>
    //                             <div style={{ flexBasis: '20%' }}>
    //                                 <label>Duration</label>
    //                                 <p title={!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}>{!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}</p>
    //                             </div>
    //                             <div style={{ paddingRight: 0, flexBasis: '25%' }}>
    //                                 <label>Agent</label>
    //                                 <p title={!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}>{!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}</p>
    //                             </div>
    //                         </div>
    //                         : null
    //                 }
    //             </div>
    //         </div>:
    //         <div className="info-person">
    //             <div className="block-info info-general">
    //                 <div className="info-name-person">
    //                     <span className="name-person">Not found {number} </span>
    //                     <div className="info-right-icon">
    //                     </div>
    //                 </div>
    //                 <div className="info-detail">
    //                 </div>
    //                 <div className="info-detail">
    //                 </div>
    //             </div>
    //             <div className="block-info info-calllog">
    //                 <label className="text-underline">Latest Call</label>
    //                 {
    //                     !!data.latestCall ?
    //                         <div className="info-detail">
    //                             <div style={{ flexBasis: '35%' }}>
    //                                 <label>Time</label>
    //                                 <p title={!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}>{!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}</p>
    //                             </div>
    //                             <div style={{ flexBasis: '20%' }}>
    //                                 <label>Status</label>
    //                                 <p title={!!data.latestCall.body ? data.latestCall.body.status : '---'}>{!!data.latestCall.body ? data.latestCall.body.status : '---'}</p>
    //                             </div>
    //                             <div style={{ flexBasis: '20%' }}>
    //                                 <label>Duration</label>
    //                                 <p title={!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}>{!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}</p>
    //                             </div>
    //                             <div style={{ paddingRight: 0, flexBasis: '25%' }}>
    //                                 <label>Agent</label>
    //                                 <p title={!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}>{!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}</p>
    //                             </div>
    //                         </div>
    //                         : null
    //                 }
    //             </div>
    //         </div>
    //     :
    //     <div className="info-person">
    //         <div className="block-info info-general">
    //             <div className="info-name-person">
    //                 <span className="name-person"> --- </span>
    //             </div>
    //             <div className="info-detail">
    //             </div>
    //         </div>
    //         <div className="block-info info-calllog">
    //             <label className="text-underline">Latest Call</label>
    //             <div className="info-detail">
    //                 <div style={{ flexBasis: '35%' }}>
    //                     <label>Time</label>
    //                     <p title="---"> --- </p>
    //                 </div>
    //                 <div style={{ flexBasis: '20%' }}>
    //                     <label>Status</label>
    //                     <p title="---"> --- </p>
    //                 </div>
    //                 <div style={{ flexBasis: '20%' }}>
    //                     <label>Duration</label>
    //                     <p title="---"> --- </p>
    //                 </div>
    //                 <div style={{ flexBasis: '25%' }}>
    //                     <label>Agent</label>
    //                     <p title="---"> --- </p>
    //                 </div>
    //             </div>
    //         </div>
    //     </div>
  );
}

export default ShowInfo;
