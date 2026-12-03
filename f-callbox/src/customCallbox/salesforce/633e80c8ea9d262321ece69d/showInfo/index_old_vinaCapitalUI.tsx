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
import eyeIcon from '../../../../assets/images/eye.svg'
import parse from 'html-react-parser'
import './index.scss';
import { gdebug } from '../../../../lib/gdebug';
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
let parrentHostname: any = localStorage.getItem(gConst.STORAGE_PARRENT_HOST_NAME) || '';
let parrentUrl = localStorage.getItem(gConst.STORAGE_PARRENT_URL) || '';
let parrentPathname = localStorage.getItem(gConst.STORAGE_PARRENT_PATH_NAME) || '';
let parrentHostname2 = 'https://' + parrentHostname;

console.log("parentHostname", parrentHostname)
let iframeData = gUserData?.integrator[parrentHostname]?.iframe;

function ShowInfo({ data, number }: Props) {
    console.log("data", data)    
    let iframeList: any = !!iframeData ? iframeData.map((item: any) => { return item.objectName }) : null;
    let iframeFields: any = !!iframeData ? iframeData.map((item: any) => { return item.fields }) : null;
    const [whatClicked, setWhatClicked] = React.useState<any>(!!iframeList?iframeList[0]:null);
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
            buttonElements.forEach(element => {
                element.classList.remove("selected");
                // element.classList.add("shadow-button");
            });
            event.target.classList.add("selected");
            // event.target.classList.remove("shadow-button");
            setWhatClicked(id);
        }
    }

    const handleGetIcon = (icon: any) => {
        switch (icon) {
            case gConst.APPLICATION:
                return application
                break;
            case gConst.LEAD:
                return lead
                break;
            case gConst.CONTACT:
                return contact
                break;
            case gConst.CASE:
                return cases
                break;
            case gConst.STUDENT:
                return student
                break;
            case gConst.OPPORTUNITY:
                return opportunity
                break;
            default:
                return application
                break;
        }
    }
    const [tab, setActiveTab] = useState('information')
    const [bgColorInfo, setBgColorInfo] = useState('#6639B7')
    const [bgColorTrans, setBgColorTrans] = useState('grey')
    const ActiveTab = (displayfor: any) => {
        if (displayfor === 'information') {
            setActiveTab('information')
	    setBgColorInfo("#6639B7")
	    setBgColorTrans("grey")
	    console.log("previous color of Info", bgColorInfo)
	    console.log("previous color of Trans", bgColorTrans)
        }
        if (displayfor === 'transaction') {
            setActiveTab('transaction')
	    setBgColorTrans('#6639B7')
	    setBgColorInfo('grey')
	    console.log("previous color of Trans", bgColorTrans)
            console.log("previous color of Info", bgColorInfo)
        }
    }
    
    const showInvestor = (InvestorID: any) => {
        if (InvestorID) {
            // CTIServices.openObject(InvestorID)
            return InvestorID
        }
    }
    const openSFObject = (recordId: any) => {
      window.sforce.opencti.screenPop({
        type: window.sforce.opencti.SCREENPOP_TYPE.SOBJECT,
        params: { recordId },
        callback: (res: any) => {
          gdebug(3,"openSFObject: ", res);
        }
      });
    }

    const formatNumber = (num: any) => {
        return num.toString().replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1,')
    }
    /*const LatestActivities = [{"ActivityDate": "6/9/2021", "Type": "Call", "Note__c": "Note1", "CreatedDate": "6/9/2021", "Description": "Blaht"},
      {"ActivityDate": "6/9/2021", "Type": "Meeting", "Note__c": "Note2", "CreatedDate": "6/9/2021", "Description": "Blahefefe"}
    ]*/
   
    const getActivities = () => {
      var LatestActivities = []
      if(ObjectData && ObjectData[0]?.Id){
          LatestActivities = data?.LatestActivities
      }else if(ObjectLead && ObjectLead[0]?.Id){
          LatestActivities = data?.LatestActivities2
      }else if(ObjectRM && ObjectRM[0]?.Id){ 
          LatestActivities = data?.LatestActivities3
      }else if(ObjectTeam && ObjectTeam[0]?.Id){ 
          LatestActivities = data?.LatestActivities4
      }


      if(LatestActivities){
        const ActivityLatest = {
          call: {
            Subject: '',
            Description: '',
            CreatedDate: '',
          },
          email: {
            Subject: '',
            Description: '',
            CreatedDate: ''
          },
          event: {
            Subject: '',
            Description: '',
            CreatedDate: ''
          },
          meeting: {
            Subject: '',
            Description: '',
            CreatedDate: ''
          }
        }
        
        // if(data.LatestActivities.length > 0) {
        if(LatestActivities.length > 0) {
          for (let i = 0; i < LatestActivities.length; i++) {
            let flag = {
              Description: LatestActivities[i].Description,
              Subject: LatestActivities[i].Subject,
              CreatedDate: new Date(LatestActivities[i].Date).toDateString()
            }
            switch (LatestActivities[i].Type) {
              case 'Meeting':
                if (ActivityLatest.meeting.CreatedDate === '') {
                  ActivityLatest.meeting = flag
                  break;
                }
      
                if (Date.parse(flag.CreatedDate) > Date.parse(ActivityLatest.meeting.CreatedDate)) {
                  ActivityLatest.meeting = flag
                }
                break;
      
              case 'Email':
                if (ActivityLatest.email.CreatedDate === '') {
                  ActivityLatest.email = flag
                  break;
                }
                if (Date.parse(flag.CreatedDate) > Date.parse(ActivityLatest.email.CreatedDate)) {
                  ActivityLatest.email = flag
                }
                break;
      
              case 'Call':
                if (ActivityLatest.call.CreatedDate === '') {
                  ActivityLatest.call = flag
                  break;
                }
                if (Date.parse(flag.CreatedDate) > Date.parse(ActivityLatest.call.CreatedDate)) {
                  ActivityLatest.call = flag
                }
                break;
      
              case 'Event':
                if (ActivityLatest.event.CreatedDate === '') {
                  ActivityLatest.event = flag
                  break
                }
                if (Date.parse(flag.CreatedDate) > Date.parse(ActivityLatest.event.CreatedDate)) {
                  ActivityLatest.event = flag
                }
                break;
              default:
                break;
            }
          
          }
        }
	console.log("ActivityLatest", ActivityLatest)
        return ActivityLatest
      }
    }

    //const {
    //    ObjectData,
    //    BDAInformation,
    //    Products,
    //    LatestNotes,
    //    LatestActivities,
    //    LatestTransaction
    //  } = data
    const ObjectData = data?.ObjectData //Account
    const ObjectLead = data?.ObjectLead //Lead
    const ObjectRM = data?.ObjectRM //RM__c
    const ObjectTeam = data?.ObjectTeam //Team__c
    const ObjectAccountBalance = data?.ObjectAccountBalance //Account_Balance__c //Investor
    const BDAInformation = data?.BDAInformation
    const BDAInformation2 = data?.BDAInformation2
    const BDAInformation3 = data?.BDAInformation3
    const BDAInformation4 = data?.BDAInformation4
    const Products = data?.Products
    const LatestNotes = data?.LatestNotes
    const LatestNotes2 = data?.LatestNotes2
    const LatestNotes3 = data?.LatestNotes3
    const LatestNotes4 = data?.LatestNotes4
    const LatestActivities = data?.LatestActivities
    const LatestTransaction = data?.Transaction

    /*const LatestNotes = [{"Name": "Note1"}, {"Name": "Note2"}, {"Name": "Note3"}]
    
	  const LatestTransaction = {
      "TradeDate": "6/9/2020",
      "OrderType": "IDK",
      "NumberOfUnits": 420,
      "NAV_Unit": "N/A",
      "Source": "Unknown",
      "Status": "Pending"
    }*/

    const activeTab = tab
    //console.log("iframeData in UI", iframeData)
    //console.log("iframeList in UI", iframeList)
    //console.log(ObjectData)
    //console.log(BDAInformation)
    //console.log(Products)
    //console.log(LatestNotes)
    //console.log(LatestTransaction)
    console.log("data passed into ShowInfo", data)
    console.log("ObjectData from data", data?.ObjectData)
    console.log("const ObjectData", ObjectData)
    console.log("ObjectLead", data?.ObjectLead)
    console.log(ObjectData?.Investor_Phone__c)
    console.log("LatestNotes from data", data?.LatestNotes) 
    var keyPos = [0, 1, 2, 3]


    /*const Products = [
      {
        "ProductName": "ScrubDaddy",
        "AccountNumber": "06942000",
        "AUM": 69,
        "GainLoss": 42,
      },
      {
        "ProductName": "GC",
        "AccountNumber": "06992000",
        "AUM": 69,
        "GainLoss": 42,
      },
      {
        "ProductName": "Mixer1",
        "AccountNumber": "06942400",
        "AUM": 69,
        "GainLoss": 42,
      }
    ]*/

     // const [objType, setType] = useState("")
    // useEffect(()=>{
      if(data?.objectType){
        //  setType(data?.objectType)
        localStorage.setItem(gConst.STORAGE_OBJTYPE, data?.objectType)
        console.log("objectType in useEffect", data?.objectType)
       }
	    var objType = localStorage.getItem(gConst.STORAGE_OBJTYPE)
        console.log(gConst.STORAGE_OBJTYPE, objType)

    //  },[])
    return (
       <div id="infoContact"
        className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}
        style={{ height: '50rem', width: "50rem", left: "5rem", overflow: 'auto' }}>
        <div className='Iframe_header'>
          <div className='Iframe_header_investor_information'>
		  {console.log("objType in JSX", objType)}
	   {objType === gConst.ACCOUNT ? ObjectData && ObjectData[0].Id && <img src={eyeIcon} alt='eye-icon' onClick={() => ObjectData && ObjectData[0]?.Id && openSFObject(ObjectData[0].Id)}/> :
            objType === gConst.LEAD ? ObjectLead  && ObjectLead[0].Id && <img src={eyeIcon} alt='eye-icon' onClick={() => ObjectLead && ObjectLead[0]?.Id && openSFObject(ObjectLead[0].Id)}/> :
            objType === gConst.RM__c ? ObjectRM && ObjectRM[0].Id && <img src={eyeIcon} alt='eye-icon' onClick={() => ObjectRM && ObjectRM[0]?.Id && openSFObject(ObjectRM[0].Id)}/> :
            objType === gConst.TEAM__C && ObjectTeam && ObjectTeam[0].Id && <img src={eyeIcon} alt='eye-icon' onClick={() => ObjectTeam && ObjectTeam[0]?.Id && openSFObject(ObjectTeam[0].Id)}/>}
	    {objType===gConst.ACCOUNT ? ObjectData && ObjectData[0].Name && 
            <h5>{ObjectData[0].Name}</h5> :
	    objType===gConst.LEAD ? ObjectLead && ObjectLead[0].Name &&
            <h5>{ObjectLead[0].Name}</h5> : 
	    objType===gConst.RM__c ? ObjectRM && ObjectRM[0].Name &&  
            <h5>{ObjectRM[0].Name}</h5> : 
	    objType===gConst.TEAM__C ? ObjectTeam && ObjectTeam[0].Name &&
            <h5>{ObjectTeam[0].Name}</h5> :  <h5>Unknown</h5>}
            <span>({ObjectData ? ObjectData[0]?.Sex__c : ObjectTeam ? ObjectTeam[0]?.Sex__c : ''})</span>
          </div>

          <div className='Iframe_header_control'>
            <div
              className={activeTab === 'information' ? 'Iframe_header_control_infor active_tab' : 'Iframe_header_control_infor'}
              onClick={() => ActiveTab('information')} style={{backgroundColor: bgColorInfo}}>
              <span>Information</span>
            </div>
            <div
              className={activeTab === 'transaction' ? 'Iframe_header_control_infor active_tab' : 'Iframe_header_control_infor'}
              onClick={() => ActiveTab('transaction')} style={{backgroundColor: bgColorTrans}}>
              <span>Latest Transaction</span>
            </div>
          </div>
        </div>

        <table className='Iframe_investor_content'>
          <tr>
	    {iframeData && console.log("iframeData template",iframeData)}
            {/*iframeData && iframeData[1] && data && objType === gConst.LEAD ? iframeData[1]?.fields?.map((field: any)=>(
              <th>{Object.keys(field).toString()}</th>
            )) : iframeData[3] && data && objType === "Team__c" ? iframeData[3] && iframeData?.fields?.map((field: any)=>(
              <th>{Object.keys(field).toString()}</th>
            )) : iframeData[0] && data && objType === gConst.ACCOUNT  ? iframeData[0]?.fields?.map((field: any)=>(
              <th>{Object.keys(field).toString()}</th>
            )) : iframeData[2] && data && objType === "RM__c" ?  iframeData[2]?.fields?.map((field: any)=>(
              <th>{Object.keys(field).toString()}</th>
            )): (
              <><th>OwnerId</th>
              <th>Name</th>
              <th>Sex</th>
              <th>ObjectId</th></>
            )*/}
		            {<><th>OwnerId</th>
                <th>Name</th>
                <th>Sex</th>
                <th>ObjectId</th></>}
          </tr>
          <tr>
	      {/*data && objType === gConst.LEAD && ObjectLead && Object.keys(ObjectLead[0]).map((key: any)=>(
                <td>{ObjectLead[0][key]}</td>
            ))}
	          {ObjectTeam && Object.keys(ObjectTeam[0]).map((key: any)=>(
                <td>{ObjectTeam[0][key]}</td>
            ))}
            {data && objType === gConst.ACCOUNT && ObjectData && Object.keys(ObjectData[0]).map((key: any)=>(
                <td>{ObjectData[0][key]}</td>
            ))}
	          {data && objType === "RM__c" && ObjectRM && Object.keys(ObjectRM[0]).map((key: any)=>(
                <td>{ObjectRM[0][key]}</td>
            ))*/}
	        {/*{
              data && objType === gConst.LEAD && !!ObjectLead && 
                ObjectLead[0] && keyPos.map((pos)=>(
                  <td>{ObjectLead[0][Object.keys(ObjectLead[0])[pos]]}</td>
                ))
            }
            {
              data && objType === gConst.ACCOUNT &&ObjectData && 
              ObjectData[0] && keyPos.map((pos)=>(
                <td>{ObjectData[0][Object.keys(ObjectData[0])[pos]]}</td>
              ))
            }
            {
              data && objType === "RM__c" && ObjectRM && 
              ObjectRM[0] && keyPos.map((pos)=>(
                <td>{ObjectRM[0][Object.keys(ObjectRM[0])[pos]]}</td>
              ))
            }
            {
              data && objType === "Team__c" && ObjectTeam && 
              ObjectTeam[0] && keyPos.map((pos)=>(
                <td>{ObjectTeam[0][Object.keys(ObjectTeam[0])[pos]]}</td>
              ))
            }*/}
            {
              data && ObjectData && 
              ObjectData[0]?.Id ? keyPos.map((pos)=>(
                <td>{ObjectData[0][Object.keys(ObjectData[0])[pos]]}</td>
              )) : ObjectLead && 
              ObjectLead[0]?.Id ? keyPos.map((pos)=>(
                <td>{ObjectLead[0][Object.keys(ObjectLead[0])[pos]]}</td>
              )) : ObjectRM && 
              ObjectRM[0]?.Id ? keyPos.map((pos)=>(
                <td>{ObjectRM[0][Object.keys(ObjectRM[0])[pos]]}</td>
              )) : ObjectTeam && 
              ObjectTeam[0]?.Id && keyPos.map((pos)=>(
                <td>{ObjectTeam[0][Object.keys(ObjectTeam[0])[pos]]}</td>
              ))
            }
          </tr>
        </table>
	<table className='Iframe_investor_content'>
	  <tr>
		<th>Phone</th>
		<th>Source</th>
	  </tr>
	  <tr>
		<td>{data && data.phone}</td>
		{ObjectAccountBalance && Object.keys(ObjectAccountBalance[0]).map((key: any)=>(
			<td>{ObjectAccountBalance[0][key]}</td>
		))}
	  </tr>
	</table>
        <table className='Iframe_investor_content'>
          <tr>
            <th>BDA Name</th>
            <th>BDA Phone</th>
          </tr>
          <tr>
	    {BDAInformation2 && console.log("BDA in JSX", BDAInformation2[0].Name)}
            {data && BDAInformation && BDAInformation[0].Name ? Object.keys(BDAInformation[0]).map((key: any)=>{
               return <td>{BDAInformation[0][key]}</td>
            }) : BDAInformation2 && BDAInformation2[0].Name  ? Object.keys(BDAInformation2[0]).map((key: any)=>{
               return <td>{BDAInformation2[0][key]}</td>
            }) : BDAInformation3 && BDAInformation3[0].Name ? Object.keys(BDAInformation3[0]).map((key: any)=>{
               return <td>{BDAInformation3[0][key]}</td>
            }) : BDAInformation4 && BDAInformation4[0].Name  && Object.keys(BDAInformation4[0]).map((key: any)=>{
               return <td>{BDAInformation4[0][key]}</td>
            })
	    }
	{/*data && BDAInformation && BDAInformation[0].Name ? 
              <>
                <td>{BDAInformation[0].Name}</td>
                <td>{BDAInformation[0].Phone}</td>
              </> :
              BDAInformation2 && BDAInformation2[0].Name ? 
              <>
                <td>{BDAInformation2[0].Name}</td>
                <td>{BDAInformation2[0].Phone}</td>
              </> :
              BDAInformation3 && BDAInformation3[0].Name ? 
              <>
                <td>{BDAInformation3[0].Name}</td>
                <td>{BDAInformation3[0].Phone}</td>
              </> :
              BDAInformation4 && BDAInformation4[0].Name &&
              <>
                <td>{BDAInformation4[0].Name}</td>
                <td>{BDAInformation4[0].Phone}</td>
              </>
          */ }
          </tr>
        </table>

        {
          activeTab === 'information' &&
          <div className='Iframe_product'>
            <div className='Iframe_product_head'>
              <table>
                <thead>
                  <tr>
                    <th>Product's Name</th>
                    <th>AUM</th>
                    <th>Account No.</th>
                    <th>Gain/Loss</th>
                  </tr>
                </thead>
              </table>
            </div>

            <div className='Iframe_product_body'>
              <table >
                <tbody>
                  <tr>{
                    Products && Products.map((product: any) => {
                          {/*return <><td>{product?.Product_Name__c}</td>
                          <td>{product?.Account_Number__c}</td>
                          <td>{product?.AUM ? formatNumber(product?.AUM) : ''}</td>
                          <td>{product?.Perc_Realized_gain_loss__c ? formatNumber(product?.Perc_Realized_gain_loss__c) + '%' : ''}</td></>*/}
			  return Object.keys(product).map((key: any)=>(
				<td>{product[key]}</td>
			))
                    })
                  }</tr>
                </tbody>
              </table>
            </div>
          </div>
        }
        {
          activeTab === 'information' &&
          <div className='Iframe_latest_note'>
            <h5>Latest Notes</h5>
            <table className='Iframe_latest_note_content'>    
		      {console.log("Data in JSX:", data)}
	        {console.log("LatestNotes in JSX:", LatestNotes)}
                
                {data && LatestNotes && LatestNotes.map((note: any) => {
                     return Object.keys(note).map((key: any)=>(
                         <tr>
                             <td>{key}: {note[key]}</td>
                         </tr>
                     ))
                })}
		      {data && LatestNotes2 && LatestNotes2.map((note: any) => {
                     return Object.keys(note).map((key: any)=>(
                         <tr>
                             <td>{key}: {note[key]}</td>
                         </tr>
                     ))
                })}
          {data && LatestNotes4 && LatestNotes4.map((note: any) => {
                     return Object.keys(note).map((key: any)=>(
                         <tr>
                             <td>{key}: {note[key]}</td>
                         </tr>
                     ))
                })}
		{data && LatestNotes4 && LatestNotes4.map((note: any) => {
                     return Object.keys(note).map((key: any)=>(
                         <tr>
                             <td>{key}: {note[key]}</td>
                         </tr>
                     ))
                })}

                
            </table>
          </div>
        }
        {/*
          activeTab === 'information' &&
          <div className='Iframe_latest_activity'>
            <h5>Latest Activities</h5>
            <table>
              <thead>
                <tr>
                  <th></th>
                  <th>Date</th>
                  <th>Note</th>
                  <th>Description</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>Meeting</td>
                  <td>{LatestActivities?.fields?.Meeting[0]?.Subject}</td>
                  <td>{LatestActivities?.fields?.Meeting[1]?.Description}</td>
                  <td>{LatestActivities?.fields?.Meeting[2]?.CreatedDate.toDateString()}</td>
                </tr>
                <tr>
                  <td>Email</td>
                  <td>{LatestActivities?.fields?.Email[0].Subject}</td>
                  <td>{LatestActivities?.fields?.Email[1].Description}</td>
                  <td>{LatestActivities?.fields?.Email[2].CreatedDate.toDateString()}</td>
                </tr>
                <tr>
                  <td>Call</td>
                  <td>{LatestActivities?.fields?.Call[0].Subject}</td>
                  <td>{LatestActivities?.fields?.Call[1].Description}</td>
                  <td>{LatestActivities?.fields?.Call[2].CreatedDate.toDateString()}</td>
                </tr>
                <tr>
                  <td>Event</td>
                  <td>{LatestActivities?.fields?.Event[0].Subject}</td>
                  <td>{LatestActivities?.fields?.Event[1].Description}</td>
                  <td>{LatestActivities?.fields?.Event[2].CreatedDate.toDateString()}</td>
                </tr>
              </tbody>
            </table>
          </div>
       */}
	{
          activeTab === 'information' &&
          <div className='Iframe_latest_activity'>
            <h5>Latest Activities</h5>
            <table>
              <thead>
                <tr>
                  <th></th>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Description</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>Meeting</td>
                  <td>{getActivities()?.meeting?.CreatedDate}</td>
                  <td>{getActivities()?.meeting?.Subject}</td>
                  <td>{getActivities()?.meeting?.Description}</td>
                </tr>
                <tr>
                  <td>Email</td>
                  <td>{getActivities()?.email?.CreatedDate}</td>
                  <td>{getActivities()?.email?.Subject}</td>
                  <td>{getActivities()?.email?.Description}</td>
                </tr>
                <tr>
                  <td>Call</td>
                  <td>{getActivities()?.call?.CreatedDate}</td>
                  <td>{getActivities()?.call?.Subject}</td>
                  <td>{getActivities()?.call?.Description}</td>
                </tr>
                <tr>
                  <td>Event</td>
                  <td>{getActivities()?.event?.CreatedDate}</td>
                  <td>{getActivities()?.event?.Subject}</td>
                  <td>{getActivities()?.event?.Description}</td>
                </tr>
              </tbody>
            </table>
          </div>
        }
        {
          activeTab === 'transaction' &&
          <div className='Iframe_transaction'>
            <h5>Latest Transaction</h5>
            <table className='Iframe_transaction_content'>
              <thead>
                <tr>
                  <th></th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Trade Date</td>
                  <td>{LatestTransaction?.TradeDate}</td>
                </tr>
                <tr>
                  <td>Type</td>
                  <td>{LatestTransaction?.OrderType}</td>
                </tr>
                <tr>
                  <td>Number of units</td>
                  <td>
                    {LatestTransaction?.NumberOfUnits}
                  </td>
                </tr>
                <tr>
                  <td>NAV/Unit</td>
                  <td>
                    {LatestTransaction?.NAV_Unit}
                  </td>
                </tr>
                <tr>
                  <td>Transaction Source</td>
                  <td>{LatestTransaction?.Source}</td>
                </tr>
                <tr>
                  <td>Status</td>
                  <td>{LatestTransaction?.Status}</td>
                </tr>
		{/*LatestTransaction && Object.keys(LatestTransaction[0]).map((key: any)=>{
			return <tr>
				<td>{key}</td>	
				<td>{LatestTransaction[0][key]}</td>
			</tr>
		})*/}
              </tbody>
            </table>
          </div>
        }
      </div>
    );
}

export default ShowInfo;