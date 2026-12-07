import Emitter from './sdk-emitter.js';
import { requireLib, loadScript, LIBRARIES } from './sdk-loader.js';
import { STATUS, statusFromCause, captureHeaders, createCallState, buildRecord } from './sdk-calllog.js';
import { storages, resolveStorage } from './sdk-storage.js';
import { resolveWebhook, sendWebhook } from './sdk-webhook.js';

const DEFAULT_ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302'] }];

const UA_EVENTS = ['connecting', 'connected', 'disconnected', 'registered', 'unregistered', 'registrationFailed'];
const SESSION_EVENTS = ['progress', 'accepted', 'confirmed', 'hold', 'unhold', 'muted', 'unmuted', 'newDTMF', 'refer'];

const defaults = () => ({
  sip: null,
  media: { audio: true, video: false },
  storage: null,
  webhook: null,
  calllog: { autoSave: true, captureHeaders: [], extra: null },
  audio: 'auto',
  libs: null,
  baseUrl: '',
  debug: false,
});

/**
 * Callpack – one SIP phone line in the browser.
 *
 *   const phone = new Callpack({
 *     sip: {
 *       uri: 'sip:101@pbx.example.com',
 *       password: '…',
 *       sockets: ['wss://pbx.example.com:7443'],
 *       displayName, authorizationUser,      // optional
 *       register: true,                      // REGISTER on start (default true)
 *       extraHeaders: ['X-Foo: bar'],        // added to every outgoing call
 *       iceServers: [{ urls: 'stun:…' }],
 *       ua: {},                              // extra JsSIP UA configuration (overrides)
 *     },
 *     media: { audio: true, video: false },
 *     storage: null | { type: 'pouchdb' | 'firestore', … } | adapter,
 *     webhook: null | 'https://…' | { url, headers, method, body: (record) => object },
 *     calllog: { autoSave: true, captureHeaders: ['X-Record-Id'], extra: { agent: 'a1' } },
 *     audio: 'auto' | HTMLAudioElement | false, // where the remote audio is played
 *     libs: { JsSIP, PouchDB, firebase },      // optional, for bundlers
 *     baseUrl: '',                             // optional, folder of jssip.js / pouchdb.js / firestore.js
 *     debug: false,
 *   });
 *   phone.on('incoming', (session) => phone.answer());
 *   await phone.start();
 *   phone.call('0900000000');
 *
 * Events: connecting, connected, disconnected, registered, unregistered, registrationFailed,
 *   incoming, outgoing, progress, accepted, confirmed, ended, failed, hold, unhold, muted, unmuted, newDTMF,
 *   refer, track, message, calllog (record), storage ({ type: 'ready' | 'error', … }),
 *   media ({ type: 'request' | 'granted' | 'denied', error? }), webhook ({ type: 'sent' | 'error', … }), error.
 *
 * Call log: a record is built only when something uses it – a storage, a webhook or an on('calllog')
 * handler. Otherwise no SIP header is captured and nothing is kept per call.
 *
 * Microphone: call requestMedia() from a user click (e.g. a "Connect" button) so the browser shows its
 * permission prompt right away; call() and answer() then reuse that stream. Without it, JsSIP asks for the
 * microphone when the call starts – a pending prompt holds the call silently (nothing is sent to the PBX).
 */
export default class Callpack extends Emitter {
  constructor(options = {}) {
    super();
    this.options = defaults();
    this.ua = null;
    this.session = null;
    this.storage = null;
    this._storagePromise = null;
    this._audio = null;
    this._stream = null;
    this.configure(options);
  }

  /** Change options. SIP changes take effect on the next start(). */
  configure(options = {}) {
    ['sip', 'media', 'audio', 'libs', 'baseUrl', 'debug'].forEach((key) => {
      if (options[key] !== undefined) this.options[key] = options[key];
    });
    if (options.calllog) this.options.calllog = { ...this.options.calllog, ...options.calllog };
    if (options.storage !== undefined) this.setStorage(options.storage);
    if (options.webhook !== undefined) this.options.webhook = resolveWebhook(options.webhook);
    return this;
  }

  // ------------------------------------------------------------------ SIP line

