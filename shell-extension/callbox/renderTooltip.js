const idExtension = chrome.runtime.id;
var pattern = /^[0-9]{8,16}$/;
function transformPhone(phone) {
    try {
        var re = /(?:[-+() ]*\d){10,16}/gm; 
        if(phone && phone.length>0 && phone.match(re)){
            var res = phone.match(re).map(function(s){return s.trim().replace(/\D/g, '');});
            if(!res.length) {
                return null
            }
            if (res.length < 2) {
                let phoneNumber = res[0];
                if (/^[0-9 +]+$/.test(phoneNumber)) {
                    return phoneNumber;
                }
                
                phoneNumber = phoneNumber.replace(/\D/g, '');
                return phoneNumber;
            } else {
                return res;
            }
        }
    } catch (error) {
        console.log(error)
        return null
    }
};

function addStyles(element, styles) {
    for (let key in styles) {
        if (styles.hasOwnProperty(key)) {
            element.style[key] = styles[key];
        }
    }
    return element;
}

function call(phone) {
    if (socket) {
        let data = { 'phone': phone, 'urlPath': window.location.pathname }
        data = JSON.stringify(data)
        socket.emit('clickToCall', { tabId: tabId, message: data });
        callContainer.classList.add("hidden");
        iframe.classList.remove("hidden");
    }
};

function showSMS(phone) {
    if (socket) {
        let data = { 'phone': phone }
        data = JSON.stringify(data)
        socket.emit('showSMS', { tabId: tabId, message: data });
        callContainer.classList.add("hidden");
        iframe.classList.remove("hidden");
    }
};

function getSession() {
    setTimeout(() => {
        if (gcallsToken) {
            let xhr = new XMLHttpRequest();
			xhr.open('GET', baseUrl + '/session');
			xhr.setRequestHeader('Content-Type', 'application/json');
			xhr.setRequestHeader('x-sessiontoken', gcallsToken);
			xhr.setRequestHeader('Authorization', `Bearer ${gcallsToken}`);
			xhr.onload = () => {
				if (xhr.status === 200) {
                    let response = JSON.parse(xhr.response);
					if(response.success){
                        checkCurrentGcallsElm();
						user = response.result;
                        if(!!user && !!user.integrator && !!user.integrator[window.location.hostname]){
                            let renderData = [];
                            let getCurentUser = []
                            if(Array.isArray(user.integrator[window.location.hostname])){
                                for(let i = 0; i < user.integrator[window.location.hostname].length; i++) {
                                    if(user.integrator[window.location.hostname][i]?.info?.renderTooltip) {
                                        renderData = renderData.concat(user.integrator[window.location.hostname][i]?.info?.renderTooltip);
                                    }
                                    if(user.integrator[window.location.hostname][i]?.info?.userInfo) {
                                        getCurentUser = getCurentUser.concat(user.integrator[window.location.hostname][i]?.info?.userInfo);
                                    }
                                }
                            }else {
                                renderData = user.integrator[window.location.hostname]?.info?.renderTooltip;
                                getCurentUser = user.integrator[window.location.hostname]?.info?.userInfo;
                            }

                            //Check SMS
                            let listSMS = ['vietguy','fpt','nexmo'];
                            for(let i = 0; i < listSMS.length; i++) {
                              let sms = listSMS[i]
                              if(!!user.integrator[sms]){
                                isShowSMS = true
                              }
                            }
                            checkCurrentUser(getCurentUser);
                            checkCurrentPage(renderData);
                        }
					}else{
                        console.log('get session fail!')
					}	
                }else{
                    console.log('get session fail!')
				}
            }
            xhr.send();
        }
    }, 1000);
}

function checkCurrentPage(renderData) {
    if (checking) { return; }
    checking = true;
    let path = window.location.pathname;
    if (!!renderData && !!renderData.length) {
        renderData.forEach((e, i) => {
            if (path.includes(e.path)) {
                if (e.element) {
                    let eles = e.element.split(';')
                    if (eles.length) {
                        eles.forEach((ele, i) => {
                            injectPage(ele);
                        })
                    }
                }
            }
        })
    }

    setTimeout(() => {
        checking = false;
        checkCurrentPage(renderData);
    }, 3000);
}

function checkCurrentGcallsElm() {
    if (checking2) { return; }
    checking2 = true;
    injectGcallsBlock();

    setTimeout(() => {
        checking2 = false;
        checkCurrentGcallsElm();
    }, 3000);
}

