import React, { useEffect, useState } from 'react';
import Table from "./table";
// TODO: import icon
import application from "../../../../icons/application.png";
import lead from "../../../../icons/lead.png";
import contact from "../../../../icons/contact.png";
import cases from "../../../../icons/cases.png";
import student from "../../../../icons/student.png";
import opportunity from "../../../../icons/opportunity.png";

import { ReactComponent as Application } from "../../../../icons/custom7.svg";
import { ReactComponent as Lead } from "../../../../icons/lead.svg";
import { ReactComponent as Contact } from "../../../../icons/contact.svg";
import { ReactComponent as Case } from "../../../../icons/case.svg";
import { infoTableCss } from '../../../../lib/gUtils';
import { gConst } from '../../../../lib/gConst';

declare const window: Window &
    typeof globalThis & {
        sforce: any
    }
type Props = {
    data: any;
    number: String;
}

let gUserData: any = localStorage.getItem(gConst.STORAGE_GCALLS_USER);
gUserData = JSON.parse(gUserData);
let parrentHostname: any = localStorage.getItem(gConst.STORAGE_PARRENT_HOST_NAME) || "";
let parrentUrl = localStorage.getItem(gConst.STORAGE_PARRENT_URL) || "";
let parrentPathname = localStorage.getItem(gConst.STORAGE_PARRENT_PATH_NAME) || "";
let parrentHostname2 = "https://" + parrentHostname;

let iframeData = gUserData?.integrator[parrentHostname]?.iframe;
console.log("iframeData", iframeData);

function ShowInfo({ data, number }: Props) {
  console.log("data", data);
  console.log("number", number);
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
  let iframeList: any = !!iframeData
    ? iframeData.map((item: any) => {
        return item.objectName;
      })
    : null;
  let iframeFields: any = !!iframeData
    ? iframeData.map((item: any) => {
        return item.fields;
      })
    : null;
  console.log("iframeList", iframeList);
  const [whatClicked, setWhatClicked] =
    React.useState < any > (!!iframeList ? iframeList[0] : null);
  // useEffect(() => {
  //     if (!!iframeList && whatClicked !== iframeList[0]) {
  //         let firstButton: any = document.getElementById(iframeList[0]);
  //         firstButton.click();
  //     }
  // }, [JSON.stringify(data)])
  const handleButtonClick = (event: any) => {
    const buttonElements = document.querySelectorAll(".selected");

    let id = event.target.id;
    if (id) {
      buttonElements.forEach((element) => {
        element.classList.remove("selected");
        // element.classList.add("shadow-button");
      });
      event.target.classList.add("selected");
      // event.target.classList.remove("shadow-button");
      setWhatClicked(id);
    }
  };

  const handleGetIcon = (icon: any) => {
    switch (icon) {
      case gConst.APPLICATION:
        return application;
        break;
      case gConst.LEAD:
        return lead;
        break;
      case gConst.CONTACT:
        return contact;
        break;
      case gConst.CASE:
        return cases;
        break;
      case gConst.STUDENT:
        return student;
        break;
      case gConst.OPPORTUNITY:
        return opportunity;
        break;
      default:
        return application;
        break;
    }
  };
  const Investor = data?.Investor; //Account
  const Lead = data?.Lead; //Lead
  const RM = data?.RM; //RM__c
  const Team = data?.Team; //Team__c
  const AccountBalance = data?.AccountBalance; //Account_Balance__c //Investor
  const BDAInformation = data?.BDAInformation;
  const BDAInformation2 = data?.BDAInformation2;
  const BDAInformation3 = data?.BDAInformation3;
  const BDAInformation4 = data?.BDAInformation4;
  const Products = data?.Products;
  const LatestNotes = data?.LatestNotes;
  const LatestNotes2 = data?.LatestNotes2;
  const LatestNotes3 = data?.LatestNotes3;
  const LatestNotes4 = data?.LatestNotes4;
  const LatestActivities = data?.LatestActivities;
  const LatestTransaction = data?.Transaction;
  const [newIframeList, setNewIframeList] = useState([""]);
  
  //setNewIframeList(iframeList)
  return (
    <div
      id="infoContact"
      className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}
    >
      <div
        className="flex justify-evenly w-full h-1/6 items-center"
      >
        {!!iframeList && !!iframeList.length
          ? iframeList.map((e: any, i: any) => {
              return (
                <button
                  id={e}
                  className={
                    "space-x-16 buttonShowInfo capitalize text-2xl h-16 w-auto bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200" +
                    (i === 0 ? " selected" : "")
                  }
			style={{width: "auto", paddingRight: "2rem", paddingLeft: "2rem"}}		
                  onClick={handleButtonClick}
                >
                  <img
                    className="z-0 object-contain h-8 w-8"
                    src={handleGetIcon(e)}
                    style={{ backgroundColor: "#4385EC" }}
                  />
                  {e}
                </button>
              );
            })
          : null}
      </div>
      <div
        id="infoObject"
        className="info transition duration-700 ease-in-out overflow-y-auto h-5/6 w-full rounded-2xl"
        style={
          whatClicked === gConst.CASE && data?.Case?.length > 1
            ? {
                border: "none",
              }
            : {
                border: "1px solid #7E22CE",
              }
        }
      >
        <div className="mx-auto my-4" style={{ width: "95%", height: "95%" }}>
          <Table whatClicked={whatClicked} data={data} />
        </div>
      </div>
    </div>
  );
}

export default ShowInfo;

