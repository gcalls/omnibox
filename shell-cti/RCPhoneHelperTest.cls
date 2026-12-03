@isTest
private class RCPhoneHelperTest {
    @isTest static void testGetUserInfor() {
        Id userId = UserInfo.getUserId();
        String userName = UserInfo.getName();
        String userEmail = UserInfo.getUserEmail();
        String userRoleName = UserInfo.getUserType();
        Map<String, String> expectedMap = new Map<String, String>();
        list<User> resl = [select Name, UserRoleId, ProfileId, Gcalls_Extension__c, Gcalls_Proxy__c, Gcalls_Websocket__c, Gcalls_Password__c from User where Id =: userId];
        expectedMap.put('Email', userEmail);
        expectedMap.put('RoleName', userRoleName);
        expectedMap.put('ownerName', userName);
        expectedMap.put('ownerId', userId);
        expectedMap.put('UserRoleId',resl[0].UserRoleId);
        expectedMap.put('Gcalls_Extension__c',resl[0].Gcalls_Extension__c);
        expectedMap.put('Gcalls_Proxy__c',resl[0].Gcalls_Proxy__c);
        expectedMap.put('Gcalls_Websocket__c',resl[0].Gcalls_Websocket__c);
        expectedMap.put('Gcalls_Password__c',resl[0].Gcalls_Password__c);       
        
        String expected = JSON.serialize(expectedMap);
        String actual = RCPhoneHelper.getCurrentUser();
        System.assertEquals(expected, actual);
    }
    @isTest static void testSearchUser() {
       Id userId = '0050l000004LL1eAAG';
       list<User> expectedMap = [select Name from User where Id =: userId];
       String expected = JSON.serialize(expectedMap);
       String actual = RCPhoneHelper.searchUser(userId);
       System.assertEquals(expected, actual);
    }
    @isTest static void testUpdateUser() {
       Id userId = '0050l000004LL1eAAG';
       String Proxy = '2-test1.gcalls.vn:50061';
       String Extension = '105';
       String PassWord = 'test1105';
       String WebSocket = 'wss://sbc03.tel4vn.com:7444';
       String expected = '';
       try{
            list<User> resl = [select Name, Id, Gcalls_Extension__c, Gcalls_Proxy__c, Gcalls_Websocket__c, Gcalls_Password__c from User where Id =: userId];
            if(resl.size()>0){
                resl[0].Gcalls_Extension__c = Extension;
                resl[0].Gcalls_Proxy__c = Proxy;
                resl[0].Gcalls_Websocket__c = WebSocket;
                resl[0].Gcalls_Password__c = PassWord;
            
                update resl[0];
            }
           
            expected = JSON.serialize(resl);
      		// Verify that the additional fields are updated correctly
    
        } catch(DmlException e) {
            System.debug('An unexpected error has occurred: ' + e.getMessage());
            expected = JSON.serialize('An unexpected error has occurred: ' + e.getMessage());
        }
       String actual = RCPhoneHelper.updateUserInfo(userId,WebSocket,PassWord,Extension,Proxy);
       System.assertEquals(expected, actual);
    }
    @isTest static void testGetObjectData (){
        String queryString = 'select Id, Name, AccountId, Email, Phone, MobilePhone, LastActivityDate, OwnerId from Contact where Phone like\'%0397679426%\' order by CreatedDate desc';
        List<SObject> res = Database.query(queryString);
        String expected = JSON.serialize(res);
        String actual = RCPhoneHelper.getObjectData(queryString);
        System.assertEquals(expected, actual); 
    }
    @IsTest(SeeAllData=true)
    static void testUpdateTask() {
        String whoId = '00QDE00000g7BOi2AM';
        String whatId = '00QDE00000g7BOi2AD';
        String taskId= '00TDo00000Ce777MAB';
        String expected = JSON.serialize('');

        try {
            Task queriedTask = [SELECT Id, WhoId, WhatId FROM Task WHERE Id =: taskId LIMIT 1];
            if (String.isNotBlank(whoId)) {
                queriedTask.WhoId = whoId;
            }
            if (String.isNotBlank(whatId)) {
                queriedTask.WhatId = whatId;
            }
            update queriedTask;
            expected = JSON.serialize(queriedTask);
            // Verify that the task properties are updated correctly
     
   
        } catch(Exception e) {
            System.debug('An unexpected error has occurred: ' + e.getMessage());
            expected = JSON.serialize('');
        }
        String actual = RCPhoneHelper.updateTask(taskId, whoId, whatId);
        System.assertEquals(expected, actual);
    }
}