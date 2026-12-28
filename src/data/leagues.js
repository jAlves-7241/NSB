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

  // =========================================================================
  // Stage 2.1 — European World Definitions
  // =========================================================================

  NSB.data.SCHEDULE_PRESETS = {
    compact: {
      id: 'compact',
      label: 'Compacto Autêntico (Padrão)',
      description: '1 volta na liga (2 voltas se ≤10 equipas), fases europeias a 1 volta, Playoffs reais compactos e Playoffs/Finais só jogáveis.',
      domesticLegs: 1,
      autoDoubleMaxTeams: 10,
      euroLegs: 1,
      playoffMode: 'compact',
      quickSimPolicy: 'regular_only'
    },
    full: {
      id: 'full',
      label: 'Autêntico Completo',
      description: 'Calendário completo real (2 voltas em ligas e competições europeias + séries Bo5 completas).',
      domesticLegs: 2,
      autoDoubleMaxTeams: 10,
      euroLegs: 2,
      playoffMode: 'real',
      quickSimPolicy: 'all'
    }
  };

  NSB.data.COUNTRIES = [
    {
      id: 'esp',
      name: 'Espanha',
      short: 'ESP',
      flag: '🇪🇸',
      playable: true,
      tier1Id: 'esp-1',
      tier2Id: 'esp-2',
      tier3Id: 'esp-3',
      nationalTeam: { id: 'nt-esp', name: 'Espanha', short: 'ESP', primary: '#DC2626', secondary: '#FACC15', rating: 85 },
      cupId: 'cup-esp',
      supercupId: 'supercup-esp'
    },
    {
      id: 'tur',
      name: 'Turquia',
      short: 'TUR',
      flag: '🇹🇷',
      playable: true,
      tier1Id: 'tur-1',
      tier2Id: 'tur-2',
      tier3Id: 'tur-3',
      nationalTeam: { id: 'nt-tur', name: 'Turquia', short: 'TUR', primary: '#DC2626', secondary: '#FFFFFF', rating: 82 },
      cupId: 'cup-tur',
      supercupId: 'supercup-tur'
    },
    {
      id: 'gre',
      name: 'Grécia',
      short: 'GRE',
      flag: '🇬🇷',
      playable: true,
      tier1Id: 'gre-1',
      tier2Id: 'gre-2',
      tier3Id: 'gre-3',
      nationalTeam: { id: 'nt-gre', name: 'Grécia', short: 'GRE', primary: '#0D5EAF', secondary: '#FFFFFF', rating: 84 },
      cupId: 'cup-gre',
      supercupId: 'supercup-gre'
    },
    {
      id: 'ita',
      name: 'Itália',
      short: 'ITA',
      flag: '🇮🇹',
      playable: true,
      tier1Id: 'ita-1',
      tier2Id: 'ita-2',
      tier3Id: 'ita-3',
      nationalTeam: { id: 'nt-ita', name: 'Itália', short: 'ITA', primary: '#1D4ED8', secondary: '#FFFFFF', rating: 81 },
      cupId: 'cup-ita',
      supercupId: 'supercup-ita'
    },
    {
      id: 'fra',
      name: 'França',
      short: 'FRA',
      flag: '🇫🇷',
      playable: true,
      tier1Id: 'fra-1',
      tier2Id: 'fra-2',
      tier3Id: 'fra-3',
      nationalTeam: { id: 'nt-fra', name: 'França', short: 'FRA', primary: '#1E40AF', secondary: '#FFFFFF', rating: 86 },
      cupId: 'cup-fra',
      supercupId: 'supercup-fra'
    },
    {
      id: 'ger',
      name: 'Alemanha',
      short: 'GER',
      flag: '🇩🇪',
      playable: true,
      tier1Id: 'ger-1',
      tier2Id: 'ger-2',
      tier3Id: 'ger-3',
      nationalTeam: { id: 'nt-ger', name: 'Alemanha', short: 'GER', primary: '#111827', secondary: '#FACC15', rating: 86 },
      cupId: 'cup-ger',
      supercupId: null
    },
    {
      id: 'adr',
      name: 'Adriático / Sérvia',
      short: 'ADR',
      flag: '🇷🇸',
      playable: true,
      tier1Id: 'adr-1',
      tier2Id: 'adr-2',
      tier3Id: 'adr-3',
      nationalTeam: { id: 'nt-adr', name: 'Adriático / Sérvia', short: 'ADR', primary: '#C8102E', secondary: '#FFFFFF', rating: 87 },
      cupId: 'cup-adr',
      supercupId: 'supercup-adr'
    },
    {
      id: 'ltu',
      name: 'Lituânia',
      short: 'LTU',
      flag: '🇱🇹',
      playable: true,
      tier1Id: 'ltu-1',
      tier2Id: 'ltu-2',
      tier3Id: 'ltu-3',
      nationalTeam: { id: 'nt-ltu', name: 'Lituânia', short: 'LTU', primary: '#15803D', secondary: '#FACC15', rating: 83 },
      cupId: 'cup-ltu',
      supercupId: null
    },
    {
      id: 'prt',
      name: 'Portugal',
      short: 'PRT',
      flag: '🇵🇹',
      playable: true,
      tier1Id: 'prt-1',
      tier2Id: 'prt-2',
      tier3Id: 'prt-3',
      nationalTeam: { id: 'nt-prt', name: 'Portugal', short: 'PRT', primary: '#B91C1C', secondary: '#15803D', rating: 76 },
      cupId: 'cup-prt',
      supercupId: 'supercup-prt'
    },
    {
      id: 'roe',
      name: 'Resto da Europa',
      short: 'ROE',
      flag: '🇪🇺',
      playable: false,
      tier1Id: null,
      tier2Id: null,
      tier3Id: null,
      nationalTeam: null,
      cupId: null,
      supercupId: null
    }
  ];

  function makeTop8PlayoffFormat(qfBestOf, sfBestOf, finalBestOf) {
    return {
      type: 'top8',
      directQualifiers: 8,
      playInRange: null,
      qfBestOf: qfBestOf,
      sfBestOf: sfBestOf,
      finalBestOf: finalBestOf,
      compactQfBestOf: 3,
      compactSfBestOf: 3,
      compactFinalBestOf: 5
    };
  }

  function makePlayInPlayoffFormat(qfBestOf, sfBestOf, finalBestOf) {
    return {
      type: 'playin_top10',
      directQualifiers: 6,
      playInRange: [7, 10],
      qfBestOf: qfBestOf,
      sfBestOf: sfBestOf,
      finalBestOf: finalBestOf,
      compactQfBestOf: 3,
      compactSfBestOf: 3,
      compactFinalBestOf: 5
    };
  }

  function makePromoPlayoffFormat(type, directQualifiers, playInRange, promoPolicy) {
    return {
      type: type,
      promoPolicy: promoPolicy || 'direct_plus_playoff',
      directQualifiers: directQualifiers,
      playInRange: playInRange,
      qfBestOf: 3,
      sfBestOf: 5,
      finalBestOf: 5,
      compactQfBestOf: 3,
      compactSfBestOf: 3,
      compactFinalBestOf: 5
    };
  }

  NSB.data.WORLD_DIVISIONS = [
    // Spain
    {
      id: 'esp-1', countryId: 'esp', tier: 1, name: 'Liga Ibérica Elite', shortName: 'ESP 1',
      teamCount: 18, baseWage: 320, winBonus: 160, ovrRange: [76, 90],
      promoSpots: 0, relegSpots: 2,
      playoffFormat: makeTop8PlayoffFormat(3, 5, 5)
    },
    {
      id: 'esp-2', countryId: 'esp', tier: 2, name: 'Segunda Ibérica', shortName: 'ESP 2',
      teamCount: 18, baseWage: 120, winBonus: 60, ovrRange: [65, 75],
      promoSpots: 2, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    {
      id: 'esp-3', countryId: 'esp', tier: 3, name: 'Terceira Ibérica', shortName: 'ESP 3',
      teamCount: 16, baseWage: 50, winBonus: 25, ovrRange: [55, 64],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    // Turkey
    {
      id: 'tur-1', countryId: 'tur', tier: 1, name: 'Superliga Turca', shortName: 'TUR 1',
      teamCount: 16, baseWage: 280, winBonus: 140, ovrRange: [74, 88],
      promoSpots: 0, relegSpots: 2,
      playoffFormat: makeTop8PlayoffFormat(3, 5, 5)
    },
    {
      id: 'tur-2', countryId: 'tur', tier: 2, name: 'Segunda Liga Turca', shortName: 'TUR 2',
      teamCount: 18, baseWage: 110, winBonus: 55, ovrRange: [63, 73],
      promoSpots: 2, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    {
      id: 'tur-3', countryId: 'tur', tier: 3, name: 'Terceira Liga Turca', shortName: 'TUR 3',
      teamCount: 16, baseWage: 45, winBonus: 22, ovrRange: [54, 62],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    // Greece
    {
      id: 'gre-1', countryId: 'gre', tier: 1, name: 'Liga Grega A1', shortName: 'GRE 1',
      teamCount: 12, baseWage: 240, winBonus: 120, ovrRange: [72, 89],
      promoSpots: 0, relegSpots: 2,
      playoffFormat: makePlayInPlayoffFormat(3, 5, 5)
    },
    {
      id: 'gre-2', countryId: 'gre', tier: 2, name: 'Liga Grega A2', shortName: 'GRE 2',
      teamCount: 16, baseWage: 95, winBonus: 48, ovrRange: [61, 71],
      promoSpots: 2, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    {
      id: 'gre-3', countryId: 'gre', tier: 3, name: 'Liga Grega B', shortName: 'GRE 3',
      teamCount: 14, baseWage: 38, winBonus: 19, ovrRange: [53, 60],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top8', 1, [2, 8])
    },
    // Italy
    {
      id: 'ita-1', countryId: 'ita', tier: 1, name: 'Série A Italiana', shortName: 'ITA 1',
      teamCount: 16, baseWage: 270, winBonus: 135, ovrRange: [73, 86],
      promoSpots: 0, relegSpots: 2,
      playoffFormat: makeTop8PlayoffFormat(5, 5, 5)
    },
    {
      id: 'ita-2', countryId: 'ita', tier: 2, name: 'Série A2 Italiana', shortName: 'ITA 2',
      teamCount: 20, baseWage: 110, winBonus: 55, ovrRange: [63, 72],
      promoSpots: 2, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    {
      id: 'ita-3', countryId: 'ita', tier: 3, name: 'Série B Italiana', shortName: 'ITA 3',
      teamCount: 16, baseWage: 45, winBonus: 22, ovrRange: [54, 62],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    // France
    {
      id: 'fra-1', countryId: 'fra', tier: 1, name: 'Ligue Pro 1', shortName: 'FRA 1',
      teamCount: 16, baseWage: 300, winBonus: 150, ovrRange: [72, 86],
      promoSpots: 0, relegSpots: 2,
      playoffFormat: makePlayInPlayoffFormat(3, 5, 5)
    },
    {
      id: 'fra-2', countryId: 'fra', tier: 2, name: 'Ligue Pro 2', shortName: 'FRA 2',
      teamCount: 20, baseWage: 115, winBonus: 58, ovrRange: [62, 71],
      promoSpots: 2, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    {
      id: 'fra-3', countryId: 'fra', tier: 3, name: 'Ligue Pro 3', shortName: 'FRA 3',
      teamCount: 16, baseWage: 48, winBonus: 24, ovrRange: [53, 61],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top9', 1, [2, 9])
    },
    // Germany
    {
      id: 'ger-1', countryId: 'ger', tier: 1, name: 'Liga Federal Alemã', shortName: 'GER 1',
      teamCount: 18, baseWage: 260, winBonus: 130, ovrRange: [72, 85],
      promoSpots: 0, relegSpots: 2,
      playoffFormat: makePlayInPlayoffFormat(5, 5, 5)
    },
    {
      id: 'ger-2', countryId: 'ger', tier: 2, name: 'Segunda Liga Federal', shortName: 'GER 2',
      teamCount: 18, baseWage: 100, winBonus: 50, ovrRange: [62, 71],
      promoSpots: 2, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top8', 0, [1, 8], 'playoff_finalists')
    },
    {
      id: 'ger-3', countryId: 'ger', tier: 3, name: 'Terceira Liga Federal', shortName: 'GER 3',
      teamCount: 16, baseWage: 42, winBonus: 21, ovrRange: [53, 61],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top8', 0, [1, 8], 'playoff_finalists')
    },
    // Adriatic
    {
      id: 'adr-1', countryId: 'adr', tier: 1, name: 'Liga Adriática 1', shortName: 'ADR 1',
      teamCount: 16, baseWage: 250, winBonus: 125, ovrRange: [71, 87],
      promoSpots: 0, relegSpots: 1,
      playoffFormat: makeTop8PlayoffFormat(3, 3, 5)
    },
    {
      id: 'adr-2', countryId: 'adr', tier: 2, name: 'Liga Adriática 2', shortName: 'ADR 2',
      teamCount: 16, baseWage: 95, winBonus: 48, ovrRange: [61, 70],
      promoSpots: 1, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top4', 0, [1, 4], 'playoff_champion')
    },
    {
      id: 'adr-3', countryId: 'adr', tier: 3, name: 'Liga Adriática 3', shortName: 'ADR 3',
      teamCount: 14, baseWage: 40, winBonus: 20, ovrRange: [52, 60],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top8', 1, [2, 8])
    },
    // Lithuania
    {
      id: 'ltu-1', countryId: 'ltu', tier: 1, name: 'Liga Lituana Elite', shortName: 'LTU 1',
      teamCount: 10, baseWage: 210, winBonus: 105, ovrRange: [70, 86],
      promoSpots: 0, relegSpots: 1,
      playoffFormat: makeTop8PlayoffFormat(3, 5, 5)
    },
    {
      id: 'ltu-2', countryId: 'ltu', tier: 2, name: 'Liga Lituana 2', shortName: 'LTU 2',
      teamCount: 16, baseWage: 85, winBonus: 42, ovrRange: [59, 69],
      promoSpots: 1, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top4', 0, [1, 4], 'playoff_champion')
    },
    {
      id: 'ltu-3', countryId: 'ltu', tier: 3, name: 'Liga Lituana 3', shortName: 'LTU 3',
      teamCount: 14, baseWage: 35, winBonus: 18, ovrRange: [51, 58],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top8', 1, [2, 8])
    },
    // Portugal
    {
      id: 'prt-1', countryId: 'prt', tier: 1, name: 'Liga Portuguesa Elite', shortName: 'PRT 1',
      teamCount: 12, baseWage: 180, winBonus: 95, ovrRange: [64, 78],
      promoSpots: 0, relegSpots: 2,
      playoffFormat: makeTop8PlayoffFormat(3, 5, 5)
    },
    {
      id: 'prt-2', countryId: 'prt', tier: 2, name: 'Liga Portuguesa 2', shortName: 'PRT 2',
      teamCount: 16, baseWage: 85, winBonus: 45, ovrRange: [56, 64],
      promoSpots: 2, relegSpots: 2,
      playoffFormat: makePromoPlayoffFormat('promo_top8', 0, [1, 8], 'playoff_finalists')
    },
    {
      id: 'prt-3', countryId: 'prt', tier: 3, name: 'Divisão Nacional 3', shortName: 'PRT 3',
      teamCount: 12, baseWage: 35, winBonus: 20, ovrRange: [48, 56],
      promoSpots: 2, relegSpots: 0,
      playoffFormat: makePromoPlayoffFormat('promo_top8', 0, [1, 8], 'playoff_finalists')
    }
  ];

  NSB.data.COMPETITIONS = [
    // Continental club competitions
    { id: 'euroleague', scope: 'europe', name: 'Liga Continental Elite', shortName: 'LCE', tier: 1, teamsCount: 18, format: 'league_playin_qf_f4' },
    { id: 'eurocup', scope: 'europe', name: 'Taça Continental', shortName: 'TC', tier: 2, teamsCount: 20, format: 'groups2x10_ko' },
    { id: 'fiba_bcl', scope: 'europe', name: 'Liga dos Campeões Europa', shortName: 'LCEU', tier: 2, teamsCount: 32, format: 'groups8x4_playin_r16_qf_f4' },
    { id: 'fiba_europe_cup', scope: 'europe', name: 'Taça Europa Clubes', shortName: 'TEC', tier: 3, teamsCount: 32, format: 'groups8x4_r2_ko' },

    // FIBA national team competitions
    { id: 'fiba_windows', scope: 'intl', name: 'Janelas Internacionais', shortName: 'INT', format: 'windows' },
    { id: 'fiba_eurobasket', scope: 'intl', name: 'Campeonato da Europa', shortName: 'EURO', format: 'groups_ko' },
    { id: 'fiba_world_cup', scope: 'intl', name: 'Campeonato do Mundo', shortName: 'MUND', format: 'groups_ko' },
    { id: 'fiba_olympics', scope: 'intl', name: 'Torneio Olímpico', shortName: 'OLIMP', format: 'groups3x4_ko' },

    // Domestic cups
    { id: 'cup-esp', countryId: 'esp', scope: 'domestic_cup', name: 'Taça de Espanha', shortName: 'TESP', format: 'final8', month: 'Feb' },
    { id: 'cup-tur', countryId: 'tur', scope: 'domestic_cup', name: 'Taça da Turquia', shortName: 'TTUR', format: 'final8', month: 'Feb' },
    { id: 'cup-gre', countryId: 'gre', scope: 'domestic_cup', name: 'Taça da Grécia', shortName: 'TGRE', format: 'final8', month: 'Feb' },
    { id: 'cup-ita', countryId: 'ita', scope: 'domestic_cup', name: 'Taça de Itália', shortName: 'TITA', format: 'final8', month: 'Feb' },
    { id: 'cup-fra', countryId: 'fra', scope: 'domestic_cup', name: 'Taça de França', shortName: 'TFRA', format: 'ko_final4', month: 'Feb' },
    { id: 'cup-ger', countryId: 'ger', scope: 'domestic_cup', name: 'Taça da Alemanha', shortName: 'TGER', format: 'ko16_final4', month: 'Feb' },
    { id: 'cup-adr', countryId: 'adr', scope: 'domestic_cup', name: 'Taça Adriática', shortName: 'TADR', format: 'final8', month: 'Feb' },
    { id: 'cup-ltu', countryId: 'ltu', scope: 'domestic_cup', name: 'Taça da Lituânia', shortName: 'TLTU', format: 'ko_final4', month: 'Feb' },
    { id: 'cup-prt', countryId: 'prt', scope: 'domestic_cup', name: 'Taça Nacional', shortName: 'TNAC', format: 'ko_final4', month: 'Feb' },

    // Domestic supercups
    { id: 'supercup-esp', countryId: 'esp', scope: 'domestic_supercup', name: 'Supertaça de Espanha', shortName: 'SESP', format: 'final4', month: 'Sep' },
    { id: 'supercup-tur', countryId: 'tur', scope: 'domestic_supercup', name: 'Supertaça Presidencial', shortName: 'STUR', format: 'final', month: 'Sep' },
    { id: 'supercup-gre', countryId: 'gre', scope: 'domestic_supercup', name: 'Supertaça da Grécia', shortName: 'SGRE', format: 'final4', month: 'Sep' },
    { id: 'supercup-ita', countryId: 'ita', scope: 'domestic_supercup', name: 'Supertaça de Itália', shortName: 'SITA', format: 'final4', month: 'Sep' },
    { id: 'supercup-fra', countryId: 'fra', scope: 'domestic_supercup', name: 'Supertaça de França', shortName: 'SFRA', format: 'final', month: 'Sep' },
    { id: 'supercup-adr', countryId: 'adr', scope: 'domestic_supercup', name: 'Supertaça Adriática', shortName: 'SADR', format: 'final4', month: 'Sep' },
    { id: 'supercup-prt', countryId: 'prt', scope: 'domestic_supercup', name: 'Supertaça', shortName: 'STAC', format: 'final', month: 'Sep' }
  ];

  NSB.data.LEGACY_DIVISION_MAP = {
    '1': 'prt-1',
    '2': 'prt-2',
    '3': 'prt-3'
  };

  NSB.data.LEGACY_CLUB_MAP = {
    'bairro-alto': 'prt-3-01',
    'douro-atl': 'prt-3-02',
    'beira-bsk': 'prt-3-03',
    'algarve-suns': 'prt-3-04',
    'minho-hawks': 'prt-3-05',
    'setubal-sharks': 'prt-3-06',
    'coimbra-acad': 'prt-3-07',
    'madeira-waves': 'prt-3-08',
    'lisboa-norte': 'prt-2-01',
    'invicta-bc': 'prt-2-02',
    'aveiro-rockets': 'prt-2-03',
    'braga-titans': 'prt-2-04',
    'leiria-knights': 'prt-2-05',
    'viseu-wolves': 'prt-2-06',
    'faro-heat': 'prt-2-07',
    'acores-storm': 'prt-2-08',
    'real-lusitania': 'prt-1-01',
    'dragoes-bc': 'prt-1-02',
    'aguias-metro': 'prt-1-03',
    'leoes-arena': 'prt-1-04',
    'atlantico-sc': 'prt-1-05',
    'porto-galacticos': 'prt-1-06',
    'estrela-dourada': 'prt-1-07',
    'lisboa-kings': 'prt-1-08'
  };

  // =========================================================================
  // Lazy O(1) lookup caches (auto-invalidate if new divisions/teams load)
  // =========================================================================

  var _cacheSig = '';
  var _divisionMap = {};
  var _teamMap = {};
  var _allClubTeams = [];

  var _worldSig = '';
  var _worldRefs = null;
  var _worldDivisionMap = {};
  var _countryMap = {};
  var _countryTeamMap = {};
  var _competitionMap = {};
  var _clubMap = {};
  var _guestClubMap = {};
  var _worldAllClubs = [];

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function eachEntity(reg, fn) {
    if (!reg) return;
    if (Array.isArray(reg)) {
      for (var i = 0; i < reg.length; i++) fn(reg[i], i);
      return;
    }
    if (typeof reg === 'object') {
      for (var k in reg) {
        if (hasOwn(reg, k)) fn(reg[k], k);
      }
    }
  }

  function collectionCount(reg) {
    if (!reg) return 0;
    if (Array.isArray(reg)) return reg.length;
    if (typeof reg === 'object') {
      var n = 0;
      for (var k in reg) {
        if (hasOwn(reg, k)) n++;
      }
      return n;
    }
    return 0;
  }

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

  function ensureWorldIndexes() {
    var clubs = NSB.data.CLUBS || null;
    var guests = NSB.data.GUEST_CLUBS || null;
    var wDivs = NSB.data.WORLD_DIVISIONS || null;
    var countries = NSB.data.COUNTRIES || null;
    var comps = NSB.data.COMPETITIONS || null;

    var sig = collectionCount(clubs) + ':' + collectionCount(guests) + ':' +
      collectionCount(wDivs) + ':' + collectionCount(countries) + ':' + collectionCount(comps);

    if (sig === _worldSig && _worldRefs &&
        _worldRefs.clubs === clubs && _worldRefs.guests === guests &&
        _worldRefs.wDivs === wDivs && _worldRefs.countries === countries &&
        _worldRefs.comps === comps) {
      return;
    }

    _worldDivisionMap = {};
    _countryMap = {};
    _countryTeamMap = {};
    _competitionMap = {};
    _clubMap = {};
    _guestClubMap = {};
    _worldAllClubs = [];

    function indexCollection(reg, map) {
      eachEntity(reg, function (item, key) {
        if (!item || typeof item !== 'object') return;
        var id = (item.id !== undefined && item.id !== null && String(item.id) !== '')
          ? String(item.id)
          : (key !== undefined && key !== null ? String(key) : '');
        if (id) map[id] = item;
      });
    }

    indexCollection(wDivs, _worldDivisionMap);
    indexCollection(comps, _competitionMap);

    eachEntity(countries, function (country) {
      if (!country || typeof country !== 'object') return;
      if (country.id === undefined || country.id === null) return;
      _countryMap[String(country.id)] = country;
      if (country.nationalTeam && typeof country.nationalTeam === 'object' && country.nationalTeam.id !== undefined) {
        _countryTeamMap[String(country.nationalTeam.id)] = {
          team: country.nationalTeam,
          country: country
        };
      }
    });

    var seenClubs = {};
    function addClubCollection(reg, map) {
      eachEntity(reg, function (club, key) {
        if (!club || typeof club !== 'object') return;
        var id = (club.id !== undefined && club.id !== null && String(club.id) !== '')
          ? String(club.id)
          : (key !== undefined && key !== null ? String(key) : '');
        if (!id) return;
        if (!map[id]) map[id] = club;
        if (!seenClubs[id]) {
          seenClubs[id] = true;
          _worldAllClubs.push(club);
        }
      });
    }
    addClubCollection(clubs, _clubMap);
    addClubCollection(guests, _guestClubMap);

    _worldSig = sig;
    _worldRefs = {
      clubs: clubs,
      guests: guests,
      wDivs: wDivs,
      countries: countries,
      comps: comps
    };
  }

  NSB.data.invalidateCaches = function () {
    _cacheSig = '';
    _divisionMap = {};
    _teamMap = {};
    _allClubTeams = [];

    _worldSig = '';
    _worldRefs = null;
    _worldDivisionMap = {};
    _countryMap = {};
    _countryTeamMap = {};
    _competitionMap = {};
    _clubMap = {};
    _guestClubMap = {};
    _worldAllClubs = [];
  };

  // -------------------------------------------------------------------------
  // NamePack resolution helpers
  // -------------------------------------------------------------------------
  function getActiveNamePackId() {
    var np = NSB.data.namePacks;
    if (!np || typeof np.getActivePackId !== 'function') return null;
    try {
      return np.getActivePackId();
    } catch (e) {
      return null;
    }
  }

  function shouldResolveLegacyNames() {
    var id = getActiveNamePackId();
    return Boolean(id && id !== 'safe-default');
  }

  function activePackHasEntry(kind, id) {
    var np = NSB.data.namePacks;
    if (!np || typeof np.getPack !== 'function' || typeof np.getActivePackId !== 'function') return null;
    var packId = getActiveNamePackId();
    if (!packId) return null;
    var pack = null;
    try {
      pack = np.getPack(packId);
    } catch (e) {
      return null;
    }
    if (!pack || typeof pack !== 'object') return null;
    var map = pack[kind];
    if (!map || typeof map !== 'object') return false;
    return hasOwn(map, String(id));
  }

  function copyEntity(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (var k in obj) {
      if (hasOwn(obj, k)) out[k] = obj[k];
    }
    return out;
  }

  function findLegacyClubForWorldId(worldId) {
    var map = NSB.data.LEGACY_CLUB_MAP || {};
    for (var legacyId in map) {
      if (hasOwn(map, legacyId) && String(map[legacyId]) === String(worldId)) {
        return String(legacyId);
      }
    }
    return null;
  }

  function findLegacyDivisionForWorldId(worldId) {
    var map = NSB.data.LEGACY_DIVISION_MAP || {};
    for (var legacyId in map) {
      if (hasOwn(map, legacyId) && String(map[legacyId]) === String(worldId)) {
        return String(legacyId);
      }
    }
    return null;
  }

  function resolveClubObject(club, legacyFallback) {
    if (!club) return club;
    var np = NSB.data.namePacks;
    if (!np || typeof np.resolveClub !== 'function') return club;

    var idStr = (club.id !== undefined && club.id !== null) ? String(club.id) : '';
    if (!legacyFallback || !idStr) return np.resolveClub(club);

    var legacyMap = NSB.data.LEGACY_CLUB_MAP || {};
    var direct = activePackHasEntry('clubs', idStr);
    var altId = null;
    if (hasOwn(legacyMap, idStr)) {
      altId = String(legacyMap[idStr]);
    } else {
      altId = findLegacyClubForWorldId(idStr);
    }

    if (direct === true) {
      return np.resolveClub(club);
    }

    if (altId) {
      var altHas = activePackHasEntry('clubs', altId);
      if (altHas !== false) {
        var mappedClub = copyEntity(club);
        mappedClub.id = altId;
        var resolvedMapped = np.resolveClub(mappedClub);
        if (resolvedMapped) resolvedMapped.id = club.id;
        return resolvedMapped;
      }
      if (direct === null) {
        var probe = np.resolveClub(club);
        var changed = probe && (probe.name !== club.name || probe.short !== club.short || probe.city !== club.city);
        if (changed) return probe;
        var probeMapped = copyEntity(club);
        probeMapped.id = altId;
        var probeResolved = np.resolveClub(probeMapped);
        if (probeResolved && (probeResolved.name !== probeMapped.name ||
            probeResolved.short !== probeMapped.short ||
            probeResolved.city !== probeMapped.city)) {
          probeResolved.id = club.id;
          return probeResolved;
        }
        return probe;
      }
    }

    return np.resolveClub(club);
  }

  function resolveDivisionObject(div, legacyFallback) {
    if (!div) return div;
    var np = NSB.data.namePacks;
    if (!np || typeof np.resolveDivision !== 'function') return div;

    var idStr = (div.id !== undefined && div.id !== null) ? String(div.id) : '';
    var legacyMap = NSB.data.LEGACY_DIVISION_MAP || {};
    var direct = idStr ? activePackHasEntry('divisions', idStr) : null;
    var altId = null;
    var resolved = null;

    if (legacyFallback && idStr) {
      if (hasOwn(legacyMap, idStr)) {
        altId = String(legacyMap[idStr]);
      } else {
        altId = findLegacyDivisionForWorldId(idStr);
      }
    }

    if (direct === true) {
      resolved = np.resolveDivision(div);
    } else if (altId) {
      var altHas = activePackHasEntry('divisions', altId);
      if (altHas !== false) {
        var altDiv = copyEntity(div);
        altDiv.id = altId;
        resolved = np.resolveDivision(altDiv);
        if (resolved) resolved.id = div.id;
      } else if (direct === null) {
        var probe = np.resolveDivision(div);
        var unchanged = probe && probe.name === div.name && probe.shortName === div.shortName;
        if (unchanged) {
          var probeAlt = copyEntity(div);
          probeAlt.id = altId;
          var altResolved = np.resolveDivision(probeAlt);
          if (altResolved && (altResolved.name !== div.name || altResolved.shortName !== div.shortName)) {
            altResolved.id = div.id;
            resolved = altResolved;
          } else {
            resolved = probe;
          }
        } else {
          resolved = probe;
        }
      } else {
        resolved = np.resolveDivision(div);
      }
    } else {
      resolved = np.resolveDivision(div);
    }

    if (!resolved) return div;

    if (Array.isArray(resolved.teams)) {
      resolved.teams = resolved.teams.map(function (team) {
        return resolveClubObject(team, legacyFallback);
      });
    }

    return resolved;
  }

  function resolveCountryObject(country) {
    if (!country) return country;
    var np = NSB.data.namePacks;
    if (!np || typeof np.resolveCountry !== 'function') return country;
    return np.resolveCountry(country);
  }

  function resolveCompetitionObject(comp) {
    if (!comp) return comp;
    var np = NSB.data.namePacks;
    if (!np || typeof np.resolveCompetition !== 'function') return comp;
    return np.resolveCompetition(comp);
  }

  function resolveWorldClubObject(club) {
    return resolveClubObject(club, true);
  }

  function resolveNationalTeamObject(entry) {
    if (!entry) return entry;
    var team = entry.team || entry;
    var country = entry.country || null;
    var np = NSB.data.namePacks;
    if (!np || typeof np.resolveClub !== 'function') return team;

    var resolved = np.resolveClub(team);
    if (!resolved) resolved = copyEntity(team);

    var changedByClub = resolved.name !== team.name || resolved.short !== team.short;
    if (!changedByClub && country && typeof np.resolveCountry === 'function') {
      var resolvedCountry = np.resolveCountry(country);
      if (resolvedCountry) {
        if (resolvedCountry.name !== country.name) resolved.name = resolvedCountry.name;
        if (resolvedCountry.short !== country.short) resolved.short = resolvedCountry.short;
      }
    }
    return resolved;
  }

  // -------------------------------------------------------------------------
  // World lookup API
  // -------------------------------------------------------------------------
  NSB.data.getCountries = function (playableOnly) {
    ensureWorldIndexes();
    var out = [];
    eachEntity(NSB.data.COUNTRIES, function (country) {
      if (!country || typeof country !== 'object') return;
      if (playableOnly && !country.playable) return;
      out.push(resolveCountryObject(country));
    });
    return out;
  };

  NSB.data.getCountry = function (countryId) {
    ensureWorldIndexes();
    if (countryId === undefined || countryId === null) return null;
    var country = _countryMap[String(countryId)];
    if (!country) return null;
    return resolveCountryObject(country);
  };

  NSB.data.getWorldDivisions = function (countryId) {
    ensureWorldIndexes();
    var hasFilter = countryId !== undefined && countryId !== null && countryId !== '';
    var out = [];
    eachEntity(NSB.data.WORLD_DIVISIONS, function (div) {
      if (!div || typeof div !== 'object') return;
      if (hasFilter && String(div.countryId) !== String(countryId)) return;
      out.push(resolveDivisionObject(div, true));
    });
    return out;
  };

  NSB.data.getWorldDivision = function (divId) {
    ensureWorldIndexes();
    if (divId === undefined || divId === null) return null;
    var key = String(divId);
    if (hasOwn(NSB.data.LEGACY_DIVISION_MAP, key)) {
      key = NSB.data.LEGACY_DIVISION_MAP[key];
    }
    var div = _worldDivisionMap[key];
    if (!div) return null;
    return resolveDivisionObject(div, true);
  };

  NSB.data.getWorldClub = function (clubId) {
    ensureWorldIndexes();
    if (clubId === undefined || clubId === null) return null;
    var key = String(clubId);
    var club = _clubMap[key] || _guestClubMap[key];
    if (!club && hasOwn(NSB.data.LEGACY_CLUB_MAP, key)) {
      var mappedId = NSB.data.LEGACY_CLUB_MAP[key];
      club = _clubMap[String(mappedId)] || _guestClubMap[String(mappedId)];
    }
    if (club) return resolveWorldClubObject(club);

    // Legacy alias fallback when world club registries are not loaded yet
    ensureIndexes();
    if (hasOwn(NSB.data.LEGACY_CLUB_MAP, key)) {
      var legacyClub = _teamMap[key];
      if (legacyClub) {
        return shouldResolveLegacyNames() ? resolveClubObject(legacyClub, true) : legacyClub;
      }
    }
    var reverseLegacyId = findLegacyClubForWorldId(key);
    if (reverseLegacyId) {
      var reverseClub = _teamMap[reverseLegacyId];
      if (reverseClub) {
        var worldFallback = copyEntity(reverseClub);
        worldFallback.id = key;
        return shouldResolveLegacyNames() ? resolveClubObject(worldFallback, true) : worldFallback;
      }
    }
    return null;
  };

  NSB.data.getWorldClubsByDivision = function (divId, clubDivisionMap) {
    ensureWorldIndexes();
    if (divId === undefined || divId === null) return [];
    var key = String(divId);
    if (hasOwn(NSB.data.LEGACY_DIVISION_MAP, key)) {
      key = NSB.data.LEGACY_DIVISION_MAP[key];
    }
    var out = [];
    for (var i = 0; i < _worldAllClubs.length; i++) {
      var club = _worldAllClubs[i];
      var assigned;
      if (clubDivisionMap && hasOwn(clubDivisionMap, club.id) &&
          clubDivisionMap[club.id] !== undefined && clubDivisionMap[club.id] !== null) {
        assigned = clubDivisionMap[club.id];
      } else {
        assigned = club.initialDivisionId;
      }
      if (assigned !== undefined && assigned !== null && String(assigned) === key) {
        out.push(resolveWorldClubObject(club));
      }
    }
    return out;
  };

  NSB.data.getGuestClubs = function () {
    ensureWorldIndexes();
    var out = [];
    eachEntity(NSB.data.GUEST_CLUBS, function (club) {
      if (!club || typeof club !== 'object') return;
      out.push(resolveWorldClubObject(club));
    });
    return out;
  };

  NSB.data.getCompetition = function (compId) {
    ensureWorldIndexes();
    if (compId === undefined || compId === null) return null;
    var comp = _competitionMap[String(compId)];
    if (!comp) return null;
    return resolveCompetitionObject(comp);
  };

  NSB.data.getAllCompetitions = function (scope) {
    ensureWorldIndexes();
    var hasScope = scope !== undefined && scope !== null && scope !== '';
    var out = [];
    eachEntity(NSB.data.COMPETITIONS, function (comp) {
      if (!comp || typeof comp !== 'object') return;
      if (hasScope && comp.scope !== scope) return;
      out.push(resolveCompetitionObject(comp));
    });
    return out;
  };

  // -------------------------------------------------------------------------
  // Legacy-compatible lookups (resolved through NamePacks when active)
  // -------------------------------------------------------------------------
  NSB.data.getAllDivisions = function () {
    if (!shouldResolveLegacyNames()) return NSB.data.DIVISIONS;
    var divs = NSB.data.DIVISIONS || [];
    var out = [];
    for (var i = 0; i < divs.length; i++) {
      out.push(resolveDivisionObject(divs[i], true));
    }
    return out;
  };

  NSB.data.hasDivision = function (divId) {
    ensureIndexes();
    var key = String(divId);
    if (_divisionMap[key]) return true;
    ensureWorldIndexes();
    if (hasOwn(NSB.data.LEGACY_DIVISION_MAP, key)) {
      key = NSB.data.LEGACY_DIVISION_MAP[key];
    }
    return Boolean(_worldDivisionMap[key]);
  };

  NSB.data.getDivision = function (divId) {
    ensureIndexes();
    var legacy = _divisionMap[String(divId)];
    if (legacy) {
      return shouldResolveLegacyNames() ? resolveDivisionObject(legacy, true) : legacy;
    }
    var world = NSB.data.getWorldDivision ? NSB.data.getWorldDivision(divId) : null;
    if (world) return world;
    var fallback = NSB.data.DIVISIONS[0];
    if (!fallback) return fallback;
    return shouldResolveLegacyNames() ? resolveDivisionObject(fallback, true) : fallback;
  };

  NSB.data.getAllClubTeams = function () {
    ensureIndexes();
    if (!shouldResolveLegacyNames()) return _allClubTeams.slice();
    var out = [];
    for (var i = 0; i < _allClubTeams.length; i++) {
      var entry = _allClubTeams[i];
      out.push({
        team: resolveClubObject(entry.team, true),
        divisionId: entry.divisionId
      });
    }
    return out;
  };

  NSB.data.getTeamById = function (teamId) {
    ensureIndexes();
    var key = String(teamId);
    var legacyTeam = _teamMap[key];
    if (legacyTeam) {
      if (!shouldResolveLegacyNames()) return legacyTeam;
      return resolveClubObject(legacyTeam, true);
    }
    ensureWorldIndexes();
    var worldClub = NSB.data.getWorldClub(key);
    if (worldClub) return worldClub;
    var countryTeamEntry = _countryTeamMap[key];
    if (countryTeamEntry) return resolveNationalTeamObject(countryTeamEntry);
    var fibaTeam = null;
    if (NSB.systems && NSB.systems.europe && typeof NSB.systems.europe.getNationalTeam === 'function') {
      try { fibaTeam = NSB.systems.europe.getNationalTeam(teamId); } catch (e) { fibaTeam = null; }
    }
    if (!fibaTeam && NSB.data && NSB.data.FIBA_TEAMS) {
      var fibaList = NSB.data.FIBA_TEAMS;
      if (Array.isArray(fibaList)) {
        for (var fi = 0; fi < fibaList.length; fi++) {
          if (fibaList[fi] && String(fibaList[fi].id) === key) { fibaTeam = fibaList[fi]; break; }
        }
      } else if (fibaList[key]) {
        fibaTeam = fibaList[key];
      }
    }
    if (fibaTeam) return fibaTeam;
    var fallbackTeam = NSB.data.DIVISIONS[0].teams[0];
    if (!shouldResolveLegacyNames()) return fallbackTeam;
    return resolveClubObject(fallbackTeam, true);
  };
})(window.NSB);
