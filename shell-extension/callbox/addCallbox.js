// CallboxUrl
let CallboxUrl = 'https://callbox2.gcalls.co';
let baseUrl = 'https://mobile.gcalls.co';
let socketUrl = 'https://mobile.gcalls.co';

let socket = null;
let tabId = null;

let callContainer = null;
let iframe = null;
let gcallsToken = null;

let checking = false;
let checking2 = false;

let isShowSMS = false;
let currentUserInfo = {};

let callBoxStyle = null;
let callContainerStyle = null;

let defaultWidth = 300;
let defaultHeight = 510;


chrome.storage.sync.get(['selectedOption'], function(result) {
    if(result.selectedOption === 'left'){
        callBoxStyle = "border:none; background:none;z-index:10000; position:fixed;bottom:10px;left:50px;transform:translateY(10px)";
        callContainerStyle = "border:none; z-index:10000; position:fixed;bottom:20px;left:100px;"; 
    }else{
        callBoxStyle = "border:none; background:none;z-index:10000; position:fixed;bottom:10px;right:50px;transform:translateY(10px)";
        callContainerStyle = "border:none; z-index:10000; position:fixed;bottom:20px;right:100px;";
        
    }

  });

// Function Read Json
function readJsonFile(file, callback) {
    let rawFile = new XMLHttpRequest();
    rawFile.overrideMimeType("application/json");
    rawFile.open("GET", file, true);
    rawFile.onreadystatechange = function () {
        if (rawFile.readyState === 4 && rawFile.status == "200") {
            let response = rawFile.responseText;
            // console.log(response)
            callback(response);
        }
    }
    rawFile.send(null);
}

function makeid(length) {
    var result = '';
    var characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var charactersLength = characters.length;
    for (var i = 0; i < length; i++) {
        result += characters.charAt(Math.floor(Math.random() *
            charactersLength));
    }
    return result;
}

let gcallsMobileUrl = localStorage.getItem('gcallsMobileUrl')
window.addEventListener("message", (event) => {
    let gcallsServer = event?.data?.gcallsServer;
    console.log(gcallsServer,event.origin)
    if(!!gcallsServer && gcallsServer !== gcallsMobileUrl){
        gcallsMobileUrl = gcallsServer
        localStorage.setItem('gcallsMobileUrl',gcallsMobileUrl)
        window.location.reload();
    }
  }, false);

readJsonFile("https://gstatics.sgp1.digitaloceanspaces.com/Json/GcallsIntegration.json", function (jsonData) {

    let GcallsIntegration = JSON.parse(jsonData);


    if (!!GcallsIntegration) {
        // Check Current Url
        let currentIntegration = GcallsIntegration.filter(e => e.listDomain.includes(window.location.hostname));

        let configUrl = GcallsIntegration.filter(e => e.name.includes("callboxurl"));
        if (!!configUrl.length) {
            CallboxUrl = configUrl[0].listDomain[0];
        }

        if (!!currentIntegration.length) {
            // Check Socket URL
            if (!!currentIntegration[0]?.socketUrl) {
                socketUrl = currentIntegration[0].socketUrl;
            }
            if (!!gcallsMobileUrl) {
                socketUrl = gcallsMobileUrl
            }
            // Check Base URL
            if (!!currentIntegration[0]?.baseUrl) {
                baseUrl = currentIntegration[0].baseUrl;
            }
            if (!!gcallsMobileUrl) {
                baseUrl = gcallsMobileUrl
            }
            iframe = document.createElement('iframe');
            iframe.classList.add("hidden");

            tabId = makeid(20);
            iframe.src = CallboxUrl + "#" + tabId;
            iframe.width = defaultWidth + "px";
            iframe.height = defaultHeight + "px";
            iframe.allow = "microphone *"
            iframe.style = callBoxStyle
            iframe.id = "gcallsCallboxIframe"
            document.body.appendChild(iframe);
            setTimeout(() => {
                iframe.contentWindow.postMessage({
                    message: "get server",
                    extension: "gcalls"
                }, CallboxUrl);
            }, 1000);
            

            // Append Callbox Button
            
            callContainer = document.createElement("div");
            callContainer.classList.add("gcalls-callbox-button");
            // callContainer.style = "border:none; z-index:10000; position:fixed;bottom:20px;left:150px;"
            callContainer.style = callContainerStyle
            document.body.appendChild(callContainer);

            callContainer.addEventListener('click', function () {
                openDialpad();
            });

            function onChangeUrl () {
                let lastUrl = location.href; 
                new MutationObserver(() => {
                  const url = location.href;
                  if (url !== lastUrl) {
                    lastUrl = url;
                    let callButton = document.querySelector(".gcalls-callbox-button");
                    let callBoxIframe = document.getElementById("gcallsCallboxIframe");


                    if(!callButton){
                        console.log(callButton)
                        document.body.appendChild(callContainer);
                    }
                    if(!callBoxIframe){
                        document.body.appendChild(iframe);
                    }
                  }
                }).observe(document, {subtree: true, childList: true});
            }
            onChangeUrl();

            function openDialpad() {
                callContainer.classList.add("hidden");
                iframe.classList.remove("hidden");
            }

            function closeDialpad() {
                callContainer.classList.remove("hidden");
                iframe.classList.add("hidden");
            }

            function changeWidthDialpad(width) {
                iframe.width = width + "px";
            }

            function setCallboxStyle(pDataFromCallBox){
                iframe.width = pDataFromCallBox?.width || defaultWidth;
                iframe.height = pDataFromCallBox?.height || defaultHeight;
                iframe.style = pDataFromCallBox?.style || callBoxStyle;

            }

            var option = { transports: ['websocket'] };
            socket = io.connect(socketUrl, option);
            setTimeout(() => {
                let data = { 'location': window.location.hostname }
                data = JSON.stringify(data)
                socket.emit('getInfo', { tabId: tabId, message: data });
            }, 8000);

            socket.on('connect', function () {
                console.log('Extension socket connect ', tabId);
                socket.emit('extensionTabRoom', { tabId: tabId });
            });
            socket.on('disconnect', function (reason) {
                console.log('Extension socket disconnect', reason);
            });
            socket.on('message', (data) => {
                console.log('Socket message e');
                console.log(data);
            });
            socket.on('changeCallbox', function (data) {
                console.log('Extension changeCallbox', data)
                switch (data.type) {
                    case "hideCallbox":
                        closeDialpad();
                        break;

                    case "changeWidthCallbox":
                        changeWidthDialpad(data.width);
                        break;

                    case "setCallboxStyle":
                        setCallboxStyle(data.callBoxStyle);
                        break;

                    case "incomingCall":
                        openDialpad();
                        changeWidthDialpad(830);
                        break;

                    case "changeServer":
                        let { mobileUrl } = data
                        localStorage.setItem('gcallsMobileUrl',mobileUrl)
                        window.location.reload();
                        break;

                    default:
                        break;
                }
            });

            socket.on('session', function (data) {
                switch (data.type) {
                    case "getSession":
                        gcallsToken = data.session;
                        getSession();
                        let dataUrl = { 'location': window.location.hostname , 'url': window.location.href, 'pathname': window.location.pathname }
                        socket.emit('getInfo', { tabId: tabId, message: dataUrl, callBoxStyle: callBoxStyle });
                        break;

                    default:
                        break;
                }
            });
        }
    }
});