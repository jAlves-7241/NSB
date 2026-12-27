(function (NSB) {
  'use strict';

  NSB.data.CONSUMABLES = [
    {
      id: 'nrg-can',
      name: 'Bebida NRG Retro',
      emoji: '⚡',
      price: 12,
      packPrice: 30,
      packQty: 3,
      energyGain: 35,
      fatigueClear: 0,
      desc: 'A clássica lata NSS! Impulso rápido para aguentar um jogo inteiro ou recuperar no banco.',
      effectText: '+35% Energia (Pack 3x por €30)'
    },
    {
      id: 'recovery-massage',
      name: 'Massagem Desportiva',
      emoji: '💆',
      price: 16,
      energyGain: 25,
      fatigueClear: 35,
      desc: 'Solta os músculos e limpa carga acumulada após semanas apertadas.',
      effectText: '+25% Energia · -35 Carga Física'
    },
    {
      id: 'protein-shake',
      name: 'Batido Proteico Pro',
      emoji: '🥤',
      price: 22,
      packPrice: 58,
      packQty: 3,
      energyGain: 60,
      fatigueClear: 20,
      desc: 'Mistura premium para semanas intensas de Liga, Taça e Seleção.',
      effectText: '+60% Energia · -20 Carga (Pack 3x por €58)'
    },
    {
      id: 'physio-session',
      name: 'Fisioterapia & Crioterapia',
      emoji: '🧊',
      price: 38,
      energyGain: 100,
      fatigueClear: 45,
      grantsFreshBoost: true,
      desc: 'Recuperação total + limpeza profunda + pernas frescas (-40% desgaste no próximo jogo!).',
      effectText: '100% Energia · -45 Carga · 🧊 -40% Desgaste'
    }
  ];

  NSB.data.GEAR = [
    {
      id: 'canvas-kicks',
      name: 'Sapatilhas Retro Canvas',
      emoji: '👟',
      slot: 'shoes',
      price: 75,
      desc: 'Aderência clássica no parquet.',
      effectText: '+6 Lançamento 2PT · +5 Drible',
      bonuses: { shooting2: 6, dribbling: 5 }
    },
    {
      id: 'air-arcade',
      name: 'Sapatilhas Air Arcade 92',
      emoji: '🔥',
      slot: 'shoes',
      price: 220,
      desc: 'Amortecimento lendário que faz diferença nos quartos finais.',
      effectText: '+10 Lançamento 2PT · +8 Drible · +6 Velocidade',
      bonuses: { shooting2: 10, dribbling: 8, speed: 6 }
    },
    {
      id: 'gold-signature-kicks',
      name: 'Sapatilhas Assinatura Pro',
      emoji: '👑',
      slot: 'shoes',
      price: 520,
      desc: 'O teu próprio modelo exclusivo com sola de carbono!',
      effectText: '+14 2PT · +10 3PT · +10 Drible · +8 Velocidade',
      bonuses: { shooting2: 14, shooting3: 10, dribbling: 10, speed: 8 }
    },
    {
      id: 'shooter-sleeve',
      name: 'Manga de Lançador',
      emoji: '💪',
      slot: 'sleeve',
      price: 125,
      desc: 'Mantém o braço quente além da linha de 3 pontos.',
      effectText: '+10 Triplos 3PT · +3 2PT',
      bonuses: { shooting3: 10, shooting2: 3 }
    },
    {
      id: 'laser-sleeve',
      name: 'Manga Termo-Elite',
      emoji: '🎯',
      slot: 'sleeve',
      price: 340,
      desc: 'Estabilização de pulso para triplos de longa distância.',
      effectText: '+16 Triplos 3PT · +7 Passe',
      bonuses: { shooting3: 16, passing: 7 }
    },
    {
      id: 'retro-headband',
      name: 'Fita de Cabeça Clássica',
      emoji: '🎽',
      slot: 'headband',
      price: 100,
      desc: 'Estilo inconfundível e visão de jogo apurada.',
      effectText: '+8 Passe · +7 Defesa',
      bonuses: { passing: 8, defense: 7 }
    },
    {
      id: 'titanium-brace',
      name: 'Joelheira Pro-Flex',
      emoji: '🛡️',
      slot: 'brace',
      price: 195,
      desc: 'Estabilidade e arranque rápido sem desgaste nos joelhos.',
      effectText: '+11 Velocidade · +7 Defesa',
      bonuses: { speed: 11, defense: 7 }
    }
  ];

  NSB.data.LIFESTYLE = [
    {
      id: 'street-sneakers',
      name: 'Ténis de Coleção',
      emoji: '✨',
      price: 75,
      lifestylePoints: 1,
      desc: 'Começas a dar nas vistas à saída do pavilhão.',
      effectText: '+5 Adeptos · +3 Vida Pessoal',
      instantEffects: { fans: 5, personal: 3 }
    },
    {
      id: 'retro-console',
      name: 'Consola 16-Bit',
      emoji: '🕹️',
      price: 130,
      lifestylePoints: 1,
      desc: 'Noites de torneio em casa com a equipa.',
      effectText: '+6 Equipa · +5 Vida Pessoal',
      instantEffects: { team: 6, personal: 5 }
    },
    {
      id: 'city-scooter',
      name: 'Scooter Urbana',
      emoji: '🛵',
      price: 300,
      lifestylePoints: 2,
      desc: 'Adeus autocarro! Chegas sempre mais fresco entre jogos.',
      effectText: '+6 Adeptos · +8 Vida · +6% Recup. · -4 Carga',
      instantEffects: { fans: 6, personal: 8 },
      passiveRecovery: 6,
      passiveLoadClear: 4
    },
    {
      id: 'gold-watch',
      name: 'Relógio Cronógrafo',
      emoji: '⌚',
      price: 460,
      lifestylePoints: 2,
      desc: 'A imprensa desportiva adora o teu estilo.',
      effectText: '+12 Adeptos · +4 Vida Pessoal',
      instantEffects: { fans: 12, personal: 4 }
    },
    {
      id: 'downtown-loft',
      name: 'Apartamento no Centro',
      emoji: '🏢',
      price: 720,
      lifestylePoints: 3,
      desc: 'Conforto total e descanso premium entre jornadas.',
      effectText: '+10 Vida · +8 Adeptos · +11% Recup. · -8 Carga',
      instantEffects: { fans: 8, personal: 10 },
      passiveRecovery: 11,
      passiveLoadClear: 8
    },
    {
      id: 'sport-coupe',
      name: 'Coupé Desportivo',
      emoji: '🏎️',
      price: 1250,
      lifestylePoints: 4,
      desc: 'Todos param para tirar foto no parque do pavilhão.',
      effectText: '+16 Adeptos · +12 Vida Pessoal',
      instantEffects: { fans: 16, personal: 12 }
    },
    {
      id: 'villa-court',
      name: 'Moradia com Meia-Quadra',
      emoji: '🏡',
      price: 2200,
      lifestylePoints: 5,
      desc: 'O sonho de qualquer estrela: treinas e recuperas no quintal.',
      effectText: '+15 Vida · +10 Adeptos · +16% Recup. · -12 Carga',
      instantEffects: { fans: 10, personal: 15 },
      passiveRecovery: 16,
      passiveLoadClear: 12
    },
    {
      id: 'luxury-yacht',
      name: 'Iate Atlântico',
      emoji: '🛥️',
      price: 4200,
      lifestylePoints: 7,
      desc: 'Festas de verão épicas com a equipa e celebridades.',
      effectText: '+20 Adeptos · +15 Equipa · +15 Vida',
      instantEffects: { fans: 20, team: 15, personal: 15 }
    },
    {
      id: 'private-jet',
      name: 'Jato Privado NSS',
      emoji: '✈️',
      price: 8500,
      lifestylePoints: 10,
      desc: 'O pináculo absoluto do luxo NSS. Protege-te em back-to-backs!',
      effectText: '+25 Adeptos · +20 Vida · +20% Recup. · -18 Carga',
      instantEffects: { fans: 25, personal: 20 },
      passiveRecovery: 20,
      passiveLoadClear: 18
    }
  ];

  // Classic NSS Staff: Agents & Personal Trainers
  NSB.data.AGENTS = [
    {
      id: 'agent-local',
      name: 'Carlos Mendes (Local)',
      emoji: '💼',
      tier: 1,
      hireFee: 90,
      commissionPct: 5,
      wageBoostPct: 12,
      negotiationPatience: 1,
      desc: 'Consegue melhores salários e dá +1 paciência nas negociações.',
      effectText: '+12% Salários · +1 Paciência · 5% comissão'
    },
    {
      id: 'agent-pro',
      name: 'Sofia Vance (Nacional)',
      emoji: '🕶️',
      tier: 2,
      hireFee: 320,
      commissionPct: 7,
      wageBoostPct: 24,
      negotiationPatience: 2,
      desc: 'Abre portas a clubes de topo e patrocínios com menos requisitos.',
      effectText: '+24% Salários · +2 Paciência · -5% req. Adeptos'
    },
    {
      id: 'agent-super',
      name: 'Jorge "Shark" Silva',
      emoji: '🦈',
      tier: 3,
      hireFee: 850,
      commissionPct: 10,
      wageBoostPct: 40,
      negotiationPatience: 3,
      desc: 'O super-agente lendário. Contratos milionários garantidos.',
      effectText: '+40% Salários · +3 Paciência · -10% req. Adeptos'
    }
  ];

  NSB.data.TRAINERS = [
    {
      id: 'trainer-basic',
      name: 'Prof. Ricardo (Preparador)',
      emoji: '⏱️',
      tier: 1,
      hireFee: 80,
      perMatchFee: 8,
      xpMult: 1.25,
      decayProtection: 0.5,
      energyBonus: 6,
      loadClear: 5,
      trainEnergySave: 2,
      desc: 'Aumenta o XP nos treinos, reduz gasto de energia no treino e acelera recuperação.',
      effectText: '+25% XP · -2%⚡ Treino (38%) · +6% Recup. · -5 Carga · €8/jogo'
    },
    {
      id: 'trainer-pro',
      name: 'Coach Helena (Tática & Físico)',
      emoji: '🏋️',
      tier: 2,
      hireFee: 280,
      perMatchFee: 18,
      xpMult: 1.5,
      decayProtection: 1.0,
      energyBonus: 12,
      loadClear: 10,
      trainEnergySave: 5,
      desc: 'Elimina o decaimento de skills, poupa energia nos treinos e otimiza a recuperação.',
      effectText: '+50% XP · -5%⚡ Treino (35%) · Sem Decaim. · +12% Recup. · €18/jogo'
    },
    {
      id: 'trainer-legend',
      name: 'Mestre Kazuo (Elite)',
      emoji: '🥋',
      tier: 3,
      hireFee: 750,
      perMatchFee: 35,
      xpMult: 1.85,
      decayProtection: 1.0,
      energyBonus: 18,
      loadClear: 16,
      trainEnergySave: 7,
      desc: 'Treino e recuperação de classe mundial. Eficiência máxima em cada drill.',
      effectText: '+85% XP · -7%⚡ Treino (33%) · Sem Decaim. · +18% Recup. · €35/jogo'
    }
  ];

  NSB.data.PARTNER_NAMES = [
    'Inês', 'Mariana', 'Beatriz', 'Carolina', 'Matilde', 'Sofia', 'Cláudia', 'Lara'
  ];
})(window.NSB);
