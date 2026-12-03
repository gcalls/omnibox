global class RCPhoneHelper {
    webService static String getCurrentUser() {
        // Get current user info
        Id userId = UserInfo.getUserId();
        String userName = UserInfo.getName();
        String userEmail = UserInfo.getUserEmail();
        String userRoleName = UserInfo.getUserType();
        Map<String, String> res = new Map<String, String>();
        list<User> resl = [select Name, UserRoleId, ProfileId, Gcalls_Extension__c, Gcalls_Proxy__c, Gcalls_Websocket__c, Gcalls_Password__c from User where Id =: userId];
        res.put('Email', userEmail);
        res.put('RoleName', userRoleName);
        res.put('ownerName', userName);
        res.put('ownerId', userId);
        res.put('UserRoleId',resl[0].UserRoleId);
        res.put('Gcalls_Extension__c',resl[0].Gcalls_Extension__c);
        res.put('Gcalls_Proxy__c',resl[0].Gcalls_Proxy__c);
        res.put('Gcalls_Websocket__c',resl[0].Gcalls_Websocket__c);
        res.put('Gcalls_Password__c',resl[0].Gcalls_Password__c);
        
        return JSON.serialize(res);
    }
    webService static String searchUser(Id userId) {
        // Get userInfo by Id
       list<User> resl = [select Name from User where Id =: userId];
       return JSON.serialize(resl);
    }
    webService static String updateUserInfo(Id userId, String WebSocket, String PassWord, String Extension, String Proxy) {
        // Get userInfo by Id
        try{
            list<User> resl = [select Name, Id, Gcalls_Extension__c, Gcalls_Proxy__c, Gcalls_Websocket__c, Gcalls_Password__c from User where Id =: userId];
            if(resl.size()>0){
                resl[0].Gcalls_Extension__c = Extension;
                resl[0].Gcalls_Proxy__c = Proxy;
                resl[0].Gcalls_Websocket__c = WebSocket;
                resl[0].Gcalls_Password__c = PassWord;
            
                update resl[0];
            }
            return JSON.serialize(resl);
        } catch(DmlException e) {
            System.debug('An unexpected error has occurred: ' + e.getMessage());
            return JSON.serialize('An unexpected error has occurred: ' + e.getMessage());
        }
    }
    webService static String getObjectData(String Params){
        String queryString = Params;
        List<SObject> res = Database.query(queryString);
        return JSON.serialize(res);
    }

    webService static String updateTask(String taskId, String whoId, String whatId) {
        try {
            Task queriedTask = [SELECT Id, WhoId, WhatId FROM Task WHERE Id =: taskId LIMIT 1];
            
            if (String.isNotBlank(whoId)) {
                queriedTask.WhoId = whoId;
            }
            if (String.isNotBlank(whatId)) {
                queriedTask.WhatId = whatId;
            }
            update queriedTask;
            return JSON.serialize(queriedTask);
        } catch(Exception e) {
            System.debug('An unexpected error has occurred: ' + e.getMessage());
            return JSON.serialize('');
        }
    }
}