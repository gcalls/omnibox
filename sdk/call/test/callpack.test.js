import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import Callpack from '../src/sdk-callpack.js';
import { statusFromCause, STATUS } from '../src/sdk/sdk-calllog.js';
import { requireLib } from '../src/sdk/sdk-loader.js';
import { createFakeJsSIP, message } from './helpers/fake-jssip.js';

const SIP = { uri: 'sip:101@pbx.test', password: 'secret', sockets: ['wss://pbx.test:7443'] };

async function started(options = {}) {
  const JsSIP = createFakeJsSIP();
  const phone = new Callpack({ sip: SIP, libs: { JsSIP }, ...options });
  await phone.start();
  return { phone, JsSIP, ua: JsSIP.agents[0] };
}

const nextRecord = (phone) => new Promise((resolve) => phone.once('calllog', resolve));

describe('SIP line', () => {
  test('start() requires sip.uri and sip.sockets', async () => {
    await assert.rejects(new Callpack().start(), TypeError);
    await assert.rejects(new Callpack({ sip: { uri: 'sip:1@x' } }).start(), TypeError);
  });

  test('start() builds the JsSIP UA configuration', async () => {
    const { phone, ua } = await started({ sip: { ...SIP, displayName: 'Agent', ua: { register_expires: 120 } } });
    assert.equal(ua.config.uri, SIP.uri);
    assert.equal(ua.config.password, 'secret');
    assert.equal(ua.config.display_name, 'Agent');
    assert.equal(ua.config.register, true);
    assert.equal(ua.config.session_timers, false);
    assert.equal(ua.config.register_expires, 120);
    assert.equal(ua.config.sockets[0].url, SIP.sockets[0]);
    assert.ok(!('authorization_user' in ua.config));
    assert.equal(phone.isConnected(), true);
    phone.stop();
    assert.equal(phone.getUA(), null);
  });

  test('UA events are re-emitted', async () => {
    const { phone, ua } = await started();
    const seen = [];
    ['connected', 'registered', 'registrationFailed'].forEach((e) => phone.on(e, () => seen.push(e)));
    ua.emit('connected', {});
    ua.emit('registered', {});
    ua.emit('registrationFailed', { cause: 'Authentication Error' });
    assert.deepEqual(seen, ['connected', 'registered', 'registrationFailed']);
  });

  test('calling before start() throws', () => {
    assert.throws(() => new Callpack({ sip: SIP }).call('123'), /start\(\)/);
  });
});

describe('calls and call log records', () => {
  test('outgoing answered call → record "answered" with captured headers and extra fields', async () => {
    const { phone } = await started({
      sip: { ...SIP, extraHeaders: ['X-Line: 1'] },
      calllog: { captureHeaders: ['X-Record-Id', 'X-Hangup'], extra: { agent: 'a1' } },
    });
    let outgoing = null;
    phone.on('outgoing', (s) => (outgoing = s));
    const session = phone.call('0911222333', { extraHeaders: ['X-Ref: 9'] });
    assert.equal(outgoing, session);
    assert.deepEqual(session.options.extraHeaders, ['X-Line: 1', 'X-Ref: 9']);
    assert.throws(() => phone.call('1'), /in progress/);

    const recorded = nextRecord(phone);
    session.emit('progress', { originator: 'remote', response: message({ 'X-Record-Id': 'r-77' }) });
    session.emit('accepted', { originator: 'remote', response: message({}) });
    session.emit('confirmed', {});
    session.emit('ended', { originator: 'remote', cause: 'Terminated', message: message({ 'X-Hangup': 'callee' }) });
    const record = await recorded;

    assert.equal(record.status, STATUS.ANSWERED);
    assert.equal(record.direction, 'outgoing');
    assert.equal(record.remote, '0911222333');
    assert.equal(record.local, '101@pbx.test');
    assert.equal(record.call_id, 'out-1');
    assert.equal(record._id, `${record.start}-out-1`);
    assert.equal(record.cause, '');
    assert.equal(record.originator, 'remote');
    assert.ok(record.answer >= record.start && record.end >= record.answer);
    assert.deepEqual(record.headers, { 'X-Record-Id': 'r-77', 'X-Hangup': 'callee' });
    assert.equal(record.agent, 'a1');
    assert.equal(phone.getSession(), null);
  });

  test('outgoing call not answered: status from the JsSIP cause', async () => {
    const { phone } = await started();
    for (const [cause, status] of [['Busy', 'busy'], ['Canceled', 'canceled'], ['Not Found', 'not-found']]) {
      const session = phone.call('123');
      const recorded = nextRecord(phone);
      session.emit('failed', { originator: 'remote', cause });
      const record = await recorded;
      assert.equal(record.status, status);
      assert.equal(record.cause, cause);
      assert.equal(record.duration, 0);
      assert.equal(record.answer, null);
    }
  });

  test('incoming call: answer(), headers from the INVITE, missed when canceled', async () => {
    const { phone, ua } = await started({ calllog: { captureHeaders: ['X-Queue'] } });
    let incoming = null;
    phone.on('incoming', (s) => (incoming = s));
    const session = ua.receive({ 'X-Queue': 'sales' });
    assert.equal(incoming, session);
    phone.answer({ extraHeaders: ['X-A: 1'] });
    assert.equal(session.actions[0][0], 'answer');
    assert.equal(session.actions[0][1].mediaConstraints.audio, true);

    const recorded = nextRecord(phone);
    session.emit('failed', { originator: 'remote', cause: 'Canceled' });
    const record = await recorded;
    assert.equal(record.status, STATUS.MISSED);
    assert.equal(record.direction, 'incoming');
    assert.equal(record.remote_name, 'Alice');
    assert.deepEqual(record.headers, { 'X-Queue': 'sales' });
  });

  test('second incoming call while busy is rejected with 486 and logged as missed', async () => {
    const { phone, ua } = await started();
    phone.call('123');
    let incomingEvents = 0;
    phone.on('incoming', () => incomingEvents++);
    const second = ua.receive({}, 'in-2');
    assert.deepEqual(second.actions[0], ['terminate', { status_code: 486, reason_phrase: 'Busy Here' }]);
    const recorded = nextRecord(phone);
    second.emit('failed', { originator: 'local', cause: 'Rejected' });
    const record = await recorded;
    assert.equal(record.status, STATUS.MISSED);
    assert.equal(record.call_id, 'in-2');
    assert.equal(incomingEvents, 0);
    assert.notEqual(phone.getSession(), null);
  });

  test('in-call controls reach the session', async () => {
    const { phone } = await started();
    const session = phone.call('123');
    phone.mute();
    assert.equal(phone.isMuted(), true);
    phone.unmute();
    phone.hold();
    phone.unhold();
    phone.sendDTMF(12);
    assert.equal(phone.transfer('200'), true);
    phone.hangup();
    assert.deepEqual(session.actions.map(([a]) => a), ['mute', 'unmute', 'hold', 'unhold', 'dtmf', 'refer', 'terminate']);
    assert.equal(session.actions[4][1], '12');
  });

  test('statusFromCause covers the JsSIP causes', () => {
    assert.equal(statusFromCause('Canceled', 'incoming'), 'missed');
    assert.equal(statusFromCause('No Answer', 'incoming'), 'missed');
    assert.equal(statusFromCause('Unavailable', 'outgoing'), 'no-answer');
    assert.equal(statusFromCause('Request Timeout', 'outgoing'), 'no-answer');
    assert.equal(statusFromCause('Rejected', 'outgoing'), 'rejected');
    assert.equal(statusFromCause('Address Incomplete', 'outgoing'), 'not-found');
    assert.equal(statusFromCause('WebRTC Error', 'outgoing'), 'failed');
    assert.equal(statusFromCause(undefined, 'outgoing'), 'failed');
  });
});