  /** Load JsSIP, connect the WebSocket and REGISTER. Storage connects in the background. */
  async start() {
    const sip = this.options.sip;
    if (!sip || !sip.uri || !sip.sockets || ![].concat(sip.sockets).length) {
      throw new TypeError('options.sip.uri and options.sip.sockets are required');
    }
    if (this.ua) this.stop();
    this._ensureStorage();

    const JsSIP = await this._lib('JsSIP');
    const config = {
      sockets: [].concat(sip.sockets).map((s) => (typeof s === 'string' ? new JsSIP.WebSocketInterface(s) : s)),
      uri: sip.uri,
      password: sip.password,
      display_name: sip.displayName,
      authorization_user: sip.authorizationUser,
      register: sip.register !== false,
      register_expires: sip.registerExpires,
      session_timers: false,
      ...(sip.ua || {}),
    };
    Object.keys(config).forEach((key) => config[key] === undefined && delete config[key]);

    const ua = new JsSIP.UA(config);
    UA_EVENTS.forEach((event) => ua.on(event, (e) => this.emit(event, e)));
    ua.on('newRTCSession', (e) => this._onSession(e));
    ua.on('newMessage', (e) => this.emit('message', e));
    this.ua = ua;
    ua.start();
    return this;
  }

  /** Hang up, unregister and close the WebSocket. */
  stop() {
    const ua = this.ua;
    this.ua = null;
    this.session = null;
    if (ua) {
      try {
        ua.stop();
      } catch (error) {
        this._log('stop failed', error);
      }
    }
    return this;
  }

  register() {
    this._ua().register();
  }

  unregister(options) {
    this._ua().unregister(options);
  }

  isConnected() {
    return !!this.ua && this.ua.isConnected();
  }

  isRegistered() {
    return !!this.ua && this.ua.isRegistered();
  }

  getUA() {
    return this.ua;
  }

  getSession() {
    return this.session;
  }

  // ------------------------------------------------------------------ microphone

  /**
   * Ask for the microphone now (browser permission prompt) and keep the stream for the next calls.
   * Emits media { type: 'request' } then { type: 'granted' } or { type: 'denied', error }.
   * Resolves with the MediaStream; rejects when the user or the browser refuses.
   */
  async requestMedia(constraints) {
    if (this._hasStream()) return this._stream;
    const md = typeof navigator !== 'undefined' && navigator.mediaDevices;
    if (!md || !md.getUserMedia) {
      const error = new Error('getUserMedia is not available (needs HTTPS and a browser with a microphone)');
      this.emit('media', { type: 'denied', error });
      throw error;
    }
    this.emit('media', { type: 'request' });
    try {
      const media = constraints || this.options.media || { audio: true, video: false };
      this._stream = await md.getUserMedia(media);
    } catch (error) {
      this._stream = null;
      this.emit('media', { type: 'denied', error });
      throw error;
    }
    this.emit('media', { type: 'granted', stream: this._stream });
    return this._stream;
  }

  /** true when finished calls produce a record: a storage, a webhook or an on('calllog') handler is set. */
  isCalllogEnabled() {
    return !!this.storage || !!this.options.webhook || !!(this._handlers.calllog && this._handlers.calllog.length);
  }

  /** true when requestMedia() already holds a live microphone stream. */
  hasMedia() {
    return this._hasStream();
  }

  /** Stop the microphone stream kept by requestMedia(). */
  releaseMedia() {
    if (this._stream) this._stream.getTracks().forEach((t) => t.stop());
    this._stream = null;
  }

  // ------------------------------------------------------------------ calls

  /** Call a number or SIP URI. Options: { media, extraHeaders, pcConfig }. */
  call(target, options = {}) {
    const ua = this._ua();
    if (this.session) throw new Error('another call is in progress');
    const sip = this.options.sip || {};
    return ua.call(String(target), {
      mediaConstraints: options.media || this.options.media,
      ...this._mediaStreamOption(options),
      extraHeaders: [].concat(sip.extraHeaders || [], options.extraHeaders || []),
      pcConfig: { iceServers: sip.iceServers || DEFAULT_ICE_SERVERS, ...(options.pcConfig || {}) },
    });
  }

