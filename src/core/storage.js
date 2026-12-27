(function (NSB) {
  'use strict';

  var STORAGE_KEY = 'nsb_career_save_v1';

  NSB.core.storage = {
    save: function (state) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
      } catch (e) {
        console.warn('NSB storage save failed:', e);
        return false;
      }
    },

    load: function () {
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (e) {
        console.warn('NSB storage load failed:', e);
        return null;
      }
    },

    clear: function () {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {
        console.warn('NSB storage clear failed:', e);
      }
    }
  };
})(window.NSB);