function injectGcallsBlock() {
    var iframes = document.querySelectorAll('iframe');
    iframes.forEach((iframe) => {
        try {
          let srcUrl = iframe.src;
          let urlParts = /^(?:\w+\:\/\/)?([^\/]+)([^\?]*)\??(.*)$/.exec(srcUrl);
          if (urlParts) {
            srcUrl = urlParts[1];
          }
          let checkFramesUrl = srcUrl.includes(window.location.host);
          if (!srcUrl || !checkFramesUrl) {
            return;
          }
          var iframes2 = iframe.contentWindow.document.querySelectorAll('iframe');
            iframes2.forEach((iframe2) => {
                try {
                let srcUrl = iframe2.src;
                let urlParts = /^(?:\w+\:\/\/)?([^\/]+)([^\?]*)\??(.*)$/.exec(srcUrl);
                if (urlParts) {
                    srcUrl = urlParts[1];
                }
                let checkFramesUrl = srcUrl.includes(window.location.host);
                if (!srcUrl || !checkFramesUrl) {
                    return;
                }
                let rows =
                    iframe2.contentWindow.document.querySelectorAll(".clickcall-gcalls");
                rows.forEach((row) => {
                    if (row.nodeName === "INPUT" || row.nodeName === "TEXTAREA") {
                    if (!row.parentElement.querySelector(".clickcall-tooltip")) {
                        let phone = row.value;
                        if (!phone || !transformPhone(row.value)) {
                        phone = row
                            .getAttribute("data-phone")
                            .trim()
                            .replace(/[. ]/g, "");
                        }
                        phone = transformPhone(phone);
                        if (!!phone) {
                        renderTooltipBlock2(row, phone);
                        }
                    }
                    } else {
                    if (!row.querySelector(".clickcall-tooltip")) {
                        let phone = row.innerText.trim().replace(/[. ]/g, "");
                        if (!phone || !transformPhone(phone)) {
                        phone = row
                            .getAttribute("data-phone")
                            .trim()
                            .replace(/[. ]/g, "");
                        }
                        phone = transformPhone(phone);
                        if (!!phone) {
                        renderTooltipBlock(row, phone);
                        }
                    }
                    }
                });
                } catch (error) {
                return;
                }
            })
          let rows =
            iframe.contentWindow.document.querySelectorAll(".clickcall-gcalls");
          rows.forEach((row) => {
            if (row.nodeName === "INPUT" || row.nodeName === "TEXTAREA") {
              if (!row.parentElement.querySelector(".clickcall-tooltip")) {
                let phone = row.value;
                if (!phone || !transformPhone(row.value)) {
                  phone = row
                    .getAttribute("data-phone")
                    .trim()
                    .replace(/[. ]/g, "");
                }
                phone = transformPhone(phone);
                if (!!phone) {
                  renderTooltipBlock2(row, phone);
                }
              }
            } else {
              if (!row.querySelector(".clickcall-tooltip")) {
                let phone = row.innerText.trim().replace(/[. ]/g, "");
                if (!phone || !transformPhone(phone)) {
                  phone = row
                    .getAttribute("data-phone")
                    .trim()
                    .replace(/[. ]/g, "");
                }
                phone = transformPhone(phone);
                if (!!phone) {
                  renderTooltipBlock(row, phone);
                }
              }
            }
          });
        } catch (error) {
          return;
        }
    })
	let blocks = document.querySelectorAll('.clickcall-gcalls');
	blocks.forEach((block) => {
        if (block.nodeName === 'INPUT' || block.nodeName === 'TEXTAREA') {
            if (!block.parentElement.querySelector('.clickcall-tooltip')) {
                let phone = block.value;
                if(!phone || !transformPhone(block.value)){
                    phone = block.getAttribute("data-phone").trim().replace(/[. ]/g,"");
                }
                phone = transformPhone(phone);
                if (!!phone) {
                    renderTooltipBlock2(block, phone)
                }
            }
        } else {
            if (!block.querySelector('.clickcall-tooltip')) {
                let phone = block.innerText.trim().replace(/[. ]/g,"");
                if(!phone || !transformPhone(phone)){
                    phone = block.getAttribute("data-phone").trim().replace(/[. ]/g,"");
                }
                phone = transformPhone(phone)
                if (!!phone) {
                    renderTooltipBlock(block, phone)
                }
            }
        }
	});
}

