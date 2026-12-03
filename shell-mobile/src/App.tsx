import React, { useEffect, useRef, useState } from 'react';
import { Button, Linking } from 'react-native';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { View, Text, TouchableOpacity, PanResponder, AppState } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';



const { UserActivityModule } = NativeModules;

// Gcalls IOS
// Chỉ iOS có UserActivityModule (Android: undefined → không tạo emitter)
const eventEmitter = Platform.OS === 'ios' && UserActivityModule ? new NativeEventEmitter(UserActivityModule) : null;

import {
  StyleSheet,
  BackHandler,
  Alert,
} from 'react-native';


import Spinner from 'react-native-loading-spinner-overlay';
import WebView from 'react-native-webview';
import Contact from './components/contact';
import { gConst } from './utils/gConst';
import { getDataFromLocalStorage, saveDataToLocalStorage, setupAndroidSpeakerOff, setupAndroidSpeakerOn } from './gModules/gNativeAndroidModule';
import { getDataFromStorageIos, saveDataToStorageIos } from './gModules/gNativeIosModule';
import GestureRecognizer from 'react-native-swipe-gestures';
import gScreenSetting from './utils/gScreenSetting';
import { handleWebViewMessage } from './gModules/gWebViewMessage';
import AppStateModule from './gModules/gAppStateModule';
import {BASE_URL} from '@env'
import { normalizePhone } from './utils/phone';
import CallChooser, { callWithSim } from './components/CallChooser';
import { getItem, setItem } from './services/storage';
import { checkForUpdate, formatVersion, getAppInfo } from './services/appUpdate';
import { flag, reportError, startTrace, track } from './services/firebase';


