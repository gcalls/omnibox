import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import PouchDB from 'pouchdb-core';
import memory from 'pouchdb-adapter-memory';
import find from 'pouchdb-find';
import Callpack from '../src/sdk-callpack.js';
import { selectorToWheres, toDocId } from '../src/sdk/sdk-storage-firestore.js';
import { createFakeJsSIP } from './helpers/fake-jssip.js';

PouchDB.plugin(memory).plugin(find);

const SIP = { uri: 'sip:101@pbx.test', password: 'x', sockets: ['wss://pbx.test'] };
const record = (start, extra = {}) => ({ _id: `${start}-c${start}`, start, direction: 'outgoing', status: 'answered', ...extra });
let dbCount = 0;
const pouch = (extra = {}) => ({ type: 'pouchdb', name: `test-${Date.now()}-${dbCount++}`, options: { adapter: 'memory' }, ...extra });

describe('storage is optional', () => {
  test('no storage: nothing is saved, nothing breaks', async () => {
    const phone = new Callpack();
    assert.equal(phone.getStorage(), null);
    assert.equal(await phone.saveCalllog(record(1)), null);
    assert.deepEqual(await phone.listCalllogs(), []);
    assert.deepEqual(await phone.findCalllogs({ status: 'answered' }), []);
    assert.equal(await phone.getCalllog('x'), null);
  });

  test('invalid storage configuration throws immediately', () => {
    assert.throws(() => new Callpack({ storage: { type: 'nope' } }), /unknown storage type/);
    assert.throws(() => new Callpack({ storage: { save() {} } }), /connect\(\)/);
    assert.throws(() => new Callpack({ storage: { type: 'firestore' } }), /firebaseConfig/);
  });

  test('custom adapter: finished calls are saved automatically', async () => {
    const saved = [];
    const adapter = { name: 'memory', connect: async () => {}, save: async (r) => saved.push(r) };
    const JsSIP = createFakeJsSIP();
    const phone = new Callpack({ sip: SIP, libs: { JsSIP }, storage: adapter });
    const ready = new Promise((resolve) => phone.once('storage', resolve));
    await phone.start();
    assert.deepEqual(await ready, { type: 'ready', name: 'memory' });
    const session = phone.call('123');
    session.emit('failed', { originator: 'remote', cause: 'Busy' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].status, 'busy');
  });

  test('autoSave: false keeps the record in the calllog event only', async () => {
    const saved = [];
    const JsSIP = createFakeJsSIP();
    const phone = new Callpack({
      sip: SIP,
      libs: { JsSIP },
      storage: { name: 'm', connect: async () => {}, save: async (r) => saved.push(r) },
      calllog: { autoSave: false },
    });
    await phone.start();
    const records = [];
    phone.on('calllog', (r) => records.push(r));
    phone.call('1').emit('failed', { cause: 'Canceled', originator: 'local' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(records.length, 1);
    assert.equal(saved.length, 0);
  });

  test('storage that cannot connect: error event, calls keep working, saves resolve null', async () => {
    const JsSIP = createFakeJsSIP();
    const phone = new Callpack({
      sip: SIP,
      libs: { JsSIP },
      storage: { name: 'down', connect: async () => { throw new Error('offline'); }, save: async () => 'saved' },
    });
    const event = new Promise((resolve) => phone.once('storage', resolve));
    await phone.start();
    const e = await event;
    assert.equal(e.type, 'error');
    assert.equal(e.error.message, 'offline');
    assert.ok(phone.call('123'));
    assert.equal(await phone.saveCalllog(record(1)), null);
  });

  test('setStorage(null) turns storage off', async () => {
    const phone = new Callpack({ storage: { name: 'x', connect: async () => {}, save: async () => 'ok' } });
    assert.equal(await phone.saveCalllog(record(1)), 'ok');
    phone.setStorage(null);
    assert.equal(await phone.saveCalllog(record(1)), null);
  });

  test('custom storage type registered in Callpack.storages', async () => {
    const seen = [];
    Callpack.storages.mine = (config) => ({ connect: async () => {}, save: async (r) => seen.push([config.table, r._id]) });
    try {
      const phone = new Callpack({ storage: { type: 'mine', table: 't1' } });
      await phone.saveCalllog(record(5));
      assert.deepEqual(seen, [['t1', '5-c5']]);
    } finally {
      delete Callpack.storages.mine;
    }
  });
});

describe('pouchdb storage (real PouchDB, memory adapter)', () => {
  test('save / upsert / get / list newest first / find', async () => {
    const phone = new Callpack({ libs: { PouchDB }, storage: pouch() });
    await phone.saveCalllog(record(1000, { status: 'missed', direction: 'incoming' }));
    await phone.saveCalllog(record(3000));
    await phone.saveCalllog(record(2000, { status: 'busy' }));
    await phone.saveCalllog(record(2000, { status: 'no-answer' })); // same _id → replaced

    const one = await phone.getCalllog('2000-c2000');
    assert.equal(one.status, 'no-answer');
    assert.ok(!('_rev' in one));
    assert.equal(await phone.getCalllog('missing'), null);

    const list = await phone.listCalllogs({ limit: 2 });
    assert.deepEqual(list.map((r) => r.start), [3000, 2000]);

    const missed = await phone.findCalllogs({ status: 'missed' });
    assert.deepEqual(missed.map((r) => r.start), [1000]);
    const recent = await phone.findCalllogs({ start: { $gte: 2000 } });
    assert.deepEqual(recent.map((r) => r.start).sort(), [2000, 3000]);
  });

  test('calls are recorded into PouchDB end to end', async () => {
    const JsSIP = createFakeJsSIP();
    const phone = new Callpack({ sip: SIP, libs: { JsSIP, PouchDB }, storage: pouch() });
    await phone.start();
    const session = phone.call('0900');
    session.emit('accepted', { originator: 'remote' });
    session.emit('ended', { originator: 'local', cause: 'Terminated' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    const [saved] = await phone.listCalllogs();
    assert.equal(saved.remote, '0900');
    assert.equal(saved.status, 'answered');
    assert.equal(saved.originator, 'local');
  });
});

describe('firestore storage', () => {
  test('Mango selector → Firestore where clauses', () => {
    assert.deepEqual(selectorToWheres({ direction: 'outgoing', duration: { $gte: 10, $lt: 60 }, status: { $in: ['a', 'b'] } }), [
      ['direction', '==', 'outgoing'],
      ['duration', '>=', 10],
      ['duration', '<', 60],
      ['status', 'in', ['a', 'b']],
    ]);
    assert.throws(() => selectorToWheres({ a: { $regex: 'x' } }), TypeError);
    assert.equal(toDocId('a/b/c'), 'a_b_c');
  });

  test('uses the firebase namespaced API: app, settings, custom token, save, list, find', async () => {
    const calls = [];
    const docs = new Map();
    const query = (filters = []) => ({
      where: (f, op, v) => (calls.push(['where', f, op, v]), query([...filters, [f, v]])),
      orderBy: (f, dir) => (calls.push(['orderBy', f, dir]), query(filters)),
      limit: (n) => (calls.push(['limit', n]), query(filters)),
      get: async () => ({ docs: [...docs.values()].filter((d) => filters.every(([f, v]) => d[f] === v)).map((d) => ({ data: () => d })) }),
      doc: (id) => ({
        set: async (d) => (calls.push(['set', id]), docs.set(id, d)),
        get: async () => ({ exists: docs.has(id), data: () => docs.get(id) }),
      }),
    });
    const db = {
      settings: (s) => calls.push(['settings', s.ignoreUndefinedProperties]),
      enablePersistence: async () => calls.push(['persistence']),
      collection: (path) => (calls.push(['collection', path]), query()),
    };
    const app = { name: 'callpack', firestore: () => db, auth: () => ({ signInWithCustomToken: async (t) => calls.push(['signIn', t]) }) };
    const firebase = { apps: [], initializeApp: (cfg, name) => (calls.push(['init', cfg.projectId, name]), app) };

    const phone = new Callpack({
      libs: { firebase },
      storage: { type: 'firestore', firebaseConfig: { projectId: 'demo' }, collection: 'tenants/t1/calllogs', persistence: true, getCustomToken: async () => 'tok' },
    });
    const result = await phone.saveCalllog(record(7, { _id: '7-a/b' }));
    assert.deepEqual(result, { ok: true, id: '7-a_b' });
    assert.equal((await phone.getCalllog('7-a/b')).start, 7);
    await phone.listCalllogs({ limit: 5 });
    assert.equal((await phone.findCalllogs({ status: 'answered' })).length, 1);

    const names = calls.map((c) => c[0]);
    assert.deepEqual(calls.slice(0, 4), [['init', 'demo', 'callpack'], ['settings', true], ['persistence'], ['signIn', 'tok']]);
    assert.ok(names.includes('orderBy') && names.includes('limit') && names.includes('where'));
    assert.deepEqual(calls.find((c) => c[0] === 'collection'), ['collection', 'tenants/t1/calllogs']);
  });
});
