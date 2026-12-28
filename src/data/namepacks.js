(function (NSB) {
  'use strict';

  if (!NSB) return;
  if (!NSB.data) NSB.data = {};

  var STORAGE_ACTIVE_KEY = 'nsb_active_namepack_v1';
  var STORAGE_CUSTOM_KEY = 'nsb_custom_namepack_v1';
  var DEFAULT_PACK_ID = 'safe-default';
  var REAL_NAMES_PACK_ID = 'real-names';
  var CUSTOM_PACK_ID = 'custom';

  var MAX_NAME_LEN = 60;
  var MAX_SHORT_NAME_LEN = 12;
  var MAX_CLUB_SHORT_LEN = 4;
  var MAX_COUNTRY_SHORT_LEN = 4;

  var registry = Object.create(null);
  var order = [];

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function setKey(obj, key, value) {
    key = String(key);
    if (key === '__proto__') {
      Object.defineProperty(obj, key, {
        value: value,
        enumerable: true,
        writable: true,
        configurable: true
      });
    } else {
      obj[key] = value;
    }
  }

  function shallowCopy(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (var k in obj) {
      if (hasOwn(obj, k)) setKey(out, k, obj[k]);
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Safe localStorage helpers (never throw when localStorage is unavailable)
  // ---------------------------------------------------------------------------
  function storageGet(key) {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return null;
      var value = localStorage.getItem(key);
      return typeof value === 'string' ? value : null;
    } catch (e) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return false;
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function storageRemove(key) {
    try {
      if (typeof localStorage === 'undefined' || !localStorage) return false;
      localStorage.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Sanitization
  // ---------------------------------------------------------------------------
  function sanitizeString(value, maxLen) {
    if (typeof value !== 'string') {
      if (value === null || value === undefined) return '';
      value = String(value);
    }
    var out = value.replace(/[<>]/g, '').trim();
    if (maxLen > 0 && out.length > maxLen) {
      out = out.slice(0, maxLen).trim();
    }
    return out;
  }

  function sanitizeName(value) {
    return sanitizeString(value, MAX_NAME_LEN);
  }

  function sanitizeShortName(value) {
    return sanitizeString(value, MAX_SHORT_NAME_LEN);
  }

  function sanitizeClubShort(value) {
    return sanitizeString(value, MAX_CLUB_SHORT_LEN);
  }

  function sanitizeCountryShort(value) {
    return sanitizeString(value, MAX_COUNTRY_SHORT_LEN);
  }

  // ---------------------------------------------------------------------------
  // Pack normalization
  // ---------------------------------------------------------------------------
  function normalizeClubEntry(entry) {
    if (!isObject(entry) || typeof entry.name !== 'string') return null;
    var name = sanitizeName(entry.name);
    if (!name) return null;

    var out = { name: name };
    if (typeof entry.short === 'string') {
      var shortVal = sanitizeClubShort(entry.short);
      if (shortVal) out.short = shortVal;
    }
    if (typeof entry.city === 'string') {
      var city = sanitizeName(entry.city);
      if (city) out.city = city;
    }
    return out;
  }

  function normalizeShortEntry(entry, shortField, shortSanitizer) {
    if (!isObject(entry) || typeof entry.name !== 'string') return null;
    var name = sanitizeName(entry.name);
    if (!name) return null;

    var out = { name: name };
    if (typeof entry[shortField] === 'string') {
      var shortVal = shortSanitizer(entry[shortField]);
      if (shortVal) out[shortField] = shortVal;
    }
    return out;
  }

  function buildNormalizedMap(map, kind) {
    if (!isObject(map)) return null;
    var out = {};
    for (var key in map) {
      if (!hasOwn(map, key)) continue;
      var entry = map[key];
      var normalized;
      if (kind === 'clubs') {
        normalized = normalizeClubEntry(entry);
      } else if (kind === 'countries') {
        normalized = normalizeShortEntry(entry, 'short', sanitizeCountryShort);
      } else {
        normalized = normalizeShortEntry(entry, 'shortName', sanitizeShortName);
      }
      if (!normalized) return null;
      setKey(out, String(key), normalized);
    }
    return out;
  }

  function normalizePackForRegistration(packObj) {
    if (!isObject(packObj)) return null;
    if (typeof packObj.id !== 'string') return null;

    var id = packObj.id.trim();
    if (!id) return null;
    if (id.indexOf('<') !== -1 || id.indexOf('>') !== -1) return null;
    if (id.length > MAX_NAME_LEN) id = id.slice(0, MAX_NAME_LEN);

    var label = typeof packObj.label === 'string' ? sanitizeString(packObj.label, 0) : '';
    if (!label) label = id;

    var description = typeof packObj.description === 'string' ? sanitizeString(packObj.description, 0) : '';

    var pack = {
      id: id,
      label: label,
      description: description,
      builtIn: Boolean(packObj.builtIn)
    };

    var kinds = ['countries', 'divisions', 'competitions', 'clubs'];
    for (var i = 0; i < kinds.length; i++) {
      var kind = kinds[i];
      var rawMap = packObj[kind];
      if (rawMap === undefined) continue;
      var built = buildNormalizedMap(rawMap, kind);
      if (!built) return null;
      pack[kind] = built;
    }

    return pack;
  }

  function countMap(map) {
    if (!map || typeof map !== 'object') return 0;
    var total = 0;
    for (var key in map) {
      if (hasOwn(map, key)) total++;
    }
    return total;
  }

  // ---------------------------------------------------------------------------
  // Registry API
  // ---------------------------------------------------------------------------
  function registerPack(packObj) {
    var normalized = normalizePackForRegistration(packObj);
    if (!normalized) return null;

    var id = normalized.id;
    if (!hasOwn(registry, id)) order.push(id);
    registry[id] = normalized;
    return normalized;
  }

  function getPack(packId) {
    if (packId === undefined || packId === null) return null;
    var key = typeof packId === 'string' ? packId : String(packId);
    if (hasOwn(registry, key)) return registry[key];
    return null;
  }

  function makePackSummary(pack) {
    return {
      id: pack.id,
      label: sanitizeString(pack.label, 0) || pack.id,
      description: sanitizeString(pack.description, 0) || '',
      builtIn: Boolean(pack.builtIn),
      counts: {
        clubs: countMap(pack.clubs),
        divisions: countMap(pack.divisions),
        competitions: countMap(pack.competitions),
        countries: countMap(pack.countries)
      }
    };
  }

  function listPacks() {
    var ids = [];
    var seen = Object.create(null);

    function pushId(id) {
      if (hasOwn(registry, id) && !seen[id]) {
        seen[id] = true;
        ids.push(id);
      }
    }

    pushId(DEFAULT_PACK_ID);
    pushId(REAL_NAMES_PACK_ID);

    for (var i = 0; i < order.length; i++) {
      var oid = order[i];
      if (oid === DEFAULT_PACK_ID || oid === REAL_NAMES_PACK_ID || oid === CUSTOM_PACK_ID) continue;
      pushId(oid);
    }

    pushId(CUSTOM_PACK_ID);

    var result = [];
    for (var j = 0; j < ids.length; j++) {
      result.push(makePackSummary(registry[ids[j]]));
    }
    return result;
  }

  function getActivePackId(state) {
    if (state && state.settings && typeof state.settings.namePackId === 'string') {
      var stateId = state.settings.namePackId;
      if (hasOwn(registry, stateId)) return stateId;
    }

    var saved = storageGet(STORAGE_ACTIVE_KEY);
    if (saved) {
      var savedId = saved.trim();
      if (savedId && hasOwn(registry, savedId)) return savedId;
    }

    return DEFAULT_PACK_ID;
  }

  function setActivePackId(packId, state) {
    var activeId = DEFAULT_PACK_ID;

    if (typeof packId === 'string') {
      var candidate = packId.trim();
      if (candidate && hasOwn(registry, candidate)) activeId = candidate;
    } else if (packId !== undefined && packId !== null) {
      var candidateStr = String(packId);
      if (hasOwn(registry, candidateStr)) activeId = candidateStr;
    }

    storageSet(STORAGE_ACTIVE_KEY, activeId);

    if (state && typeof state === 'object') {
      try {
        if (!state.settings || typeof state.settings !== 'object') state.settings = {};
        state.settings.namePackId = activeId;
      } catch (e) {
        // Ignore read-only/frozen state objects
      }
    }

    if (NSB.data && typeof NSB.data.invalidateCaches === 'function') {
      try {
        NSB.data.invalidateCaches();
      } catch (e2) {
        // Cache invalidation must never break pack activation
      }
    }

    return activeId;
  }

  // ---------------------------------------------------------------------------
  // Resolution API
  // ---------------------------------------------------------------------------
  function getPackForResolve(packId) {
    if (packId !== undefined && packId !== null && packId !== '') {
      return getPack(packId);
    }
    return getPack(getActivePackId());
  }

  function resolveClubWithPack(clubObj, pack) {
    if (clubObj === null || clubObj === undefined) return null;

    var out = shallowCopy(clubObj);
    var clubs = pack && isObject(pack.clubs) ? pack.clubs : null;
    if (!clubs) return out;

    var id = clubObj.id;
    if (id === undefined || id === null) return out;

    var key = String(id);
    if (!hasOwn(clubs, key)) return out;

    var override = clubs[key];
    if (!isObject(override)) return out;

    if (typeof override.name === 'string') {
      var name = sanitizeName(override.name);
      if (name) out.name = name;
    }
    if (typeof override.short === 'string') {
      var shortVal = sanitizeClubShort(override.short);
      if (shortVal) out.short = shortVal;
    }
    if (typeof override.city === 'string') {
      var city = sanitizeName(override.city);
      if (city) out.city = city;
    }

    return out;
  }

  function resolveClub(clubObj, packId) {
    if (clubObj === null || clubObj === undefined) return null;
    return resolveClubWithPack(clubObj, getPackForResolve(packId));
  }

  function resolveDivision(divObj, packId) {
    if (divObj === null || divObj === undefined) return null;

    var pack = getPackForResolve(packId);
    var out = shallowCopy(divObj);
    var divisions = pack && isObject(pack.divisions) ? pack.divisions : null;

    if (divisions && divObj.id !== undefined && divObj.id !== null) {
      var key = String(divObj.id);
      if (hasOwn(divisions, key) && isObject(divisions[key])) {
        var override = divisions[key];
        if (typeof override.name === 'string') {
          var name = sanitizeName(override.name);
          if (name) out.name = name;
        }
        if (typeof override.shortName === 'string') {
          var shortName = sanitizeShortName(override.shortName);
          if (shortName) out.shortName = shortName;
        }
      }
    }

    if (Array.isArray(divObj.teams)) {
      out.teams = divObj.teams.map(function (team) {
        return resolveClubWithPack(team, pack);
      });
    }

    return out;
  }

  function resolveCountry(countryObj, packId) {
    if (countryObj === null || countryObj === undefined) return null;

    var pack = getPackForResolve(packId);
    var out = shallowCopy(countryObj);
    var countries = pack && isObject(pack.countries) ? pack.countries : null;

    if (countries && countryObj.id !== undefined && countryObj.id !== null) {
      var key = String(countryObj.id);
      if (hasOwn(countries, key) && isObject(countries[key])) {
        var override = countries[key];
        if (typeof override.name === 'string') {
          var name = sanitizeName(override.name);
          if (name) out.name = name;
        }
        if (typeof override.short === 'string') {
          var shortVal = sanitizeCountryShort(override.short);
          if (shortVal) out.short = shortVal;
        }
      }
    }

    return out;
  }

  function resolveCompetition(compObj, packId) {
    if (compObj === null || compObj === undefined) return null;

    var pack = getPackForResolve(packId);
    var out = shallowCopy(compObj);
    var competitions = pack && isObject(pack.competitions) ? pack.competitions : null;

    if (competitions && compObj.id !== undefined && compObj.id !== null) {
      var key = String(compObj.id);
      if (hasOwn(competitions, key) && isObject(competitions[key])) {
        var override = competitions[key];
        if (typeof override.name === 'string') {
          var name = sanitizeName(override.name);
          if (name) out.name = name;
        }
        if (typeof override.shortName === 'string') {
          var shortName = sanitizeShortName(override.shortName);
          if (shortName) out.shortName = shortName;
        }
      }
    }

    return out;
  }

  // ---------------------------------------------------------------------------
  // Validation & import/export
  // ---------------------------------------------------------------------------
  function validatePackJson(rawJsonOrObj) {
    var obj = rawJsonOrObj;

    if (typeof obj === 'string') {
      var text = obj.trim();
      if (!text) return { ok: false, error: 'JSON vazio.' };
      try {
        obj = JSON.parse(text);
      } catch (e) {
        return { ok: false, error: 'JSON inválido.' };
      }
    }

    if (!isObject(obj)) {
      return { ok: false, error: 'O pacote deve ser um objeto JSON.' };
    }

    var pack = {};

    if (obj.id !== undefined && obj.id !== null) {
      if (typeof obj.id !== 'string') {
        return { ok: false, error: 'Campo "id" deve ser texto.' };
      }
      var id = obj.id.trim();
      if (!id) return { ok: false, error: 'Campo "id" não pode estar vazio.' };
      if (id.indexOf('<') !== -1 || id.indexOf('>') !== -1) {
        return { ok: false, error: 'Campo "id" contém caracteres proibidos.' };
      }
      pack.id = id;
    }

    if (typeof obj.label === 'string') {
      var label = sanitizeString(obj.label, 0);
      if (label) pack.label = label;
    }
    if (typeof obj.description === 'string') {
      var description = sanitizeString(obj.description, 0);
      if (description) pack.description = description;
    }
    pack.builtIn = Boolean(obj.builtIn);

    var kinds = ['countries', 'divisions', 'competitions', 'clubs'];
    for (var i = 0; i < kinds.length; i++) {
      var kind = kinds[i];
      var rawMap = obj[kind];
      var outMap = {};

      if (rawMap !== undefined) {
        if (!isObject(rawMap)) {
          return { ok: false, error: 'Campo "' + kind + '" deve ser um mapa de objetos.' };
        }

        for (var key in rawMap) {
          if (!hasOwn(rawMap, key)) continue;
          var entry = rawMap[key];
          var path = kind + '.' + key;

          if (!isObject(entry)) {
            return { ok: false, error: path + ' deve ser um objeto.' };
          }
          if (typeof entry.name !== 'string') {
            return { ok: false, error: path + '.name deve ser texto.' };
          }
          if (entry.name.indexOf('<') !== -1 || entry.name.indexOf('>') !== -1) {
            return { ok: false, error: path + '.name contém caracteres proibidos (< ou >).' };
          }

          var trimmedName = entry.name.trim();
          if (trimmedName.length < 1 || trimmedName.length > MAX_NAME_LEN) {
            return { ok: false, error: path + '.name deve ter entre 1 e ' + MAX_NAME_LEN + ' caracteres.' };
          }

          var normalized;
          if (kind === 'clubs') {
            normalized = normalizeClubEntry(entry);
          } else if (kind === 'countries') {
            normalized = normalizeShortEntry(entry, 'short', sanitizeCountryShort);
          } else {
            normalized = normalizeShortEntry(entry, 'shortName', sanitizeShortName);
          }

          if (!normalized) {
            return { ok: false, error: path + ' inválido.' };
          }
          setKey(outMap, String(key), normalized);
        }
      }

      pack[kind] = outMap;
    }

    var summary = {
      clubs: countMap(pack.clubs),
      divisions: countMap(pack.divisions),
      competitions: countMap(pack.competitions),
      countries: countMap(pack.countries)
    };

    return { ok: true, pack: pack, summary: summary };
  }

  function importCustomPack(rawJsonOrObj, state) {
    var validation = validatePackJson(rawJsonOrObj);
    if (!validation.ok) {
      return { ok: false, error: validation.error };
    }

    var pack = validation.pack;
    pack.id = CUSTOM_PACK_ID;
    pack.builtIn = false;
    if (!pack.label) pack.label = 'Pacote Personalizado';
    if (!pack.description) pack.description = 'Pacote de nomes importado pelo utilizador.';

    var registered = registerPack(pack);
    if (!registered) {
      return { ok: false, error: 'Não foi possível registar o pacote personalizado.' };
    }

    storageSet(STORAGE_CUSTOM_KEY, JSON.stringify(registered));
    setActivePackId(CUSTOM_PACK_ID, state);

    return { ok: true, summary: validation.summary };
  }

  function clearCustomPack(state) {
    var wasActive = false;

    if (state && state.settings && state.settings.namePackId === CUSTOM_PACK_ID) {
      wasActive = true;
    }

    var saved = storageGet(STORAGE_ACTIVE_KEY);
    if (saved && saved.trim() === CUSTOM_PACK_ID) {
      wasActive = true;
    }

    if (getActivePackId(state) === CUSTOM_PACK_ID) {
      wasActive = true;
    }

    if (hasOwn(registry, CUSTOM_PACK_ID)) {
      delete registry[CUSTOM_PACK_ID];
    }
    for (var i = order.length - 1; i >= 0; i--) {
      if (order[i] === CUSTOM_PACK_ID) order.splice(i, 1);
    }
    storageRemove(STORAGE_CUSTOM_KEY);

    if (wasActive) {
      setActivePackId(DEFAULT_PACK_ID, state);
    }

    return true;
  }

  function registryToEntries(registryValue) {
    var entries = [];

    if (!registryValue) return entries;

    if (Array.isArray(registryValue)) {
      for (var i = 0; i < registryValue.length; i++) {
        var item = registryValue[i];
        if (!isObject(item)) continue;
        if (item.id === undefined || item.id === null) continue;
        var arrayId = String(item.id);
        if (!arrayId) continue;
        entries.push({ id: arrayId, obj: item });
      }
      return entries;
    }

    if (typeof registryValue === 'object') {
      for (var key in registryValue) {
        if (!hasOwn(registryValue, key)) continue;
        var value = registryValue[key];
        if (!isObject(value)) continue;
        var valueId = (value.id !== undefined && value.id !== null && String(value.id) !== '')
          ? String(value.id)
          : String(key);
        if (!valueId) continue;
        entries.push({ id: valueId, obj: value });
      }
    }

    return entries;
  }

  function ensureEntityId(obj, id) {
    if (obj.id !== undefined && obj.id !== null) return obj;
    var copy = shallowCopy(obj);
    copy.id = id;
    return copy;
  }

  function findRegistryEntity(registryValue, id) {
    if (!registryValue) return null;
    var target = String(id);

    if (Array.isArray(registryValue)) {
      for (var i = 0; i < registryValue.length; i++) {
        var item = registryValue[i];
        if (isObject(item) && item.id !== undefined && String(item.id) === target) return item;
      }
      return null;
    }

    if (typeof registryValue === 'object' && hasOwn(registryValue, target) && isObject(registryValue[target])) {
      return registryValue[target];
    }

    return null;
  }

  function addClubToTemplate(clubs, id, team, baseId, overwrite) {
    if (!overwrite && hasOwn(clubs, id)) return;

    var resolved = resolveClub(team, baseId);
    if (!resolved) return;

    var name = sanitizeName(resolved.name);
    if (!name) return;

    var out = { name: name };
    var shortVal = sanitizeClubShort(resolved.short);
    if (shortVal) out.short = shortVal;
    var city = sanitizeName(resolved.city);
    if (city) out.city = city;

    setKey(clubs, id, out);
  }

  function exportTemplatePack(basePackId) {
    var data = NSB.data || {};
    var baseId = basePackId || getActivePackId();

    var countries = {};
    var divisions = {};
    var competitions = {};
    var clubs = {};

    var countryEntries = registryToEntries(data.COUNTRIES);
    for (var i = 0; i < countryEntries.length; i++) {
      var ce = countryEntries[i];
      var countryObj = ensureEntityId(ce.obj, ce.id);
      var resolvedCountry = resolveCountry(countryObj, baseId);
      if (!resolvedCountry) continue;

      var countryName = sanitizeName(resolvedCountry.name);
      if (!countryName) continue;

      var countryOut = { name: countryName };
      var countryShort = sanitizeCountryShort(resolvedCountry.short);
      if (countryShort) countryOut.short = countryShort;
      setKey(countries, ce.id, countryOut);
    }

    var divisionEntries = registryToEntries(data.WORLD_DIVISIONS);
    for (var d = 0; d < divisionEntries.length; d++) {
      var de = divisionEntries[d];
      var divisionObj = ensureEntityId(de.obj, de.id);
      var resolvedDivision = resolveDivision(divisionObj, baseId);
      if (!resolvedDivision) continue;

      var divisionName = sanitizeName(resolvedDivision.name);
      if (!divisionName) continue;

      var divisionOut = { name: divisionName };
      var divisionShort = sanitizeShortName(resolvedDivision.shortName);
      if (divisionShort) divisionOut.shortName = divisionShort;
      setKey(divisions, de.id, divisionOut);

      // Collect nested teams as clubs (direct CLUBS registry below takes precedence)
      var nestedLists = [];
      if (Array.isArray(de.obj.teams)) nestedLists.push(de.obj.teams);
      if (Array.isArray(de.obj.clubs)) nestedLists.push(de.obj.clubs);

      for (var n = 0; n < nestedLists.length; n++) {
        var list = nestedLists[n];
        for (var t = 0; t < list.length; t++) {
          var team = list[t];
          if (typeof team === 'string' || typeof team === 'number') {
            team = findRegistryEntity(data.CLUBS, String(team));
          }
          if (!isObject(team)) continue;
          if (team.id === undefined || team.id === null) continue;

          var teamId = String(team.id);
          if (!teamId || hasOwn(clubs, teamId)) continue;
          addClubToTemplate(clubs, teamId, team, baseId, false);
        }
      }
    }

    var clubEntries = registryToEntries(data.CLUBS);
    for (var c = 0; c < clubEntries.length; c++) {
      var cle = clubEntries[c];
      addClubToTemplate(clubs, cle.id, ensureEntityId(cle.obj, cle.id), baseId, true);
    }

    var guestEntries = registryToEntries(data.GUEST_CLUBS);
    for (var g = 0; g < guestEntries.length; g++) {
      var ge = guestEntries[g];
      addClubToTemplate(clubs, ge.id, ensureEntityId(ge.obj, ge.id), baseId, true);
    }

    var competitionEntries = registryToEntries(data.COMPETITIONS);
    for (var k = 0; k < competitionEntries.length; k++) {
      var co = competitionEntries[k];
      var competitionObj = ensureEntityId(co.obj, co.id);
      var resolvedCompetition = resolveCompetition(competitionObj, baseId);
      if (!resolvedCompetition) continue;

      var competitionName = sanitizeName(resolvedCompetition.name);
      if (!competitionName) continue;

      var competitionOut = { name: competitionName };
      var competitionShort = sanitizeShortName(resolvedCompetition.shortName);
      if (competitionShort) competitionOut.shortName = competitionShort;
      setKey(competitions, co.id, competitionOut);
    }

    return {
      id: CUSTOM_PACK_ID,
      label: 'Pacote Personalizado',
      description: 'Modelo exportado para personalização de nomes.',
      builtIn: false,
      countries: countries,
      divisions: divisions,
      competitions: competitions,
      clubs: clubs
    };
  }

  NSB.data.namePacks = {
    registerPack: registerPack,
    listPacks: listPacks,
    getActivePackId: getActivePackId,
    setActivePackId: setActivePackId,
    getPack: getPack,
    resolveClub: resolveClub,
    resolveDivision: resolveDivision,
    resolveCountry: resolveCountry,
    resolveCompetition: resolveCompetition,
    validatePackJson: validatePackJson,
    importCustomPack: importCustomPack,
    clearCustomPack: clearCustomPack,
    exportTemplatePack: exportTemplatePack
  };

  // ---------------------------------------------------------------------------
  // Module bootstrap: register safe default + auto-load saved custom pack
  // ---------------------------------------------------------------------------
  registerPack({
    id: DEFAULT_PACK_ID,
    label: 'Nomes Clássicos (Seguro)',
    description: 'Nomes realistas sem marcas registadas (padrão).',
    builtIn: true
  });

  (function loadSavedCustomPack() {
    var raw = storageGet(STORAGE_CUSTOM_KEY);
    if (!raw) return;

    var validation = validatePackJson(raw);
    if (!validation.ok) return;

    var pack = validation.pack;
    pack.id = CUSTOM_PACK_ID;
    pack.builtIn = false;
    if (!pack.label) pack.label = 'Pacote Personalizado';
    if (!pack.description) pack.description = 'Pacote de nomes importado pelo utilizador.';
    registerPack(pack);
  })();
})(window.NSB);
