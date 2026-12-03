import React, { useEffect } from 'react';
import Table from './table';
// TODO: import icon
import application from '../../../../icons/application.png';
import lead from '../../../../icons/lead.png';
import contact from '../../../../icons/contact.png';
import cases from '../../../../icons/cases.png';
import student from '../../../../icons/student.png';
import opportunity from '../../../../icons/opportunity.png';
import account from '../../../../icons/account.png';
import { ReactComponent as Application } from '../../../../icons/custom7.svg';
import { ReactComponent as Lead } from '../../../../icons/lead.svg';
import { ReactComponent as Contact } from '../../../../icons/contact.svg';
import { ReactComponent as Case } from '../../../../icons/case.svg';

import { infoTableCss } from '../../../../lib/gUtils';
import { gConst } from '../../../../lib/gConst';

declare const window: Window &
  typeof globalThis & {
    sforce: any;
  };
type Props = {
  data: any;
  number: String;
};

let gUserData: any = localStorage.getItem(gConst.STORAGE_GCALLS_USER);
gUserData = JSON.parse(gUserData);
let parrentHostname: any = localStorage.getItem(gConst.STORAGE_PARRENT_HOST_NAME) || '';
let parrentUrl = localStorage.getItem(gConst.STORAGE_PARRENT_URL) || '';
let parrentPathname = localStorage.getItem(gConst.STORAGE_PARRENT_PATH_NAME) || '';
let parrentHostname2 = 'https://' + parrentHostname;

let iframeData = gUserData?.integrator[parrentHostname]?.iframe;

function ShowInfo({ data, number }: Props) {
  let iframeList: any = !!iframeData
    ? iframeData.map((item: any) => {
        return item.objectName;
      })
    : null;
  const [whatClicked, setWhatClicked] = React.useState<any>(!!iframeList ? iframeList[0] : null);
  const handleButtonClick = (event: any) => {
    const buttonElements = document.querySelectorAll('.selected');

    let id = event.target.id;
    if (id) {
      buttonElements.forEach((element) => {
        element.classList.remove('selected');
        // element.classList.add("shadow-button");
      });
      event.target.classList.add('selected');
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
      case gConst.ACCOUNT:
        return account;
        break;
      default:
        return application;
        break;
    }
  };

  const onAddNew = () => {
    let phone: String = number;
    if (whatClicked === gConst.CONTACT) {
      window.sforce.opencti.screenPop({
        type: window.sforce.opencti.SCREENPOP_TYPE.NEW_RECORD_MODAL,
        params: {
          entityName: gConst.CONTACT,
          defaultFieldValues: { Phone: phone },
        },
      });
    }
    if (whatClicked === gConst.ACCOUNT) {
      window.sforce.opencti.screenPop({
        type: window.sforce.opencti.SCREENPOP_TYPE.NEW_RECORD_MODAL,
        params: {
          entityName: gConst.ACCOUNT,
          defaultFieldValues: { Phone: phone },
        },
      });
    }

    if (whatClicked === gConst.LEAD) {
      window.sforce.opencti.screenPop({
        type: window.sforce.opencti.SCREENPOP_TYPE.NEW_RECORD_MODAL,
        params: {
          entityName: gConst.LEAD,
          defaultFieldValues: { Phone: phone },
        },
      });
    }
  };

  return (
    <div id="infoContact" className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}>
      <div className="flex justify-evenly w-full h-1/6 items-center">
        {!!iframeList && !!iframeList.length
          ? iframeList.map((e: any, i: any) => {
              return (
                <button id={e} className={'buttonShowInfo capitalize text-2xl h-16 w-44 bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200' + (i === 0 ? ' selected' : '')} onClick={handleButtonClick}>
                  <img className="z-0 object-contain h-8 w-8" src={handleGetIcon(e)} style={{ backgroundColor: '#4385EC' }} />
                  {e}
                </button>
              );
            })
          : null}
      </div>
      <div
        id="infoObject"
        className="info transition duration-700 ease-in-out overflow-y-auto h-5/6 w-full rounded-2xl"
        style={{
          border: '1px solid #7E22CE',
        }}
      >
        {/* <div className="mx-auto my-4" style={whatClicked === gConst.ACCOUNT || whatClicked === gConst.CONTACT ? { width: '95%', height: '80%' } : { width: '95%', height: '95%' }}>
          <Table whatClicked={whatClicked} data={data} />
        </div> */}
        {/* Disable New Object */}
        {/* {(whatClicked === gConst.ACCOUNT && !data?.Account?.length) || (whatClicked === gConst.CONTACT && !data?.Contact?.length) ? (
          <div className=" w-11/12 h-20 mx-auto flex justify-center ">
            <button className="w-1/2 h-full text-3xl rounded-2xl  text-white font-bold  shadow-2xl active:bg-purple-400 duration-300 bg-gcalls" onClick={onAddNew}>
              {whatClicked === gConst.ACCOUNT ? 'Create a new Account' : whatClicked === gConst.CONTACT && 'Create a new Contact'}
            </button>
          </div>
        ) : null} */}
        <div className="mx-auto my-4" style={  whatClicked === gConst.CONTACT  || whatClicked === gConst.LEAD || whatClicked === gConst.CASE || whatClicked === gConst.ACCOUNT ? { width: '95%', height: '75%' } : { width: '95%', height: '95%' }}>
                <Table whatClicked={whatClicked} data={data} />
          </div>

        {(whatClicked === gConst.LEAD && !data?.Lead?.length) ? (
        <div className=" w-11/12 h-20 mx-auto flex justify-center ">
          <button className="w-1/2 h-full text-3xl rounded-2xl  text-white font-bold  shadow-2xl active:bg-purple-400 duration-300 bg-gcalls" onClick={onAddNew}>
          
          Create a New Lead
            </button>
        </div>
      ) : null}


      {(whatClicked === gConst.CONTACT && !data?.Contact?.length) ? (
              <div className=" w-11/12 h-20 mx-auto flex justify-center ">
                <button className="w-1/2 h-full text-3xl rounded-2xl  text-white font-bold  shadow-2xl active:bg-purple-400 duration-300 bg-gcalls" onClick={onAddNew}>
                
                Create a New Contact
                  </button>
              </div>
            ) : null}
      </div>
    </div>
  );
}

export default ShowInfo;