describe('library loading', () => {
  test('libs option wins, then the global variable, otherwise a clear error', async () => {
    const fake = { fake: true };
    assert.equal(await requireLib('JsSIP', { libs: { JsSIP: fake } }), fake);
    globalThis.PouchDB = fake;
    try {
      assert.equal(await requireLib('PouchDB'), fake);
    } finally {
      delete globalThis.PouchDB;
    }
    await assert.rejects(requireLib('firebase'), /firestore\.js/);
    await assert.rejects(requireLib('nope'), TypeError);
  });

  test('version is "dev" when running from source', () => {
    assert.equal(Callpack.version, 'dev');
  });
});

describe('microphone (requestMedia)', () => {
  /** Replace navigator.mediaDevices for one test; returns the fake + a restore function. */
  function fakeMic(result) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const tracks = [{ readyState: 'live', enabled: true, stopped: false, stop() { this.readyState = 'ended'; this.stopped = true; } }];
    const stream = { getTracks: () => tracks };
    const calls = [];
    const getUserMedia = async (constraints) => {
      calls.push(constraints);
      if (result === 'deny') throw Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
      return stream;
    };
    Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia } }, configurable: true });
    const restore = () => (saved ? Object.defineProperty(globalThis, 'navigator', saved) : delete globalThis.navigator);
    return { stream, tracks, calls, restore };
  }

  test('granted → media events, stream reused by call() and answer(), unmuted for each call', async () => {
    const mic = fakeMic('allow');
    try {
      const { phone, ua } = await started();
      const events = [];
      phone.on('media', (e) => events.push(e.type));
      assert.equal(phone.hasMedia(), false);
      assert.equal(await phone.requestMedia(), mic.stream);
      assert.equal(await phone.requestMedia(), mic.stream, 'second request reuses the stream');
      assert.deepEqual(events, ['request', 'granted']);
      assert.equal(mic.calls.length, 1);
      assert.equal(phone.hasMedia(), true);

      mic.tracks[0].enabled = false;
      const out = phone.call('0900000000');
      assert.equal(out.options.mediaStream, mic.stream);
      assert.equal(mic.tracks[0].enabled, true);
      out.emit('failed', { originator: 'local', cause: 'Canceled' });

      const inc = ua.receive();
      phone.answer();
      assert.equal(inc.actions[0][1].mediaStream, mic.stream);

      phone.destroy();
      assert.equal(mic.tracks[0].stopped, true);
      assert.equal(phone.hasMedia(), false);
    } finally {
      mic.restore();
    }
  });

  test('denied → media "denied" event, rejects, call() falls back to JsSIP constraints', async () => {
    const mic = fakeMic('deny');
    try {
      const { phone } = await started();
      const events = [];
      phone.on('media', (e) => events.push(e.type + (e.error ? ':' + e.error.name : '')));
      await assert.rejects(phone.requestMedia(), { name: 'NotAllowedError' });
      assert.deepEqual(events, ['request', 'denied:NotAllowedError']);
      const out = phone.call('0900000000');
      assert.equal(out.options.mediaStream, undefined);
      assert.deepEqual(out.options.mediaConstraints, { audio: true, video: false });
    } finally {
      mic.restore();
    }
  });

  test('no getUserMedia (http / old browser) → clear error', async () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
    try {
      const phone = new Callpack({ sip: SIP });
      await assert.rejects(phone.requestMedia(), /getUserMedia is not available/);
    } finally {
      if (saved) Object.defineProperty(globalThis, 'navigator', saved);
      else delete globalThis.navigator;
    }
  });
});
