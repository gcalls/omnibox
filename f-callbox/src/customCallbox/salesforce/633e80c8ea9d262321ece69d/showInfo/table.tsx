import React, { useEffect } from 'react';
import { gdebug } from '../../../../lib/gdebug';
import { ReactComponent as Eye } from '../../../icons/eye.svg';
import { gConst } from '../../../../lib/gConst';

declare const window: Window &
  typeof globalThis & {
    sforce: any
  }

type Props = {
  whatClicked: any;
  data: any;
};

let gUserData: any = localStorage.getItem(gConst.STORAGE_GCALLS_USER);
gUserData = JSON.parse(gUserData);
let parrentHostname: any = localStorage.getItem(gConst.STORAGE_PARRENT_HOST_NAME) || '';
let parrentUrl = localStorage.getItem(gConst.STORAGE_PARRENT_URL) || '';
let parrentPathname = localStorage.getItem(gConst.STORAGE_PARRENT_PATH_NAME) || '';
let parrentHostname2 = 'https://' + parrentHostname;

let iframeData = gUserData?.integrator[parrentHostname]?.iframe;

// let iframeData: any = [
//   {
//     label: gConst.APPLICATION,
//     objectName: gConst.APPLICATION,
//     arrayData: '',
//     fields: [
//       { 'Full Name': 'value?.Applicant_Full_Name__c' },
//       { 'High School Name': 'value?.High_School_Name__c' },
//       { Mobile: 'value?.Mobile__c' },
//       { Status: 'value?.Application_Status__c' },
//       { Application_No: 'value?.Name' },
//       { 'Fist Choice Program': 'value?.F1st_Choice__c' },
//       { 'Owner Name': 'data?.ApplicationUser?.at(0)?.Name' },
//     ],
//   },
//   {
//     label: gConst.LEAD,
//     objectName: gConst.LEAD,
//     arrayData: '',
//     fields: [{ Name: 'value?.Name' }, { Status: 'value?.Status' }, { Mobile: 'value?.MobilePhone' }, { Source: 'value?.LeadSource' }, { Owner_Name: 'data?.LeadUser?.at(0)?.Name' }],
//   },
//   {
//     label: gConst.CONTACT,
//     objectName: gConst.CONTACT,
//     arrayData: '',
//     fields: [{ Name: 'value?.Name' }, { Phone: 'value?.MobilePhone' }, { Email: 'value?.Email' }, { Owner_Name: 'data?.ContactUser?.at(0)?.Name' }],
//   },
//   {
//     label: gConst.CASE,
//     objectName: gConst.CASE,
//     arrayData: gConst.CASE,
//     fields: [{ CaseNumber: 'value?.CaseNumber' }, { Subject: 'value?.Subject' }, { Status: 'value?.Status' }, { Priority: 'value?.Priority' }, { Owner_Name: 'data?.CaseUser?.at(index)?.Name' }],
//   },
// ];

function Table({ whatClicked, data }: Props) {
  const whatIs = (): string[] => {
    let dataObject = iframeData.filter((e:any) => e.objectName === whatClicked);
    if(dataObject.length) {
      return dataObject[0]?.fields
    }else {
      return []
    }
  };
  const whatIsData = () => {
    if (!!data)
      if (data[whatClicked]) {
        console.log("whatClicked", whatClicked)
        console.log("data[whatClicked]", data[whatClicked])
        return data[whatClicked]
      } else {
        return []
      }
    else {
      return [];
    }
  };
  const openSFObject = (recordId: any) => {
    window.sforce.opencti.screenPop({
      type: window.sforce.opencti.SCREENPOP_TYPE.SOBJECT,
      params: { recordId },
      callback: (res: any) => {
        gdebug(3,"openSFObject: ", res);
      }
    });
  }
  const handleAddSpace = (value: any) => {
    value = value.replaceAll('_', ' ')
    return value;
  }
  return (
    <>
      {
        whatIsData().map((value: any, index: any) => {
          return (
            <div className="p-4 my-4 rounded-xl" key={index} style={whatClicked === "cases" && whatIsData().length > 1 ? { border: "1px solid #7E22CE" } : { border: "none" }}>
              <button id={value.Id} className="rounded-2xl  flex justify-center my-4 items-center active:bg-purple-400 duration-300 bg-gcalls" onClick={() => openSFObject(value.Id)} style={{ width: "5rem", height: "3rem" }}>
                <span className="text-2xl font-bold text-white">View</span>
              </button>
              {
                whatIs().map((value2: any, index2: any) => {
                  let key: any = Object.keys(value2)
                  if(key){
                    key = key[0];
                  }else {
                    key = ''
                  }
                  value2 = value2[key]
                  return (
                    <div className="flex justify-around border-b-4">
                      <div className="w-1/2 text-2xl text-left p-2 font-bold border-r-4 bg-gray-300" key={key}>{handleAddSpace(key)}</div>
                      {value2.includes("Date") ? <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 ">{new Date(eval(value2)).toDateString() || ''}</div> :
                      <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 ">{eval(value2) || ''}</div>}
                    </div>
                  )
                })
              }
            </div>
          )
        })
      }
      {
        !whatIsData()?.length ?
        <div className="p-4 my-4 rounded-xl" style={{ border: "none" }}>
          {
            whatIs().map((value2: any, index2: any) => {
              let key: any = Object.keys(value2)
              if(key){
                key = key[0];
              }else {
                key = ''
              }
              value2 = value2[key]
              return (
                <div className="flex justify-around border-b-4">
                  <div className="w-1/2 text-2xl text-left p-2 font-bold border-r-4 bg-gray-300" key={key}>{handleAddSpace(key)}</div>
                  <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 "></div>
                </div>
              )
            })
          }
        </div>
        : null
      }

    </>
  );
}

export default Table;