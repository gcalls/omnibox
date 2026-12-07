/**
 * callpackAdapter – lớp tương thích: giữ nguyên API của SDK cũ `@devops_gcalls/gcalls-web-sdk` (Calllog 1.1.38,
 * JsSIP + PouchDB build chung vào callbox) nhưng chạy trên sdk-callpack mới tải từ CDN (sdk.gcalls.co).
 *
 *   public/index.html   <script src="%REACT_APP_SDK_CALLPACK_URL%"></script>   → window.Callpack
 *   jssip.js / firestore.js được sdk-callpack tự nạp từ cùng thư mục CDN khi cần (không build vào callbox).
 *
 * Giữ nguyên cho components/index.tsx:
 *   setConfiguration({ sip, proxy, password, sockets }), setEventHandlers(handlers), setSocketEventHandlers(handlers),
 *   register(), unregister(), isConnected(), isRegistered(), call(), answer(), terminate(), transfer(), sendDTMF(),
 *   muteCalls(), unmuteCalls(), setSipHeaders(), logSip, insertCalllog(record).
 *   eventHandlers.functions: setNumber, setStatus, saveLog(logData), recordHost, userInfo, handleApiHook.
 *
 * Khác SDK cũ:
 *   - insertCalllog() ghi vào Firestore (collection theo SIP domain, xem firestoreCalllogs.js) thay cho PouchDB/CouchDB.
 *   - Âm thanh phía kia do eventHandlers.onTrack của callbox phát (sdk-callpack đặt audio: false để không phát 2 lần).
 */
import { calllogCollection } from './firestoreCalllogs';

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
const EVENT = {
  INCOMING: 'incoming',
  OUTGOING: 'outgoing',
  PROGRESS: 'progress',
  FAILED: 'failed',
  ENDED: 'ended',
  CONFIRMED: 'confirmed',
  ACCEPTED: 'accepted',
  ONTRACK: 'onTrack',
};

const waitFor = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const millisToSeconds = (ms) => Math.round(ms / 1000);

/** Giá trị sau "name:" trên dòng đầu tiên chứa name (cách SDK cũ đọc header từ tin SIP thô). */
function sipField(data, name) {
  const at = data.indexOf(name);
  if (at < 0) return '';
  const rest = data.substring(at);
  const end = rest.indexOf('\n');
  return rest.substring(rest.indexOf(':') + 1, end < 0 ? undefined : end).trim();
}

/** Trạng thái call log khi cuộc gọi thất bại (giống checkStatus của SDK cũ). */
export function checkStatus(reason, direction) {
  switch (String(reason || '').toLowerCase()) {
    case 'not found':
      return 'wrong-number';
    case 'unavailable':
      return 'no-answer';
    case 'busy':
      return 'busy';
    case 'canceled':
      return direction === 'incoming' ? 'missed' : 'canceled';
    case 'rejected':
      return 'rejected';
    default:
      return 'canceled';
  }
}

function emptyLogSip(wss = '') {
  return { direction: '', start: Date.now(), source: '', destination: '', flowid: '', call_id: '', display_name: null, DID: '', wss };
}

function headerValue(request, name) {
  try {
    const h = request && request.headers && request.headers[name];
    return h && h[0] ? h[0].raw : '';
  } catch (error) {
    return '';
  }
}

export default class Calllog {
  constructor(options = {}) {
    this.options = { configuration: null, eventHandlers: null, mediaConstraints: { audio: true, video: false }, socketEventHandlers: null, modules: null, ...options };
    this.debugMode = process.env.NODE_ENV !== 'production';
    this.logSip = emptyLogSip();
    this.sipHeaders = {};
    this.startAnswer = null;
    this.phone = null;
    if (!window.Callpack) {
      // Thẻ <script> sdk-callpack trong public/index.html chưa nạp được (mạng / CDN): báo rõ thay vì lỗi mơ hồ khi gọi
      console.error('[callbox] sdk-callpack chưa nạp được từ', process.env.REACT_APP_SDK_CALLPACK_URL);
    }
  }

  log(...args) {
    if (this.debugMode) console.log('[callpack]', ...args);
  }

