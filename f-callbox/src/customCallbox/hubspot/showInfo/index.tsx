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
        sforce: any
    }
type Props = {
    data: any;
    number: String;
    toggleShowHideProfile: any;
    handleGetIframe: any;
}

const HUBSPOT_TICKET_STAGE: any ={
    "1" :"New" ,
    "2":"Waiting on contact",
    "3":"Waiting on us",
    "4" :"Closed"
}

function ShowInfo({ data, number, toggleShowHideProfile,handleGetIframe }: Props) {
    const { addToast } = useToasts();
    const [showAddTicketBox, setShowAddTicketBox] = React.useState<any>(false);
    const [newContactId, setNewContactId] = React.useState<any>("");
    console.log("ShowInfo data", data)
    useEffect(() => {
        if (!!data && !!data.hubspotContact && !!data.hubspotContact.length) {
            let subjectValue = "Call to " + data.hubspotContact[0].firstname;
            let subject: any = document.getElementById('subject-ticket');
            subject.value = subjectValue;
        }else if(!!data){
            let subjectValue = "Call to " + number;
            let subject: any = document.getElementById('subject-ticket');
            subject.value = subjectValue;
        }
        setNewContactId("")
    }, [JSON.stringify(data)])

    function isEmptyObject(object: any) {
        for (const property in object) {
            if (object[property] !== "") {
                return false;
            }
        }
        return true;
    }

    function handleFieldValue(value: any) {
        return value || '---'
    }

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
        let month_vi = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
        let month_en = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        let vi_month = month_vi[createdAt.getMonth()];
        let en_month = month_en[createdAt.getMonth()];
        let year = createdAt.getFullYear();
        if (onlyDate) {
            return date + "/" + vi_month + "/" + year
        }
        return date + "/" + vi_month + "/" + year + " - " + hour + ":" + minutes;
    }

    function handleToggleBox() {
        setShowAddTicketBox(!showAddTicketBox)
    }

    async function handleCreateTicket(e: any, vid: any) {
        let spinner = e.currentTarget.firstChild
        spinner.classList.remove('hide-item')

        let subject: any = document.getElementById('subject-ticket');
        let content: any = document.getElementById('content-ticket');

        let newTicket: any = {
            properties: {
                content: content.value,
                hs_pipeline_stage: "1",
                hs_pipeline: "0",
                // hubspot_owner_id: 100399741,
                subject: subject.value
            }
        }

        // let searchOwnerData = {}
        let ownerData = null
        let currentCrmUser: any = localStorage.getItem(gConst.STORAGE_CURRENT_CRM_USER);
        if(currentCrmUser){
            currentCrmUser = JSON.parse(currentCrmUser)
            if(currentCrmUser?.hubspotEmail?.length) {
                let searchOwnerData = {
                    email: currentCrmUser?.hubspotEmail[0]
                }
                ownerData = await apiIntegration2(searchOwnerData, gConst.HUBSPOT, gConst.HUBSPOT_SEARCH_OWNER);
            }
        }
        // if(!!gUserData){
        //     searchOwnerData = {
        //         email: gUserData.email
        //     }
        // }

        // let ownerData = await apiIntegration2(searchOwnerData, gConst.HUBSPOT, 'search_owner');

        if (!!ownerData && !!ownerData.data && !!ownerData.data.length) {
            newTicket.properties.hubspot_owner_id = ownerData.data[0].ownerId;
        }

        if(!vid){
            spinner.classList.add('hide-item')
            addToast('Contact not found!', {
                appearance: 'error',
                autoDismiss: true,
            });
            return;
        }

        apiIntegration(newTicket, gConst.HUBSPOT, gConst.HUBSPOT_POST_TICKET, async function (res: any, err: any) {
            if (!err) {
                spinner.classList.add('hide-item')
                addToast('Create ticket success!', {
                    appearance: 'success',
                    autoDismiss: true,
                });
                const fromObjectId = res.data.id;
                let ticketUrl = `https://${parrentHostname}/contacts/${gUserData.integrator[parrentHostname]?.info?.portalId}/ticket/${fromObjectId}/?interaction=note`
                window.open(ticketUrl, '_blank');
                let dataUpdate = {
                    fromObjectId,
                    toObjectId: vid,
                    category: 'HUBSPOT_DEFINED',
                    definitionId: '16'
                }
                apiIntegration2(dataUpdate, gConst.HUBSPOT, gConst.HUBSPOT_POST_ASSOCIATION);
            } else {
                spinner.classList.add('hide-item')
                addToast('Create ticket fail!', {
                    appearance: 'error',
                    autoDismiss: true,
                });
            }
        })
    }

    function handleSyncDataContact(data: any) {
        searchContact2(data.hubspotContact[0].phone, async function (res: any, err: any) {
            if (!err) {
                if (res.length) {
                    let contactData = {
                        firstName: data.hubspotContact[0].firstname,
                        lastName: data.hubspotContact[0].lastname || '',
                        email: data.hubspotContact[0].email
                    }
                    let uRes = await updateContact(res[0]._id, contactData)
                    if (!uRes.err) {
                        addToast('Sync contact success!', {
                            appearance: 'success',
                            autoDismiss: true,
                        });
                    } else {
                        addToast('Sync contact fail!', {
                            appearance: 'error',
                            autoDismiss: true,
                        });
                    }
                } else {
                    let contactData = {
                        firstName: data.hubspotContact[0].firstname,
                        lastName: data.hubspotContact[0].lastname || '',
                        phone: data.hubspotContact[0].phone,
                        email: data.hubspotContact[0].email,
                        gender: 'unknown',
                        avatar: ''
                    }
                    let cRes = await createContact(contactData)
                    if (!cRes.err) {
                        addToast('Sync contact success!', {
                            appearance: 'success',
                            autoDismiss: true,
                        });
                    } else {
                        addToast('Sync contact fail!', {
                            appearance: 'error',
                            autoDismiss: true,
                        });
                    }
                }
            } else {
                let contactData = {
                    firstName: data.hubspotContact[0].firstname,
                    lastName: data.hubspotContact[0].lastname || '',
                    phone: data.hubspotContact[0].phone,
                    email: data.hubspotContact[0].email,
                    gender: 'unknown',
                    avatar: ''
                }
                let cRes = await createContact(contactData)
                if (!cRes.err) {
                    addToast('Sync contact success!', {
                        appearance: 'success',
                        autoDismiss: true,
                    });
                } else {
                    addToast('Sync contact fail!', {
                        appearance: 'error',
                        autoDismiss: true,
                    });
                }
            }
        })
    }

    function handleCreateContact(e:any) {
        let firstname: any = document.getElementById('add-firstname');
        let email: any = document.getElementById('add-email');
        let dataContact: any = {
            properties: [
                {
                    property: "firstname",
                    value: firstname.value
                },
                {
                    property: "lastname",
                    value: ""
                },
                {
                    property: "phone",
                    value: number
                }
            ]
        }
        if(email.value){
            dataContact.properties.push({
                property: "email",
                value: email.value
            })
        }
        if(firstname.value){
            apiIntegration(dataContact, gConst.HUBSPOT, gConst.HUBSPOT_POST_CONTACT, async function (res: any, err: any) {
                if (!err) {
                    if(res.success){
                        addToast('Create contact success!', {
                            appearance: 'success',
                            autoDismiss: true,
                        });
                        e.target.classList.add('hide-item') 
                        firstname.disabled = true;
                        email.disabled = true;
                        const fromObjectId = res.data.vid;
                        setNewContactId(fromObjectId);
                        let contactUrl = `https://${parrentHostname}/contacts/${gUserData.integrator[parrentHostname]?.info?.portalId}/contact/${fromObjectId}/?interaction=note`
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

    async function handleCreateContactTicket(e: any, vid: any) {
      let spinner = e.currentTarget.firstChild;
      spinner.classList.remove('hide-item');

      let subject: any = document.getElementById('subject-ticket');
      let content: any = document.getElementById('content-ticket');

      let newTicket: any = {
        properties: {
          content: content.value,
          hs_pipeline_stage: '1',
          hs_pipeline: '0',
          // hubspot_owner_id: 100399741,
          subject: subject.value,
        },
      };

      let ownerData = null
        let currentCrmUser: any = localStorage.getItem(gConst.STORAGE_CURRENT_CRM_USER);
        if(currentCrmUser){
            currentCrmUser = JSON.parse(currentCrmUser)
            if(currentCrmUser?.hubspotEmail?.length) {
                let searchOwnerData = {
                    email: currentCrmUser?.hubspotEmail[0]
                }
                ownerData = await apiIntegration2(searchOwnerData, gConst.HUBSPOT, gConst.HUBSPOT_SEARCH_OWNER);
            }
        }

    //   let searchOwnerData = {};
    //   if (!!gUserData) {
    //     searchOwnerData = {
    //       email: gUserData.email,
    //     };
    //   }

    //   let ownerData = await apiIntegration2(searchOwnerData, gConst.HUBSPOT, 'search_owner');

      if (!!ownerData && !!ownerData.data && !!ownerData.data.length) {
        newTicket.properties.hubspot_owner_id = ownerData.data[0].ownerId;
      }

      if (!vid) {
        let firstname: any = document.getElementById('add-firstname');
        let email: any = document.getElementById('add-email');
        let btnAdd: any = document.querySelector('.btn-add-contact');
        let dataContact: any = {
          properties: [
            {
              property: 'firstname',
              value: firstname.value,
            },
            {
              property: 'lastname',
              value: '',
            },
            {
              property: 'phone',
              value: number,
            },
          ],
        };
        if (email.value) {
          dataContact.properties.push({
            property: 'email',
            value: email.value,
          });
        }
        if (firstname.value) {
          await apiIntegration(dataContact, gConst.HUBSPOT, gConst.HUBSPOT_POST_CONTACT, async function (res: any, err: any) {
            if (!err) {
              if (res.success) {
                const fromObjectId = res.data.vid;
                vid = fromObjectId;
                // newTicket.properties.toObjectId = fromObjectId;
                setNewContactId(fromObjectId);
                firstname.disabled = true;
                email.disabled = true;
                btnAdd?.classList.add('hide-item') 
              }
            } else {
              spinner.classList.add('hide-item');
              addToast('Create contact fail!', {
                appearance: 'error',
                autoDismiss: true,
              });
              return;
            }
          });
        } else {
          spinner.classList.add('hide-item');
          addToast('Please enter contact data!', {
            appearance: 'error',
            autoDismiss: true,
          });
          return;
        }
      }

      apiIntegration(newTicket, gConst.HUBSPOT, gConst.HUBSPOT_POST_TICKET, async function (res: any, err: any) {
        if (!err) {
          spinner.classList.add('hide-item');
          addToast('Create ticket success!', {
            appearance: 'success',
            autoDismiss: true,
          });
          const fromObjectId = res.data.id;
          let ticketUrl = `https://${parrentHostname}/contacts/${gUserData.integrator[parrentHostname]?.info?.portalId}/ticket/${fromObjectId}/?interaction=note`;
          window.open(ticketUrl, '_blank');
          let dataUpdate = {
            fromObjectId,
            toObjectId: vid,
            category: 'HUBSPOT_DEFINED',
            definitionId: '16',
          };
          apiIntegration2(dataUpdate, gConst.HUBSPOT, gConst.HUBSPOT_POST_ASSOCIATION);
        } else {
          spinner.classList.add('hide-item');
          addToast('Create ticket fail!', {
            appearance: 'error',
            autoDismiss: true,
          });
        }
      });
    }

    return (
        <div
            id="infoContact"
            className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}

        >
            <div  className="info-header">
                View Profile
                <span className="closeIframe" onClick={()=>toggleShowHideProfile()}>x</span>
            </div>
            {
                (!!data) ?
                    (!!data?.hubspotContact && !!data?.hubspotContact?.length)?
                        <div className="info-person2">
                            <div className="block-info info-general">
                                <div className="info-name-person">
                                    {data?.hubspotContact[0]?.type==="company" ? <span className="name-person">{data.hubspotContact[0].company ? data.hubspotContact[0].company : ''} </span> :
                                     data?.hubspotContact[0]?.type!=="company" && <span className="name-person">{data?.hubspotContact[0]?.firstname && data?.hubspotContact[0]?.firstname + ' ' + data?.hubspotContact[0]?.lastname} {data.hubspotContact[0].company ? '- ' + data.hubspotContact[0].company : ''} </span>}
                                    <div className="info-right-icon">
                                        <span onClick={() => window.open(`https://${parrentHostname}/contacts/${gUserData.integrator[parrentHostname]?.info?.portalId}/contact/${data.hubspotContact[0].vid}/?interaction=note`, '_blank')}>
                                            <FontAwesomeIcon icon={faEye} />
                                        </span>
                                        <span>
                                            <a className="clone-contact-hubspot2" title="Copy info from CRM to Gcalls" onClick={(() => handleSyncDataContact(data))}>
                                                <FontAwesomeIcon icon={faClone} />
                                            </a>
                                        </span>
                                    </div>
                                </div>
                                <div className="info-detail">
                                    <div style={{ flexBasis: '35%' }}>
                                        <label>Stage</label>
                                        <p title={handleFieldValue(data.hubspotContact[0].lifecyclestage)}>{handleFieldValue(data.hubspotContact[0].lifecyclestage)}</p>
                                    </div>

                                    <div style={{ flexBasis: '40%' }}>
                                        <label>Owner</label>
                                        <p title={(typeof data.hubspotContact[0].owner === "object" && Object.keys(data.hubspotContact[0].owner).length > 0) ?
                                            (data.hubspotContact[0].owner.firstname || '') + ' ' + (data.hubspotContact[0].owner.lastname || '')
                                            : '---'}>{
                                                (typeof data.hubspotContact[0].owner === "object" && Object.keys(data.hubspotContact[0].owner).length > 0) ?
                                                    (data.hubspotContact[0].owner.firstname || '') + ' ' + (data.hubspotContact[0].owner.lastname || '')
                                                    : '---'
                                            }</p>
                                    </div>
                                    <div id="deal-hubspot" style={{ flexBasis: '25%'}}>
                                        <label>New Deal</label>
                                        <p title={data.hubspotContact[0].deal}>{data.hubspotContact[0].deal}</p></div>
                                </div>
                                <div className="info-detail">
                                <div style={{ flexBasis: '35%' }}>
                                        <label>Website</label>
                                        <p title={handleFieldValue(data.hubspotContact[0].website)}>{handleFieldValue(data.hubspotContact[0].website)}</p>
                                    </div>
                                    <div style={{ flexBasis: '40%' }}>
                                        <label>Email</label>
                                        <p title={handleFieldValue(data.hubspotContact[0].email)}>{handleFieldValue(data.hubspotContact[0].email)}</p>
                                    </div>
                                    <div style={{ flexBasis: '25%' }}>
                                        <label>Create date</label>
                                        <p title={data.hubspotContact[0].createdate ? handleTimeCreate(Number(data.hubspotContact[0].createdate), true) : handleTimeCreate(new Date(), true)}>{data.hubspotContact[0].createdate ? handleTimeCreate(Number(data.hubspotContact[0].createdate), true) : handleTimeCreate(new Date(), true)}</p>
                                    </div>
                                </div>
                                {data.hubspotContact[0].type==="company" && <div className="info-detail">
                                    <div style={{ flexBasis: '35%' }}>
                                        <label>Name</label>
                                        <a style={{color: "blue", font: "bold"}} target="_blank" href={`https://${parrentHostname}/contacts/${gUserData.integrator[parrentHostname]?.info?.portalId}/company/${data.hubspotContact[0].vid}`}>
                                            <p title={handleFieldValue(data.hubspotContact[0].company)}>{handleFieldValue(data.hubspotContact[0].company)}</p>
                                        </a>
                                        </div>
                                    <div style={{ flexBasis: '40%' }}>
                                        <label>Industry</label>
                                        <p title={handleFieldValue(data.hubspotContact[0].industry)}>{handleFieldValue(data.hubspotContact[0].industry)}</p>
                                    </div>
                                    <div style={{ flexBasis: '25%' }}>
                                        <label>Domain</label>
                                        <p title={handleFieldValue(data.hubspotContact[0].domain)}>{handleFieldValue(data.hubspotContact[0].domain)}</p>
                                    </div>
                                </div>}
                            </div>
                            <div className="block-info info-tickets">
                                <label className="text-underline">Latest tickets </label>
                                <div className="info-detail">
                                    <div style={{ flexBasis: '35%' }}>
                                        <label>#Ticket</label>
                                    </div>
                                    <div style={{ flexBasis: '20%' }}>
                                        <label>Owner</label>
                                    </div>
                                    <div style={{ flexBasis: '20%' }}>
                                        <label>Status</label>
                                    </div>
                                    <div style={{ flexBasis: '25%' }}>
                                        <label>Create date</label>
                                    </div>
                                </div>
                                {
                                    (!!data.hubspotTicket && data.hubspotTicket.length && !!gUserData && !!gUserData.integrator) ? data.hubspotTicket.map((e: any, i: any) => {
                                        if (i < 3) {
                                            return (
                                                <div className="info-detail">
                                                    <div style={{ flexBasis: '35%' }}>
                                                        <p>
                                                            <a title={`${e.properties.subject}`} href={`https://${parrentHostname}/contacts/${gUserData.integrator[parrentHostname]?.info?.portalId}/ticket/${e.properties.hs_object_id}/`} target="_blank" style={{ color: 'blue', textDecoration: 'underline' }}>{e.properties.subject}</a>
                                                        </p>
                                                    </div>
                                                    <div style={{ flexBasis: '20%' }}>
                                                        <p title={`${e.properties.hubspot_owner_name}`}>{`${e.properties.hubspot_owner_name || 'Not assigned'}`}</p>
                                                    </div>
                                                    <div style={{ flexBasis: '20%' }}>
                                                        <p title={`${e?.properties?.hs_pipeline_stage ? HUBSPOT_TICKET_STAGE[e?.properties?.hs_pipeline_stage] : ''}`}>{`${e?.properties?.hs_pipeline_stage ? HUBSPOT_TICKET_STAGE[e?.properties?.hs_pipeline_stage] : ''}`}</p>
                                                    </div>
                                                    <div style={{ flexBasis: '25%' }}>
                                                        <p title={`${handleTimeCreate(e.properties.createdate, true)}`}>{`${handleTimeCreate(e.properties.createdate, true)}`}</p>
                                                    </div>
                                                </div>
                                            )
                                        }
                                    }) : null
                                }
                            </div>
                            <div className="block-info info-calllog">
                                <label className="text-underline">Latest Call (Outbound)</label>
                                {
                                    !!data.latestCall ?
                                        <div className="info-detail">
                                            <div style={{ flexBasis: '35%' }}>
                                                <label>Time</label>
                                                <p title={!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}>{!!data.latestCall.createdAt ? handleTimeCreate(data.latestCall.createdAt, false) : '---'}</p>
                                            </div>
                                            <div style={{ flexBasis: '20%' }}>
                                                <label>Status</label>
                                                <p title={!!data.latestCall.body ? data.latestCall.body.status : '---'}>{!!data.latestCall.body ? data.latestCall.body.status : '---'}</p>
                                            </div>
                                            <div style={{ flexBasis: '20%' }}>
                                                <label>Duration</label>
                                                <p title={!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}>{!!data.latestCall.body ? handleDuration(data.latestCall.body.duration) : '---'}</p>
                                            </div>
                                            <div style={{ paddingRight: 0, flexBasis: '25%' }}>
                                                <label>Agent</label>
                                                <p title={!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}>{!!data.latestCall.agent ? data.latestCall.agent.fullName : '---'}</p>
                                            </div>
                                        </div>
                                        : null
                                }
                            </div>
                            <div className="block-info add-ticket">
                                <button className="btn-add-ticket" data-contact="{&quot;vid&quot;:5151}" onClick={() => handleToggleBox()}><span>{showAddTicketBox ? '-' : '+'}</span> Ticket</button>
                                <div className={`add-ticket-detail ${showAddTicketBox ? "" : "hide-item"}`} id='addTicketBox'>
                                    <label>Ticket</label>
                                    <input className="input-subject" placeholder="Subject" id="subject-ticket" />
                                    <textarea className="textarea-subject" id="content-ticket" placeholder="Ticket description" rows={3}></textarea>
                                    <div className="send-ticket-outer">
                                        <button id="btn-send-ticket" onClick={(e) => handleCreateTicket(e, data.hubspotContact[0].vid)}>
                                            <FontAwesomeIcon id="IconSpinner" className='hide-item' icon={faSpinner} />
                                            Save Ticket
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>: 
                        <div className="info-person-null">
                            <div className="infoAddObjectBox">
                                <input type="text" placeholder='*First name' id="add-firstname"/>
                                <input type="email" placeholder='Email' id="add-email"/>
                                <span>{number}</span>
                                <div className="btn-add-contact" onClick={(e) => handleCreateContact(e)} title="Create contact">
                                    +
                                </div>
                            </div>
                            <div className="block-info add-ticket">
                                <button className="btn-add-ticket" data-contact="{&quot;vid&quot;:5151}" onClick={() => handleToggleBox()}><span>{showAddTicketBox ? '-' : '+'}</span> Ticket</button>
                                <div className={`add-ticket-detail ${showAddTicketBox ? "" : "hide-item"}`} id='addTicketBox'>
                                    <label>Ticket</label>
                                    <input className="input-subject" placeholder="Subject" id="subject-ticket" />
                                    <textarea className="textarea-subject" id="content-ticket" placeholder="Ticket description" rows={3}></textarea>
                                    <div className="send-ticket-outer">
                                        <button id="btn-send-ticket" onClick={(e) => handleCreateContactTicket(e, newContactId)}>
                                            <FontAwesomeIcon id="IconSpinner" className='hide-item' icon={faSpinner} />
                                            Save Ticket
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    :
                    <div className="info-person">
                        <div className="block-info info-general">
                            <div className="info-name-person">
                                <span className="name-person"> --- </span>
                            </div>
                            <div className="info-detail">
                                <div style={{ flexBasis: '35%' }}>
                                    <label>Stage</label>
                                    <p title='---'> --- </p>
                                </div>

                                <div style={{ flexBasis: '40%' }}>
                                    <label>Owner</label>
                                    <p title="---">
                                        ---
                                    </p>
                                </div>
                                <div id="deal-hubspot" style={{ flexBasis: '25%' }}>
                                    <label>New Deal</label>
                                    <p title='---'> --- </p></div>
                            </div>
                            <div className="info-detail">
                            <div style={{ flexBasis: '35%' }}>
                                    <label>Website</label>
                                    <p title='---'> --- </p>
                                </div>
                                <div style={{ flexBasis: '40%' }}>
                                    <label>Email</label>
                                    <p title='---'> --- </p>
                                </div>
                                <div style={{ flexBasis: '25%' }}>
                                    <label>Create date</label>
                                    <p title='---'> --- </p>
                                </div>
                            </div>
                        </div>
                        <div className="block-info info-tickets">
                            <label className="text-underline">Latest tickets </label>
                            <div className="info-detail">
                                <div style={{ flexBasis: '35%' }}>
                                    <label>#Ticket</label>
                                    <p title="---"> --- </p>
                                </div>
                                <div style={{ flexBasis: '20%' }}>
                                    <label>Owner</label>
                                    <p title="---"> --- </p>
                                </div>
                                <div style={{ flexBasis: '20%' }}>
                                    <label>Status</label>
                                    <p title="---"> --- </p>
                                </div>
                                <div style={{ flexBasis: '25%' }}>
                                    <label>Create date</label>
                                    <p title="---"> --- </p>
                                </div>
                            </div>
                        </div>
                        <div className="block-info info-calllog">
                            <label className="text-underline">Latest Call (Outbound)</label>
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
                    </div>
            }
        </div>
    );
}

export default ShowInfo;