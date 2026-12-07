import React, { useEffect, useState } from 'react'
import Checkbox from "./Checkbox";
import { gConst } from '../../../lib/gConst';
export default function Function() {
    const handleOpenTask = (e: any) => {
        const status = e.target.checked;
        if (status) {
            window.localStorage.setItem(gConst.STORAGE_OPEN_TASK, 'true');
        } else {
            window.localStorage.removeItem(gConst.STORAGE_OPEN_TASK);
        }
    }

    const toggleChecking = (e: any, name: any) => {
        const status = e.target.checked;
        if (status) {
            window.localStorage.setItem(name, 'true');
        } else {
            window.localStorage.removeItem(name);
        }
    }

    return (
        <div className="w-full h-5/6 bg-white p-4 py-8 rounded-bottom overflow-y-auto">
            <Checkbox isChecked={window.localStorage.getItem(gConst.STORAGE_OPEN_TASK) === "true"} onClick={(e: any) => toggleChecking(e, 'openTask')} data="Open Task After Call" id="opentask" />
        </div>
    )
}
