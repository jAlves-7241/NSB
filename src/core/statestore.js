(function (NSB) {
  'use strict';

  var currentState = null;
  var listeners = [];

  NSB.core.store = {
    init: function () {
      currentState = NSB.core.storage.load();
      if (currentState && NSB.core.migrateState) {
        currentState = NSB.core.migrateState(currentState);
        NSB.core.storage.save(currentState);
      }
      return currentState;
    },

    getState: function () {
      return currentState;
    },

    setState: function (nextState) {
      currentState = nextState;
      if (currentState) {
        NSB.core.storage.save(currentState);
      } else {
        NSB.core.storage.clear();
      }
      this.notify();
    },

    update: function (mutatorFn) {
      if (!currentState) return;
      mutatorFn(currentState);
      NSB.core.storage.save(currentState);
      this.notify();
    },

    subscribe: function (fn) {
      listeners.push(fn);
      return function () {
        listeners = listeners.filter(function (l) { return l !== fn; });
      };
    },

    notify: function () {
      listeners.forEach(function (fn) {
        try {
          fn(currentState);
        } catch (err) {
          console.error('Store listener error:', err);
        }
      });
    }
  };
})(window.NSB);
