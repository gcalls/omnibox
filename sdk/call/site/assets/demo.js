// Live demo of sdk-callpack: everything below uses only the public API of window.Callpack.
(function () {
  const I = window.I18N;
  const $ = (s) => document.querySelector(s);
  const KEY = 'sdk.demo';
  const FIELDS = ['ws', 'uri', 'password', 'displayName', 'authUser', 'captureHeaders', 'webhook', 'storageType', 'couchUrl', 'couchUser', 'couchPass', 'fireConfig', 'fireCollection'];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let phone = null;
  let memoryLogs = []; // records when no storage is configured
  let ring = null;
  let timer = null;

  // ---------------------------------------------------------------- UI helpers
  function log(text, cls) {
    const el = document.createElement('div');
    el.className = cls || '';
    el.innerHTML = `<span class="t">${new Date().toLocaleTimeString()}</span> ${esc(text)}`;
    $('#log').prepend(el);
  }

  function pill(id, state) {
    const el = $(id);
    el.classList.remove('on', 'warn', 'err');
    if (state) el.classList.add(state);
  }

  /**
   * Popup cuộc gọi. state: 'outgoing' (đang gọi) | 'incoming' (cuộc đến) | 'incall' (đang nói chuyện) | null (ẩn)
   *   outgoing → nút cúp · incoming → nhấc / từ chối · incall → Mute, Hold, Transfer + cúp, đồng hồ
   */
  function card(state, number) {
    const el = $('#callcard');
    if (!state) {
      el.classList.add('hidden');
      el.removeAttribute('data-state');
      clearInterval(timer);
      timer = null;
      $('#cc-timer').textContent = '';
      return;
    }
    el.dataset.state = state;
    el.classList.remove('hidden');
    if (number !== undefined) $('#cc-number').textContent = number;
    $('#cc-title').textContent = I.t(state === 'incoming' ? 'demo.incoming' : state === 'incall' ? 'demo.incall' : 'demo.calling');
    $('#answer').classList.toggle('hidden', state !== 'incoming');
    $('#reject').classList.toggle('hidden', state !== 'incoming');
    $('#hangup').classList.toggle('hidden', state === 'incoming');
    $('#hangup').disabled = false;
    ['#mute', '#hold', '#transfer'].forEach((id) => ($(id).disabled = state !== 'incall'));
    if (state === 'incall' && !timer) {
      const t0 = Date.now();
      const tick = () => ($('#cc-timer').textContent = duration(Math.floor((Date.now() - t0) / 1000)));
      tick();
      timer = setInterval(tick, 1000);
    }
  }

  function inCall(active) {
    $('#call').disabled = active || !phone;
    pill('#st-call', active ? 'on' : null);
    if (!active) {
      card(null);
      $('#mute').textContent = I.t('demo.mute');
      $('#hold').textContent = I.t('demo.hold');
      $('#hold').dataset.held = '0';
      ringing(false);
    }
  }

  function ringing(on) {
    if (on && !ring) ring = startRingtone();
    if (!on && ring) {
      ring();
      ring = null;
    }
  }

  // Ringtone generated with Web Audio (no audio file)
  function startRingtone() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
      [440, 480].forEach((f) => {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        o.connect(gain);
        o.start();
      });
      let on = false;
      const timer = setInterval(() => {
        on = !on;
        gain.gain.value = on ? 0.08 : 0;
      }, 1000);
      return () => {
        clearInterval(timer);
        ctx.close();
      };
    } catch (e) {
      return () => {};
    }
  }

  function duration(s) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  async function renderLogs() {
    let rows = memoryLogs;
    if (phone && phone.getStorage()) {
      try {
        rows = await phone.listCalllogs({ limit: 20 });
      } catch (e) {
        // e.g. Firestore rules that allow writing call logs but not reading them back from the browser
        log(`listCalllogs: ${e.message} – showing this session's calls only`, 'e');
      }
      if (!rows.length && memoryLogs.length) rows = memoryLogs;
    }
    $('#calllogs').innerHTML = rows.length
      ? rows
          .map((r) => `<tr><td>${esc(new Date(r.start).toLocaleString())}</td><td>${r.direction === 'incoming' ? '↙' : '↗'} ${esc(r.direction)}</td><td>${esc(r.remote)}</td><td>${esc(r.status)}</td><td>${duration(r.duration || 0)}</td></tr>`)
          .join('')
      : `<tr><td colspan="5" class="muted">${esc(I.t('demo.calllogs.empty'))}</td></tr>`;
  }

  // ---------------------------------------------------------------- form
  function values() {
    const v = {};
    FIELDS.forEach((f) => (v[f] = $(`#${f}`).value.trim()));
    return v;
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!saved) return;
      FIELDS.forEach((f) => saved[f] !== undefined && ($(`#${f}`).value = saved[f]));
      $('#remember').checked = true;
    } catch (e) {
      localStorage.removeItem(KEY);
    }
  }

  function storageFields() {
    const type = $('#storageType').value;
    $('#pouch-fields').classList.toggle('hidden', type !== 'pouchdb');
    $('#fire-fields').classList.toggle('hidden', type !== 'firestore');
  }

  function storageOption(v) {
    if (v.storageType === 'pouchdb') {
      const option = { type: 'pouchdb', name: 'callpack-demo' };
      if (v.couchUrl) option.remote = { url: v.couchUrl, username: v.couchUser || undefined, password: v.couchPass || undefined };
      return option;
    }
    if (v.storageType === 'firestore') {
      return { type: 'firestore', firebaseConfig: JSON.parse(v.fireConfig || '{}'), collection: v.fireCollection || 'calllogs' };
    }
    return null;
  }

  // ---------------------------------------------------------------- phone
  async function connect(e) {
    e.preventDefault();
    const v = values();
    if ($('#remember').checked) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
    if (phone) phone.destroy();
    memoryLogs = [];

    try {
      phone = new Callpack({
        sip: {
          uri: v.uri.startsWith('sip:') ? v.uri : `sip:${v.uri}`,
          password: v.password,
          sockets: [v.ws],
          displayName: v.displayName || undefined,
          authorizationUser: v.authUser || undefined,
        },
        storage: storageOption(v),
        webhook: v.webhook || null,
        calllog: { captureHeaders: v.captureHeaders ? v.captureHeaders.split(',').map((h) => h.trim()).filter(Boolean) : [] },
        debug: true,
      });
    } catch (error) {
      log(error.message, 'e');
      return;
    }

    ['connecting', 'connected', 'disconnected', 'registered', 'unregistered', 'registrationFailed', 'progress', 'accepted', 'confirmed', 'hold', 'unhold', 'muted', 'unmuted', 'refer'].forEach((name) =>
      phone.on(name, (ev) => log(`${name}${ev && ev.cause ? ` – ${ev.cause}` : ''}`, name === 'registrationFailed' ? 'e' : '')),
    );
    phone.on('connected', () => pill('#st-ws', 'on'));
    phone.on('disconnected', () => {
      pill('#st-ws', 'err');
      pill('#st-reg', null);
    });
    phone.on('registered', () => pill('#st-reg', 'on'));
    phone.on('unregistered', () => pill('#st-reg', null));
    phone.on('registrationFailed', () => pill('#st-reg', 'err'));
    phone.on('storage', (ev) => {
      pill('#st-storage', ev.type === 'ready' ? 'on' : 'err');
      log(`storage ${ev.name || ''}: ${ev.type}${ev.error ? ` – ${ev.error.message || ev.error}` : ''}`, ev.type === 'ready' ? 'ok' : 'e');
      if (ev.type === 'ready') renderLogs();
    });
    phone.on('incoming', (session) => {
      const who = session.remote_identity.display_name || session.remote_identity.uri.user;
      log(`incoming – ${who}`);
      inCall(true);
      card('incoming', who);
      ringing(true);
    });
    phone.on('outgoing', (session) => {
      log(`outgoing – ${session.remote_identity.uri.user}`);
      inCall(true);
      card('outgoing', session.remote_identity.uri.user);
    });
    phone.on('accepted', () => {
      ringing(false);
      card('incall');
    });
    phone.on('ended', (ev) => {
      log(`ended – ${ev.originator}`, 'ok');
      inCall(false);
    });
    phone.on('failed', (ev) => {
      log(`failed – ${ev.cause}`, 'e');
      inCall(false);
    });
    if (phone.getStorage() || v.webhook) phone.on('calllog', (record) => {
      log(`calllog ${JSON.stringify(record)}`, 'ok');
      memoryLogs.unshift(record);
      setTimeout(renderLogs, 300);
    });
    phone.on('error', (error) => log(`error – ${error.message || error}`, 'e'));
    phone.on('webhook', (ev) =>
      ev.type === 'sent'
        ? log(ev.status ? `webhook – sent (HTTP ${ev.status})` : 'webhook – sent (Slack, no-cors: delivered, answer not readable)', 'ok')
        : log(`webhook – error: ${ev.error && ev.error.message} (CORS? the endpoint must allow ${location.origin})`, 'e'),
    );
    phone.on('media', (ev) => {
      if (ev.type === 'request') {
        pill('#st-mic', 'warn');
        log('microphone – waiting for permission');
      } else if (ev.type === 'granted') {
        pill('#st-mic', 'on');
        log('microphone – granted', 'ok');
      } else {
        pill('#st-mic', 'err');
        log(`microphone – denied${ev.error ? ` (${ev.error.name || ev.error.message})` : ''}`, 'e');
      }
    });

    pill('#st-storage', phone.getStorage() ? 'warn' : null);
    try {
      await phone.start();
      $('#disconnect').disabled = false;
      $('#call').disabled = false;
      log(`sdk-callpack ${Callpack.version} started`, 'ok');
    } catch (error) {
      log(error.message, 'e');
    }
    renderLogs();
    microphone(); // still inside the Connect click: the permission prompt shows now, not when calling
  }

  function disconnect() {
    if (phone) phone.destroy();
    phone = null;
    ['#st-ws', '#st-reg', '#st-storage', '#st-mic'].forEach((id) => pill(id, null));
    $('#disconnect').disabled = true;
    inCall(false);
    $('#call').disabled = true;
    log('stopped');
  }

  /** Ask for the microphone (browser prompt). Must run from a click so the prompt shows in this tab. */
  async function microphone() {
    if (!phone) return false;
    if (phone.hasMedia()) return true;
    $('#callinfo').textContent = I.t('demo.mic.wait');
    try {
      await phone.requestMedia();
      $('#callinfo').textContent = '';
      return true;
    } catch (error) {
      $('#callinfo').textContent = I.t('demo.mic.denied');
      return false;
    }
  }

  async function call() {
    const target = $('#target').value.trim();
    if (!phone || !target) return;
    // Without the microphone the browser would hold the call silently: ask first, call only when granted
    if (!(await microphone())) return;
    try {
      phone.call(target);
    } catch (error) {
      log(error.message, 'e');
    }
  }

  // ---------------------------------------------------------------- wiring
  '123456789*0#'.split('').forEach((k) => {
    const b = document.createElement('button');
    b.className = 'btn';
    b.type = 'button';
    b.textContent = k;
    b.addEventListener('click', () => {
      if (phone && phone.getSession()) {
        phone.sendDTMF(k);
        log(`DTMF ${k}`);
      } else {
        $('#target').value += k;
      }
    });
    $('#keypad').appendChild(b);
  });

  $('#account').addEventListener('submit', connect);
  $('#disconnect').addEventListener('click', disconnect);
  $('#call').addEventListener('click', call);
  $('#target').addEventListener('keydown', (e) => e.key === 'Enter' && call());
  $('#answer').addEventListener('click', async () => {
    ringing(false);
    if (await microphone()) phone.answer();
    else phone.reject();
  });
  $('#reject').addEventListener('click', () => phone.reject());
  $('#hangup').addEventListener('click', () => phone.hangup());
  $('#mute').addEventListener('click', () => {
    if (phone.isMuted()) phone.unmute();
    else phone.mute();
    $('#mute').textContent = I.t(phone.isMuted() ? 'demo.unmute' : 'demo.mute');
  });
  $('#hold').addEventListener('click', () => {
    const held = $('#hold').dataset.held === '1';
    if (held) phone.unhold();
    else phone.hold();
    $('#hold').dataset.held = held ? '0' : '1';
    $('#hold').textContent = I.t(held ? 'demo.hold' : 'demo.unhold');
  });
  $('#transfer').addEventListener('click', () => {
    const target = prompt(I.t('demo.number'));
    if (target) phone.transfer(target);
  });
  $('#refresh').addEventListener('click', renderLogs);
  $('#clear').addEventListener('click', () => ($('#log').innerHTML = ''));
  $('#storageType').addEventListener('change', storageFields);
  document.addEventListener('i18n', renderLogs);

  $('#sdk-version').textContent = `v${Callpack.version}`;
  I.mount($('#lang'));
  restore();
  storageFields();
  I.apply();
  renderLogs();
  window.addEventListener('beforeunload', () => phone && phone.stop());
})();