  /** Answer the ringing incoming call. Options: { media, extraHeaders, pcConfig }. */
  answer(options = {}) {
    const session = this.session;
    if (!session || session.direction !== 'incoming') throw new Error('no incoming call to answer');
    const sip = this.options.sip || {};
    session.answer({
      mediaConstraints: options.media || this.options.media,
      ...this._mediaStreamOption(options),
      extraHeaders: options.extraHeaders || [],
      pcConfig: { iceServers: sip.iceServers || DEFAULT_ICE_SERVERS, ...(options.pcConfig || {}) },
    });
  }

  /** Reject the ringing incoming call (486 Busy Here by default). */
  reject(statusCode = 486, reasonPhrase) {
    if (this.session) this.session.terminate({ status_code: statusCode, reason_phrase: reasonPhrase });
  }

  /** End the current call, whatever its state. */
  hangup(options) {
    if (this.session) this.session.terminate(options);
  }

  hold() {
    return !!this.session && this.session.hold();
  }

  unhold() {
    return !!this.session && this.session.unhold();
  }

  /** Mute / unmute the microphone. */
  mute() {
    if (this.session) this.session.mute({ audio: true });
  }

  unmute() {
    if (this.session) this.session.unmute({ audio: true });
  }

  isMuted() {
    return !!this.session && !!this.session.isMuted().audio;
  }

  sendDTMF(tones, options) {
    if (this.session) this.session.sendDTMF(String(tones), options);
  }

  /** Blind transfer (SIP REFER). */
  transfer(target, options) {
    if (!this.session) return false;
    this.session.refer(String(target), options);
    return true;
  }

  // ------------------------------------------------------------------ call log storage

  /** Set, replace or remove (null) the call log storage. Throws on invalid configuration. */
  setStorage(spec) {
    if (this.storage && typeof this.storage.close === 'function') {
      try {
        this.storage.close();
      } catch (error) {
        this._log('storage close failed', error);
      }
    }
    this.storage = resolveStorage(spec, {
      requireLib: (name) => this._lib(name),
      log: (...args) => this._log(...args),
    });
    this.options.storage = spec || null;
    this._storagePromise = null;
    if (this.ua && this.storage) this._ensureStorage();
    return this.storage;
  }

  getStorage() {
    return this.storage;
  }

  /** Save a record (normally done automatically when a call finishes). Resolves null without storage. */
  async saveCalllog(record) {
    const storage = await this._ensureStorage();
    return storage ? storage.save(record) : null;
  }

  async getCalllog(id) {
    const storage = await this._ensureStorage();
    return storage && storage.get ? storage.get(id) : null;
  }

  /** Newest first. */
  async listCalllogs(options) {
    const storage = await this._ensureStorage();
    return storage && storage.list ? storage.list(options) : [];
  }

  /** Mango-style selector, e.g. { direction: 'incoming', status: 'missed' }. */
  async findCalllogs(selector) {
    const storage = await this._ensureStorage();
    return storage && storage.find ? storage.find(selector) : [];
  }

  /** stop() + close storage + remove all handlers. */
  destroy() {
    this.stop();
    this.releaseMedia();
    this.setStorage(null);
    this.off();
  }

  // ------------------------------------------------------------------ internals

  _hasStream() {
    const s = this._stream;
    return !!s && s.getTracks().some((t) => t.readyState !== 'ended');
  }

  /** Reuse the stream from requestMedia() unless the call asks for its own media constraints. */
  _mediaStreamOption(options) {
    if (options.media || !this._hasStream()) return {};
    this._stream.getTracks().forEach((t) => {
      t.enabled = true; // a previous call may have left it muted
    });
    return { mediaStream: this._stream };
  }

  _ua() {
    if (!this.ua) throw new Error('not started: call start() first');
    return this.ua;
  }

  _lib(name) {
    return requireLib(name, { libs: this.options.libs, baseUrl: this.options.baseUrl });
  }

  _log(...args) {
    if (this.options.debug) console.log('[callpack]', ...args);
  }

  /** Connect the storage once; a failure is reported (storage event) and never breaks calling. */
  _ensureStorage() {
    if (!this.storage) return Promise.resolve(null);
    if (!this._storagePromise) {
      const storage = this.storage;
      this._storagePromise = Promise.resolve()
        .then(() => storage.connect())
        .then(
          () => {
            this.emit('storage', { type: 'ready', name: storage.name });
            return storage;
          },
          (error) => {
            this._log('storage connect failed', error);
            this.emit('storage', { type: 'error', name: storage.name, error });
            return null;
          },
        );
    }
    return this._storagePromise;
  }

