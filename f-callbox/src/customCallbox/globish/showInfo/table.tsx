import React, { useEffect } from 'react';
import {ReactComponent as Eye} from '../../../icons/eye.svg';

declare const window: Window &
   typeof globalThis & {
     sforce: any
   }

type Props = {
  whatClicked: 'account' | 'lead' | 'student' | 'opportunity' | undefined;
  data: any;
};
const account = ['Name', 'Phone', 'Owner', 'Industry'];
const lead = ['Name', 'Phone', 'Status', 'Owner'];
const opportunity = ['Name', 'Contact', 'Stage', 'Owner'];
const student = ['Name', 'Phone', 'Code', 'Status'];

function Table({ whatClicked, data }: Props) {
  const whatIs = (): string[] => {
    switch (whatClicked) {
      case 'account':
        return account;
      case 'lead':
        return lead;
      case 'opportunity':
        return opportunity;
      case 'student':
        return student;
      default:
        return account;
    }
  };
  const whatIsData = () => {
    if (data !== undefined)
      switch (whatClicked) {
        case 'account':
          return data.account;
        case 'lead':
          return data.lead;
        case 'student':
          return data.student;
        case 'opportunity':
          return data.opportunity;
        default:
          return [];
      }
    else{
      return [];
    }
  };
  const openSFObject = (recordId:any) => {
    window.sforce.opencti.screenPop({
      type: window.sforce.opencti.SCREENPOP_TYPE.SOBJECT,
      params: { recordId },
      callback: (res:any) => console.log(res)
    });
  }
  useEffect(()=>{
    if(whatClicked === "lead"){
      
    }
  },[whatClicked])
  return (
    <>
     {
        whatIsData().map((value: any,index: any)=>{
         return(
           <div className="p-4 my-4 rounded-xl" key={index} style={whatClicked === "opportunity" && whatIsData().length > 1 ?{border: "1px solid #7E22CE"}: {border: "none"}}>
             <button id={value.id} className="rounded-2xl  flex justify-center my-4 items-center active:bg-purple-400 duration-300 bg-gcalls"  onClick={()=>openSFObject(value.id)} style={{width: "5rem", height: "3rem"}}>
               <span className="text-2xl font-bold text-white">View</span>
             </button>
             {
               whatIs().map((value2: any, index2: any)=>{
                  return(
                    <div className="flex justify-around border-b-4">
                    <div className="w-1/2 text-2xl text-left p-2 font-bold border-r-4 bg-gray-300" key={index2}>{value2}</div>
                    <div className="w-1/2 text-2xl text-left p-2 bg-gray-300 ">{value[value2.toLowerCase()]}</div>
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
