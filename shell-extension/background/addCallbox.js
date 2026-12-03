// CallboxUrl
const CallboxUrl = 'https://callboz2.gcalls.co';
// const CallboxUrl = 'http://localhost:2225';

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

readJsonFile("https://gstatics.sgp1.digitaloceanspaces.com/Json/GcallsIntegration.json", function (jsonData) {
    let GcallsIntegration = JSON.parse(jsonData);
    // console.log(GcallsIntegration);
    if (!!GcallsIntegration) {
        // Check Current Url
        let currentIntegration = GcallsIntegration.filter(e => e.listDomain.includes(window.location.hostname));
        console.log(!!currentIntegration.length, currentIntegration, window.location.hostname,GcallsIntegration);
        if (!!currentIntegration.length) {
            // var iframe = document.createElement('iframe');
            // // iframe.style.display = "none";
            // iframe.src = "https://cti.gcall.vn";
            // iframe.width = "800px";
            // iframe.height = "auto";
            // iframe.style = "border:none; background:none;z-index:10000; position:fixed;bottom:0;left:0;"
            // document.body.appendChild(iframe);

            // KeyCloak CDN
            let linkKeyCloak = document.createElement('script');
            linkKeyCloak.setAttribute('src', 'https://auth.gcalls.co/auth/js/keycloak.js');
            document.head.appendChild(linkKeyCloak);

            let linkKeyCloakAuthz = document.createElement('script');
            linkKeyCloakAuthz.setAttribute('src', 'https://auth.gcalls.co/auth/js/keycloak-authz.js');
            document.head.appendChild(linkKeyCloakAuthz);

            // Gcalls SDK CDN
            let linkGcallsSDK = document.createElement('script');
            linkGcallsSDK.setAttribute('src', 'https://gstatics.sgp1.digitaloceanspaces.com/Json/main.js');
            document.head.appendChild(linkGcallsSDK);

            // SocketIO CDN
            let linkSocketIo = document.createElement('script');
            linkSocketIo.setAttribute('src', 'https://cdnjs.cloudflare.com/ajax/libs/socket.io/2.2.0/socket.io.js');
            document.head.appendChild(linkSocketIo);

            // FontAws CDN
            let linkFontAws = document.createElement('link');
            linkFontAws.setAttribute('rel', 'stylesheet');
            linkFontAws.setAttribute('type', 'text/css');
            linkFontAws.setAttribute('href', 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/4.7.0/css/font-awesome.min.css');
            document.head.appendChild(linkFontAws);

            setTimeout(() => {
                // Shared Functions
                let sharedFunctions = document.createElement('script');
                sharedFunctions.type = 'text/javascript';
                sharedFunctions.src = CallboxUrl + '/callbox/function';
                document.head.appendChild(sharedFunctions);

                // Current Integration Functions
                let currentIntegrationFunctions = document.createElement('script');
                currentIntegrationFunctions.type = 'text/javascript';
                currentIntegrationFunctions.src = CallboxUrl + '/callbox/customFunction/' + currentIntegration[0].name[0];
                document.head.appendChild(currentIntegrationFunctions);
            }, 500)

            // Render Callbox
            setTimeout(() => {
                let script = document.createElement('script');
                script.type = 'text/javascript';
                script.src = CallboxUrl + '/callbox';
                document.head.appendChild(script);
            }, 3000);
        }
    }
});