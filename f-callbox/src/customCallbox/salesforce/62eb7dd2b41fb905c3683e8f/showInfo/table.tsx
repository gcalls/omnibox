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
//      "label":gConst.ACCOUNT,
//      "objectName":gConst.ACCOUNT,
//      "arrayData":"",
//      "fields":[
//         {
//            "Name":"value?.Name"
//         },
//         {
//            "Latest Severity Level":"value?.Latest_Severity_Level__c"
//         },
//         {
//            "Last Created Opportunity Record Type":"value?.Last_Created_Opportunity_Record_Type__c"
//         },
//         {
//            "Last Created Opportunity Stage":"value?.Last_created_Opportunity_Stage__pc"
//         },
//         {
//            "Last Created Opportunity":"value?.Last_created_Opportunity__c"
//         },
//         {
//            "Owner Name":"data?.AccountUser?.at(0)?.Name"
//         }
//      ]
//   },
//   {
//      "label":gConst.LEAD,
//      "objectName":gConst.LEAD,
//      "arrayData":"",
//      "fields":[
//         {
//            "Name":"value?.Name"
//         }
//      ]
//   },
//   {
//      "label":gConst.OPPORTUNITY,
//      "objectName":gConst.OPPORTUNITY,
//      "arrayData":"",
//      "fields":[
//         {
//            "Name":"value?.Name"
//         }
//      ]
//   }
// ];

function Table({ whatClicked, data }: Props) {
  const whatIs = (): string[] => {
    let dataObject = !!iframeData ? iframeData.filter((e:any) => e.objectName === whatClicked) : [];
    if(dataObject.length) {
      return dataObject[0]?.fields
    }else {
      return []
    }
  };
  const whatIsData = () => {
    if (!!data)
      if (data[whatClicked]) {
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
        gdebug(3,"screenPop: ", res)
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
                      <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 ">{eval(value2) || ''}</div>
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
