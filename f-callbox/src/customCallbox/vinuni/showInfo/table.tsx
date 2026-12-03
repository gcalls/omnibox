import React, { useEffect } from 'react';
import { ReactComponent as Eye } from '../../../icons/eye.svg';

declare const window: Window &
  typeof globalThis & {
    sforce: any
  }

type Props = {
  whatClicked: "application" | "lead" | "contact" | "case" | undefined;
  data: any;
};
const application = [
  'Full_Name',
  'High_School_Name',
  'Mobile',
  'Status',
  'Application_No',
  'Fist_Choice_Program',
  'Owner_Name'
];
const lead = [
  'Name',
  'Status',
  'Mobile',
  'Source',
  'Owner'
];
const contact = [
  'Name',
  'Phone',
  'Email',
  'Owner'
];
const cases = [
  'CaseNumber',
  'Subject',
  'Status',
  'Priority',
  'Owner_Name'
];

function Table({ whatClicked, data }: Props) {
  const whatIs = (): string[] => {
    switch (whatClicked) {
      case 'application':
        return application;
      case 'lead':
        return lead;
      case 'contact':
        return contact;
      case 'case':
        return cases;
      default:
        return application;
    }
  };
  const whatIsData = () => {
    if (data !== undefined)
      switch (whatClicked) {
        case 'application':
          return data.application;
        case 'lead':
          return data.lead;
        case 'contact':
          return data.contact;
        case 'case':
          return data.cases;
        default:
          return [];
      }
    else {
      return [];
    }
  };
  const openSFObject = (recordId: any) => {
    window.sforce.opencti.screenPop({
      type: window.sforce.opencti.SCREENPOP_TYPE.SOBJECT,
      params: { recordId },
      callback: (res: any) => console.log(res)
    });
  }
  useEffect(() => {
    if (whatClicked === "lead") {

    }
  }, [whatClicked])
  const handleAddSpace = (value: any) => {
    value = value.replaceAll('_',' ')
    return value;
  }
  return (
    <>
      {
        whatIsData().map((value: any, index: any) => {
          return (
            <div className="p-4 my-4 rounded-xl" key={index} style={whatClicked === "case" && whatIsData().length > 1 ? { border: "1px solid #7E22CE" } : { border: "none" }}>
              <button id={value.Id} className="rounded-2xl  flex justify-center my-4 items-center active:bg-purple-400 duration-300 bg-gcalls" onClick={() => openSFObject(value.Id)} style={{ width: "5rem", height: "3rem" }}>
                <span className="text-2xl font-bold text-white">View</span>
              </button>
              {
                whatIs().map((value2: any, index2: any) => {
                  return (
                    <div className="flex justify-around border-b-4">
                      <div className="w-1/2 text-2xl text-left p-2 font-bold border-r-4 bg-gray-300" key={index2}>{handleAddSpace(value2)}</div>
                      <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 ">{value[value2]}</div>
                    </div>
                  )
                })
              }
            </div>
          )
        })
      }

    </>
  );
}

export default Table;
