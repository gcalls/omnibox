// import React, { useEffect } from 'react';
// import { gdebug } from '../../../../lib/gdebug';
// import { ReactComponent as Eye } from '../../../icons/eye.svg';

// declare const window: Window &
//   typeof globalThis & {
//     sforce: any
//   }

// type Props = {
//   whatClicked: any;
//   data: any;
// };

// let gUserData: any = localStorage.getItem(gConst.STORAGE_GCALLS_USER);
// gUserData = JSON.parse(gUserData);
// let parrentHostname: any = localStorage.getItem(gConst.STORAGE_PARRENT_HOST_NAME) || '';
// let parrentUrl = localStorage.getItem(gConst.STORAGE_PARRENT_URL) || '';
// let parrentPathname = localStorage.getItem(gConst.STORAGE_PARRENT_PATH_NAME) || '';
// let parrentHostname2 = 'https://' + parrentHostname;

// let iframeData = gUserData?.integrator[parrentHostname]?.iframe;

// // let iframeData: any = [
// //   {
// //     label: gConst.ACCOUNT,
// //     objectName: gConst.ACCOUNT,
// //     arrayData: '',
// //     fields: [
// //       { 'Name': 'value?.Name' },
// //       { 'Phone': 'value?.Phone' },
// //       { 'Industry': 'value?.Industry' },
// //       { 'Owner Name': 'data?.AccountUser?.at(0)?.Name' },
// //     ],
// //   },
// //   {
// //     label: gConst.LEAD,
// //     objectName: gConst.LEAD,
// //     arrayData: '',
// //     fields: [{ Name: 'value?.Name' }, { Phone: 'value?.Phone' }, { Status: 'value?.Status' }, { Owner_Name: 'data?.LeadUser?.at(0)?.Name' }],
// //   },
// //   {
// //     label: gConst.STUDENT,
// //     objectName: gConst.STUDENT,
// //     arrayData: '',
// //     fields: [{ Name: 'value?.Name' }, { Phone: 'value?.Phone' }, { Code: 'value?.Student_Code__c' }, { Owner_Name: 'data?.StudentUser?.at(0)?.Name' }],
// //   },
// //   {
// //     label: gConst.OPPORTUNITY,
// //     objectName: gConst.OPPORTUNITY,
// //     arrayData: gConst.OPPORTUNITY,
// //     fields: [{ Name: 'value?.Name' }, { Contact: 'value?.Contact__c' }, { Stage: 'value?.StageName' }, { Owner_Name: 'data?.OpportunityUser?.at(index)?.Name' }],
// //   },
// // ];

// function Table({ whatClicked, data }: Props) {
//   const whatIs = (): string[] => {
//     let dataObject = !!iframeData ? iframeData.filter((e:any) => e.objectName === whatClicked) : [];
//     if(dataObject.length) {
//       return dataObject[0]?.fields
//     }else {
//       return []
//     }
//   };
//   const whatIsData = () => {
//     if (!!data)
//       if (data[whatClicked]) {
//         return data[whatClicked]
//       } else {
//         return []
//       }
//     else {
//       return [];
//     }
//   };
//   const openSFObject = (recordId: any) => {
//     window.sforce.opencti.screenPop({
//       type: window.sforce.opencti.SCREENPOP_TYPE.SOBJECT,
//       params: { recordId },
//       callback: (res: any) => {
//         gdebug(3,"openSFObject: ", res)
//       }
//     });
//   }
//   const handleAddSpace = (value: any) => {
//     value = value.replaceAll('_', ' ')
//     return value;
//   }
//   return (
//     <>
//       {
//         whatIsData().map((value: any, index: any) => {
//           return (
//             <div className="p-4 my-4 rounded-xl" key={index} style={whatClicked === gConst.CASE && whatIsData().length > 1 ? { border: "1px solid #7E22CE" } : { border: "none" }}>
//               <button id={value.Id} className="rounded-2xl  flex justify-center my-4 items-center active:bg-purple-400 duration-300 bg-gcalls" onClick={() => openSFObject(value.Id)} style={{ width: "5rem", height: "3rem" }}>
//                 <span className="text-2xl font-bold text-white">View</span>
//               </button>
//               {
//                 whatIs().map((value2: any, index2: any) => {
//                   let key: any = Object.keys(value2)
//                   if(key){
//                     key = key[0];
//                   }else {
//                     key = ''
//                   }
//                   value2 = value2[key]
//                   return (
//                     <div className="flex justify-around border-b-4">
//                       <div className="w-1/2 text-2xl text-left p-2 font-bold border-r-4 bg-gray-300" key={key}>{handleAddSpace(key)}</div>
//                       <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 ">{eval(value2) || ''}</div>
//                     </div>
//                   )
//                 })
//               }
//             </div>
//           )
//         })
//       }
//       {
//         !whatIsData()?.length ?
//         <div className="p-4 my-4 rounded-xl" style={{ border: "none" }}>
//           {
//             whatIs().map((value2: any, index2: any) => {
//               let key: any = Object.keys(value2)
//               if(key){
//                 key = key[0];
//               }else {
//                 key = ''
//               }
//               value2 = value2[key]
//               return (
//                 <div className="flex justify-around border-b-4">
//                   <div className="w-1/2 text-2xl text-left p-2 font-bold border-r-4 bg-gray-300" key={key}>{handleAddSpace(key)}</div>
//                   <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 "></div>
//                 </div>
//               )
//             })
//           }
//         </div>
//         : null
//       }

