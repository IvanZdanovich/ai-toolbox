// The change notifications every manager offers the side panel.
export class EventEmitter {
  constructor() {
    this.listeners = new Map();
  }

  /** @returns {() => void} stops the notifications */
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(callback);
    return () => {
      this.listeners.set(
        event,
        this.listeners.get(event).filter((listener) => listener !== callback)
      );
    };
  }

  // One failing listener must not stop the others, or fail the write that
  // triggered it.
  emit(event, data) {
    this.listeners.get(event)?.forEach((callback) => {
      try {
        callback(data);
      } catch (error) {
        console.error(`Error in event listener for ${event}:`, error);
      }
    });
  }
}
