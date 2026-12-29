(function (NSB) {
  'use strict';

  var MUTE_KEY = 'nsb_audio_muted_v1';
  var ctx = null;
  var muted = false;

  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch (e) {
    muted = false;
  }

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, volume, delay, freqEnd) {
    var ac = ensureCtx();
    if (!ac) return;
    var now = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(volume || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playNoise(duration, volume, delay, filterFreq) {
    var ac = ensureCtx();
    if (!ac) return;
    var now = ac.currentTime + (delay || 0);
    var bufferSize = Math.floor(ac.sampleRate * duration);
    var buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    var src = ac.createBufferSource();
    src.buffer = buffer;

    var filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 1800, now);

    var gain = ac.createGain();
    gain.gain.setValueAtTime(volume || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden && ctx.state === 'running') {
        ctx.suspend().catch(function () {});
      } else if (!document.hidden && !muted && ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
    });
  }

  NSB.core.audio = {
    isMuted: function () {
      return muted;
    },

    toggleMute: function () {
      muted = !muted;
      try {
        localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch (e) {}
      if (!muted) this.click();
      return muted;
    },

    click: function () {
      playTone(520, 0.045, 'square', 0.045, 0, 680);
    },

    bounce: function () {
      playTone(170, 0.09, 'triangle', 0.12, 0, 65);
    },

    pass: function () {
      playTone(300, 0.08, 'sine', 0.07, 0, 520);
    },

    swish: function () {
      playNoise(0.22, 0.11, 0, 2600);
      playTone(660, 0.08, 'triangle', 0.08, 0.05, 880);
      playTone(990, 0.14, 'triangle', 0.08, 0.12, 1320);
    },

    rimHit: function () {
      playTone(260, 0.07, 'sawtooth', 0.09, 0, 140);
      playTone(410, 0.06, 'square', 0.06, 0.03, 190);
    },

    block: function () {
      playNoise(0.11, 0.12, 0, 700);
      playTone(150, 0.12, 'sawtooth', 0.1, 0, 70);
    },

    whistle: function () {
      playTone(2450, 0.14, 'sine', 0.07, 0, 2680);
      playTone(2580, 0.16, 'sine', 0.07, 0.16, 2400);
    },

    buzzer: function () {
      playTone(118, 0.62, 'sawtooth', 0.115, 0);
      playTone(177, 0.62, 'sawtooth', 0.085, 0);
    },

    dunkSlam: function () {
      playTone(110, 0.18, 'triangle', 0.16, 0, 38);
      playTone(320, 0.12, 'sawtooth', 0.085, 0, 140);
      playNoise(0.12, 0.12, 0, 1200);
    },

    squeak: function () {
      playTone(1950, 0.03, 'sine', 0.045, 0, 2650);
      playTone(2650, 0.036, 'triangle', 0.045, 0.028, 1700);
    },

    clockTick: function () {
      playTone(880, 0.055, 'square', 0.055, 0);
    },

    cheer: function () {
      playNoise(0.45, 0.07, 0, 1100);
      playTone(523, 0.1, 'square', 0.06, 0);
      playTone(659, 0.1, 'square', 0.06, 0.09);
      playTone(784, 0.18, 'square', 0.07, 0.18);
    },

    miss: function () {
      playTone(290, 0.13, 'sawtooth', 0.07, 0, 210);
      playTone(200, 0.22, 'sawtooth', 0.07, 0.12, 130);
    },

    cash: function () {
      playTone(987, 0.07, 'square', 0.06, 0);
      playTone(1318, 0.16, 'square', 0.07, 0.07);
    },

    levelUp: function () {
      var notes = [523, 659, 784, 1046];
      notes.forEach(function (n, idx) {
        playTone(n, 0.11, 'square', 0.07, idx * 0.08);
      });
    },

    cardFlip: function () {
      playNoise(0.05, 0.06, 0, 3200);
      playTone(440, 0.04, 'triangle', 0.04, 0, 620);
    },

    slotTick: function () {
      playTone(360 + Math.random() * 240, 0.035, 'square', 0.04);
    },

    jackpot: function () {
      var notes = [523, 659, 784, 1046, 784, 1046, 1318];
      notes.forEach(function (n, idx) {
        playTone(n, 0.1, 'square', 0.07, idx * 0.075);
      });
    },

    dilemma: function () {
      playTone(440, 0.09, 'triangle', 0.07, 0);
      playTone(554, 0.09, 'triangle', 0.07, 0.1);
      playTone(494, 0.14, 'triangle', 0.07, 0.2);
    }
  };
})(window.NSB);
