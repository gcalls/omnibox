import React, { useEffect } from 'react';
import Table from "./table";
// TODO: import icon

import { ReactComponent as Account } from "../../../icons/account.svg";
import { ReactComponent as Contact } from "../../../icons/contact.svg";
import { ReactComponent as Case } from "../../../icons/case.svg";
import { infoTableCss } from '../../../lib/gUtils';
import { gConst } from '../../../lib/gConst';

declare const window: Window &
    typeof globalThis & {
        sforce: any
    }
type clicked = "account" | "contact" | "case";
type Props = {
    data: any;
    number: String;
}
function ShowInfoGimasys({ data, number }: Props) {
    const [whatClicked, setWhatClicked] = React.useState<clicked>("account");
    useEffect(() => {
        console.log('change Iframe')
        if(whatClicked !== 'account'){
            let firstButton: any = document.getElementById('account');
            firstButton.click();
        }
    }, [JSON.stringify(data)])
    const handleButtonClick = (event: any) => {
        const buttonElements = document.querySelectorAll(".selected");

        let id = event.target.id;
        if (id) {
            buttonElements.forEach(element => {
                element.classList.remove("selected");
                element.classList.add("shadow-button");
            });
            event.target.classList.add("selected");
            event.target.classList.remove("shadow-button");
        }

        switch (id) {
            case "account":
                setWhatClicked('account');
                break;
            case "contact":
                setWhatClicked('contact');
                break;
            case "case":
                setWhatClicked('case');
                break;
            default:
                break;
        }
    }
    const onAddNew = () => {
        let phone: String = number;
        if (whatClicked === "contact") {
            window.sforce.opencti.screenPop({
                type: window.sforce.opencti.SCREENPOP_TYPE.NEW_RECORD_MODAL,
                params: {
                    entityName: gConst.CONTACT,
                    defaultFieldValues: { Phone: phone }
                }
            });
        }
        if (whatClicked === "account") {
            window.sforce.opencti.screenPop({
                type: window.sforce.opencti.SCREENPOP_TYPE.NEW_RECORD_MODAL,
                params: {
                    entityName: gConst.ACCOUNT,
                    defaultFieldValues: { Phone: phone }
                }
            });
        }
    }
    function isEmptyObject(object: any) {
        for (const property in object) {
            if (object[property] !== "") {
                return false;
            }
        }
        return true;
    }

    return (
        <div
            id="infoContact"
            className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}
        >
            <div className="flex justify-evenly w-full h-1/6 items-center">
                <button id="account" className="buttonShowInfo text-2xl h-16 w-44 bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200 selected" onClick={handleButtonClick}>
                    <Account className="z-0" style={{backgroundColor:"#4385EC",borderRadius:"5px"}} width="2rem" height="2rem" />
                    Account
                </button>
                <button id="contact" className="buttonShowInfo text-2xl h-16 w-44 bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200" onClick={handleButtonClick}>
                    <Contact className="z-0" style={{backgroundColor:"#7763D7",borderRadius:"5px"}} width="2rem" height="2rem" />
                    Contact</button>
                <button id="case" className="buttonShowInfo text-2xl h-16 w-44 bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200" onClick={handleButtonClick}>
                    <Case className="z-0" style={{backgroundColor:"#EFBE0A",borderRadius:"5px"}} width="2rem" height="2rem" />
                    Case
                </button>
            </div>
            <div id="infoObject" className="info transition duration-700 ease-in-out overflow-y-auto h-5/6 w-full rounded-2xl" style={whatClicked === "case" && data.cases.length > 1 ? {
                border: "none"
            } : {
                border: "1px solid #7E22CE",
            }}>
                <div className="mx-auto my-4" style={whatClicked === "account" || whatClicked === "contact" ? { width: "95%", height: "80%" } : { width: "95%", height: "95%" }}>
                    <Table whatClicked={whatClicked} data={data} />
                </div>
                {(whatClicked === "account" && isEmptyObject(data.account[0])) || (whatClicked === "contact" && isEmptyObject(data.contact[0])) ? <div className=" w-11/12 h-20 mx-auto flex justify-center ">
                    <button className="w-1/2 h-full text-3xl rounded-2xl  text-white font-bold  shadow-2xl active:bg-purple-400 duration-300 bg-gcalls" onClick={onAddNew} >{whatClicked === "account" ? "Create a new Account" : whatClicked === "contact" && "Create a new Contact"}</button>
                </div> : null}
            </div>
        </div>
    );
}

export default ShowInfoGimasys;