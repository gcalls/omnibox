import { faClone, faEye, faSpinner } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import React, { useEffect } from 'react';
import { useToasts } from 'react-toast-notifications';
import { apiIntegration, apiIntegration2, createContact, searchContact2, updateContact } from '../../../services/gcalls.service';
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

function addZero(i: any) {
  if (i < 10) {
    i = "0" + i;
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

function handleTimeBitrix(time: any) {
  let createdAt = new Date(time);
  let date = addZero(createdAt.getDate());
  let hour = addZero(createdAt.getHours());
  let minutes = addZero(createdAt.getMinutes());
  let seconds = addZero(createdAt.getSeconds());
  let month_vi = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
  let vi_month = month_vi[createdAt.getMonth()];
  let year = createdAt.getFullYear();
  return `${year}-${vi_month}-${date}T${hour}:${minutes}:${seconds}+07:00`;
}

function ShowInfo({ data, number, toggleShowHideProfile }: Props) {
  const { addToast } = useToasts();
  // useEffect(() => {
  //   // console.log('change Iframe', data)
  //   if (!!data && !!data.crmContact && !!data.crmContact.length) {
  //     let subjectValue = 'Call to ' + data.crmContact[0].firstname;
  //     let subject: any = document.getElementById('subject-ticket');
  //     subject.value = subjectValue;
  //   }
  // }, [JSON.stringify(data)]);

  function handleCreateContact(e:any) {
    let firstname: any = document.getElementById('add-firstname');
    // let email: any = document.getElementById('add-email');
    let dataContact: any = {
      fields: {
        NAME: firstname,
        TYPE_ID: "CLIENT",
        PHONE: [{ VALUE: number, VALUE_TYPE: "WORK" }],
      }
    }
    // if(email.value){
    //     dataContact.properties.push({
    //         property: "email",
    //         value: email.value
    //     })
    // }
    if(firstname.value){
        apiIntegration(dataContact, gConst.BITRIX_SELF_HOST, gConst.BITRIX_CREATE_CONTACT, async function (res: any, err: any) {
            if (!err) {
                if(res.success){
                    addToast('Create contact success!', {
                        appearance: 'success',
                        autoDismiss: true,
                    });
                    e.target.classList.add('hide-item') 
                    firstname.disabled = true;
                    // email.disabled = true;
                    const fromObjectId = res.data._id;
                    let contactUrl = ` https://${parrentHostname}/crm/contact/details/${fromObjectId}`
                    window.open(contactUrl, '_blank');
                }else {
                    addToast('Create contact fail!', {
                        appearance: 'error',
                        autoDismiss: true,
                    });
                }
            } else {
                addToast('Create contact fail!', {
                    appearance: 'error',
                    autoDismiss: true,
                });
            }
        })
    }else {
        addToast('Please enter data!', {
            appearance: 'error',
            autoDismiss: true,
        });
    }
}

  return (
    <div id="infoContact" className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}>
      <div className="info-header">View Profile<span className="closeIframe" onClick={() => toggleShowHideProfile()}>x</span></div>
      {
          (!!data?.idContact || !!data?.idDeal || !!data?.idLead) ?
          <div className="info-person">
          {/* <div className="block-info info-general">
            <div className="info-name-person">
              <span className="name-person"> --- </span>
            </div>
            <div className="info-detail"></div>
          </div> */}
  
          {/* Contacts */}
          <div className="block-info info-calllog">
            <label className="text-underline">Contact</label>
            <div className="info-detail">
              <div style={{ flexBasis: '33%' }}>
                <label>Name</label>
                {/* <p title={data?.contactName ? data?.contactName : '---'}>{data?.contactName ? data?.contactName : ' --- '}</p> */}
                  {
                    data?.contactName ?
                      <a title={data?.contactName} href={`https://${data?.domain}/crm/contact/details/${data?.idContact}/`} target="_blank">
                        <p style={{ color: 'blue', textDecoration: 'underline' }}>
                          {data?.contactName ? data?.contactName : ' --- '}
                        </p>
                      </a> :
                      <p>---</p>
                  }
              </div>
              <div style={{ flexBasis: '33%' }}>
                <label>Company</label>
                <p title="---">{data?.company ? data.company : ' --- '}</p>
              </div>
              <div style={{ flexBasis: '33%' }}>
                <label>Assignee</label>
                <p title={data?.assignedContact}> { data?.assignedContact ? data?.assignedContact : ' --- '} </p>
              </div>
            </div>
          </div>
  
          {/* Deal */}
          <div className="block-info info-calllog">
            <label className="text-underline">Deal</label>
            <div className="info-detail">
              <div style={{ flexBasis: '33%' }}>
                <label>Name</label>
                {/* <p title="---">{data?.dealName ? data?.dealName : ' --- '}</p> */}
                { 
                  data?.dealName ?
                    <a title={data?.dealName} href={`https://${data?.domain}/crm/deal/details/${data?.idDeal}/`} target="_blank">
                      <p style={{ color: 'blue', textDecoration: 'underline' }}>
                        {data?.dealName ? data?.dealName : ' --- '}
                      </p>
                    </a> :
                    <p>---</p>
                }
                
              </div>
              <div style={{ flexBasis: '33%' }}>
                <label>Value</label>
                <p title="---">{data?.dealValue ? data?.dealValue : ' --- '}</p>
              </div>
              <div style={{ flexBasis: '33%' }}>
                <label>Date</label>
                <p title="---">{data?.dealDateCreate ? handleTimeCreate(data?.dealDateCreate, false) : ' --- '}</p>
              </div>
            </div>
          </div>
  
          {/* Lead */}
          <div className="block-info info-calllog">
            <label className="text-underline">Lead</label>
            <div className="info-detail">
              <div style={{ flexBasis: '33%' }}>
                <label>Name</label>
                {/* <p title={data?.lead}>{data?.lead ? data?.lead : ' --- '}</p> */}
                { 
                  data?.lead ? 
                    <a title={data?.idLead} href={`https://${data?.domain}/crm/lead/details/${data?.idLead}/`} target="_blank">
                      <p style={{ color: 'blue', textDecoration: 'underline' }}>
                        {data?.lead ? data?.lead : ' --- '}
                      </p>
                    </a> :
                    <p>---</p>
                }              
              </div>
              <div style={{ flexBasis: '33%' }}>
                <label>Company</label>
                <p title={data?.companyLead}>{data?.companyLead ? data?.companyLead : ' --- '}</p>
              </div>
              <div style={{ flexBasis: '33%' }}>
                <label>Assignee</label>
                <p title={data?.assignedLead}>{data?.assignedLead ? data?.assignedLead : ' --- '}</p>
              </div>
            </div>
          </div>
          
          {/* Comment */}
          <div className="block-info info-calllog mb-5">
            <label className="text-underline mb-2">Comments</label>          
              <p className="text-xl mt-2">{data?.dateCreate ? handleTimeCreate(data?.dateCreate, false) : ' --- '}</p>
              <p className="text-xl"> {data?.comment ? data?.comment : ' --- '}</p>
          </div>
  
          {/* Latest Call */}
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
          :
          <div className="info-person-null">
                            <div className="infoAddObjectBox">
                                <input type="text" placeholder='*First name' id="add-firstname"/>
                                <input type="email" placeholder='Email' id="add-email"/>
                                <span>{number}</span>
                                <div className="btn-add-contact" onClick={(e) => handleCreateContact(e)} title="Create contact">
                                    +
                                </div>
                            </div>
                        </div>
      }
    </div>
  );
}

export default ShowInfo;
