import React, { useEffect, useState } from 'react';
import { ReactComponent as Question } from '../../../../icons/note.svg'
// @ts-ignore
import { useSwipeable } from 'react-swipeable';
import { useToasts } from 'react-toast-notifications';
import { createContact, createSMSLogs, getSMSTemplates, searchContact, sendSMSIris } from '../../../../services/gcalls.service';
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

        let smsData = {
            "Brandname": "VinUni",
            "SendingList": [{
            "SmsId": 'VinUni',
            "PhoneNumber": phone,
            "Content": sms,
            "ContentType": "30",
            }]
        }

        let smsResponse: any = await sendSMSIris(smsData);
        let Code: any = smsResponse.Code || '';
        let Data: any = smsResponse.Data || false;
        let Message: any = smsResponse.Message || '';
        gdebug(3,"resSMS: ", Message, Code, Data)

        let valueNote = ''

        if (Code === '201' && Data) {
            // send ok 
            addToast('Gửi tin nhắn thành công',{
                appearance: 'success',
                autoDismiss: false,
            })
             valueNote = `Trạng thái: Gửi tin nhắn thành công!\nNội dung SMS: "${sms}"`
            status_sms = true
            removeSMSContent()
        }else{
            notification = `Gửi tin nhắn thất bại: ${Message}`
            valueNote = `Trạng thái: Thất bại - ${Message}\nNội dung SMS: "${sms}"`
            addToast(notification,{
                appearance: 'error',
                autoDismiss: false,
            })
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
                <div className='SMS_note items-center pt-12 mt-1 h-24 relative bottom-8'>
                    <div className='SMS_note_content text-xl absolute -top-72 -lelf-1 h-fit w-10/12 bg-gray-300 flex flex-col justify-between p-4 rounded-lg text-black ml-2 hidden'>
                        <span>Để cá nhân hóa theo thông tin người nhận, bạn có thể nhập các biến như sau</span>
                        <ul>
                            <li>[P1] - Application Full name</li>
                            <li>[P2] - Application No.</li>
                            <li>[P3] - College Name</li>
                            <li>[P4] - Current Address</li>
                            <li>[P5] - LOR 1 Fullname</li>
                            <li>[P6] - LOR 2 Fullname</li>
                        </ul>
                        <span>Ví dụ: Chuc mung sinh nhat ban [P3]</span>
                    </div>
                    <span onMouseOver={toggleShowInfo} onMouseOut={toggleShowInfo} className="text-xl w-4/12 font-bold ml-4 text-lelf text-white flex justify-start items-center cursor-pointer"><Question className="w-8 mr-1" />Lưu ý</span>
                </div>
                <div className="w-full absolute bottom-2 flex justify-around items-center">
                    <button id="accepted" className="bg-gray-400 my-2 text-2xl w-30 text-white font-bold p-3 px-6 rounded-lg flex justify-center items-center active:bg-gray-800 focus:bg-gray-800" onClick={handleCloseSMS} >
                        Close
                    </button>
                    <button id="accepted" className="bg-black my-2 mr-12 w-30 text-2xl text-white font-bold p-3 rounded-lg flex justify-center items-center active:bg-gray-800 focus:bg-gray-800" onClick={previewSMS} >
                        Preview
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