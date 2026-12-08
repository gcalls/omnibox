const {formatDate} = require('./utils')

async function createTask(data, token){
    let {
      phone,
      // waitingTime,
      direction,      
      duration,      
      status,
      start,
      end,    
      recordings_url
    } = data;
  
    // let { Id: objectId, type : typeObject} = await getObjectInformation(phone, token)
    
    let time           = new Date(start)
    let ActivityDate   = formatDate(new Date(start));
    let CallStatus     = status == "connected" || status == "success" ? "Answered" : "Unanswered";
    let CallStatusText = CallStatus === "Answered" ? "successful" : "missed";
  
    let CallType = 'Outbound';
    if (direction === "incoming") {
      CallType = 'Inbound'
    }
  
  
    // let WhatId = objectId ? objectId : ''
    // let WhoId  = objectId ? objectId : ''
  
    let info_gcalls = {
      CallDurationInSeconds:    duration,
      CallDisposition:          CallStatus,        
      Gcalls_Call_Type__c:      CallType,
      Gcalls_Customer_Phone__c: phone,
      Gcalls_End_Time__c:       new Date(end),
      Gcalls_Start_Time__c:     new Date(start),
      // Gcalls_Waiting_Time__c:   waitingTime/1000,    
      Gcalls_URL_Recorder__c: recordings_url ? recordings_url : ""
  
    }
  
    let minuate = time.getMinutes()
    if (minuate < 10 ) {
        minuate = '0' + minuate
    }
  
    let task = {
      // Subject:      `[Gcalls] ${ownerName} has a ${CallStatusText} ${CallType} call at ${time.getHours() + ":" + minuate}`,
      Subject:      `[Gcalls] has a ${CallStatusText} ${CallType} call at ${time.getHours() + ":" + minuate}`,
      Type:         'Call',
      Status:       'Completed',
      // OwnerId:      ownerId,
      ActivityDate,
      // WhoId,  
      // WhatId,
    }
  
    task = Object.assign({}, task, info_gcalls);
    return task
}

module.exports = {
  createTask
}