function injectPage(ele) {
    var iframes = document.querySelectorAll('iframe');
    iframes.forEach((iframe) => {
      try {
        let srcUrl = iframe.src;
        let urlParts = /^(?:\w+\:\/\/)?([^\/]+)([^\?]*)\??(.*)$/.exec(srcUrl);
        if (urlParts) {
          srcUrl = urlParts[1];
        }
        let checkFramesUrl = srcUrl.includes(window.location.host);
        if (!srcUrl || !checkFramesUrl) {
          return;
        }
        var iframes2 = iframe.contentWindow.document.querySelectorAll('iframe');
        iframes2.forEach((iframe2) => {
            try {
                let srcUrl = iframe2.src;
                let urlParts = /^(?:\w+\:\/\/)?([^\/]+)([^\?]*)\??(.*)$/.exec(srcUrl);
                if (urlParts) {
                srcUrl = urlParts[1];
                }
                let checkFramesUrl = srcUrl.includes(window.location.host);
                if (!srcUrl || !checkFramesUrl) {
                return;
                }
                let blocks = iframe2.contentWindow.document.querySelectorAll(ele);
                blocks.forEach((block) => {
                let phone = transformPhone(block.innerText);
                if (block.nodeName === "INPUT" || block.nodeName === "TEXTAREA") {
                    if (!block.parentElement.querySelector(".clickcall-tooltip")) {
                    phone = transformPhone(block.value);
                    if (!!phone) {
                        renderTooltipBlock2(block, phone);
                    }
                    }
                } else {
                    if (!block.querySelector(".clickcall-tooltip")) {
                    if (!!phone) {
                        renderTooltipBlock(block, phone);
                    }
                    }
                }
                });
            } catch (error) {
                return;
            }
        });
        let blocks = iframe.contentWindow.document.querySelectorAll(ele);
        blocks.forEach((block) => {
          let phone = transformPhone(block.innerText);
          if (block.nodeName === "INPUT" || block.nodeName === "TEXTAREA") {
            if (!block.parentElement.querySelector(".clickcall-tooltip")) {
              phone = transformPhone(block.value);
              if (!!phone) {
                renderTooltipBlock2(block, phone);
              }
            }
          } else {
            if (!block.querySelector(".clickcall-tooltip")) {
              if (!!phone) {
                renderTooltipBlock(block, phone);
              }
            }
          }
        });
      } catch (error) {
        return;
      }
    });
    let rows = document.querySelectorAll(ele);
    rows.forEach((row) => {
        let phone = transformPhone(row.innerText);
        if (row.nodeName === 'INPUT' || row.nodeName === 'TEXTAREA') {
            if (!row.parentElement.querySelector('.clickcall-tooltip')) {
                phone = transformPhone(row.value);
                if (!!phone) {
                    renderTooltipBlock2(row, phone)
                }
            }
        } else {
            if (!row.querySelector('.clickcall-tooltip')) {
                if (!!phone) {
                    renderTooltipBlock(row, phone)
                }
            }
        }
    });
}

