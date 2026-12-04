/**
 * Minimal event emitter. A handler that throws does not break the others:
 * the error is re-emitted as `error` (or logged when no `error` handler exists).
 */
export default class Emitter {
  constructor() {
    this._handlers = Object.create(null);
  }

  on(event, handler) {
    if (typeof handler !== 'function') throw new TypeError('handler must be a function');
    (this._handlers[event] = this._handlers[event] || []).push(handler);
    return this;
  }

  once(event, handler) {
    const wrapper = (...args) => {
      this.off(event, wrapper);
      handler.apply(this, args);
    };
    wrapper.original = handler;
    return this.on(event, wrapper);
  }

  off(event, handler) {
    if (event === undefined) {
      this._handlers = Object.create(null);
      return this;
    }
    const list = this._handlers[event];
    if (!list) return this;
    this._handlers[event] = handler ? list.filter((h) => h !== handler && h.original !== handler) : [];
    return this;
  }

  emit(event, ...args) {
    const list = (this._handlers[event] || []).slice();
    list.forEach((handler) => {
      try {
        handler.apply(this, args);
      } catch (error) {
        if (event !== 'error' && this._handlers.error && this._handlers.error.length) this.emit('error', error);
        else console.error(error);
      }
    });
    return list.length > 0;
  }
}
