# Salesforce Integration
Feb 03, 2023

There are various ways to integrate with Salesforce, however, in these instructions, we will only focus on the Salesforce Connected and Lightning app


## Getting started

## I. Prerequisites


Before integrating Gcalls into Salesforce, ensure that you have the following items:
1. [Salesforce Developer Account](https://developer.salesforce.com/signup)
2. [Salesforce SOQL Workbench](https://workbench.developerforce.com/login.php)
3. [JSON formatter](https://jsonformatter.org/)
4. Demo Server
5. [Demo Portal](https://portal.gcalls.vn/)
6. [Git repository](https://github.com/gcalls/omnibox) (`f-callbox`, `m-integrate-service`)
## II. Integration
To integrate Gcalls into Salesforce, follow these step by step:
  ### 1. Sign up, Login, SOQL Practice
 - Step 1: [Sign up](https://developer.salesforce.com/signup) a developer account or ask your teammate
 - Step 2: [Login](https://login.salesforce.com) to Salesforce with your developer account
 - Step 3: [Login](https://workbench.developerforce.com/login.php) to SOQL Workbench with your developer account

	a. In [workbench select page](https://workbench.developerforce.com/select.php)  
	```
	Jump to: SOQL query
	Object: Contact
	> Click on 'Select' then proceed to the next step
	```
	b. In [workbench query page](https://workbench.developerforce.com/query.php)
	```
	SELECT Name,Email,AccountId FROM Contact
	```
	Result : 

    
	|  |  Name|Email  |AccountId  |
	|--|--|--|--|
	|  |  Rose Gonzalez|rose@edge.com  |0012w00001FWbG9AAL |
	
	```
	SELECT Name,Email,Account.Name,Account.Id,AccountId FROM Contact
	```
	Result : 
    
	|  |  Name|Email  | Account. Name  |AccountId  |Account. Id  |
	|--|--|--|--|--|--|
	|  |  Rose Gonzalez|rose@edge.com|Edge Communications  |0012w00001FWbG9AAL |0012w00001FWbG9AAL

	This section will provide you with an understanding and basic insight into the relationships between Salesforce objects.
### 2. Integrating Gcalls into Salesforce 

Login to your Salesforce account. At the top of the page, click on the Setup icon. Then, navigate to the [Object Management Settings](https://help.salesforce.com/s/articleView?id=sf.extend_click_find_objectmgmt_lex.htm&type=5).

Watch a Demo:  [![Watch Video Demo](https://resources.help.salesforce.com/images/7abbbed3c9243ffb298fcc3c7dba3bf4.png)  How to Add a Custom Field in Salesforce (Lightning Experience)](https://salesforce.vidyard.com/watch/y22hvtDSEpUKKPPUYGC1TX "video (New Window)")



### Step 1: Add custom fields to the Activity and User objects:

  -  Activity fields :
  
| Field Label | Field Name | DataType |
|--|--|--|
|   Gcalls Call Duration | Gcalls_Call_Duration__c | Number(18,0)|
|  Gcalls Call Flowid| Gcalls_Call_Flowid__c|Text(100)|
|  Gcalls Call Status| Gcalls_Call_Status__c | Text(100)|
|  Gcalls Call Type| Gcalls_Call_Type__c | Picklist (Note : Enter values Inbound , outbound) |
|  Gcalls Customer Phone| Gcalls_Customer_Phone__c | Phone|
|  Gcalls End Time| Gcalls_End_Time__c | Date/Time|
|  Gcalls SMS Content| Gcalls_SMS_Content__c | Text(255)|
|  Gcalls Start Time| Gcalls_Start_Time__c | Date/Time|
|  Gcalls URL Recorder| Gcalls_URL_Recorder__c | URL(255)|
|  Gcalls_ActivitId| Gcalls_ActivitId__c | Text(255)|

-  User fields :

| Field Label | Field Name | DataType |
|--|--|--|
| Gcalls Extension | Gcalls_Extension__c | Text(255) |
| Gcalls Password| Gcalls_Password__c | Text(100) |
| Gcalls Proxy| Gcalls_Proxy__c| Text(255) |
| Gcalls Websocket | Gcalls_Websocket__c | Text(255) |

### Step 2: Create a Salesforce Lightning app with an OpenCTI component

Watch a Demo:  [![Watch Video Demo](https://resources.help.salesforce.com/images/7abbbed3c9243ffb298fcc3c7dba3bf4.png)  How to Create a Lightning App in Salesforce (Lightning Experience)](https://www.youtube.com/watch?v=Eog3Iph9-EQ)
	
Configure the Following Settings :

1. Navigation Style: Console navigation

    Note: Standard navigation shows items in a navigation bar at the top of the page. Console navigation opens each record in a new workspace tab. 


2. In Utility Items, select Open CTI Softphone and click Next
3. Select Navigation Items, then select User Profile. Finally, click on "Save and Finish" to exit the wizard
    
4. Check your new app in App Launcher

### Step 3: Setup Apex code to get user infomation

1.  In Salesforce, access the Developer console. Select File > New > Apex Class :

    ```Class name: RCPhoneHelper```

2. Copy the RCPhoneHelper and paste it into the file


3. Create a new class with name **RCPhoneHelperTest** and copy RCPhoneHelperTest then paste it into the file

4. To save changes made in the file, click on the File > Save All

5. To run tests in Salesforce, click on Test > Run All. 

    If all tests pass without errors, the test has been successfully completed

### Step 4: Create a call center in Salesforce

1. Download [call-center.xml](https://drive.google.com/file/d/1GXSUmijr_pakC3H_G5YkyqzuepUFRbVF/view) 
2. To import Call Centers in Salesforce, go to Setup, type "Call Centers" in the Quick Find search bar, select Call Centers from the results, and then click on the Import button

+ After creating the Call Center record in Salesforce, it should be visible in the Call Center page

 ```Note: change the CTI Adapter URL to the production URL)```

3. To add a call center user in Salesforce: 

+ Click on  call center record > Manage Call center Users > Add more User > find and select salesforce users who should be enabled as call center agents


### Step 5 : Create a Connected App


1. From Setup > enter App Manager in the Quick Find box > select App Manager > then click on "Create New Connected App" at the top of the page

+ Fill in the required fields and click "Save"

``` 
Connected App Name   : Gcall Integration
API Name             : Gcall_integration
Contact Email        : developer@gcalls.co
Enable OAuth Setting : true
Callback URL         : http://localhost
Selected OAuth Scopes: Full access (full)
```


2. From Setup > enter Connected Apps in the Quick Find box, select Manage Connected Apps >  find your new connected App > select Manage > edit Policy > Save

```
IP Relaxation   : Relax IP restrictions
Permitted Users : All users may self-authorize

```

3. From Setup > enter Connected Apps in the Quick Find box, select Manage Connected Apps >  find your new connected App > select View

+ API (Enable OAuth Settings) > Consumer Key and Secret > click on Manage Consumer Details > generate **Consumer Key And Secret**
4. [Get your token from consumer key and secret](https://salesforcecodes.blogspot.com/2016/04/using-curl-to-authenticate-to.html)


```
curl https://login.salesforce.com/services/oauth2/token -d 'grant_type=password&client_id=3MVG9Y6d_Btp4xp5OkM1b4zt4n4eqn2.VASD8jhibLV4goD.76u54WjIqaJwXtK29roDJfFFTTTTX0EO_f84q&client_secret=7894561272718739647&username=salesforcecodes@test.com&password=passwordValueSecurityToken' -H "X-PrettyPrint: 1"

```
Result :
```{
  "access_token" : "<ACCESS_TOKEN>",
  "instance_url" : "https://<your-org>.my.salesforce.com",
  "id" : "https://login.salesforce.com/id/<ORG_ID>/<USER_ID>",
  "token_type" : "Bearer",
  "issued_at" : "<ISSUED_AT>",
  "signature" : "<SIGNATURE>"
}
Save your access token to use later

```
### Step 6 : Add integrator

Login to https://portal.gcalls.vn to access the portal > Customer > Integration > find integration named 'salesforce' > cLick on the "eye" icon > cLick Add integrator

1. ID Callcenter


 Access the "demo server" > find callcenter named 'gcallstest' > Retrieve the call center ID
 ```
 $ mongo
 $ use third-party-service
 $ db.integrator.find({host: “[https://my.salesforce.com](https://my.salesforce.com/)”}, {_id: 1})**
```
2. Host : yoursalesroce.host.com (Example : my.salesforce.com)
3. Description : Your description
4. Info : manage the functionality for objects. Please review the topic of [JSON Integration Data](https://docs.gcalls.vn/tech/drafts/json-integration-data) and visit the demo portal to view a sample setup
5. Iframe : render the UX/UI for objects, the fields of the object you wish to display and load data from the 'Info' section. Please review the topic of [JSON Integration Data](https://docs.gcalls.vn/tech/drafts/json-integration-data) and visit the demo portal to view a sample setup
6. Fields : Salesforce Account Information

### Step 7: Custom logic for your integration

Callbox no longer ships per-integrator folders (`customCallbox/salesforce/<id>`); custom behaviour is not built into
`f-callbox`. Configure the integrator on the portal (Step 6: Info, Iframe, data/log functions). Logic that must run on
the server becomes an integrator endpoint in `m-integrate-service`
(`/integration/<template>/endpoint/<endpoint>`); logic that must run in the browser is a versioned CDN script that
callbox loads from the integrator configuration. See `f-callbox/note.md`.
