(function (NSB) {
  'use strict';

  var SVG_PATHS = {
    hub: '<path d="M12 3l8 3.5v6c0 5-3.5 7.8-8 9.5-4.5-1.7-8-4.5-8-9.5v-6L12 3z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
    heart: '<path d="M12 20.5s-7.5-4.8-9.2-9.2C1.6 8.2 3.5 5 6.8 5c2 0 3.7 1.1 5.2 2.9C13.5 6.1 15.2 5 17.2 5c3.3 0 5.2 3.2 4 6.3-1.7 4.4-9.2 9.2-9.2 9.2z" fill="currentColor"/>',
    play: '<path d="M6 4.5l14 7.5-14 7.5V4.5z" fill="currentColor"/>',
    target: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
    trophy: '<path d="M7 4h10v6a5 5 0 0 1-10 0V4z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 15v5M8 20h8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    bag: '<path d="M6 8h12l1 12H5L6 8z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2.2"/>',
    cards: '<rect x="4" y="4" width="11" height="15" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M15 7h3a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 18 20H9.5A1.5 1.5 0 0 1 8 18.5V19" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9.5" cy="11.5" r="1.5" fill="currentColor"/>',
    ball: '<circle cx="12" cy="12" r="9.5" fill="#F2541B" stroke="#12141A" stroke-width="2"/><path d="M2.5 12H21.5M12 2.5V21.5M5.5 5.5C8.5 8.5 8.5 15.5 5.5 18.5M18.5 5.5C15.5 8.5 15.5 15.5 18.5 18.5" fill="none" stroke="#12141A" stroke-width="1.4"/>',
    nrg: '<rect x="6" y="3" width="12" height="18" rx="2" fill="#16A34A" stroke="#12141A" stroke-width="2"/><rect x="8" y="1.5" width="8" height="2.4" rx="0.8" fill="#E2E8F0" stroke="#12141A" stroke-width="1.4"/><path d="M13 6.5L9.5 12.5H12.5L11 17.5L14.5 11.5H11.5L13 6.5Z" fill="#FACC15" stroke="#12141A" stroke-width="0.9" stroke-linejoin="round"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="currentColor"/>',
    home: '<path d="M3 10.8L12 3l9 7.8v9a1.2 1.2 0 0 1-1.2 1.2h-5.3v-6.2h-5V21H4.2A1.2 1.2 0 0 1 3 19.8v-9z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
    settings: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M19.4 15a1.6 1.6 0 0 0 .32 1.76l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.6 1.6 0 0 0-1.76-.32 1.6 1.6 0 0 0-1 1.46V21a2 2 0 1 1-4 0v-.09a1.6 1.6 0 0 0-1-1.46 1.6 1.6 0 0 0-1.76.32l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.6 1.6 0 0 0 .32-1.76 1.6 1.6 0 0 0-1.46-1H3a2 2 0 1 1 0-4h.09a1.6 1.6 0 0 0 1.46-1 1.6 1.6 0 0 0-.32-1.76l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.6 1.6 0 0 0 1.76.32h.08a1.6 1.6 0 0 0 .92-1.46V3a2 2 0 1 1 4 0v.09a1.6 1.6 0 0 0 1 1.46 1.6 1.6 0 0 0 1.76-.32l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.6 1.6 0 0 0-.32 1.76v.08a1.6 1.6 0 0 0 1.46.92H21a2 2 0 1 1 0 4h-.09a1.6 1.6 0 0 0-1.51 1z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>',
    paceEasy: '<path d="M12 3.5l7 3v5.2c0 4.2-2.9 7.5-7 8.8-4.1-1.3-7-4.6-7-8.8V6.5l7-3z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><path d="M9 12.2l2.1 2.1L15.3 10" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
    paceNormal: '<path d="M4.5 16.5a8 8 0 1 1 15 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M12 13l3.6-4.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="13.5" r="1.8" fill="currentColor"/>',
    paceHard: '<path d="M12.5 2.5c.4 3.1-1.4 4.8-2.8 6.4C8.3 10.4 7 12.1 7 14.3a5 5 0 0 0 10 0c0-2.6-1.4-4.7-2.8-6.4-.2 1.5-.9 2.4-1.7 2.8.5-2.6-.1-5.8 0-8.2z" fill="currentColor"/>',
    styleTeam: '<circle cx="6.5" cy="8" r="2.2" fill="currentColor"/><circle cx="17.5" cy="8" r="2.2" fill="currentColor"/><circle cx="12" cy="16.5" r="2.4" fill="currentColor"/><path d="M8.5 9.2l2.6 5.2M15.5 9.2l-2.6 5.2M9 8h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    styleBalanced: '<path d="M12 4v16M7 20h10M5 8h14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><path d="M5 8l-2.4 5h4.8L5 8zM19 8l-2.4 5h4.8L19 8z" fill="currentColor"/>',
    styleStar: '<path d="M3.5 18L5 8l4.5 4L12 5.5 14.5 12 19 8l1.5 10h-17z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>'
  };

  NSB.ui.icons = {
    svg: function (name, size) {
      var s = size || 18;
      var inner = SVG_PATHS[name] || SVG_PATHS.ball;
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" style="display:inline-block;vertical-align:middle;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>';
    },

    nssFace: function (val, size) {
      var s = size || 22;
      var mood = val >= 65 ? 'happy' : (val >= 35 ? 'neutral' : 'sad');
      var bg = mood === 'happy' ? '#4ADE80' : (mood === 'neutral' ? '#FACC15' : '#F87171');
      var mouth = mood === 'happy'
        ? '<path d="M7.5 13.5 Q12 17.5 16.5 13.5" stroke="#12141A" stroke-width="2" fill="none" stroke-linecap="round"/>'
        : (mood === 'neutral'
          ? '<line x1="8" y1="15" x2="16" y2="15" stroke="#12141A" stroke-width="2" stroke-linecap="round"/>'
          : '<path d="M7.5 16.5 Q12 12.5 16.5 16.5" stroke="#12141A" stroke-width="2" fill="none" stroke-linecap="round"/>');
      return (
        '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" style="display:inline-block;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">' +
          '<circle cx="12" cy="12" r="10" fill="' + bg + '" stroke="#12141A" stroke-width="2"/>' +
          '<circle cx="8.5" cy="9.5" r="1.4" fill="#12141A"/>' +
          '<circle cx="15.5" cy="9.5" r="1.4" fill="#12141A"/>' +
          mouth +
        '</svg>'
      );
    },

    teamCrest: function (team, size) {
      var esc = (NSB.ui && typeof NSB.ui.escapeHtml === 'function')
        ? NSB.ui.escapeHtml
        : function (v) { return String(v === undefined || v === null ? '' : v); };
      var s = size || 34;
      var p = esc(team ? team.primary : '#F2541B');
      var sec = esc(team ? team.secondary : '#FFFFFF');
      var code = esc(team ? team.short : 'NSB');

      return (
        '<svg width="' + s + '" height="' + s + '" viewBox="0 0 40 40" style="display:block;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M5 4 H35 V21 C35 30 20 37 20 37 C20 37 5 30 5 21 Z" fill="' + p + '" stroke="#12141A" stroke-width="2.5"/>' +
          '<path d="M20 5.5 H33.5 V21 C33.5 28.5 20 35 20 35 Z" fill="' + sec + '" fill-opacity="0.26"/>' +
          '<circle cx="20" cy="13.5" r="4.6" fill="#F2541B" stroke="#12141A" stroke-width="1.5"/>' +
          '<path d="M15.5 13.5 H24.5 M20 9 V18" stroke="#12141A" stroke-width="1"/>' +
          '<text x="20" y="29" text-anchor="middle" font-family="Barlow Condensed, Impact, sans-serif" font-weight="900" font-size="10.5" fill="#FFFFFF" stroke="#12141A" stroke-width="0.8">' + code + '</text>' +
        '</svg>'
      );
    },

    playerAvatar: function (avatar, jerseyColor, number, size) {
      var esc = (NSB.ui && typeof NSB.ui.escapeHtml === 'function')
        ? NSB.ui.escapeHtml
        : function (v) { return String(v === undefined || v === null ? '' : v); };
      var s = size || 48;
      var skin = esc((avatar && avatar.skin) || '#E8B892');
      var hair = esc((avatar && avatar.hair) || '#2C1B18');
      var band = esc((avatar && avatar.band) || '#F2541B');
      var jCol = esc(jerseyColor || '#F2541B');
      var num = esc((number !== undefined && number !== null && number !== '') ? number : 10);

      return (
        '<svg width="' + s + '" height="' + s + '" viewBox="0 0 48 48" style="display:block;flex-shrink:0;" xmlns="http://www.w3.org/2000/svg">' +
          '<rect x="2" y="2" width="44" height="44" rx="3" fill="#12141A" stroke="#12141A" stroke-width="2.5"/>' +
          '<path d="M10 45 C10 34 15 31 24 31 C33 31 38 34 38 45 Z" fill="' + jCol + '" stroke="#12141A" stroke-width="2"/>' +
          '<text x="24" y="42.5" text-anchor="middle" font-family="Barlow Condensed, Impact, sans-serif" font-weight="900" font-size="10" fill="#FFFFFF">' + num + '</text>' +
          '<rect x="16" y="12" width="16" height="17" rx="5" fill="' + skin + '" stroke="#12141A" stroke-width="2"/>' +
          '<path d="M15 16 C15 9 33 9 33 16 Z" fill="' + hair + '" stroke="#12141A" stroke-width="1.8"/>' +
          '<rect x="15.5" y="14.5" width="17" height="3.2" fill="' + band + '" stroke="#12141A" stroke-width="1.2"/>' +
          '<rect x="19.5" y="20" width="2.5" height="2.5" fill="#12141A"/>' +
          '<rect x="26" y="20" width="2.5" height="2.5" fill="#12141A"/>' +
          '<path d="M21 25 Q24 27 27 25" stroke="#12141A" stroke-width="1.5" fill="none" stroke-linecap="round"/>' +
        '</svg>'
      );
    },

    starsHtml: function (rating) {
      var full = Math.floor(rating);
      var half = (rating - full) >= 0.45;
      var out = '';
      for (var i = 0; i < 5; i++) {
        if (i < full) out += '★';
        else if (i === full && half) out += '★';
        else out += '☆';
      }
      return out + ' ' + rating.toFixed(1);
    }
  };
})(window.NSB);
