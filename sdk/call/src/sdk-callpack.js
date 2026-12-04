/**
 * sdk-callpack – browser calling SDK: SIP over WebSocket (JsSIP) + WebRTC, optional call log storage.
 *
 * The only file to include. Third-party libraries are separate, unmodified files loaded on demand
 * from the same folder: jssip.js (always), pouchdb.js or firestore.js (only when that storage is used).
 *
 *   <script src="https://sdk.gcalls.co/call/sdk-callpack.js"></script>
 *   const phone = new Callpack({ sip: { uri, password, sockets }, storage: { type: 'pouchdb' } });
 *
 * Source layout: every task lives in src/sdk/sdk-*.js and is imported from here only.
 */
import Callpack from './sdk/sdk-phone.js';

export default Callpack;
