import React, { useEffect } from 'react';
import Table from "./table";
// TODO: import icon

import { ReactComponent as Application } from "../../../icons/custom7.svg";
import { ReactComponent as Lead } from "../../../icons/lead.svg";
import { ReactComponent as Contact } from "../../../icons/contact.svg";
import { ReactComponent as Case } from "../../../icons/case.svg";
import { infoTableCss } from '../../../lib/gUtils';
import { gConst } from '../../../lib/gConst';

declare const window: Window &
    typeof globalThis & {
        sforce: any
    }
type clicked = "application" | "lead" | "contact" | "case";
type Props = {
    data: any;
    number: String;
}
function ShowInfoVinuni({ data, number }: Props) {
    const [whatClicked, setWhatClicked] = React.useState<clicked>("application");
    useEffect(() => {
        console.log('change Iframe')
        if(whatClicked !== 'application'){
            let firstButton: any = document.getElementById('application');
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
            case "application":
                setWhatClicked('application');
                break;
            case "lead":
                setWhatClicked('lead');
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

    return (
        <div
            id="infoContact"
            className={infoTableCss(gConst.CSS_INFO_TABLE_CONTAINER)}
        >
            <div className="flex justify-evenly w-full h-1/6 items-center">
                <button id="application" className="buttonShowInfo text-2xl h-16 w-44 bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200 selected" onClick={handleButtonClick}>
                    <Application className="z-0" style={{backgroundColor:"#4385EC",borderRadius:"5px"}} width="2rem" height="2rem" />
                    Application</button>
                <button id="lead" className="buttonShowInfo text-2xl h-16 w-44 bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200" onClick={handleButtonClick}>
                    <Lead className="z-0" style={{backgroundColor:"#e28743",borderRadius:"5px"}} width="2rem" height="2rem" />
                    Lead
                </button>
                <button id="contact" className="buttonShowInfo text-2xl h-16 w-44 bg-white rounded-2xl  focus:rounded-none hover:bg-gray-100 font-semibold flex items-center justify-around shadow-button active:bg-gray-200" onClick={handleButtonClick}>
                    <Contact className="z-0" style={{backgroundColor:"#7763D7",borderRadius:"5px"}} width="2rem" height="2rem" />
                    Contact
                </button>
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
                <div className="mx-auto my-4" style={{ width: "95%", height: "95%" }}>
                    <Table whatClicked={whatClicked} data={data} />
                </div>
            </div>
        </div>
    );
}

export default ShowInfoVinuni;