  // ------------------------------------------------------------------ cấu hình
  setConfiguration(configuration) {
    this.options.configuration = configuration;
    return true;
  }

  setEventHandlers(eventHandlers) {
    this.options.eventHandlers = eventHandlers || {};
    return true;
  }

  setSocketEventHandlers(handlers) {
    this.options.socketEventHandlers = handlers || {};
    return true;
  }

  setMediaConstraints(mediaConstraints) {
    this.options.mediaConstraints = mediaConstraints;
    return true;
  }

  setDatabaseConfigurations() {
    return true; // PouchDB / CouchDB đã bỏ: call log ghi Firestore (insertCalllog)
  }

  setModules(modules) {
    this.options.modules = modules;
  }

  setSipHeaders(headers) {
    this.sipHeaders = headers || {};
  }

  enableDebugMode(on) {
    return (this.debugMode = !!on);
  }

  // ------------------------------------------------------------------ đăng ký SIP
  /** Tạo UA mới theo configuration hiện tại, kết nối WebSocket và REGISTER (như SDK cũ). */
  async register() {
    const c = this.options.configuration;
    if (!c || !this.options.eventHandlers) throw new TypeError('Not enough arguments');
    if (!window.Callpack) throw new Error('sdk-callpack chưa được nạp (REACT_APP_SDK_CALLPACK_URL)');
    if (this.phone) this.phone.destroy();

    const sockets = [].concat(c.sockets || []).filter(Boolean);
    const JsSIP = await this._jssip();
    const phone = new window.Callpack({
      sip: {
        uri: `sip:${c.sip}@${c.proxy}`,
        password: c.password,
        sockets: sockets.map((url) => this._socket(JsSIP, url)),
        iceServers: ICE,
        // Contact giống SDK cũ (tổng đài đang nhận đúng dạng này)
        ua: { contact_uri: `sip:${c.sip}@${Date.now()}-${c.proxy}` },
      },
      media: this.options.mediaConstraints || { audio: true, video: false },
      audio: false, // callbox tự phát âm thanh trong eventHandlers.onTrack
      storage: calllogCollection(c),
      calllog: { autoSave: false }, // callbox ghi call log của riêng nó qua insertCalllog()
      libs: { JsSIP },
      debug: this.debugMode,
    });
    this._wire(phone);
    this.phone = phone;
    await phone.start();
    return true;
  }

  unregister(options) {
    try {
      if (this.phone) {
        this.phone.unregister(options);
        this.phone.stop();
      }
    } catch (error) {
      this.log('unregister', error);
    }
  }

  isConnected() {
    return !!this.phone && this.phone.isConnected();
  }

  isRegistered() {
    return !!this.phone && this.phone.isRegistered();
  }

  // ------------------------------------------------------------------ cuộc gọi
  call(phoneNumber) {
    if (!this.phone) return false;
    const h = this.sipHeaders || {};
    const extraHeaders = [];
    if (h.integratorId) extraHeaders.push(`X-Integrator-ID: ${h.integratorId}`);
    if (h.userId) extraHeaders.push(`X-G-UID: ${h.userId}`);
    if (h.email) extraHeaders.push(`X-G-Email: ${h.email}`);
    if (h.regionCode) extraHeaders.push(`X-Region-Code: ${h.regionCode}`);
    if (h.hotlineCallout) extraHeaders.push(`X-Hotline-Callout: ${h.hotlineCallout}`);
    this.phone.call(String(phoneNumber), { extraHeaders, pcConfig: { iceServers: ICE } });
    return true;
  }

  answer() {
    try {
      if (this.phone) this.phone.answer({ pcConfig: { iceServers: ICE } });
    } catch (error) {
      this.log('answer', error);
    }
  }

  terminate() {
    try {
      const ua = this.phone && this.phone.getUA();
      if (ua) ua.terminateSessions();
    } catch (error) {
      this.log('terminate', error);
    }
  }

  transfer(phoneNumber, callback) {
    if (callback) callback();
    if (!this.phone || !this.phone.getSession()) return false;
    this.phone.transfer(phoneNumber);
    return true;
  }

  sendDTMF(value) {
    if (this.phone && this.phone.getSession()) this.phone.sendDTMF(value);
  }

  muteCalls() {
    if (this.phone) this.phone.mute();
  }