function renderTooltipBlock(row, phone) {
    //Create button click-to-call 
    let tooltip = document.createElement('div');
    tooltip.classList.add('clickcall-tooltip');
    tooltip = addStyles(tooltip, { display: 'none', width: '16px', height: '16px',backgroundImage: `url("chrome-extension://${idExtension}/assets/img/minicall.png")`, backgroundSize: 'cover', cursor: 'pointer', marginLeft: '3px', zIndex: 10000, position: 'sticky' });
    var parent = row.parentElement;
    row.appendChild(tooltip);

    var script = document.createElement("script")

    script.textContent = window.onbeforeunload = function(){
        return "Hello World"
    }

    document.head.appendChild(script);

    //Create button sms
	let tooltip2 = document.createElement('div');
    tooltip2 = addStyles(tooltip2, { display: 'none', width: '16px', height: '16px',backgroundImage: `url("chrome-extension://${idExtension}/assets/img/sms1.png")`, backgroundSize: 'cover', cursor: 'pointer', marginLeft: '3px', zIndex: 9999, position: 'sticky' });
	if (!isShowSMS) {
		tooltip2 = addStyles(tooltip2, {backgroundImage : `url("chrome-extension://${idExtension}/assets/img/sms2.png")`})
	}
    tooltip2.classList.add('clicksms-tooltip');
    row.appendChild(tooltip2);
    tooltip2.onclick = (e) => {
        console.log("Show SMS")
        if(typeof transformPhone(phone) === "string"){
            if(pattern.test(phone)) {
                showSMS(transformPhone(phone))
            }
        }
    };
    
    row.onmouseover = () => {
        row = addStyles(row, { color: '#6806ef' });
        tooltip = addStyles(tooltip, { display: 'inline-block' });
        tooltip2 = addStyles(tooltip2, { display: 'inline-block' });
    };
    row.onmouseout = () => {
        row = addStyles(row, { color: '#33475b' });
        tooltip.style.display = 'none';
        tooltip2.style.display = 'none';
    };
    //
    row.removeAttribute("bind-event-click");
    row.removeEventListener("click", function () {});
    row.addEventListener(
        "click",
        function (e) {
        e.stopPropagation();
        },
        false
    );
    if(row.nodeName === 'A'){
        row.href = "javascript:void(0)";
        row.target = "";
    }
    if(row.parentElement.nodeName === 'A'){
        row.parentElement.href = "javascript:void(0)";
        row.parentElement.target = "";
    }
    if(row.parentElement.parentElement.nodeName === 'A'){
        row.parentElement.parentElement.href = "javascript:void(0)";
        row.parentElement.parentElementtarget = "";
    }
    if(typeof phone === "object"){
        let phoneSelected = document.createElement('div');
        phoneSelected.classList.add('clickcall-phone-selected');
        phoneSelected = addStyles(phoneSelected, { position: 'relative', width: '150px',  minHeight: '20px', background: 'white', borderRadius: '5px', outline: 'none',boxShadow: '0 0 0 2px rgba(59, 59, 59, 0.205)'});
        phoneSelected.style.display = 'none';
        let spanSelected = document.createElement('span');
        spanSelected = addStyles(spanSelected, { position: 'absolute',top: '0',right: '8px',textAlign: 'center',background: 'none',border: 'none',outline: 'none',textShadow: 'inset 0 0 0 1px rgba(61, 61, 61, 0.288)',cursor: 'pointer'})
        spanSelected.innerHTML = 'x';
        spanSelected.onclick = () => {
            // phoneSelected.style.display = 'none';
        }
        phoneSelected.appendChild(spanSelected);
        for(let i = 0; i < phone.length; i++){
            let phoneNumber = phone[i].trim().split(" ")[0];
            let phoneSelectedChild = document.createElement('div');
            phoneSelectedChild = addStyles(phoneSelectedChild, { width: '80%',padding: '0 5px',background: 'none' ,border: 'none' ,cursor: 'pointer' })
            phoneSelectedChild.innerHTML = phoneNumber;
            phoneSelectedChild.setAttribute('phone', phoneNumber);
            phoneSelected.appendChild(phoneSelectedChild);

            phoneSelectedChild.onclick = () => {
                console.log("click call: ", transformPhone(phoneNumber))
                if(typeof transformPhone(phoneNumber) === "string" && pattern.test(phoneNumber)){
                    call(transformPhone(phoneNumber));
                }
            };
            phoneSelectedChild.onmouseover = () => {
                phoneSelectedChild = addStyles(phoneSelectedChild, { background: 'rgba(201, 201, 201, 0.685)' });
            };
            phoneSelectedChild.onmouseout = () => {
                phoneSelectedChild = addStyles(phoneSelectedChild, { background: 'none' });
            };
        }
        tooltip.appendChild(phoneSelected);
        tooltip.onclick = () => {
            if(phoneSelected.style.display === 'inline-block'){
                phoneSelected.style.display = 'none';
            }else {
                phoneSelected.style.display = 'inline-block';
            }
        }
    } else {
        tooltip.onclick = () => {
            console.log("click call: ", transformPhone(phone))
            if(typeof transformPhone(phone) === "string" && pattern.test(phone)){
                call(transformPhone(phone))
            }
        };
    }
};