//     </>
//   );
// }

// export default Table;
import React, { useEffect, useState } from 'react';
import { ReactComponent as Question } from '../../../../icons/note.svg'
// @ts-ignore
import { useSwipeable } from 'react-swipeable';
import { useToasts } from 'react-toast-notifications';
import { apiIntegration2, createContact, createSMSLogs, getSMSTemplates, searchContact, sendSMSVietGuy } from '../../../../services/gcalls.service';
import { setId } from '../function';
import { gdebug } from '../../../../lib/gdebug';
import { gConst } from '../../../../lib/gConst';

declare const window: Window &
  typeof globalThis & {
    sforce: any;
  };
type Props = {
    name: string;
    status: any,
    setIsOpenSMS: any,
    number: any,
    userInfo: any,
    currentObject: any,
    objectData: any,
    createSMSNote: any,
    setNumber: any
}
function SMSBOX({ name, status, setIsOpenSMS, number, userInfo, currentObject, objectData, createSMSNote, setNumber }: Props) {
    const { addToast } = useToasts();
    const [listSmsTemplate, setListSmsTemplate] = useState<any>([]);
    const [listSmsVariable, setListSmsVariable] = useState<any>({});
    const [currentSmsTemplate, setCurrentSmsTemplate] = useState<any>('');
    const [currentSmsContent, setCurrentSmsContent] = useState<any>('');
    const [currentNumberSMS, setCurrentNumberSMS] = useState<any>(1);
    const handleCloseSMS = () => {
        setIsOpenSMS(false)
    }
    useEffect(() => {
        let idCallcenter: any = localStorage.getItem(gConst.STORAGE_GCALLS_ID_CALLCENTER)
        let completeSMSTemplates: any = [];
        async function getTemplates() {
            let SMSTemplate: any = await getSMSTemplates(idCallcenter);
            completeSMSTemplates = [
                {
                    templateName: 'Nothing Selected',
                    content: ''
                },
                ...SMSTemplate.map((template: any) => {
                    return { templateName: template.title, content: template.name }
                })
            ]
            setListSmsVariable(objectData?.listSmsVariable)
            gdebug(3,"getTemplates: ", number,SMSTemplate)
            setListSmsTemplate(completeSMSTemplates)
            setCurrentSmsTemplate(completeSMSTemplates[0].content)
        }
        getTemplates()
    }, [])
    useEffect(() => {
        setCurrentSmsContent(currentSmsTemplate)
    }, [currentSmsTemplate])
    const handleSetSmsTemplate = (e: any) => {
        setCurrentSmsTemplate(e.target.value)
    }
    const toggleShowInfo = () => {
        let target: any = document.querySelector(".SMS_note_content")
        if (target.classList.contains("hidden")) {
            target.classList.remove("hidden");
        } else {
            target.classList.add("hidden");
        }
    }
    const handleSetCurrentSMSContent = (event: any) => {
        let currentSmsContents = event.target.value
        let numberOfSms = 1
        let smsLength = currentSmsContents.length

        if (smsLength <= 70) {
            numberOfSms = 1
        } else if (smsLength > 70 && smsLength <= 134) {
            numberOfSms = 2
        } else if (smsLength > 134 && smsLength <= 201) {
            numberOfSms = 3
        } else if (smsLength > 201 && smsLength <= 268) {
            numberOfSms = 4
        } else {
            numberOfSms = 5
        }
        setCurrentSmsContent(currentSmsContents)
        setCurrentNumberSMS(numberOfSms)
    }
    const removeSMSContent = () => {
        setCurrentSmsContent('')
    }
    function formatDate(date: any) {
        let d = new Date(date),
          month = '' + (d.getMonth() + 1),
          day = '' + d.getDate(),
          year = d.getFullYear();
    
        if (month.length < 2) month = '0' + month;
        if (day.length < 2) day = '0' + day;
        return [year, month, day].join('-');
    }
    function calcTime(date: any, offset: any) {
        let d = new Date(date);

        let utc = d.getTime() + d.getTimezoneOffset() * 60000;

        let nd = new Date(utc + 3600000 * offset);

        return nd;
    }
    const send = async (LatestPhone: any) => {
        let sms = currentSmsContent
        let phone = LatestPhone
        let notification = ''
        let origin_phone = phone
        let status_sms: any = false
        const { OwnerName, OwnerId } = userInfo

        let smsVariable = listSmsVariable ? listSmsVariable : {
            Applicant_Full_Name_Formula__c: null,
            Name: null,
            Current_Address__c: null,
            LOR_1_Fullname__c: null,
            LOR_2_Fullname__c: null,
            collegeName: null,
        }

        const {
            Applicant_Full_Name_Formula__c,
            Name,
            Current_Address__c,
            LOR_1_Fullname__c,
            LOR_2_Fullname__c,
            collegeName
        } = smsVariable

        sms = sms.replaceAll('[P1]', Applicant_Full_Name_Formula__c || '').
            replaceAll('[P2]', Name || '').
            replaceAll('[P3]', collegeName || '').
            replaceAll('[P4]', Current_Address__c || '').
            replaceAll('[P5]', LOR_1_Fullname__c || '').
            replaceAll('[P6]', LOR_2_Fullname__c || '')



        if (phone.length === 0) {
            notification = 'Vui lòng điền số điện thoại'
            addToast(notification, {
                appearance: 'error',
                autoDismiss: true,
            })
            return
        }
        if (phone.slice(0, 1) == 0) {
            phone = "84" + phone.slice(1)
        }

        if (sms.length === 0) {
            notification = 'Vui lòng điền nội dung tin nhắn'
            addToast(notification, {
                appearance: 'error',
                autoDismiss: true,
            })
            return
        }

        //sms = remove_symbol(sms)

        gdebug(3,"SMS: ", sms)
        gdebug(3,"SMS Phone: ", phone)

        let smsData = {   
            "phone": phone,
            "sms": sms,
        }

        //let smsResponse: any = await sendSMSVietGuy(smsData);
        let smsResponse: any = await apiIntegration2(smsData, gConst.SMS_VIET_GUY, gConst.VIETGUY_SEND_SMS);
        let Code: any = smsResponse.Code || '';
        let Data: any = smsResponse.Data || false;
        let Message: any = smsResponse.Message || '';
        gdebug(3,"resSMS: ", Message, Code, Data)

        let valueNote = ''
	console.log("smsResponse", smsResponse)
        console.log("smsResponse.data.length", smsResponse?.data?.length)
	if (!!smsResponse.data && smsResponse.data.length > 5) {
            // send ok
            addToast('Gửi tin nhắn thành công', {
              appearance: 'success',
              autoDismiss: true,
            });
            valueNote = `Trạng thái: Gửi tin nhắn thành công!\nNội dung SMS: "${sms}"`;
            status_sms = true;
            removeSMSContent();
          } else {
            notification = `Gửi tin nhắn thất bại`;
            valueNote = `Trạng thái: Thất bại \nNội dung SMS: "${sms}"`;
            addToast(notification, {
              appearance: 'error',
              autoDismiss: true,
            });
          }
        setCurrentSmsTemplate('')
        let smsDataLog = {
            number,
            valueNote,
            OwnerName,
            OwnerId,
            origin_phone,
            status_sms,
            currentObject,
            objectData
        }
        createSMSNote(smsDataLog)
    }

    const previewSMS = async () => {
        let smsElement: any = document.querySelector('.SMS_content textarea')
        let smsContent = smsElement.value

        let smsVariable = listSmsVariable ? listSmsVariable : {
            Applicant_Full_Name_Formula__c: "",
            Name: "",
            Current_Address__c: "",
            LOR_1_Fullname__c: "",
            LOR_2_Fullname__c: "",
            collegeName: "",
        }

        const {
            Applicant_Full_Name_Formula__c,
            Name,
            Current_Address__c,
            LOR_1_Fullname__c,
            LOR_2_Fullname__c,
            collegeName
        } = smsVariable

        smsContent = smsContent.replaceAll('[P1]', Applicant_Full_Name_Formula__c || '').
            replaceAll('[P2]', Name || '').
            replaceAll('[P3]', collegeName || '').
            replaceAll('[P4]', Current_Address__c || '').
            replaceAll('[P5]', LOR_1_Fullname__c || '').
            replaceAll('[P6]', LOR_2_Fullname__c || '')

        gdebug(3,"smsContent: ", smsContent)
        smsElement.value = smsContent
        setCurrentSmsContent(smsContent)
    }
    return (
        <div id="sms" className="box">
            <div className="phone calling">
                <div className='SMS_phonenumbers items-center pt-12 mt-1 h-24'>
                    <span className="text-2xl w-10/12 font-bold mx-auto text-lelf text-white block my-2">Người nhận </span>
                    <input disabled defaultValue={number} className="bg-white p-4 text-2xl text-left mx-auto w-11/12 block outline-none rounded-lg resize-none h-12" />
                </div>
                <div className='SMS_templatesms items-center pt-12 mt-1 h-24'>
                    <span className="text-2xl w-10/12 font-bold mx-auto text-lelf text-white block my-2">Mẫu tin </span>
                    <select onChange={handleSetSmsTemplate} value={currentSmsTemplate} className="bg-white p-1 text-2xl text-left mx-auto w-11/12 block outline-none rounded-lg resize-none h-12">
                        {
                            listSmsTemplate.map((template: any, index: any) => {
                                return (
                                    <option key={index} value={template.content}>{template.templateName}</option>
                                )
                            })
                        }
                    </select>
                </div>
                <div className='SMS_content items-center pt-12 mt-8 h-96'>
                    <textarea spellCheck='false' onChange={handleSetCurrentSMSContent} value={currentSmsContent} className="bg-white p-4 text-2xl text-left mx-auto w-11/12 block outline-none max-h-80 rounded-lg resize-none h-full" />
                    <span className="text-base w-10/12 font-bold mx-auto text-right text-white block my-4">Tối đa : 335 kí tự, 5 SMS. Hiện tại:{currentSmsContent.length}  kí tự, SMS:{currentNumberSMS}  </span>
                </div>
                <div className="w-full absolute bottom-2 flex justify-around items-center">
                    <button id="accepted" className="bg-gray-400 my-2 text-2xl w-30 text-white font-bold p-3 px-6 rounded-lg flex justify-center items-center active:bg-gray-800 focus:bg-gray-800" onClick={handleCloseSMS} >
                        Close
                    </button>
                    <button id="accepted" className="bg-yellow-300 my-2 w-30 text-2xl text-black font-bold p-3 px-8 rounded-lg flex justify-center items-center active:bg-yellow-800 focus:bg-yellow-800" onClick={() => send(number)} >
                        Send
                    </button>
                </div>
            </div>
        </div>
    );
}

export default SMSBOX;
