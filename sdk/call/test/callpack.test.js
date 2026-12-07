import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import Callpack from '../src/sdk-callpack.js';
import { statusFromCause, STATUS } from '../src/sdk/sdk-calllog.js';
import { requireLib } from '../src/sdk/sdk-loader.js';
import { createFakeJsSIP, message } from './helpers/fake-jssip.js';
import { resolveWebhook, sendWebhook, slackText } from '../src/sdk/sdk-webhook.js';

const SIP = { uri: 'sip:101@pbx.test', password: 'secret', sockets: ['wss://pbx.test:7443'] };

async function started(options = {}, { calllog = true } = {}) {
  const JsSIP = createFakeJsSIP();
  const phone = new Callpack({ sip: SIP, libs: { JsSIP }, ...options });
  if (calllog) phone.on('calllog', () => {}); // call logs are built only when something uses them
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

describe('call log only when used (storage, webhook or calllog handler)', () => {
  test('nothing configured → no header capture, no record, no calllog work', async () => {
    const { phone } = await started({ calllog: { captureHeaders: ['X-Record-Id'] } }, { calllog: false });
    assert.equal(phone.isCalllogEnabled(), false);
    const session = phone.call('0900000000');
    session.emit('progress', { originator: 'remote', response: message({ 'X-Record-Id': 'r-1' }) });
    session.emit('ended', { originator: 'remote', cause: 'Terminated' });
    assert.equal(phone.getSession(), null, 'the line is free again');
    let late = null;
    phone.on('calllog', (r) => (late = r)); // handler added after the call: that call is not recorded
    assert.equal(late, null);
  });

  test('a calllog handler, a storage or a webhook turns it on', async () => {
    const a = (await started({}, { calllog: false })).phone;
    a.on('calllog', () => {});
    assert.equal(a.isCalllogEnabled(), true);
    const b = (await started({ webhook: 'https://hooks.example.com/x' }, { calllog: false })).phone;
    assert.equal(b.isCalllogEnabled(), true);
    const c = (await started({ storage: { connect: async () => {}, save: async () => {}, name: 'mine' } }, { calllog: false })).phone;
    assert.equal(c.isCalllogEnabled(), true);
  });
});

describe('webhook', () => {
  test('resolveWebhook: string or object, url required', () => {
    assert.equal(resolveWebhook(null), null);
    assert.deepEqual(resolveWebhook('https://h/x'), { url: 'https://h/x', format: 'json' });
    assert.equal(resolveWebhook('https://hooks.slack.com/services/T/B/x').format, 'slack');
    assert.throws(() => resolveWebhook({ url: 'https://h/x', format: 'xml' }), /format/);
    assert.throws(() => resolveWebhook({ headers: {} }), /url is required/);
  });

  test('sendWebhook posts JSON (custom body and headers), non-2xx rejects', async () => {
    const seen = [];
    const ok = async (url, init) => (seen.push([url, init]), { ok: true, status: 200 });
    const cfg = { url: 'https://h/x', headers: { Authorization: 'Bearer t' }, body: (r) => ({ text: `call ${r.remote}` }) };
    assert.equal(await sendWebhook(cfg, { remote: '090' }, ok), 200);
    assert.equal(seen[0][0], 'https://h/x');
    assert.equal(seen[0][1].method, 'POST');
    assert.equal(seen[0][1].headers['Content-Type'], 'application/json');
    assert.equal(seen[0][1].headers.Authorization, 'Bearer t');
    assert.deepEqual(JSON.parse(seen[0][1].body), { text: 'call 090' });
    await assert.rejects(sendWebhook({ url: 'https://h/x' }, {}, async () => ({ ok: false, status: 500 })), /HTTP 500/);
  });

  test('finished call → webhook event "sent" with the record', async () => {
    const saved = globalThis.fetch;
    const posted = [];
    globalThis.fetch = async (url, init) => (posted.push(JSON.parse(init.body)), { ok: true, status: 204 });
    try {
      const { phone } = await started({ webhook: 'https://hooks.example.com/calls' }, { calllog: false });
      const sent = new Promise((resolve) => phone.once('webhook', resolve));
      const session = phone.call('0911000111');
      session.emit('ended', { originator: 'local', cause: 'Terminated' });
      const ev = await sent;
      assert.equal(ev.type, 'sent');
      assert.equal(ev.status, 204);
      assert.equal(posted[0].remote, '0911000111');
      assert.equal(ev.record.remote, '0911000111');
    } finally {
      globalThis.fetch = saved;
    }
  });
});

describe('webhook – Slack', () => {
  test('slack: form "payload" with a readable text, no-cors (no preflight), status 0', async () => {
    const seen = [];
    const cfg = resolveWebhook('https://hooks.slack.com/services/T0/B0/abc');
    const record = { direction: 'outgoing', remote: '0983211849', remote_name: '', status: 'answered', duration: 90, local: '1007@pbx', start: 0, cause: '' };
    const status = await sendWebhook(cfg, record, async (url, init) => (seen.push(init), { ok: false, status: 0, type: 'opaque' }));
    assert.equal(status, 0);
    assert.equal(seen[0].mode, 'no-cors');
    assert.equal(seen[0].headers['Content-Type'], 'application/x-www-form-urlencoded');
    const payload = JSON.parse(decodeURIComponent(seen[0].body.replace(/^payload=/, '')));
    assert.match(payload.text, /↗ outgoing \*0983211849\* · answered · 1:30 · 1007@pbx/);
  });

  test('slackText for a missed incoming call shows the cause', () => {
    const t = slackText({ direction: 'incoming', remote: '090', remote_name: 'An', status: 'missed', cause: 'Canceled', local: '101@x', start: 0 });
    assert.match(t, /:x: ↙ incoming \*090 \(An\)\* · missed · Canceled/);
  });
});