function renderTooltipBlock2(row, phone) {
    //Create button click-to-call 
    let tooltip = document.createElement('div');
    tooltip.classList.add('clickcall-tooltip');
    // tooltip = addStyles(tooltip, { position: 'absolute', left: '100px', top: '12px', zIndex: 1000000 });
    tooltip = addStyles(tooltip, { display: 'none', width: '16px', height: '16px',backgroundImage: `url("chrome-extension://${idExtension}/assets/img/minicall.png")`, backgroundSize: 'cover', cursor: 'pointer', marginLeft: '3px', zIndex: 10000, position: 'sticky' });

    var parent = row.parentElement;
    row = addStyles(row, { width: "auto" });
    parent.appendChild(tooltip);

    //Create button sms
	let tooltip2 = document.createElement('div');
    tooltip2 = addStyles(tooltip2, { display: 'none', width: '16px', height: '16px',backgroundImage: `url("chrome-extension://${idExtension}/assets/img/sms1.png")`, backgroundSize: 'cover', cursor: 'pointer', marginLeft: '3px', zIndex: 9999, position: 'sticky' });
	if (!isShowSMS) {
		tooltip2 = addStyles(tooltip2, {backgroundImage : `url("chrome-extension://${idExtension}/assets/img/sms2.png")`})
	}
    tooltip2.classList.add('clicksms-tooltip');
    parent.appendChild(tooltip2);
    tooltip2.onclick = (e) => {
        console.log("Show SMS")
        if(typeof transformPhone(phone) === "string"){
            if(pattern.test(phone)) {
                showSMS(transformPhone(phone))
            }
        }
    };

    parent.onmouseover = () => {
        row = addStyles(row, { color: '#6806ef' });
        tooltip = addStyles(tooltip, { display: 'inline-block' });
        tooltip2 = addStyles(tooltip2, { display: 'inline-block' });
    };
    parent.onmouseout = () => {
        row = addStyles(row, { color: '#33475b' });
        tooltip.style.display = 'none';
        tooltip2.style.display = 'none';
    };
    //
    row.removeAttribute("bind-event-click");
    row.removeEventListener("click", function () {});
    row.addEventListener(
        "click",
        function (e) {
        e.stopPropagation();
        },
        false
    );
    if(row.nodeName === 'A'){
        row.href = "javascript:void(0)";
        row.target = "";
    }
    if(row.parentElement.nodeName === 'A'){
        row.parentElement.href = "javascript:void(0)";
        row.parentElement.target = "";
    }
    if(row.parentElement.parentElement.nodeName === 'A'){
        row.parentElement.parentElement.href = "javascript:void(0)";
        row.parentElement.parentElementtarget = "";
    }
    if(typeof phone === "object"){
        let phoneSelected = document.createElement('div');
        phoneSelected.classList.add('clickcall-phone-selected');
        phoneSelected = addStyles(phoneSelected, { position: 'relative', width: '150px',  minHeight: '20px', background: 'white', borderRadius: '5px', outline: 'none',boxShadow: '0 0 0 2px rgba(59, 59, 59, 0.205)'});
        phoneSelected.style.display = 'none';
        let spanSelected = document.createElement('span');
        spanSelected = addStyles(spanSelected, { position: 'absolute',top: '0',right: '8px',textAlign: 'center',background: 'none',border: 'none',outline: 'none',textShadow: 'inset 0 0 0 1px rgba(61, 61, 61, 0.288)',cursor: 'pointer'})
        spanSelected.innerHTML = 'x';
        spanSelected.onclick = () => {
            // phoneSelected.style.display = 'none';
        }
        phoneSelected.appendChild(spanSelected);
        for(let i = 0; i < phone.length; i++){
            let phoneNumber = phone[i].trim().split(" ")[0];
            let phoneSelectedChild = document.createElement('div');
            phoneSelectedChild = addStyles(phoneSelectedChild, { width: '80%',padding: '0 5px',background: 'none' ,border: 'none' ,cursor: 'pointer' })
            phoneSelectedChild.innerHTML = phoneNumber;
            phoneSelectedChild.setAttribute('phone', phoneNumber);
            phoneSelected.appendChild(phoneSelectedChild);

            phoneSelectedChild.onclick = () => {
                console.log("click call: ", transformPhone(phoneNumber))
                if(typeof transformPhone(phoneNumber) === "string" && pattern.test(phoneNumber)){
                    call(transformPhone(phoneNumber));
                }
            };
            phoneSelectedChild.onmouseover = () => {
                phoneSelectedChild = addStyles(phoneSelectedChild, { background: 'rgba(201, 201, 201, 0.685)' });
            };
            phoneSelectedChild.onmouseout = () => {
                phoneSelectedChild = addStyles(phoneSelectedChild, { background: 'none' });
            };
        }
        tooltip.appendChild(phoneSelected);
        tooltip.onclick = () => {
            if(phoneSelected.style.display === 'inline-block'){
                phoneSelected.style.display = 'none';
            }else {
                phoneSelected.style.display = 'inline-block';
            }
        }
        
    } else {
        tooltip.onclick = () => {
            console.log("click call: ", transformPhone(phone))
            if(typeof transformPhone(phone) === "string" && pattern.test(phone)){
                call(transformPhone(phone))
            }
        };
    }
};