// onReady: trang callbox tải xong lần đầu (hoặc lỗi) → Boot tắt màn khởi động
function App({ onReady }: { onReady?: () => void }): React.JSX.Element {
  const readySent = useRef(false)
  // Performance: thời gian từ lúc dựng màn hình tới khi callbox tải xong lần đầu
  const stopFirstLoad = useRef<(() => void) | null>(null)
  if (stopFirstLoad.current === null) stopFirstLoad.current = startTrace('callbox_first_load')
  const markReady = () => {
    if (!readySent.current) {
      stopFirstLoad.current?.()
      readySent.current = true
      onReady?.()
    }
  }
  // Lỗi tải trang / tiến trình WebView bị hệ thống dừng → hiện màn lỗi có nút thử lại (không để màn đen)
  const [loadError, setLoadError] = useState(false)
  const [webKey, setWebKey] = useState(0)


  const [isVisible, setVisible] = useState(false)
  // Phiên bản đang cài, vd. "Omnibox 1.0.2 (42)" – hiện dưới vòng xoay khi tải trang và luôn ở góc dưới trái
  const [versionLabel, setVersionLabel] = useState('')
  const appInfoRef = useRef<any>(null)


  const [uri, setUri] = useState(BASE_URL)


  const [phoneNumber, setPhoneNumber] = useState('')

  // ---- Gửi số vào callbox chắc chắn tới nơi (1.1.0) ----------------------------------------------------------------
  // Omnibox luôn mở lạnh (không chạy nền): callbox còn đang tải / đăng nhập lại Keycloak / SPA chưa gắn listener
  // "message" thì postMessage một lần sẽ mất (Android lúc được lúc không, iOS luôn mất). Nên giữ số trong hàng đợi và
  // gửi lại mỗi 1 giây khi WebView đang ở trang callbox (bỏ qua trang đăng nhập), đồng thời đặt
  // window.__OMNIBOX_PENDING_CALL__ để SPA tự đọc khi khởi động. Dừng khi: callbox xác nhận
  // (ReactNativeWebView.postMessage({type:'PHONE_RECEIVED'})), người dùng chạm vào callbox (đang sửa số), hoặc hết giờ.
  const SEND_WINDOW_MS = 45000 // tính từ lúc tới trang callbox lần đầu
  const TOUCH_GRACE_MS = 3000 // chạm sớm hơn mốc này (vừa tới callbox) vẫn tiếp tục gửi
  const callboxHost = String(BASE_URL || '').replace(/^https?:\/\//, '').split('/')[0]
  const currentUrl = useRef('')
  const pendingSend = useRef<{ number: string; arrivedAt: number; queuedAt: number } | null>(null)
  const [pendingJs, setPendingJs] = useState('true;')
  const onCallbox = () => !!callboxHost && currentUrl.current.includes(callboxHost)
  const stopPending = (result: string) => {
    if (!pendingSend.current) return
    pendingSend.current = null
    setPendingJs('window.__OMNIBOX_PENDING_CALL__ = undefined; true;')
    track('phone_delivery', { result })
  }
  const flushPending = () => {
    const p = pendingSend.current
    if (!p) return
    const now = Date.now()
    // chờ tới trang callbox tối đa 3 phút (đăng nhập lại), sau đó gửi trong SEND_WINDOW_MS
    if ((p.arrivedAt && now - p.arrivedAt > SEND_WINDOW_MS) || now - p.queuedAt > 180000) return stopPending('timeout')
    if (!onCallbox()) return
    if (!p.arrivedAt) p.arrivedAt = now
    webViewRef.current?.injectJavaScript(
      `window.__OMNIBOX_PENDING_CALL__ = ${JSON.stringify(p.number)}; ${doSendDatatoWebView({ phoneNumber: p.number })}; true;`)
  }
  const queuePhone = (n: string) => {
    pendingSend.current = { number: n, arrivedAt: 0, queuedAt: Date.now() }
    setPendingJs(`window.__OMNIBOX_PENDING_CALL__ = ${JSON.stringify(n)}; true;`)
    flushPending()
  }
  useEffect(() => {
    const t = setInterval(flushPending, 1000)
    return () => clearInterval(t)
  }, [])
  // Click-to-call (link tel: / yêu cầu gọi từ app khác, web): hỏi Internet (callbox) hay SIM – components/CallChooser.tsx
  const [callRequest, setCallRequest] = useState('')
  const lastRequest = useRef({ number: '', at: 0 })
  const onCallRequest = (raw: any) => {
    const n = normalizePhone(raw)
    if (!n) return
    // cùng một yêu cầu có thể tới 2 đường (Linking + pendingCall / sự kiện iOS) → bỏ trùng trong 5 giây
    const now = Date.now()
    if (lastRequest.current.number === n && now - lastRequest.current.at < 5000) return
    lastRequest.current = { number: n, at: now }
    setItem('pendingCall', '')
    // Không gửi số điện thoại lên Firebase – chỉ loại sự kiện
    track('call_request')
    markReady() // tắt màn khởi động ngay để hộp chọn hiện liền (callbox vẫn tải phía dưới)
    if (!flag('call_chooser_enabled')) {
      // Remote Config tắt hộp chọn → chuyển thẳng số vào callbox (gọi qua Internet)
      setPhoneNumber('')
      setPhoneNumber(n)
      setItem(gConst.PHONE_NUMBER, n)
      queuePhone(n)
      track('call_choice', { method: 'internet', chooser: 'off' })
      return
    }
    setCallRequest(n)
  }
  const chooseInternet = () => {
    track('call_choice', { method: 'internet' })
    const n = callRequest
    setCallRequest('')
    setPhoneNumber('')
    setPhoneNumber(n) // → updatePhoneNumToCallbox: gửi số vào callbox, người dùng tự bấm gọi trên web app
    setItem(gConst.PHONE_NUMBER, n)
    queuePhone(n) // gửi lại tới khi callbox nhận (xem "Gửi số vào callbox chắc chắn tới nơi")
  }
  const chooseSim = async () => {
    track('call_choice', { method: 'sim' })
    const n = callRequest
    setCallRequest('')
    await callWithSim(n)
  }
  const [contacts, setContacts] = useState([])


  const webViewRef: any = useRef(null);

  const customHeaders = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; Android SDK built for x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/74.0.3729.185 Mobile Safari/537.36',
  };

  const appState = useRef(AppState.currentState);
  const setAppStateVisible = useState(appState.current)[1];

  useEffect(() => {
    const cleanupFunction = AppStateModule(appState, setAppStateVisible, webViewRef);

    return () => {
      cleanupFunction();
    };
  }, [appState, setAppStateVisible, webViewRef]);
  // -----------------------------------------------------------------------------------

  // Phiên bản + yêu cầu cập nhật khi store có bản mới (khởi động và mỗi lần quay lại foreground)
  useEffect(() => {
    getAppInfo().then(info => {
      appInfoRef.current = info;
      setVersionLabel(formatVersion(info));
    });
    checkForUpdate();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') checkForUpdate();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {

    initPhoneNumber();
    // Quyền micro/Bluetooth: xin ở màn cấp quyền (components/Boot.tsx), không xin chồng lúc khởi động.
    // Không còn thông báo / badge (1.1.0): native xoá thông báo cũ + badge mỗi lần mở app (MainActivity, SceneDelegate)


    if (Platform.OS === gConst.IOS) {
      // code for iOS
    }

  }, []);

  // -----------------------------------------------------------------------------------

  useEffect(() => {
    // Add a listener to handle receive phone number from native ( IOS )

    const sub = eventEmitter?.addListener('continueUserActivity', (event: any) => {
      if (event?.phoneNumber) {
        onCallRequest(event.phoneNumber);
      }
    });

    updatePhoneNumToCallbox()
    return () => sub?.remove();
  }, [phoneNumber]);

  // -----------------------------------------------------------------------------------

  useEffect(() => {

    // Add a listener to handle incoming deep links

    Linking.getInitialURL().then((url: any) => {


      console.log('Initial url is: ' + url);
      if (url) {
        // tel:… (Android ACTION_VIEW/DIAL từ PowerApp, trình duyệt) hoặc gcalls://… → hỏi Internet / SIM
        onCallRequest(url);
      }
    }).catch(err => console.error('An error occurred', err));

    // iOS khởi động lạnh / yêu cầu tới lúc app còn ở màn khởi động–điều khoản: SceneDelegate lưu pendingCall
    getItem('pendingCall').then(p => p && onCallRequest(p));

    const linkSub = Linking.addEventListener('url', (event) => {
      // console.log('Linking.addEventListener', event);
      if (event.url) {
        // get phone number from tel: link
        onCallRequest(event.url);
      }
    });

    // iOS: app đang chạy nền, bấm tel: → native lưu pendingCall rồi đưa app lên. Đọc lại mỗi lần app active để
    // không phụ thuộc duy nhất vào sự kiện Linking (trùng thì onCallRequest tự bỏ trong 5 giây)
    const stateSub = AppState.addEventListener('change', s => {
      if (s === 'active') getItem('pendingCall').then(p => p && onCallRequest(p));
    });

          return () => {
            linkSub.remove();
            stateSub.remove();
          };
    
  }, []);


  // -----------------------------------------------------------------------------------


  useEffect(() => {


    if (Platform.OS === gConst.ANDROID) {
      // RN 0.77+: BackHandler.removeEventListener đã bị gỡ – dùng subscription.remove()
      const backSub = BackHandler.addEventListener('hardwareBackPress', onAndroidBackPress);
      return () => backSub.remove();
    }


  }, []);
  // -----------------------------------------------------------------------------------

  function doShowSpinner() {
    setVisible(true)
  }

  function doHideSpinner() {
    setVisible(false)
    updatePhoneNumToCallbox();
  }

  // -----------------------------------------------------------------------------------

  const onAndroidBackPress = () => {

    // Handle problem at fogot password page from keycloak 
    if (!webViewRef.current) return false
    if (webViewRef.current.canGoBack) {
      webViewRef.current.goBack();
      return true

    } else {

      webViewRef.current?.injectJavaScript(`window.location.href = '${uri}';`);
      return true

    }
  };
  // -----------------------------------------------------------------------------------

  // Gửi số (đã chuẩn hoá bằng utils/phone.js khi nhận) vào callbox
  const updatePhoneNumToCallbox = () => {
    if (!phoneNumber) return
    webViewRef.current?.injectJavaScript(doSendDatatoWebView({ phoneNumber: phoneNumber }));
  };

  // -----------------------------------------------------------------------------------

  async function initPhoneNumber() {

    let result = ""

    if (Platform.OS === 'ios') {
      // code for iOS
      result = await getDataFromStorageIos(gConst.PHONE_NUMBER)
    } else if (Platform.OS === 'android') {
      // code for Android
      result = await getDataFromLocalStorage(gConst.PHONE_NUMBER)
    }

    if (result) {
      setPhoneNumber(normalizePhone(result))
    }
  }

  // -----------------------------------------------------------------------------------

  const doSendDatatoWebView = (pData: any) => {

    pData.isCallBoxFromMobile = true
    pData.os = Platform.OS
    if (appInfoRef.current?.version) {
      pData.appVersion = appInfoRef.current.version
      pData.appBuild = appInfoRef.current.build
    }
    let data = JSON.stringify(pData)


    let string = `window.postMessage(JSON.stringify(${data}))`

    return string
  }

  // -----------------------------------------------------------------------------------

  const setKeycloakAutoFill = async (url: any) => {
    if (url.startsWith('https://auth.gcalls')) {


      let userName = ''
      let password = ''

      if (Platform.OS == gConst.ANDROID) {

        userName = await getDataFromLocalStorage("username");
        password = await getDataFromLocalStorage("password")
      }


      if (Platform.OS == gConst.IOS) {
        userName = await getDataFromStorageIos("username");
        password = await getDataFromStorageIos("password")
      }

      if (!userName && !password) {
        userName = ''
        password = ''

      }
      const injectScript = `
        (function() {
          const userName = document.getElementById('username');
          if (userName) {
            userName.value = '${userName}'; // Replace 'YourValue' with the desired value
          }


          const password = document.getElementById('password');
          if (password) {
            password.value = '${password}'; // Replace 'YourValue' with the desired value
          }
        })();
      `;

      if (webViewRef.current) {
        webViewRef.current?.injectJavaScript(injectScript);
      }

      return false; // Prevent the WebView from navigating to urls
    }

    return true; // Allow navigation to other URLs
  };


  // -----------------------------------------------------------------------------------

  const handleKeyloakOnClick = (url: any) => {

    // Note : get field value by inject Js code to html then send back to reactnative and save info to local storage

    if (url.startsWith('https://auth.gcalls')) {

      const injectScript = `
        (function() {
          const loginButton = document.getElementById('kc-login');
  
          if (loginButton) {
            // Perform your action when the user clicks on the kc-login button
            loginButton.addEventListener('click', function() {
              const username = document.getElementById('username');
              const password = document.getElementById('password');

              if (username && password) {
                const usernameValue = username.value;
                const passwordValue = password.value;

                // Save username and password to local storage
                // Save username and password to local storage using React Native function
                window.ReactNativeWebView.postMessage(JSON.stringify({type: 'LOGIN', key: 'username', value: usernameValue }));
                window.ReactNativeWebView.postMessage(JSON.stringify({type: 'LOGIN',key: 'password', value: passwordValue }));
              }
            });
          }

 
          const hrefElement = document.querySelector('#gcalls-header > a');
    
          // Check if the anchor element exists
          if (hrefElement) {
            // Remove the href attribute
            hrefElement.removeAttribute('href');
          }

        })();
        `
        ;

      if (webViewRef.current) {
        webViewRef.current?.injectJavaScript(injectScript);
      }
    }
  }
  // -----------------------------------------------------------------------------------


  const handleOpenCallButton = (url : any) => {
    if (url.startsWith('https://gcalls')) {
      const injectScript = `
        (function() {
          const targetElement = document.querySelector('body > div.smart-gcalls.bottom-right > span');
          
          if (targetElement) {
            // Modify the target element as needed
            // targetElement.style.backgroundColor = 'blue';
            targetElement.classList.add('smart-gcalls-tooltip', 'active-gcalls-toooltip');
            
            // Example: Add a click event listener to the target element
            // targetElement.addEventListener('click', function() {
            //   const className = targetElement.className;
            //   alert('Element Clicked. Class Name: ' + className);
            // });
          }
        })();
      `;

      if (webViewRef.current) {
        webViewRef.current?.injectJavaScript(injectScript);
      }
    }
  };


  // -----------------------------------------------------------------------------------

  function onNavigationStateChange(webViewState: any) {
    // url change from webview
    // Auto fill at keyloak page
    let url = webViewState?.url
    currentUrl.current = url || ''
    handleKeyloakOnClick(url);
    setKeycloakAutoFill(url);
    handleOpenCallButton(url);
  }


  const onSwipeLeft = () => {
    // console.log('left')
  };

  const onSwipeRight = () => {
    // console.log('right')
    webViewRef.current?.injectJavaScript(`window.location.href = '${uri}';`);


  };

  // -----------------------------------------------------------------------------------

  return (
    <SafeAreaProvider>
    <SafeAreaView style={{
      flex: 1,
      backgroundColor: '#673ab7',
    }}>


      <GestureRecognizer
        onSwipeLeft={onSwipeLeft}
        onSwipeRight={onSwipeRight}
        config={{
          velocityThreshold: 0.3,
          directionalOffsetThreshold: 80,
        }}
        style={{
          flex: 1,
  
        }}>




        <Spinner
          visible={isVisible}
          textContent={versionLabel ? `Loading...\n${versionLabel}` : 'Loading...'}
          textStyle={{ color: '#FFF' }}
        />

        <WebView
          // injectedJavaScriptBeforeContentLoaded={`
          //   window.onerror = function(message, sourcefile, lineno, colno, error) {
          //     alert("Message: " + message + " - Source: " + sourcefile + " Line: " + lineno + ":" + colno);
          //     return true;
          //   };
          //   true;
          // `}
          ref={(ref: any) => webViewRef.current = ref}
          style={{
            flex: 1,
        
          }}

          headers={customHeaders}
          javaScriptCanOpenWindowsAutomatically={true}
          injectedJavaScript={doSendDatatoWebView({ phoneNumber: phoneNumber }).toString()}
          onMessage={(e: any) => {
            // callbox xác nhận đã nhận số → thôi gửi lại
            try {
              if (JSON.parse(e?.nativeEvent?.data)?.type === 'PHONE_RECEIVED') return stopPending('ack')
            } catch (err) {}
            handleWebViewMessage(e)
          }}
          injectedJavaScriptBeforeContentLoaded={pendingJs}
          onTouchStart={() => {
            // người dùng bắt đầu thao tác trên callbox (có thể đang sửa số) → không ghi đè nữa
            const p = pendingSend.current
            if (p?.arrivedAt && onCallbox() && Date.now() - p.arrivedAt > TOUCH_GRACE_MS) stopPending('touch')
          }}
          sharedCookiesEnabled={true}
          scrollEnabled={false}
          source={{
            uri:
              uri,
          }}
          key={webKey}
          onLoadStart={() => (readySent.current ? doShowSpinner() : null)}
          onLoad={() => (doHideSpinner())}
          onLoadEnd={(e: any) => {
            if (e?.nativeEvent?.url) currentUrl.current = e.nativeEvent.url
            markReady()
            flushPending()
          }}
          onError={(e: any) => {
            reportError(new Error(`WebView: ${e?.nativeEvent?.description || 'load error'}`), 'callbox_load_error')
            track('callbox_load_error')
            setVisible(false)
            setLoadError(true)
            markReady()
          }}
          // iOS: tiến trình nội dung WKWebView bị dừng (nền lâu / thiếu RAM) → tải lại thay vì để màn trống
          onContentProcessDidTerminate={() => {
            reportError(new Error('WKWebView content process terminated'), 'webview_content_terminated')
            webViewRef.current?.reload()
          }}
          // iOS: micro đã cấp ở màn cấp quyền → WKWebView không hỏi lại theo từng trang
          mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
          onNavigationStateChange={onNavigationStateChange}
          useWebKit={true}
          scalesPageToFit={true}
          originWhitelist={['*']}
          domStorageEnabled={true}
          javaScriptEnabled={true}
          injectedJavaScriptForMainFrameOnly={false}
          thirdPartyCookiesEnabled={true}
          allowFileAccessFromFileURLs={true}
          allowUniversalAccessFromFileURLs={true}
          allowFileAccess={true}
          mixedContentMode={'compatibility'}
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback={true}
          cacheEnabled={true}
          // Android: tiến trình render của WebView bị hệ thống dừng (thiếu RAM khi app nằm nền) → dựng lại WebView.
          // Không xử lý thì WebView chết để lại màn đen; trên một số máy hệ thống còn dừng luôn app.
          onRenderProcessGone={syntheticEvent => {
            console.warn('WebView render process gone, didCrash=', syntheticEvent.nativeEvent.didCrash);
            reportError(new Error(`WebView render process gone, didCrash=${syntheticEvent.nativeEvent.didCrash}`), 'webview_render_gone');
            setVisible(false)
            setWebKey(k => k + 1)
          }}
        />
        {callRequest ? (
          <CallChooser
            number={callRequest}
            onInternet={chooseInternet}
            onSim={chooseSim}
            onCancel={() => {
              track('call_choice', { method: 'cancel' })
              setCallRequest('')
            }}
          />
        ) : null}
        {loadError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>{vi ? 'Không kết nối được tổng đài' : 'Could not reach the call center'}</Text>
            <Text style={styles.errorText}>{vi ? 'Kiểm tra kết nối mạng rồi thử lại.' : 'Check your connection and try again.'}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.retryButton}
              onPress={() => {
                setLoadError(false)
                setWebKey(k => k + 1)
              }}>
              <Text style={styles.retryText}>{vi ? 'Thử lại' : 'Retry'}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {/* Nhãn phiên bản luôn hiện, đè lên callbox ở góc dưới trái (góc dưới phải là nút gọi của callbox);
            pointerEvents="none" để không chặn thao tác trên trang */}
        {versionLabel ? (
          <View pointerEvents="none" style={styles.versionBadge}>
            <Text style={styles.versionText}>{versionLabel.replace('Omnibox ', 'v')}</Text>
          </View>
        ) : null}
      </GestureRecognizer>
    </SafeAreaView>
    </SafeAreaProvider>);
}


const vi = (() => {
  try {
    return /^vi/i.test(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch (e) {
    return false;
  }
})();

const styles = StyleSheet.create({
  errorBox: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: { fontSize: 18, fontWeight: '700', color: '#1f1b2e', textAlign: 'center' },
  errorText: { fontSize: 15, color: '#615b73', textAlign: 'center', marginTop: 8, marginBottom: 20 },
  retryButton: { backgroundColor: '#673ab7', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 40 },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  versionBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(30, 20, 60, 0.45)',
  },
  versionText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },
  sectionContainer: {
    marginTop: 32,
    paddingHorizontal: 24,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: '600',
  },
  sectionDescription: {
    marginTop: 8,
    fontSize: 18,
    fontWeight: '400',
  },
  highlight: {
    fontWeight: '700',
  },
});


export default App;
