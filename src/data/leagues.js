(function (NSB) {
  'use strict';

  NSB.data.POSITIONS = [
    {
      id: 'PG',
      code: 'PG',
      name: 'Point Guard',
      shortDesc: 'Passe & Drible',
      baseSkills: { shooting2: 24, shooting3: 24, passing: 34, dribbling: 30, defense: 24, speed: 32 },
      momentWeights: { shoot3: 22, shoot2: 16, pass: 30, drive: 20, defense: 12 }
    },
    {
      id: 'SF',
      code: 'SF',
      name: 'Small Forward',
      shortDesc: 'Lançador Polivalente',
      baseSkills: { shooting2: 30, shooting3: 31, passing: 23, dribbling: 26, defense: 25, speed: 27 },
      momentWeights: { shoot3: 32, shoot2: 24, pass: 14, drive: 18, defense: 12 }
    },
    {
      id: 'C',
      code: 'C',
      name: 'Center',
      shortDesc: 'Interior & Defesa',
      baseSkills: { shooting2: 35, shooting3: 16, passing: 22, dribbling: 20, defense: 35, speed: 19 },
      momentWeights: { shoot3: 8, shoot2: 36, pass: 14, drive: 22, defense: 20 }
    }
  ];

  var CLASSIC_POS_LABELS = {
    PG: 'Point Guard',
    SG: 'Shooting Guard',
    SF: 'Small Forward',
    PF: 'Power Forward',
    C: 'Center'
  };

  NSB.data.getPositionLabel = function (posId) {
    return CLASSIC_POS_LABELS[posId] || posId || 'Point Guard';
  };

  NSB.data.DIVISIONS = [
    {
      id: 3,
      name: 'Liga Distrital Pro',
      shortName: 'Div. 3',
      baseWage: 35,
      winBonus: 20,
      teams: [
        { id: 'bairro-alto', name: 'BC Bairro Alto', short: 'BAL', primary: '#F26419', secondary: '#1B2838', rating: 52 },
        { id: 'douro-atl', name: 'Atlético do Douro', short: 'DOU', primary: '#1D4ED8', secondary: '#FACC15', rating: 55 },
        { id: 'beira-bsk', name: 'Beira Basket', short: 'BEI', primary: '#15803D', secondary: '#F8FAFC', rating: 53 },
        { id: 'algarve-suns', name: 'Algarve Suns', short: 'ALG', primary: '#EA580C', secondary: '#FDE047', rating: 58 },
        { id: 'minho-hawks', name: 'Minho Hawks', short: 'MIN', primary: '#B91C1C', secondary: '#111827', rating: 56 },
        { id: 'setubal-sharks', name: 'Setúbal Sharks', short: 'SET', primary: '#0284C7', secondary: '#E0F2FE', rating: 54 },
        { id: 'coimbra-acad', name: 'Coimbra Acad.', short: 'COI', primary: '#1F2937', secondary: '#F5F0E6', rating: 57 },
        { id: 'madeira-waves', name: 'Madeira Waves', short: 'MAD', primary: '#0D9488', secondary: '#FEF08A', rating: 51 }
      ]
    },
    {
      id: 2,
      name: 'ProLiga Nacional',
      shortName: 'Div. 2',
      baseWage: 85,
      winBonus: 45,
      teams: [
        { id: 'lisboa-norte', name: 'SC Lisboa Norte', short: 'SLN', primary: '#DC2626', secondary: '#FFFFFF', rating: 64 },
        { id: 'invicta-bc', name: 'FC Invicta Basket', short: 'INV', primary: '#1E40AF', secondary: '#FFFFFF', rating: 67 },
        { id: 'aveiro-rockets', name: 'Aveiro Rockets', short: 'AVE', primary: '#E11D48', secondary: '#FDE68A', rating: 65 },
        { id: 'braga-titans', name: 'Braga Titans', short: 'BRA', primary: '#991B1B', secondary: '#F59E0B', rating: 68 },
        { id: 'leiria-knights', name: 'Leiria Knights', short: 'LEI', primary: '#4F46E5', secondary: '#E2E8F0', rating: 63 },
        { id: 'viseu-wolves', name: 'Viseu Wolves', short: 'VIS', primary: '#374151', secondary: '#38BDF8', rating: 62 },
        { id: 'faro-heat', name: 'Faro Heat', short: 'FAR', primary: '#C2410C', secondary: '#111827', rating: 66 },
        { id: 'acores-storm', name: 'Açores Storm', short: 'ACO', primary: '#0369A1', secondary: '#FACC15', rating: 64 }
      ]
    },
    {
      id: 1,
      name: 'Superliga Elite',
      shortName: 'Div. 1',
      baseWage: 180,
      winBonus: 95,
      teams: [
        { id: 'real-lusitania', name: 'Real Lusitânia', short: 'LUS', primary: '#7C3AED', secondary: '#FACC15', rating: 78 },
        { id: 'dragoes-bc', name: 'Dragões BC', short: 'DRA', primary: '#1D4ED8', secondary: '#DBEAFE', rating: 81 },
        { id: 'aguias-metro', name: 'Águias Metro', short: 'AGU', primary: '#DC2626', secondary: '#FEF2F2', rating: 82 },
        { id: 'leoes-arena', name: 'Leões Arena', short: 'LEO', primary: '#16A34A', secondary: '#FEF08A', rating: 80 },
        { id: 'atlantico-sc', name: 'Atlântico SC', short: 'ATL', primary: '#0E7490', secondary: '#F8FAFC', rating: 76 },
        { id: 'porto-galacticos', name: 'Porto Galácticos', short: 'GAL', primary: '#111827', secondary: '#F59E0B', rating: 79 },
        { id: 'estrela-dourada', name: 'Estrela Dourada', short: 'EST', primary: '#B45309', secondary: '#FEF3C7', rating: 75 },
        { id: 'lisboa-kings', name: 'Lisboa Kings', short: 'KNG', primary: '#6D28D9', secondary: '#FDE047', rating: 77 }
      ]
    }
  ];

  NSB.data.NATIONAL_TEAM = {
    id: 'selecao-pt',
    name: 'Seleção Nacional',
    short: 'POR',
    primary: '#B91C1C',
    secondary: '#15803D',
    rating: 80
  };

  NSB.data.INTERNATIONAL_OPPONENTS = [
    { id: 'intl-esp', name: 'Espanha', short: 'ESP', primary: '#DC2626', secondary: '#FACC15', rating: 84 },
    { id: 'intl-fra', name: 'França', short: 'FRA', primary: '#1D4ED8', secondary: '#FFFFFF', rating: 83 },
    { id: 'intl-ita', name: 'Itália', short: 'ITA', primary: '#2563EB', secondary: '#FFFFFF', rating: 79 },
    { id: 'intl-gre', name: 'Grécia', short: 'GRE', primary: '#0284C7', secondary: '#F8FAFC', rating: 82 },
    { id: 'intl-srb', name: 'Sérvia', short: 'SRB', primary: '#991B1B', secondary: '#FFFFFF', rating: 85 },
    { id: 'intl-ger', name: 'Alemanha', short: 'GER', primary: '#111827', secondary: '#FACC15', rating: 82 },
    { id: 'intl-usa', name: 'EUA All-Stars', short: 'USA', primary: '#1E3A8A', secondary: '#EF4444', rating: 88 }
  ];

  // Lazy O(1) lookup caches (auto-invalidate if new divisions/teams are added dynamically)
  var _cacheSig = '';
  var _divisionMap = {};
  var _teamMap = {};
  var _allClubTeams = [];

  function ensureIndexes() {
    var divs = NSB.data.DIVISIONS || [];
    var sig = divs.length + ':' + (NSB.data.INTERNATIONAL_OPPONENTS ? NSB.data.INTERNATIONAL_OPPONENTS.length : 0);
    for (var d = 0; d < divs.length; d++) {
      sig += ':' + divs[d].id + '(' + (divs[d].teams ? divs[d].teams.length : 0) + ')';
    }
    if (sig === _cacheSig) return;

    _divisionMap = {};
    _teamMap = {};
    _allClubTeams = [];

    if (NSB.data.NATIONAL_TEAM) {
      _teamMap[String(NSB.data.NATIONAL_TEAM.id)] = NSB.data.NATIONAL_TEAM;
    }
    var intls = NSB.data.INTERNATIONAL_OPPONENTS || [];
    for (var k = 0; k < intls.length; k++) {
      _teamMap[String(intls[k].id)] = intls[k];
    }
    for (var i = 0; i < divs.length; i++) {
      var div = divs[i];
      _divisionMap[String(div.id)] = div;
      var teams = div.teams || [];
      for (var j = 0; j < teams.length; j++) {
        _teamMap[String(teams[j].id)] = teams[j];
        _allClubTeams.push({ team: teams[j], divisionId: div.id });
      }
    }
    _cacheSig = sig;
  }

  NSB.data.getAllDivisions = function () {
    return NSB.data.DIVISIONS;
  };

  NSB.data.hasDivision = function (divId) {
    ensureIndexes();
    return Boolean(_divisionMap[String(divId)]);
  };

  NSB.data.getDivision = function (divId) {
    ensureIndexes();
    return _divisionMap[String(divId)] || NSB.data.DIVISIONS[0];
  };

  NSB.data.getAllClubTeams = function () {
    ensureIndexes();
    return _allClubTeams.slice();
  };

  NSB.data.getTeamById = function (teamId) {
    ensureIndexes();
    return _teamMap[String(teamId)] || NSB.data.DIVISIONS[0].teams[0];
  };
})(window.NSB);
