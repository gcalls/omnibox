import React from 'react'
interface Props  {
    data: String;
    id: string;
    onClick: any;
    isChecked: boolean;
}
export default function Checkbox({data, id, onClick, isChecked}: Props) {
    return (
        <div className="flex items-center w-11/12 h-16 bg-gray-50 p-4 rounded-2xl shadow-lg">
            <input defaultChecked={isChecked} onChange={onClick} id={id} type="checkbox" className="w-7 h-7 rounded-full checked:bg-blue-600 checked:border-transparent " />
            <label className="text-2xl mx-4 font-medium select-none cursor-pointer " htmlFor={id}>{data}</label>
        </div>
    )
}