  _onSession(e) {
    const session = e.session;
    const state = createCallState(session, e.request);
    state.track = this.isCalllogEnabled();
    const names = state.track ? this.options.calllog.captureHeaders : [];
    if (state.track && e.originator === 'remote') captureHeaders(e.request, names, state.headers);

    // One call at a time: a second incoming call is answered 486 and logged as missed
    if (this.session) {
      state.busy = true;
      session.on('failed', (ev) => this._finish(session, state, ev, false));
      session.terminate({ status_code: 486, reason_phrase: 'Busy Here' });
      return;
    }
    this.session = session;

    SESSION_EVENTS.forEach((event) =>
      session.on(event, (ev) => {
        if (event === 'accepted' && !state.answer) state.answer = Date.now();
        if (state.track && (event === 'progress' || event === 'accepted') && ev && ev.response) {
          captureHeaders(ev.response, names, state.headers);
        }
        this.emit(event, ev, session);
      }),
    );
    session.on('confirmed', () => {
      if (!state.answer) state.answer = Date.now();
    });
    session.on('ended', (ev) => {
      this.emit('ended', ev, session);
      this._finish(session, state, ev, true);
    });
    session.on('failed', (ev) => {
      this.emit('failed', ev, session);
      this._finish(session, state, ev, false);
    });

    const watch = (pc) => pc && pc.addEventListener && pc.addEventListener('track', (ev) => this._onTrack(ev, session));
    if (session.connection) watch(session.connection);
    else session.on('peerconnection', (data) => watch(data.peerconnection));

    this.emit(session.direction === 'incoming' ? 'incoming' : 'outgoing', session, e.request);
  }

  _onTrack(ev, session) {
    this.emit('track', ev, session);
    const option = this.options.audio;
    if (option === false || typeof document === 'undefined' || !ev.streams || !ev.streams[0]) return;
    let el = option;
    if (!el || option === 'auto') el = this._audio || (this._audio = document.createElement('audio'));
    el.autoplay = true;
    el.srcObject = ev.streams[0];
    const playing = el.play && el.play();
    if (playing && playing.catch) playing.catch((error) => this._log('remote audio play failed', error));
  }

  _finish(session, state, ev, answered) {
    if (state.done) return null;
    state.done = true;
    if (this.session === session) this.session = null;
    if (!state.track) return null; // no storage, webhook or calllog handler: nothing to record
    if (ev && ev.originator === 'remote' && ev.message) {
      captureHeaders(ev.message, this.options.calllog.captureHeaders, state.headers);
    }
    const cause = (ev && ev.cause) || '';
    let status = statusFromCause(cause, state.direction);
    if (answered) status = STATUS.ANSWERED;
    if (state.busy) status = STATUS.MISSED;
    const record = buildRecord(
      state,
      { end: Date.now(), status, cause: answered ? '' : cause, originator: (ev && ev.originator) || '' },
      this.options.calllog.extra,
    );
    this.emit('calllog', record);
    if (this.options.calllog.autoSave && this.storage) {
      this.saveCalllog(record).catch((error) => {
        this._log('save call log failed', error);
        this.emit('storage', { type: 'error', name: this.storage && this.storage.name, error, record });
      });
    }
    const webhook = this.options.webhook;
    if (webhook) {
      sendWebhook(webhook, record).then(
        (status) => this.emit('webhook', { type: 'sent', status, url: webhook.url, record }),
        (error) => {
          this._log('webhook failed', error);
          this.emit('webhook', { type: 'error', error, url: webhook.url, record });
        },
      );
    }
    return record;
  }
}

Callpack.version = typeof __SDK_VERSION__ !== 'undefined' ? __SDK_VERSION__ : 'dev';
Callpack.STATUS = STATUS;
/** Storage factories by type; add your own: Callpack.storages.mydb = (config, context) => adapter. */
Callpack.storages = storages;
/** Third-party libraries the SDK can load: JsSIP, PouchDB, firebase. */
Callpack.libraries = LIBRARIES;
Callpack.loadScript = loadScript;