  unmuteCalls() {
    if (this.phone) this.phone.unmute();
  }

  /** Ghi một call log (logData của callbox) vào Firestore. Không có Firestore: bỏ qua, trả null. */
  async insertCalllog(data) {
    if (!this.phone || !data) return null;
    const record = { ...data, _id: String(data._id || data.call_id || `${Date.now()}`) };
    try {
      return await this.phone.saveCalllog(record);
    } catch (error) {
      this.log('insertCalllog', error);
      throw error;
    }
  }

  // ------------------------------------------------------------------ bên trong
  async _jssip() {
    if (window.JsSIP) return window.JsSIP;
    // jssip.js nằm cùng thư mục CDN với sdk-callpack.js
    const base = String(process.env.REACT_APP_SDK_CALLPACK_URL || '').replace(/[^/]*(?:[?#].*)?$/, '');
    await new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = `${base}jssip.js`;
      el.onload = resolve;
      el.onerror = () => reject(new Error(`Không nạp được ${el.src}`));
      document.head.appendChild(el);
    });
    return window.JsSIP;
  }

  /** WebSocketInterface có hook onMessage / onClose / onOpen như SDK cũ (đọc header tuỳ biến từ tin SIP thô). */
  _socket(JsSIP, url) {
    const socket = new JsSIP.WebSocketInterface(url);
    const self = this;
    socket._onMessage = function onMessage(e) {
      this.ondata(e.data);
      self._onSocketMessage(e);
    };
    socket._onClose = function onClose(e) {
      this.ondisconnect(!e.wasClean, e.code, e.reason);
      const h = self.options.socketEventHandlers;
      if (h && h.onClose) h.onClose(e);
    };
    socket._onOpen = function onOpen(e) {
      this.onconnect();
      const h = self.options.socketEventHandlers;
      if (h && h.onOpen) h.onOpen(e);
    };
    return socket;
  }

  _onSocketMessage(e) {
    const h = this.options.socketEventHandlers || {};
    try {
      if (e.origin && e.origin.includes('wss://')) this.logSip.wss = e.origin.split('wss://')[1].split('/')[0];
    } catch (error) {
      /* ignore */
    }
    if (h.onMessage) h.onMessage(e);
    const data = typeof e.data === 'string' ? e.data : '';
    if (!data) return;
    const sipType = data.substring(0, data.indexOf(' ')).trim();
    const recordHost = this._functions().recordHost || '';
    // Thứ tự đọc giống SDK cũ: 'hotline' khớp cả 'hotline_outbound', 'recordings_url' khớp cả 'playing_recordings_url'
    if (sipType === 'INVITE' && data.indexOf('press') >= 0) localStorage.setItem('press', sipField(data, 'press'));
    if (sipType === 'INVITE' && data.indexOf('hotline') >= 0) localStorage.setItem('hotline', sipField(data, 'hotline'));
    const uuid = data.indexOf('uuid') >= 0 ? sipField(data, 'uuid') : '';
    if (uuid) localStorage.setItem('uuid', uuid);
    if (data.indexOf('recordings_url') >= 0) {
      let url = sipField(data, 'recordings_url');
      if (url.length > 250) url = recordHost ? `https://${recordHost}/app/xml_cdr/download.php?id=${uuid}` : '';
      localStorage.setItem('recordings_url', url);
    }
    if (data.indexOf('playing_recordings_url') >= 0) {
      let url = sipField(data, 'playing_recordings_url');
      if (url.length > 250) url = recordHost ? `https://${recordHost}/app/xml_cdr/play.php?id=${uuid}` : '';
      localStorage.setItem('playing_recordings_url', url);
    }
    if (data.indexOf('hotline_outbound') >= 0) localStorage.setItem('hotline_outbound', sipField(data, 'hotline_outbound'));
  }

  _functions() {
    return (this.options.eventHandlers && this.options.eventHandlers.functions) || {};
  }

  _handler(name) {
    const h = this.options.eventHandlers && this.options.eventHandlers[name];
    return typeof h === 'function' ? h : null;
  }

  /** Webhook theo sự kiện cấu hình ở integrator (modules.apiHook.config.callEvents) – như modules.webHook cũ. */
  _hook(calllog, eventType) {
    let config = null;
    try {
      config = this.options.modules.apiHook.config;
    } catch (error) {
      return;
    }
    const apiHook = this._functions().handleApiHook;
    if (!config || !Array.isArray(config.callEvents) || !apiHook) return;
    const payload = { ...calllog, eventType };
    try {
      if (this.options.modules.userInfo) {
        payload.email = this.options.modules.userInfo.email;
        payload.idAgent = this.options.modules.userInfo.idUser;
      }
    } catch (error) {
      /* ignore */
    }
    config.callEvents.forEach((hook) => {
      if (hook.hookUrl) payload.hookUrl = hook.hookUrl;
      if (hook.eventType === eventType) apiHook(payload);
    });
  }

  _resetLogSipLater() {
    setTimeout(() => {
      localStorage.removeItem('hotline');
      localStorage.removeItem('press');
      this.logSip = emptyLogSip(this.logSip.wss);
    }, 1000);
  }

  _baseLog(status, end, e) {
    const userInfo = this._functions().userInfo || {};
    const s = this.logSip;
    return {
      email: userInfo.Email,
      status,
      start: s.start,
      end,
      duration: 0,
      direction: s.direction,
      source: s.source,
      destination: s.destination,
      phone: s.display_name,
      sip_uri: `${userInfo.GcallsExtension}@${userInfo.GcallsProxy}`,
      call_id: s.call_id,
      flowid: s.flowid,
      uuid: '',
      reason: e && e.originator ? e.originator : '',
      wss: s.wss,
      recordings_url: '',
      playing_recordings_url: '',
      hotline: '',
      press: s.direction === 'incoming' && localStorage.getItem('press') ? localStorage.getItem('press') : '',
    };
  }

  _wire(phone) {
    const fn = () => this._functions();

    phone.on('registered', (e) => this._handler('registered') && this._handler('registered')(e));
    phone.on('unregistered', (e) => this._handler('unregistered') && this._handler('unregistered')(e));
    phone.on('registrationFailed', (e) => this._handler('registrationFailed') && this._handler('registrationFailed')(e));

    const started = (session, request, direction) => {
      const local = session.local_identity.uri;
      const { uri } = session.remote_identity;
      const displayName = uri.user || session.remote_identity.display_name;
      let callId = request ? request.call_id : '';
      if (direction === 'incoming') callId = headerValue(request, 'Gcallid') || headerValue(request, 'X-Gcallid') || callId;
      const xdid = direction === 'incoming' && headerValue(request, 'X-Did') ? `Your number: ${headerValue(request, 'X-Did')}` : '';
      this.logSip = {
        ...this.logSip,
        start: Date.now(),
        direction,
        source: `${local.user}@${local.host}`,
        destination: displayName,
        call_id: callId,
        flowid: direction === 'incoming' ? headerValue(request, 'Flowid') : '',
        DID: xdid,
        display_name: displayName,
      };
      this.startAnswer = Date.now();
      return { session, request, originator: direction === 'incoming' ? 'remote' : 'local' };
    };

    phone.on('incoming', (session, request) => {
      const e = started(session, request, 'incoming');
      if (fn().setNumber) fn().setNumber(this.logSip.display_name);
      const h = this._handler('incoming');
      if (h) h(e, session);
      session.on('peerconnection', (data) => {
        data.peerconnection.addEventListener('track', (ev) => this._track(ev, session));
      });
      this._hook(this.logSip, EVENT.INCOMING);
    });

    phone.on('outgoing', (session, request) => {
      const e = started(session, request, 'outgoing');
      const h = this._handler('outgoing');
      if (h) h(e, session);
      if (session.connection) session.connection.addEventListener('track', (ev) => this._track(ev, session));
      this._hook(this.logSip, EVENT.OUTGOING);
    });

    phone.on('progress', (e, session) => {
      const h = this._handler('progress');
      if (h) h(e, session);
      if (fn().setStatus) fn().setStatus('Calling');
      this._hook(this.logSip, EVENT.PROGRESS);
    });

    phone.on('accepted', (e, session) => {
      this.startAnswer = Date.now();
      const h = this._handler('accepted');
      if (h) h(e, session);
      this._hook(this.logSip, EVENT.ACCEPTED);
    });

    phone.on('confirmed', (e, session) => {
      this.startAnswer = Date.now();
      const h = this._handler('confirmed');
      if (h) h(e, session);
      if (fn().setStatus) fn().setStatus('Confirm');
      this._hook(this.logSip, EVENT.CONFIRMED);
    });

    phone.on('failed', (e, session) => {
      const h = this._handler('failed');
      if (h) h(e, session);
      if (fn().setStatus) fn().setStatus(e.cause);
      const logData = this._baseLog(checkStatus(e.cause, this.logSip.direction), Date.now(), e);
      if (this.logSip.direction === 'incoming' && localStorage.getItem('hotline')) logData.hotline = localStorage.getItem('hotline');
      if (fn().saveLog) fn().saveLog(logData);
      this._hook(logData, EVENT.FAILED);
      this._resetLogSipLater();
    });

    phone.on('ended', async (e, session) => {
      const h = this._handler('ended');
      if (h) h(e, session);
      if (fn().setStatus) fn().setStatus('Ended');
      const s = this.logSip;
      const end = Date.now();
      const logData = {
        ...this._baseLog(s.direction === 'outgoing' ? 'connected' : 'success', end, e),
        duration: millisToSeconds(end - (this.startAnswer || end)),
        hotline:
          s.direction === 'incoming' ? localStorage.getItem('hotline') || '' : localStorage.getItem('hotline_outbound') || '',
        answer: this.startAnswer,
      };
      const recordDomain = fn().recordHost || '';
      const fixHost = (url) => (recordDomain ? url.replace('gc.tel4vn.com', recordDomain) : url);
      if (e.originator === 'remote' && e.message && e.message.data) {
        // BYE từ tổng đài mang uuid / recordings_url / playing_recordings_url / hotline_outbound
        const data = e.message.data;
        const uuid = sipField(data, 'uuid');
        if (uuid) logData.uuid = uuid;
        if (data.indexOf('recordings_url') >= 0) {
          let url = sipField(data, 'recordings_url');
          if (url.length > 250) url = recordDomain ? `https://${recordDomain}/app/xml_cdr/download.php?id=${uuid}` : '';
          if (url) logData.recordings_url = fixHost(url);
        }
        if (data.indexOf('playing_recordings_url') >= 0) {
          let url = sipField(data, 'playing_recordings_url');
          if (url.length > 250) url = recordDomain ? `https://${recordDomain}/app/xml_cdr/play.php?id=${uuid}` : '';
          if (url) {
            logData.playing_recordings_url = fixHost(url);
            logData.recordUrl = fixHost(url);
          }
        }
        if (s.direction === 'outgoing' && data.indexOf('hotline_outbound') >= 0) {
          const hotline = sipField(data, 'hotline_outbound');
          if (hotline) logData.hotline = hotline;
        }
      } else {
        // Mình cúp máy: thông tin ghi âm đến sau qua tin SIP khác (đã lưu localStorage ở _onSocketMessage)
        await waitFor(2000);
        const uuid = localStorage.getItem('uuid');
        const recordings = fixHost(localStorage.getItem('recordings_url') || '');
        const playing = fixHost(localStorage.getItem('playing_recordings_url') || '');
        if (uuid) {
          logData.uuid = uuid;
          logData.recordings_url = recordings || (recordDomain ? `https://${recordDomain}/app/xml_cdr/download.php?id=${uuid}` : '');
          logData.playing_recordings_url = playing || (recordDomain ? `https://${recordDomain}/app/xml_cdr/play.php?id=${uuid}` : '');
          logData.recordUrl = logData.playing_recordings_url;
        }
        if (s.direction === 'outgoing' && localStorage.getItem('hotline_outbound')) logData.hotline = localStorage.getItem('hotline_outbound');
      }
      if (fn().saveLog) fn().saveLog(logData);
      this._hook(logData, EVENT.ENDED);
      this._resetLogSipLater();
    });
  }

  _track(ev, session) {
    const h = this._handler('onTrack');
    if (h) h(ev, session);
    this._hook(this.logSip, EVENT.ONTRACK);
  }
}
