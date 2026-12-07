import React, { useState } from 'react';

interface Region {
  name: string;
  value: string;
}

interface DropdownProps {
  regions: Region[];
  selectedRegion: string;
  onSelect: (option: string) => void;
}

const RegionDropdown: React.FC<DropdownProps> = ({ regions, selectedRegion, onSelect }) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleSelect = (option: any) => {
    onSelect(option);
    setIsOpen(false);
  };

  return (
    <div className="inline-block w-1/2">
      <div className=''>
        <button
          type="button"
          className={`inline-flex w-full justify-center gap-x-1.5 rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-inset ring-gray-300 hover:bg-gray-50 ${
            isOpen ? 'bg-gray-50' : ''
          }`}
          onClick={() => setIsOpen(!isOpen)}
        >
          {selectedRegion}
          <svg
            className={`-mr-1 h-5 w-5 text-gray-400 transform transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
              clipRule="evenodd"
            />
          </svg>
        </button>
      </div>

      {isOpen && (
        <div className=" z-10 mt-2 w-56 origin-top-right rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none">
          <div className="py-1" role="none">
            {regions.map((option: Region, index: number) => (
              <div
                key={option.value}
                className={`${
                  selectedRegion === option.value ? 'bg-gray-100 text-gray-900' : 'text-gray-700'
                } block px-4 py-2 text-sm`}
                onClick={() => handleSelect(option)}
                role="menuitem"
                tabIndex={-1}
                id={`menu-item-${index}`}
              >
                {option.name}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default RegionDropdown;
