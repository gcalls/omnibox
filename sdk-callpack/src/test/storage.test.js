import Calllog from '../index';
import { selectorToWheres, toDocId } from '../storage/firestore';
import createFirestoreStorage from '../storage/firestore';
import createCouchDBStorage from '../storage/couchdb';

const expect = require('chai').expect;

const fakeStorage = () => {
  const docs = [];
  return {
    name: 'fake',
    connected: false,
    docs,
    connect: async function () { this.connected = true; },
    insertCalllog: async (data) => { docs.push(data); return { ok: true, id: data._id }; },
    getCalllog: async (id) => docs.find((d) => d._id === id) || null,
    getCalllogsByIndex: async (selector) =>
      docs.filter((d) => Object.keys(selector).every((k) => d[k] === selector[k])),
  };
};

describe('storage plug and play', function () {
  afterEach(() => { Calllog.storages = {}; });

  it('không gắn storage: insertCalllog trả về null, không lỗi', async function () {
    const calllog = new Calllog();
    calllog.enableDebugMode(false);
    expect(calllog.getStorage()).to.equal(null);
    expect(await calllog.insertCalllog({ _id: 'a' })).to.equal(null);
    expect(await calllog.getCalllogsByIndex({ _id: 'a' })).to.deep.equal([]);
  });

  it('gắn storage qua option: ghi, đọc và tìm qua adapter', async function () {
    const storage = fakeStorage();
    const calllog = new Calllog({ storage });
    await calllog._connectStorage();
    expect(storage.connected).to.equal(true);
    await calllog.insertCalllog({ _id: 'c1', direction: 'outgoing' });
    expect(await calllog.getCalllogById('c1')).to.include({ direction: 'outgoing' });
    expect(await calllog.getCalllogsByIndex({ direction: 'outgoing' })).to.have.length(1);
  });

  it('setStorage(null) tắt ghi log', async function () {
    const calllog = new Calllog({ storage: fakeStorage() });
    calllog.enableDebugMode(false);
    calllog.setStorage(null);
    expect(await calllog.insertCalllog({ _id: 'x' })).to.equal(null);
  });

  it('adapter thiếu hàm bắt buộc bị từ chối', function () {
    expect(() => new Calllog({ storage: { name: 'bad' } })).to.throw(TypeError);
  });

  it('register() không còn bắt buộc databaseConfigurations', async function () {
    const calllog = new Calllog({ mediaConstraints: { audio: true }, eventHandlers: {} });
    // thiếu configuration → vẫn lỗi như cũ; databaseConfigurations không còn nằm trong điều kiện
    let message = '';
    try { await calllog.register(); } catch (e) { message = e.message; }
    expect(message).to.equal('Not enough arguments');
    calllog.setConfiguration({ sockets: ['wss://sip-ws.example.com:7444'], proxy: 'example.com', sip: '101', password: 'x' });
    expect(calllog.options.databaseConfigurations).to.equal(null);
  });

  it('tương thích 1.x: databaseConfigurations dùng adapter couchdb đã đăng ký', function () {
    let received = null;
    Calllog.storages.couchdb = (cfg) => { received = cfg; return fakeStorage(); };
    const cfg = { host: 'http://localhost:5984', db: 'calllog_mock', username: 'u', password: 'p' };
    const calllog = new Calllog({ databaseConfigurations: cfg });
    calllog.enableDebugMode(false);
    expect(calllog._resolveStorage().name).to.equal('fake');
    expect(received).to.equal(cfg);
  });

  it('tương thích 1.x: không có adapter couchdb thì bỏ qua databaseConfigurations', function () {
    const calllog = new Calllog({ databaseConfigurations: { host: 'h', db: 'd' } });
    calllog.enableDebugMode(false);
    expect(calllog._resolveStorage()).to.equal(null);
  });
});

describe('firestore adapter', function () {
  it('đổi selector Mango sang điều kiện Firestore', function () {
    expect(selectorToWheres({ direction: 'outgoing', duration: { $gte: 10, $lt: 60 }, status: { $in: ['a', 'b'] } }))
      .to.deep.equal([
        ['direction', '==', 'outgoing'],
        ['duration', '>=', 10],
        ['duration', '<', 60],
        ['status', 'in', ['a', 'b']],
      ]);
    expect(() => selectorToWheres({ a: { $regex: 'x' } })).to.throw(TypeError);
  });

  it('id tài liệu không chứa "/"', function () {
    expect(toDocId('a/b/c')).to.equal('a_b_c');
  });

  it('báo lỗi khi thiếu cấu hình; chưa connect thì không ghi', async function () {
    expect(() => createFirestoreStorage({})).to.throw(TypeError);
    const storage = createFirestoreStorage({ firebaseConfig: { projectId: 'demo' } });
    let err = null;
    try { await storage.insertCalllog({ _id: 'a' }); } catch (e) { err = e; }
    expect(err).to.be.an('error');
  });
});

describe('couchdb adapter', function () {
  it('báo lỗi khi thiếu host/db', function () {
    expect(() => createCouchDBStorage({ host: 'http://localhost:5984' })).to.throw(TypeError);
  });
});