//Get Current User Info
function checkCurrentUser(getCurentUser) {
    let path = window.location.pathname;
    if (!!getCurentUser && !!getCurentUser.length) {
        getCurentUser.forEach((e, i) => {
            if (path.includes(e.path)) {
                if (e.element) {
                    let eles = e.element.split(';')
                    if (eles.length) {
                        eles.forEach((ele, i) => {
                            getCurrentUser(ele,e)
                        })
                    }
                }
            }
        })
    }
}

function getCurrentUser(ele,obj) {
    var iframes = document.querySelectorAll('iframe');
    let fieldName = obj.field;
    currentUserInfo[fieldName] = [];

    iframes.forEach((iframe) => {
      try {
        let srcUrl = iframe.src;
        let urlParts = /^(?:\w+\:\/\/)?([^\/]+)([^\?]*)\??(.*)$/.exec(srcUrl);
        if (urlParts) {
          srcUrl = urlParts[1];
        }
        let checkFramesUrl = srcUrl.includes(window.location.host);
        if (!srcUrl || !checkFramesUrl) {
          return;
        }
        var iframes2 = iframe.contentWindow.document.querySelectorAll('iframe');
        iframes2.forEach((iframe2) => {
            try {
                let srcUrl = iframe2.src;
                let urlParts = /^(?:\w+\:\/\/)?([^\/]+)([^\?]*)\??(.*)$/.exec(srcUrl);
                if (urlParts) {
                srcUrl = urlParts[1];
                }
                let checkFramesUrl = srcUrl.includes(window.location.host);
                if (!srcUrl || !checkFramesUrl) {
                return;
                }
                let blocks = iframe2.contentWindow.document.querySelectorAll(ele);
                blocks.forEach((block) => {
                    let value = block.innerText;
                    currentUserInfo[fieldName].push(value)
                });
            } catch (error) {
                return;
            }
        });
        let blocks = iframe.contentWindow.document.querySelectorAll(ele);
        blocks.forEach((block) => {
            let value = block.innerText;
            currentUserInfo[fieldName].push(value)
        });
      } catch (error) {
        return;
      }
    });
    let rows = [];
    try{
        let rows = document.querySelectorAll(ele);
        rows.forEach((row) => {
            let value = row.innerText;
            currentUserInfo[fieldName].push(value)
        });
    }catch(error){

    }
    

    if(rows.length === 0 && obj.checkValueLocalStorage && !currentUserInfo[fieldName].length){
        let value = getValueLocalStorage(obj.checkValueLocalStorage);

        console.log("🚀 ~ file: renderTooltip.js:712 ~ getCurrentUser ~ obj.checkValueLocalStorage:", obj.checkValueLocalStorage);

        if(!!value){
            currentUserInfo[fieldName].push(value)
        }

    }
    if (socket && currentUserInfo[fieldName].length) {
        let data = {...currentUserInfo};
        data = JSON.stringify(data)
        socket.emit('getCurrentUser', { tabId: tabId, message: data });
    }
    console.log("🚀 ~ file: renderTooltip.js:715 ~ getCurrentUser ~ currentUserInfo:", currentUserInfo);

}

function isJsonString(str){
    try {
        return JSON.parse(str);
    } catch (error) {
        return str
    }
}

function getValueLocalStorage(checkValueLocalStorage){
    let elements = checkValueLocalStorage.split('>');
    let value = null;
    elements.forEach(el =>{
        if(!value){
            if(isJsonString(localStorage.getItem(el))){
                value = JSON.parse(localStorage.getItem(el))
            }
            else{
                value = localStorage.getItem(el)
            }
        }else{
            value = value[el]
        }
    })
    return value
}