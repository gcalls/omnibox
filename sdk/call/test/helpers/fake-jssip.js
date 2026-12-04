// Fake JsSIP: just enough of UA / RTCSession to drive Callpack in Node, without a network.
import { EventEmitter } from 'node:events';

export class FakeSession extends EventEmitter {
  constructor({ direction, remote = '0900000000', callId = 'call-1' }) {
    super();
    this.direction = direction;
    this.id = `${callId}-tag`;
    this.remote_identity = { uri: { user: remote, host: 'pbx.test' }, display_name: 'Alice' };
    this.local_identity = { uri: { user: '101', host: 'pbx.test' } };
    this.connection = direction === 'outgoing' ? new EventTarget() : null;
    this.actions = [];
  }

  answer(options) {
    this.actions.push(['answer', options]);
  }

  terminate(options) {
    this.actions.push(['terminate', options]);
  }

  mute(options) {
    this.actions.push(['mute', options]);
  }

  unmute(options) {
    this.actions.push(['unmute', options]);
  }

  hold() {
    this.actions.push(['hold']);
    return true;
  }

  unhold() {
    this.actions.push(['unhold']);
    return true;
  }

  isMuted() {
    return { audio: this.actions.some(([a]) => a === 'mute') };
  }

  sendDTMF(tones) {
    this.actions.push(['dtmf', tones]);
  }

  refer(target) {
    this.actions.push(['refer', target]);
  }
}

export const message = (headers) => ({ getHeader: (name) => headers[name] });

export function createFakeJsSIP() {
  const agents = [];

  class UA extends EventEmitter {
    constructor(config) {
      super();
      this.config = config;
      this.started = false;
      agents.push(this);
    }

    start() {
      this.started = true;
    }

    stop() {
      this.started = false;
    }

    register() {}

    unregister() {}

    isConnected() {
      return this.started;
    }

    isRegistered() {
      return false;
    }

    call(target, options) {
      const session = new FakeSession({ direction: 'outgoing', remote: target, callId: 'out-1' });
      session.options = options;
      this.emit('newRTCSession', { originator: 'local', session, request: { call_id: 'out-1' } });
      return session;
    }

    /** Simulate an incoming INVITE. */
    receive(headers = {}, callId = 'in-1') {
      const session = new FakeSession({ direction: 'incoming', callId });
      this.emit('newRTCSession', { originator: 'remote', session, request: { call_id: callId, ...message(headers) } });
      return session;
    }
  }

  class WebSocketInterface {
    constructor(url) {
      this.url = url;
    }
  }

  return { UA, WebSocketInterface, agents };
}
