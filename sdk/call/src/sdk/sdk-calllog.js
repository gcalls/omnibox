/**
 * Call log record: one plain object per finished call (answered or not), the same shape in every storage.
 *
 *   _id          `${start}-${call_id}` (sorts by time)
 *   call_id      SIP Call-ID
 *   direction    'incoming' | 'outgoing'
 *   local        own SIP identity, user@host
 *   remote       other party (SIP user part, usually the phone number)
 *   remote_name  display name of the other party, if any
 *   status       see STATUS
 *   cause        JsSIP cause (https://jssip.net/documentation/3.x/api/causes/), '' when answered
 *   originator   who ended the call: 'local' | 'remote' | 'system'
 *   start, answer, end   epoch milliseconds (answer = null when never answered)
 *   duration     talk time in seconds (0 when never answered)
 *   headers      SIP headers listed in options.calllog.captureHeaders
 *   ...extra     fields from options.calllog.extra
 */
export const STATUS = Object.freeze({
  ANSWERED: 'answered',
  MISSED: 'missed',
  CANCELED: 'canceled',
  BUSY: 'busy',
  NO_ANSWER: 'no-answer',
  REJECTED: 'rejected',
  NOT_FOUND: 'not-found',
  FAILED: 'failed',
});

/** Status of a call that was never answered, from the JsSIP cause. */
export function statusFromCause(cause, direction) {
  const incoming = direction === 'incoming';
  switch (String(cause || '').toLowerCase()) {
    case 'canceled':
      return incoming ? STATUS.MISSED : STATUS.CANCELED;
    case 'no answer':
    case 'unavailable':
    case 'request timeout':
      return incoming ? STATUS.MISSED : STATUS.NO_ANSWER;
    case 'busy':
      return STATUS.BUSY;
    case 'rejected':
      return STATUS.REJECTED;
    case 'not found':
    case 'address incomplete':
      return STATUS.NOT_FOUND;
    default:
      return STATUS.FAILED;
  }
}

/** Copy the listed headers of a JsSIP message (IncomingRequest / IncomingResponse) into `target`. */
export function captureHeaders(message, names, target) {
  if (!message || typeof message.getHeader !== 'function' || !names) return target;
  names.forEach((name) => {
    const value = message.getHeader(name);
    if (value !== undefined && value !== null && value !== '') target[name] = value;
  });
  return target;
}

const identity = (uri) => (uri ? (uri.host ? `${uri.user}@${uri.host}` : String(uri.user || '')) : '');

/** Live state of a call, created when JsSIP reports a new session. */
export function createCallState(session, request) {
  const remote = session.remote_identity || {};
  const local = session.local_identity || {};
  return {
    call_id: (request && request.call_id) || session.id || '',
    direction: session.direction,
    local: identity(local.uri),
    remote: remote.uri ? String(remote.uri.user || '') : '',
    remote_name: remote.display_name || '',
    start: Date.now(),
    answer: null,
    headers: {},
  };
}

export function buildRecord(state, { end, status, cause, originator }, extra) {
  const record = {
    _id: `${state.start}-${state.call_id}`,
    call_id: state.call_id,
    direction: state.direction,
    local: state.local,
    remote: state.remote,
    remote_name: state.remote_name,
    status,
    cause: cause || '',
    originator: originator || '',
    start: state.start,
    answer: state.answer,
    end,
    duration: state.answer ? Math.max(0, Math.round((end - state.answer) / 1000)) : 0,
    headers: { ...state.headers },
  };
  const fields = typeof extra === 'function' ? extra(record) : extra;
  return fields ? { ...record, ...fields, _id: record._id } : record;
}
