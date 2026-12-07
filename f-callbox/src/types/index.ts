export type Account = {
    name: string;
    phone: string;
    owner: string;
    industry: string;
    id: any;

}
export type Lead = {
    name: string;
    phone: string;
    status: string;
    owner: string;
    id: any;
}
export type Student = {
    name: string;
    phone: string;
    code: string;
    status: string;
    id: any;
    owner: any;
}
export type Opportunity = {
    name: string;
    contact: any;
    stage: string;
    owner: any;
    id: any;
}
export type CurrentObject = {
    typeObject: string,
    idObject: any,
    number: string,
    name: string,
}
export type clickDial = {
    number: string;
    objectType: string;
    recordId: any;
    recordName: string;
};
export type Param = {
    apexClass: 'RCPhoneHelper';
    methodName: string;
    methodParams: string;
    callback: Function;
};

export type Data = {
    account: Account[];
    lead: Lead[];
    student: Student[];
    opportunity: Opportunity[];
}
export type LogSip = {
    direction: string;
    start: number;
    source: string;
    destination: string;
    flowid: string;
    call_id: string;
    display_name: any;
    DID: any;
  };
export type UserInfo = {
    OwnerId: any,
    OwnerName: string,
    RoleName: string,
    Email: string,
    RoleId: any,
    GcallsExtension: string,
    GcallsProxy: string,
    GcallsWebsocket: string,
    GcallsPassword: string,
    GcallsName: string,
}

export type AgentInfo = {
    id: string,
    status: string,
}

export type Sip = {
    sipId: string;
    sipPassword: string;
}

export type Configuration = {
    sockets: any;
    sip: string;
    proxy: string;
    password: string;
}
export type LogData = {
    OwnerId: any,
    OwnerName: String,
    email: String,
    status: String,
    start: any,
    end: any,
    duration: any,
    direction: any,
    source: any,
    destination: any,
    phone: any,
    sip_uri: any,
    call_id: any,
    flowid: any,
    uuid: any,
    recordings_url: String,
    playing_recordings_url: String,
    whoId: any,
    whatId: any,
  };
  export type LoginStatus = {
      isLogin: boolean,
      username: string,
      fullname: string
  }