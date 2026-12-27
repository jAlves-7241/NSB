(function (NSB) {
  'use strict';

  /**
   * =========================================================================
   * CATALOG OF BASKETBALL SITUATIONS BY DIFFICULTY (Tiers 1 to 4)
   * =========================================================================
   * Each entry carries real physics & tactical parameters consumed by the
   * 2.5D modes, plus Risk/Reward multipliers so tough shots & passes feel
   * genuinely distinct and rewarding without punishing attempts unfairly.
   */

  NSB.match.PLAY_DIFFICULTY_META = {
    1: {
      tier: 1,
      stars: '★☆☆☆',
      label: 'VANTAGEM',
      color: '#22C55E',
      pillClass: 'pill-green',
      rewardMult: 0.88,
      missPenaltyMult: 1.20,
      momentumMult: 0.85
    },
    2: {
      tier: 2,
      stars: '★★☆☆',
      label: 'MÉDIA',
      color: '#38BDF8',
      pillClass: 'pill-cyan',
      rewardMult: 1.00,
      missPenaltyMult: 1.00,
      momentumMult: 1.00
    },
    3: {
      tier: 3,
      stars: '★★★☆',
      label: 'PRESSÃO',
      color: '#F59E0B',
      pillClass: 'pill-gold',
      rewardMult: 1.24,
      missPenaltyMult: 0.82,
      momentumMult: 1.28
    },
    4: {
      tier: 4,
      stars: '★★★★',
      label: 'ELITE',
      color: '#EF4444',
      pillClass: 'pill-red',
      rewardMult: 1.48,
      missPenaltyMult: 0.65,
      momentumMult: 1.55
    }
  };

  NSB.match.PLAY_CATALOG = [
    // =========================================================================
    // TIER 1 — FÁCIL / VANTAGEM TÁTICA (★☆☆☆)
    // =========================================================================
    {
      id: 'backdoor_layup',
      label: 'CORTE NAS COSTAS',
      shortDesc: 'Corte limpo para o cesto sem marcação!',
      baseType: 'open_layup',
      difficulty: 1,
      category: 'scoring2',
      posAffinity: { PG: 0.9, SF: 1.1, C: 1.35 },
      skillKeys: ['shooting2', 'dribbling', 'speed'],
      params: { defendersCount: 0, openTouchBonus: 3.6, aimHintMult: 1.12 }
    },
    {
      id: 'wide_open_corner_3',
      label: 'CANTO LIVRE 3PT',
      shortDesc: 'Circulação de bola deixa-te completamente livre no canto!',
      baseType: 'open_3',
      difficulty: 1,
      category: 'scoring3',
      posAffinity: { PG: 1.05, SF: 1.35, C: 0.45 },
      skillKeys: ['shooting3'],
      params: { defendersCount: 0, spotFilter: 'corners', openTouchBonus: 2.2, aimHintMult: 1.10 }
    },
    {
      id: 'fastbreak_1v0',
      label: 'CONTRA-ATAQUE 1v0',
      shortDesc: 'Fuga limpa — finaliza com calma antes da defesa recuperar!',
      baseType: 'fastbreak',
      difficulty: 1,
      category: 'transition',
      posAffinity: { PG: 1.15, SF: 1.2, C: 0.75 },
      skillKeys: ['dribbling', 'shooting2', 'speed'],
      params: { fbVariant: '1v0', hasTrailer: false, chaserSpeedMult: 0.88 }
    },
    {
      id: 'easy_outlet_pass',
      label: 'PASSE DE TRANSIÇÃO',
      shortDesc: 'Defesa desorganizado — janela ampla para assistir o corte!',
      baseType: 'pass',
      difficulty: 1,
      category: 'playmaking',
      posAffinity: { PG: 1.55, SF: 0.9, C: 0.8 },
      skillKeys: ['passing'],
      params: { passDefsCount: 1, defSpeedMult: 0.78, catchRadiusBonus: 5 }
    },
    {
      id: 'freethrow_routine',
      label: 'LANCES LIVRES',
      shortDesc: 'Falta sofrida — mantém a frieza da linha de lance livre.',
      baseType: 'freethrow',
      difficulty: 1,
      category: 'freethrow',
      posAffinity: { PG: 1.0, SF: 1.0, C: 1.0 },
      skillKeys: ['shooting2'],
      params: { defendersCount: 0, aimHintMult: 1.06 }
    },

    // =========================================================================
    // TIER 2 — MÉDIA / BASQUETEBOL ESTRUTURADO (★★☆☆)
    // =========================================================================
    {
      id: 'midrange_pullup',
      label: 'MEIA-DISTÂNCIA',
      shortDesc: 'Pull-up clássico nos cotovelos ou alas contra 1 defesa.',
      baseType: 'shoot2',
      difficulty: 2,
      category: 'scoring2',
      posAffinity: { PG: 0.95, SF: 1.15, C: 1.35 },
      skillKeys: ['shooting2'],
      params: { defendersCount: 1, defSpeedMult: 0.96, guardGapScale: 1.0 }
    },
    {
      id: 'catch_shoot_wing_3',
      label: 'TRIPLO NA ALA',
      shortDesc: 'Receção no perímetro com defesa a fechar — usa bom arco!',
      baseType: 'shoot3',
      difficulty: 2,
      category: 'scoring3',
      posAffinity: { PG: 1.1, SF: 1.35, C: 0.4 },
      skillKeys: ['shooting3'],
      params: { defendersCount: 1, spotFilter: 'wings', defSpeedMult: 0.95, guardGapScale: 1.05 }
    },
    {
      id: 'pnr_classic',
      label: 'PICK & ROLL CLÁSSICO',
      shortDesc: 'Bloqueio direto: pica ao poste (★), abre no canto (3PT) ou ataca!',
      baseType: 'pick_and_roll',
      difficulty: 2,
      category: 'playmaking',
      posAffinity: { PG: 1.75, SF: 0.95, C: 0.65 },
      skillKeys: ['passing', 'dribbling'],
      params: { guardGap: 44, defSpeedMult: 0.92, helpSpeedMult: 0.9 }
    },
    {
      id: 'read_react_offense',
      label: 'LEITURA DE ATAQUE',
      shortDesc: 'Lê a cobertura: lança se o defesa recuar ou assiste o corte!',
      baseType: 'read_react',
      difficulty: 2,
      category: 'playmaking',
      posAffinity: { PG: 1.35, SF: 1.15, C: 0.95 },
      skillKeys: ['passing', 'shooting2', 'shooting3'],
      params: { guardGap: 46, defSpeedMult: 0.95 }
    },
    {
      id: 'fastbreak_2v1',
      label: 'CONTRA-ATAQUE 2v1',
      shortDesc: 'Lê o único defesa à frente: passa ao colega ★ ou ataca o cesto!',
      baseType: 'fastbreak',
      difficulty: 2,
      category: 'transition',
      posAffinity: { PG: 1.5, SF: 1.15, C: 0.7 },
      skillKeys: ['passing', 'dribbling'],
      params: { fbVariant: '2v1', hasTrailer: true, chaserSpeedMult: 1.0 }
    },
    {
      id: 'iso_wing_drive',
      label: 'PENETRAÇÃO 1v1',
      shortDesc: 'Desequilibra o defesa com crossovers (⬅➡), ataca o cesto (⬆) ou faz pull-up (↓)!',
      baseType: 'drive',
      difficulty: 2,
      category: 'slashing',
      posAffinity: { PG: 1.1, SF: 1.15, C: 1.05 },
      skillKeys: ['dribbling', 'speed'],
      params: { defSpeedMult: 0.96, chaseMult: 0.96 }
    },
    {
      id: 'perimeter_contain',
      label: 'DEFESA 1v1',
      shortDesc: 'Arrasta para cortar o ângulo e TOCA no timing certo para roubar ou abafar!',
      baseType: 'defense',
      difficulty: 2,
      category: 'defense',
      posAffinity: { PG: 1.05, SF: 1.1, C: 0.95 },
      skillKeys: ['defense', 'speed'],
      params: { defVariant: '1v1_duel', attackerSpeedMult: 0.96, exposeMult: 1.04 }
    },
    {
      id: 'passing_lane_steal',
      label: 'LINHA DE PASSE',
      shortDesc: 'Lê os olhos do base rival para intercetar o passe ou fechar o lançamento!',
      baseType: 'defense',
      difficulty: 2,
      category: 'defense',
      posAffinity: { PG: 1.45, SF: 1.25, C: 0.70 },
      skillKeys: ['defense', 'passing'],
      params: { defVariant: 'passing_lane', attackerSpeedMult: 1.0 }
    },

    // =========================================================================
    // TIER 3 — DIFÍCIL / ALTA PRESSÃO (★★★☆)
    // =========================================================================
    {
      id: 'pnr_blitz_trap',
      label: 'BLITZ AO PICK & ROLL',
      shortDesc: 'Defesa agressiva fecha no bloqueio — passe rápido ou picado!',
      baseType: 'pick_and_roll',
      difficulty: 3,
      category: 'playmaking',
      posAffinity: { PG: 1.8, SF: 0.9, C: 0.55 },
      skillKeys: ['passing', 'dribbling'],
      params: { guardGap: 28, defSpeedMult: 1.18, helpSpeedMult: 1.18 }
    },
    {
      id: 'triple_threat_tight',
      label: 'AMEAÇA TRIPLA APERTADA',
      shortDesc: 'Marcação colada + ajuda rápida: usa crossover ou Drive & Kick!',
      baseType: 'triple_threat',
      difficulty: 3,
      category: 'slashing',
      posAffinity: { PG: 1.2, SF: 1.3, C: 0.85 },
      skillKeys: ['dribbling', 'passing', 'shooting2'],
      params: { guardGap: 26, defSpeedMult: 1.16, helpSpeedMult: 1.15 }
    },
    {
      id: 'post_fadeaway',
      label: 'FADEAWAY CONTESTADO',
      shortDesc: 'Marcação cerrada no poste/meia-distância — arco alto ou tabela!',
      baseType: 'shoot2',
      difficulty: 3,
      category: 'scoring2',
      posAffinity: { PG: 0.8, SF: 1.15, C: 1.55 },
      skillKeys: ['shooting2', 'defense'],
      params: { defendersCount: 1, spotFilter: 'post', defSpeedMult: 1.18, guardGapScale: 0.82, aimHintMult: 0.92 }
    },
    {
      id: 'pass_needle',
      label: 'PASSE PELA AGULHA',
      shortDesc: '2 defesas rápidos na linha — usa ⬇ PICADO ou ★ LOB cirúrgico!',
      baseType: 'pass',
      difficulty: 3,
      category: 'playmaking',
      posAffinity: { PG: 1.7, SF: 0.85, C: 0.7 },
      skillKeys: ['passing'],
      params: { passDefsCount: 2, defSpeedMult: 1.22, catchRadiusBonus: -1 }
    },
    {
      id: 'contested_iso_drive',
      label: 'ISOLAMENTO CONTRA PRESSÃO',
      shortDesc: 'Defesa rápido com reação curta — encadeia contra-fintas (⬅➡) ou Bump Step-Back!',
      baseType: 'drive',
      difficulty: 3,
      category: 'slashing',
      posAffinity: { PG: 1.15, SF: 1.25, C: 0.95 },
      skillKeys: ['dribbling', 'speed'],
      params: { defSpeedMult: 1.22, chaseMult: 1.15 }
    },
    {
      id: 'iso_drive_help_read',
      label: '1v1 · AJUDA NO GARRAFÃO',
      shortDesc: 'Bate o teu defesa e lê a ajuda (AJD): finaliza/afunda se ficar no canto ou abre para o 3PT se fechar!',
      baseType: 'drive',
      difficulty: 3,
      category: 'slashing',
      posAffinity: { PG: 1.35, SF: 1.30, C: 0.85 },
      skillKeys: ['dribbling', 'passing', 'speed'],
      params: { defSpeedMult: 1.04, chaseMult: 1.02, hasHelpRead: true }
    },
    {
      id: 'fastbreak_1v1_euro',
      label: '1v1 · EURO-STEP',
      shortDesc: 'Espera o defesa fixar tarde e faz swipe (⬅/➡) no timing certo — ou pull-up (↓) antes!',
      baseType: 'fastbreak',
      difficulty: 3,
      category: 'transition',
      posAffinity: { PG: 1.2, SF: 1.35, C: 0.85 },
      skillKeys: ['dribbling', 'shooting2'],
      params: { fbVariant: '1v1_euro', hasTrailer: false, chaserSpeedMult: 1.05 }
    },
    {
      id: 'lockdown_star_iso',
      label: 'TRAVAR A ESTRELA RIVAL',
      shortDesc: 'Duelo 1v1 intenso com fintas e step-backs — arrasta e TOCA no momento exato!',
      baseType: 'defense',
      difficulty: 3,
      category: 'defense',
      posAffinity: { PG: 1.05, SF: 1.15, C: 0.95 },
      skillKeys: ['defense', 'speed'],
      params: { defVariant: '1v1_duel', attackerSpeedMult: 1.16, exposeMult: 0.88 }
    },
    {
      id: 'help_rim_protect',
      label: 'AJUDA & PROTEÇÃO DE ARO',
      shortDesc: 'Colega batido! Arrasta para ajudar no aro e TOCA para abafar ou fechar o canto 3PT!',
      baseType: 'defense',
      difficulty: 3,
      category: 'defense',
      posAffinity: { PG: 0.75, SF: 1.2, C: 1.70 },
      skillKeys: ['defense', 'speed'],
      params: { defVariant: 'help_rim', attackerSpeedMult: 1.06 }
    },

    // =========================================================================
    // TIER 4 — ELITE / HERO BALL & CLUTCH (★★★★)
    // =========================================================================
    {
      id: 'deep_logo_3_double',
      label: 'TRIPLO SOB DUPLA MARCAÇÃO',
      shortDesc: '2 defesas fecham no perímetro longo — lançamento de superestrela!',
      baseType: 'shoot3',
      difficulty: 4,
      category: 'scoring3',
      posAffinity: { PG: 1.15, SF: 1.45, C: 0.35 },
      skillKeys: ['shooting3'],
      params: { defendersCount: 2, spotFilter: 'deep', defSpeedMult: 1.18, guardGapScale: 0.84, aimHintMult: 0.86 }
    },
    {
      id: 'clutch_hero_iso',
      label: 'ISOLAMENTO DECISIVO',
      shortDesc: 'Defesa sufocante no momento crítico — decide ou encontra o colega!',
      baseType: 'triple_threat',
      difficulty: 4,
      category: 'slashing',
      posAffinity: { PG: 1.35, SF: 1.35, C: 0.95 },
      skillKeys: ['dribbling', 'shooting2', 'passing'],
      params: { guardGap: 24, defSpeedMult: 1.26, helpSpeedMult: 1.24, aimHintMult: 0.88 }
    },
    {
      id: 'clutch_freethrows',
      label: 'LANCES LIVRES SOB PRESSÃO',
      shortDesc: 'Pavilhão em silêncio — converte sob pressão máxima!',
      baseType: 'freethrow',
      difficulty: 4,
      category: 'freethrow',
      posAffinity: { PG: 1.0, SF: 1.0, C: 1.0 },
      skillKeys: ['shooting2'],
      params: { defendersCount: 0, aimHintMult: 0.84, shotPressure: true }
    }
  ];

  NSB.match.getSituationById = function (id) {
    for (var i = 0; i < NSB.match.PLAY_CATALOG.length; i++) {
      if (NSB.match.PLAY_CATALOG[i].id === id) return NSB.match.PLAY_CATALOG[i];
    }
    return null;
  };

  NSB.match.getSituationsByDifficulty = function (tier) {
    return NSB.match.PLAY_CATALOG.filter(function (s) { return s.difficulty === tier; });
  };
})(window.NSB);
