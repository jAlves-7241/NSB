(function (NSB) {
  'use strict';

  /**
   * OPTIONAL MODULE DATA: Romance, Espectro Good-Girl <-> Bad-Girl,
   * Descrições Físicas, One Night Stands, Atividades & Escândalos Tabloides.
   * Completamente isolado em NSB.modules.romanceData para não poluir o núcleo do jogo.
   */

  var SPECTRUM_TIERS = [
    {
      id: 'angel',
      min: 0,
      max: 22,
      label: 'Good-Girl',
      emoji: '😇',
      pillClass: 'pill-green',
      color: '#16A34A',
      vibe: 'Doce, romântica e certinha. A tua mãe já a quer no jantar de Natal.'
    },
    {
      id: 'sweet',
      min: 23,
      max: 44,
      label: 'Romântica',
      emoji: '💕',
      pillClass: 'pill-cyan',
      color: '#2563EB',
      vibe: 'Carinhosa e divertida. Gosta de mimos, mas também tem o seu lado maroto.'
    },
    {
      id: 'wildcard',
      min: 45,
      max: 64,
      label: 'Imprevisível',
      emoji: '🎭',
      pillClass: 'pill-gold',
      color: '#CA8A04',
      vibe: 'Tanto te faz um piquenique fofo como te convence a fazer loucuras às 3 da manhã.'
    },
    {
      id: 'bad',
      min: 65,
      max: 84,
      label: 'Bad-Girl',
      emoji: '🔥',
      pillClass: 'pill-orange',
      color: '#EA580C',
      vibe: 'Adrenalina pura, zero filtros e íman de paparazzi. O treinador já está a suar.'
    },
    {
      id: 'chaos',
      min: 85,
      max: 100,
      label: 'Caos VIP',
      emoji: '😈',
      pillClass: 'pill-red',
      color: '#DC2626',
      vibe: 'Escândalo ambulante, famosa e sem pudores. Vais aparecer nas revistas todas!'
    }
  ];

  var FIRST_NAMES = [
    'Inês', 'Mariana', 'Beatriz', 'Carolina', 'Matilde', 'Sofia', 'Cláudia', 'Lara',
    'Joana', 'Mafalda', 'Catarina', 'Filipa', 'Diana', 'Rita', 'Daniela', 'Bárbara',
    'Leonor', 'Sara', 'Tatiana', 'Vanessa', 'Raquel', 'Helena', 'Patrícia', 'Nicole',
    'Bianca', 'Camila', 'Verónica', 'Mónica', 'Sílvia', 'Natasha', 'Andreia', 'Bruna',
    'Carina', 'Débora', 'Eduarda', 'Fábia', 'Gabriela', 'Iara', 'Jéssica', 'Kátia',
    'Lúcia', 'Madalena', 'Nádia', 'Olívia', 'Paula', 'Renata', 'Salomé', 'Teresa',
    'Vânia', 'Yara', 'Alice', 'Benedita', 'Constança', 'Eva', 'Francisca', 'Iris',
    'Júlia', 'Kika', 'Luísa', 'Margarida', 'Noémia', 'Pilar', 'Rafaela', 'Susana',
    'Tânia', 'Valéria', 'Zara', 'Alina', 'Chloe', 'Nadia'
  ];

  var LAST_NAMES = [
    'Silva', 'Costa', 'Martins', 'Ferreira', 'Sousa', 'Almeida', 'Mendes', 'Teixeira',
    'Pereira', 'Nogueira', 'Lopes', 'Ribeiro', 'Cardoso', 'Pinto', 'Azevedo', 'Monteiro',
    'Duarte', 'Fonseca', 'Correia', 'Rocha', 'Vale', 'Marques', 'Gomes', 'Santos',
    'Oliveira', 'Rodrigues', 'Fernandes', 'Gonçalves', 'Carvalho', 'Antunes', 'Baptista', 'Barros',
    'Borges', 'Campos', 'Castro', 'Coelho', 'Cruz', 'Dias', 'Esteves', 'Figueiredo',
    'Freitas', 'Guerra', 'Henriques', 'Leal', 'Lourenço', 'Machado', 'Matos', 'Moreira',
    'Neves', 'Nunes', 'Paiva', 'Pires', 'Queirós', 'Ramos', 'Reis', 'Sá',
    'Sequeira', 'Simões', 'Tavares', 'Torres', 'Vaz', 'Vieira'
  ];

  // Physical appearance building blocks (used both for vivid PT-PT text & SVG portrait)
  var SKIN_TONES = [
    { id: 'fair', label: 'pele clara de porcelana', hex: '#F9DEC9' },
    { id: 'light', label: 'pele clara luminosa', hex: '#F1C6A5' },
    { id: 'olive', label: 'pele morena mediterrânica', hex: '#DBA67E' },
    { id: 'tan', label: 'pele bronzeada de verão', hex: '#C68658' },
    { id: 'deep', label: 'pele morena escura radiante', hex: '#8D5524' }
  ];

  var HAIR_COLORS = [
    { id: 'black', label: 'preto azeviche', hex: '#1B1717' },
    { id: 'darkbrown', label: 'castanho escuro', hex: '#3B2314' },
    { id: 'chestnut', label: 'castanho mel', hex: '#6F4222' },
    { id: 'blonde', label: 'loiro dourado', hex: '#E3B94B' },
    { id: 'platinum', label: 'loiro platinado', hex: '#F3E5AB' },
    { id: 'ginger', label: 'ruivo acobreado', hex: '#B84A24' },
    { id: 'wine', label: 'borgonha rebelde', hex: '#7A1C3D', badBias: true }
  ];

  var HAIR_STYLES = [
    { id: 'long_wavy', label: 'comprido e ondulado' },
    { id: 'long_straight', label: 'comprido e liso até à cintura' },
    { id: 'bob', label: 'curto estilo bob elegante' },
    { id: 'ponytail', label: 'apanhado num rabo-de-cavalo alto' },
    { id: 'curly', label: 'encaracolado cheio de volume' }
  ];

  var EYE_COLORS = [
    { id: 'brown', label: 'olhos castanhos expressivos', hex: '#4A2C18' },
    { id: 'hazel', label: 'olhos cor de mel', hex: '#8C6239' },
    { id: 'green', label: 'olhos verdes rasgados', hex: '#2D7D46' },
    { id: 'blue', label: 'olhos azuis hipnotizantes', hex: '#2563EB' }
  ];

  var HEIGHTS = ['1,60m', '1,64m', '1,68m', '1,71m', '1,74m', '1,77m', '1,80m'];

  var BUILDS_GOOD = [
    'silhueta delicada e sorriso fácil',
    'porte elegante e ar simpático',
    'figura atlética de quem faz pilates',
    'estatura elegante e expressão calorosa',
    'silhueta harmoniosa e estilo clássico'
  ];

  var BUILDS_BAD = [
    'curvas de virar cabeças no pavilhão inteiro',
    'silhueta escultural e olhar desafiante',
    'porte de modelo de capa de revista',
    'físico tonificado e presença magnética',
    'curvas marcantes e andar confiante de passarela'
  ];

  var DETAILS_GOOD = [
    { text: 'covinhas encantadoras quando se ri', accessory: 'none', lipHex: '#D97B8A' },
    { text: 'óculos de armação fina que lhe dão ar intelectual', accessory: 'glasses', lipHex: '#C96F7E' },
    { text: 'sardas leves no nariz e camisola de malha fofinha', accessory: 'freckles', lipHex: '#D97B8A' },
    { text: 'brincos de pérola discretos e perfume floral suave', accessory: 'pearls', lipHex: '#C86D7C' },
    { text: 'sorriso tímido e ténis brancos impecáveis', accessory: 'none', lipHex: '#D67B88' }
  ];

  var DETAILS_MID = [
    { text: 'pequena tatuagem de estrela junto à clavícula', accessory: 'hoops', lipHex: '#C94A5A' },
    { text: 'argolas douradas e jaqueta de ganga estilosa', accessory: 'hoops', lipHex: '#C94A5A' },
    { text: 'sorriso maroto e um olhar que parece ler pensamentos', accessory: 'none', lipHex: '#C23B50' },
    { text: 'óculos de sol na cabeça e vestido colorido justo', accessory: 'glasses', lipHex: '#C94A5A' }
  ];

  var DETAILS_BAD = [
    { text: 'batom vermelho vivo, gargantilha preta e tatuagem nas costas', accessory: 'choker', lipHex: '#DC2626' },
    { text: 'vestido preto justo que parou a discoteca inteira', accessory: 'hoops', lipHex: '#B91C1C' },
    { text: 'piercing discreto, casaco de cabedal e olhar de quem não dorme cedo', accessory: 'choker', lipHex: '#BE123C' },
    { text: 'decote ousado, salto alto vertiginoso e ar de problema delicioso', accessory: 'hoops', lipHex: '#DC2626' },
    { text: 'tatuagens artísticas no braço e batom escuro de estrela rock', accessory: 'choker', lipHex: '#9F1239' }
  ];

  var PROFESSIONS_BY_TIER = {
    angel: [
      'Estudante de Medicina', 'Veterinária', 'Bibliotecária', 'Professora Primária',
      'Chef Pasteleira', 'Instrutora de Yoga', 'Voluntária numa ONG'
    ],
    sweet: [
      'Arquiteta', 'Fotógrafa', 'Fisioterapeuta', 'Jornalista Desportiva',
      'Designer de Interiores', 'Nutricionista', 'Enfermeira'
    ],
    wildcard: [
      'Bailarina Contemporânea', 'Hospedeira de Bordo', 'Relações Públicas',
      'Bartender de Cocktails', 'Personal Trainer', 'Cantora Indie', 'Atriz de Teatro'
    ],
    bad: [
      'DJ de Discoteca VIP', 'Modelo de Lingerie', 'Tatuadora', 'Influencer Polémica',
      'Piloto de Motas', 'Promotora de Festas Privadas', 'Ex-Concorrente de Reality Show'
    ],
    chaos: [
      'Atriz de Cinema Adulto (+18)', 'Estrela de OnlyFans VIP', 'Socialite Escandalosa',
      'Supermodelo Sem Filtros', 'Apresentadora de Late-Night Picante'
    ]
  };

  // Special memorable recurring rare VIP prospects (including the requested Atriz Matura!)
  var SPECIAL_GIRLS = [
    {
      specialId: 'atriz-matura-veronica',
      name: 'Verónica "Vênus" Vale',
      age: 39,
      spectrum: 92,
      profession: 'Atriz Matura de Cinema Adulto (+18)',
      isMatureActress: true,
      height: '1,75m',
      physicalDesc: 'Mulherão de 39 anos, cabelo loiro platinado comprido e ondulado, olhos azuis intensos, pele bronzeada, 1,75m, curvas icónicas de capa de revista, batom vermelho clássico e um sorriso experiente de quem já conquistou meio mundo no ecrã.',
      look: {
        skinHex: '#DDA479',
        hairHex: '#F3E5AB',
        hairStyle: 'long_wavy',
        eyeHex: '#2563EB',
        lipHex: '#DC2626',
        accessory: 'choker',
        outfitHex: '#991B1B'
      },
      quirk: 'Os colegas de equipa ficam mudos sempre que ela aparece no estacionamento do pavilhão.'
    },
    {
      specialId: 'atriz-matura-monica',
      name: 'Mónica "Velvet" Monteiro',
      age: 42,
      spectrum: 88,
      profession: 'Atriz Matura & Produtora +18',
      isMatureActress: true,
      height: '1,73m',
      physicalDesc: 'Morena sofisticada de 42 anos, cabelo preto azeviche liso até à cintura, olhos verdes felinos, pele clara luminosa, 1,73m, silhueta escultural num vestido vinho justo, argolas douradas e voz grave que deixa qualquer jornalista nervoso.',
      look: {
        skinHex: '#F1C6A5',
        hairHex: '#1B1717',
        hairStyle: 'long_straight',
        eyeHex: '#2D7D46',
        lipHex: '#B91C1C',
        accessory: 'hoops',
        outfitHex: '#581C87'
      },
      quirk: 'Já tem mais prémios internacionais na estante do que o teu clube inteiro.'
    },
    {
      specialId: 'good-girl-clara',
      name: 'Clara "Marmitas" Oliveira',
      age: 22,
      spectrum: 8,
      profession: 'Nutricionista & Voluntária',
      isMatureActress: false,
      height: '1,66m',
      physicalDesc: 'Morena doce de 22 anos, cabelo castanho mel apanhado num rabo-de-cavalo, olhos castanhos quentes, sardas adoráveis no nariz, 1,66m, sorriso contagiante e uma lancheira de tupperwares saudáveis sempre na mala.',
      look: {
        skinHex: '#F9DEC9',
        hairHex: '#6F4222',
        hairStyle: 'ponytail',
        eyeHex: '#4A2C18',
        lipHex: '#D97B8A',
        accessory: 'freckles',
        outfitHex: '#16A34A'
      },
      quirk: 'Leva o teu treinador às lágrimas de felicidade porque te faz comer brócolos antes dos jogos.'
    },
    {
      specialId: 'bad-girl-tati',
      name: 'Tatiana "Tati" Lux',
      age: 25,
      spectrum: 83,
      profession: 'DJ VIP & Rainha dos Tabloides',
      isMatureActress: false,
      height: '1,76m',
      physicalDesc: 'Ruiva explosiva de 25 anos, cabelo acobreado encaracolado cheio de volume, olhos cor de mel, pele bronzeada, 1,76m, tatuagens estilizadas no ombro, top brilhante e energia para fazer 3 after-parties seguidas.',
      look: {
        skinHex: '#DBA67E',
        hairHex: '#B84A24',
        hairStyle: 'curly',
        eyeHex: '#8C6239',
        lipHex: '#DC2626',
        accessory: 'hoops',
        outfitHex: '#EA580C'
      },
      quirk: 'Tem o número de todos os paparazzi da cidade na marcação rápida.'
    }
  ];

  // =========================================================================
  // DATE & COUPLE ACTIVITIES (4 Romantic + 5 Deep Spicy/BDSM Pillars)
  // =========================================================================
  var DATE_ACTIVITIES = [
    // --- ROMANTIC / CONNECTION SIDE ---
    {
      id: 'candle-dinner',
      side: 'romantic',
      emoji: '🕯️',
      title: 'Jantar / Escapadinha a Dois',
      costCash: 55,
      costEnergy: 5,
      desc: 'Vinho, velas e conversa sem pressas. Aumenta muito a ligação e a Intimidade.',
      tag: 'Romântico 💕 · +Intimidade',
      secretType: null
    },
    {
      id: 'sofa-cuddles',
      side: 'romantic',
      emoji: '🍿',
      title: 'Sofá, Mimos & Recarga',
      costCash: 10,
      costEnergy: 0,
      desc: 'Zero dramas, manta no sofá e descanso físico juntos. (+Energia!)',
      tag: 'Carinho 🛋️ · +Energia',
      secretType: null
    },
    {
      id: 'romantic-bedroom',
      side: 'romantic',
      emoji: '🌹',
      title: 'Noite no Quarto (Normal)',
      costCash: 15,
      costEnergy: 6,
      desc: 'Intimidade genuína entre quatro paredes — 0% segredos. Evolui com os truques que desbloqueares com ela!',
      tag: 'Privado 🔒 · 0% Segredos',
      secretType: null
    },
    {
      id: 'vip-court-seat',
      side: 'romantic',
      emoji: '🏀',
      title: 'Levá-la à Fila VIP',
      costCash: 35,
      costEnergy: 2,
      desc: 'Dás-lhe o melhor lugar do pavilhão — câmaras, adeptos e colegas vão reparar!',
      tag: 'Imprensa 📸',
      secretType: null
    },

    // --- 5 DEEP IRREVERENT / BDSM / +18 PILLARS ---
    {
      id: 'light-seduction',
      side: 'spicy',
      emoji: '👙',
      title: 'Lingerie, Fantasias & Sedução',
      costCash: 25,
      costEnergy: 8,
      desc: '5 experiências atrevidas (lingerie/ligas, fatos, venda, óleos, duche) que desbloqueiam p/ o Quarto Normal desta namorada!',
      tag: '5 Ideias ✨ · Desbloqueáveis',
      opensSeductionModal: true,
      secretType: null
    },
    {
      id: 'bdsm-session',
      side: 'spicy',
      emoji: '🖤',
      title: 'Sessão BDSM & Jogos de Poder',
      costCash: 40,
      costEnergy: 12,
      desc: 'Escolhe quem manda (Tu Dom, Ela Dominatrix ou Switch), evolui do Nv. 0 ao Nv. 3 e lança apostas p/ o próximo jogo!',
      tag: 'BDSM ⛓️ · Evolução Nv. 0→3',
      opensBdsmModal: true,
      secretType: 'bedroom_stunt'
    },
    {
      id: 'record-adult-video',
      side: 'spicy',
      emoji: '📹',
      title: 'Gravar Vídeo +18 Caseiro',
      costCash: 15,
      costEnergy: 10,
      desc: 'Tripé montado, lingerie provocadora e gravação proibida... cuidado se acabarem a mal!',
      tag: 'Privado 🔒 · Risco Chantagem',
      secretType: 'tape'
    },
    {
      id: 'invite-third-person',
      side: 'spicy',
      emoji: '🥂',
      title: 'Noite a Três (Ménage)',
      costCash: 75,
      costEnergy: 16,
      desc: 'Convidar uma 3.ª pessoa para o quarto ou suite de hotel. Pode deixar-te sem conseguir andar!',
      tag: 'Caos +18 😈 · Alto Risco',
      secretType: 'third_party'
    },
    {
      id: 'public-risk',
      side: 'spicy',
      emoji: '🚨',
      title: 'Loucura Fora de Casa',
      costCash: 45,
      costEnergy: 13,
      desc: 'Adrenalina em público: brinquedo remoto no restaurante, pavilhão às 2h, carro no miradouro ou spa clandestino!',
      tag: 'Adrenalina 🚨 · Risco Flagrante',
      secretType: 'photos'
    }
  ];

  // =========================================================================
  // ONE NIGHT STAND FUNNY OUTCOMES (when single)
  // =========================================================================
  var ONE_NIGHT_OUTCOMES = [
    {
      key: 'ons-unforgettable',
      weight: 20,
      emoji: '🔥',
      title: 'Noite Inesquecível!',
      text: 'A química com {name} foi instantânea! Passaram a noite toda sem dormir e saíste de lá com um sorriso de campeão — tudo em segredo total!',
      effects: { energy: -12, personal: 14, fans: 2 },
      hitPress: false
    },
    {
      key: 'ons-cant-walk',
      weight: 14,
      emoji: '🦵',
      title: 'Mal Consegues Andar!',
      text: '{name} não teve piedade nenhuma e puxou por ti até às 5h da manhã! Acordaste com pernas de gelatina e o mister vai estranhar a tua velocidade no próximo jogo!',
      effects: { energy: -14, personal: 15 },
      modifierId: 'cant-walk',
      hitPress: false
    },
    {
      key: 'ons-marks',
      weight: 14,
      emoji: '🐾',
      title: 'Marcas no Pescoço & Gozo no Balneário!',
      text: 'A noite com {name} foi selvagem e ela deixou-te o pescoço marcado de recordação! No balneário os colegas não se calaram com as piadas durante o aquecimento inteiro!',
      effects: { energy: -10, personal: 13, team: 5 },
      modifierId: 'bruised-ego',
      hitPress: false
    },
    {
      key: 'ons-window-escape',
      weight: 15,
      emoji: '🏃',
      title: 'Fuga pela Janela!',
      text: 'Às 4h da manhã tocou a campainha — era o ex-namorado ciumento de {name}, um armário de 2 metros! Saltaste pela janela do 1.º andar com os ténis na mão e fizeste o melhor sprint da tua vida!',
      effects: { energy: -14, personal: 4, skillBoost: { key: 'speed', amount: 1 } },
      pressChance: 0.45,
      newsText: '💨 Insólito: vizinhos juram ter visto {player} a fazer sprints de madrugada sem camisola. "Treino de explosão!", justificou-se.'
    },
    {
      key: 'ons-paparazzi',
      weight: 14,
      emoji: '📸',
      title: 'Paparazzi à Porta do Hotel!',
      text: 'Quando saíste do hotel com {name} às 7h da manhã de óculos escuros, um fotógrafo disparou 40 flashes! Viraste capa de revista cor-de-rosa.',
      effects: { energy: -10, fans: 12, coach: -9, personal: 6 },
      hitPress: true,
      newsText: '📸 ESCÂNDALO LIGHT: {player} apanhado a sair de hotel de manhã cedo com misteriosa {shortDesc}! O mister não achou piada.'
    },
    {
      key: 'ons-teammate-cousin',
      weight: 13,
      emoji: '😱',
      title: 'Afinal era Prima do Colega!',
      text: 'No pequeno-almoço, {name} mostrou-te uma foto de família... e lá estava o teu colega de equipa! No balneário só se ouviam risos e piadas o treino inteiro.',
      effects: { energy: -8, team: -7, fans: 5, personal: 8 },
      pressChance: 0.35,
      newsText: '😂 Clima tenso (e hilariante) no balneário depois de um colega descobrir quem saiu com {player} ontem à noite!'
    },
    {
      key: 'ons-wallet',
      weight: 12,
      emoji: '⌚',
      title: 'Onde Está a Carteira?!',
      text: 'A noite com {name} foi épica, mas quando acordaste ela já tinha ido embora... deixando um bilhete com marca de batom no espelho e €40 a menos na tua mesa de cabeceira!',
      effects: { cash: -40, energy: -10, personal: 5 },
      hitPress: false
    },
    {
      key: 'ons-wants-more',
      weight: 16,
      emoji: '💘',
      title: 'Ela Quer Repetir... A Sério!',
      text: '{name} adorou tanto a noite contigo que te mandou 5 mensagens antes do meio-dia: "Isto foi demasiado bom para ser só uma noite. Vamos tentar namorar?"',
      effects: { energy: -10, personal: 12 },
      offersRelationship: true,
      hitPress: false
    }
  ];

  // Funny tabloid headlines by tier when you start dating someone
  var DATING_START_HEADLINES = {
    angel: [
      '😇 Novo romance! {player} namora com {name} ({profession}). Adeptos derretidos: "Finalmente juízo!"',
      '💐 {player} apresentado em público com {name}. O treinador aplaudiu: "Com ela vai deitar-se às 22h!"'
    ],
    sweet: [
      '💕 Novo casal sensação! {player} e {name} ({profession}) apanhados de mão dada após o treino.',
      '❤️ Cupido marcou triplo! {player} começou a namorar com {name}.'
    ],
    wildcard: [
      '🎭 {player} e {name} ({profession}) são o novo casal do momento — ninguém sabe o que vão aprontar a seguir!',
      '✨ Novo romance! {player} conquistou {name} após uma saída cheia de histórias.'
    ],
    bad: [
      '🔥 BOMBA NAS REVISTAS! {player} anda com a rebelde {name} ({profession})! O treinador pediu logo um café duplo.',
      '🚨 Alerta Tabloide: {player} e {name} já deram que falar na noite da cidade!'
    ],
    chaos: [
      '😈 PAREM AS ROTATIVAS!! {player} assumiu namoro com {name} ({profession})! As redes sociais explodiram!',
      '💋 ESCÂNDALO VIP: {player} trocou os livros de tática pela famosa {name} ({profession})! O balneário está em delírio!'
    ]
  };

  // =========================================================================
  // 5 FOCUSED LIGHT SEDUCTION IDEAS (Unlock PER PARTNER into safe "Normal"!)
  // =========================================================================
  var BEDROOM_EXPERIMENTS = [
    {
      id: 'new-lingerie',
      level: 'light',
      lightUnlockable: true,
      emoji: '👙',
      title: 'Lingerie de Renda, Ligas & Saltos',
      shortLabel: 'Lingerie & Ligas',
      costCash: 45,
      costEnergy: 7,
      desc: 'Conjunto transparente, meias de liga e desfile privado à porta fechada — a renda raramente sobrevive até ao fim.'
    },
    {
      id: 'roleplay-uniform',
      level: 'light',
      lightUnlockable: true,
      emoji: '👩‍⚕️',
      title: 'Roleplay & Fatos (Enfermeira / Camisola)',
      shortLabel: 'Fatos & Roleplay',
      costCash: 35,
      costEnergy: 8,
      desc: 'Desde a tua camisola do clube (sem nada por baixo) até enfermeira sem filtros ou secretária atrevida.'
    },
    {
      id: 'blindfold-senses',
      level: 'light',
      lightUnlockable: true,
      emoji: '🎀',
      title: 'Venda de Seda, Gelo & Provocação',
      shortLabel: 'Venda & Provocação',
      costCash: 20,
      costEnergy: 8,
      desc: 'Tirar a visão, brincar com gelo, chantilly e provocações lentas até perder o controlo.'
    },
    {
      id: 'tantric-massage',
      level: 'light',
      lightUnlockable: true,
      emoji: '💆‍♀️',
      title: 'Massagem Corpo-a-Corpo com Óleos',
      shortLabel: 'Massagem de Óleos',
      costCash: 25,
      costEnergy: 6,
      desc: 'Óleo quente por todo o corpo, mãos sem vergonha e risco de escorregarem ambos do colchão!'
    },
    {
      id: 'steamy-shower',
      level: 'light',
      lightUnlockable: true,
      emoji: '🚿',
      title: 'Duche Escaldante & Balcão da Cozinha',
      shortLabel: 'Duche & Cozinha',
      costCash: 15,
      costEnergy: 9,
      desc: 'Sair da cama: vapor até ao teto no chuveiro ou sobremesa bem porca no mármore da cozinha!'
    }
  ];

  // =========================================================================
  // REAL BDSM RELATIONSHIP PROGRESSION (PER PARTNER · ANY DIRECTION!)
  // =========================================================================
  var BDSM_ROLES = {
    vanilla: {
      id: 'vanilla',
      emoji: '🌹',
      label: 'Clássico',
      short: 'Clássico',
      desc: 'Ainda sem jogos de poder definidos.'
    },
    player_dom: {
      id: 'player_dom',
      emoji: '👑',
      label: 'Tu Mandas (Dom)',
      short: 'Tu Dom',
      desc: 'Tu ditas as regras, os castigos e o ritmo — ela entrega-te o controlo total.'
    },
    girl_dom: {
      id: 'girl_dom',
      emoji: '👠',
      label: 'Ela Manda (Dominatrix)',
      short: 'Ela Dom',
      desc: 'Ela pega no chicote e na coleira, manda-te obedecer e cobra em casa se jogares mal!'
    },
    switch: {
      id: 'switch',
      emoji: '🔄',
      label: 'Switch (Alternam)',
      short: 'Switch',
      desc: 'Numa noite mandas tu, na outra ajoelhas-te tu — guerra de poder sem filtros!'
    }
  };

  var BDSM_TIERS = [
    {
      tier: 0,
      name: 'Sem BDSM',
      emoji: '🌱',
      minIntimacy: 0,
      desc: 'Ainda não quebraram o gelo nos jogos de poder.'
    },
    {
      tier: 1,
      name: 'Nv. 1 · Iniciação',
      emoji: '⛓️',
      minIntimacy: 20,
      desc: 'Algemas, vendas, palmadas, ordens diretas e primeira safeword definida.'
    },
    {
      tier: 2,
      name: 'Nv. 2 · BDSM Assumido',
      emoji: '🖤',
      minIntimacy: 45,
      desc: 'Coleira, cordas shibari, chicote, cera quente, marcas visíveis no balneário e apostas de jogo.'
    },
    {
      tier: 3,
      name: 'Nv. 3 · Sem Travões (+18)',
      emoji: '😈',
      minIntimacy: 75,
      desc: 'Dinâmica intensa de dominação/submissão total, brinquedo remoto em público e maratonas de deixar de rastos!'
    }
  ];

  // Funny next-match temporary modifiers (buffs & debuffs!)
  var MATCH_MODIFIERS = {
    'cant-walk': {
      id: 'cant-walk',
      kind: 'debuff',
      emoji: '🦵',
      label: 'Mal Consegues Andar',
      effectText: '-12 Velocidade, -5 Drible',
      mods: { speed: -12, dribbling: -5 },
      gamesLeft: 1
    },
    'sleep-deprived': {
      id: 'sleep-deprived',
      kind: 'debuff',
      emoji: '😴',
      label: 'Noite em Claro (3 Rounds)',
      effectText: '-8 Velocidade, -5 Triplos, -4 Defesa',
      mods: { speed: -8, shooting3: -5, defense: -4 },
      gamesLeft: 1
    },
    'back-spasm': {
      id: 'back-spasm',
      kind: 'debuff',
      emoji: '🦴',
      label: 'Contratura Lombar Suspeita',
      effectText: '-9 Velocidade, -4 Lanç. 2PT',
      mods: { speed: -9, shooting2: -4 },
      gamesLeft: 1
    },
    'sore-wrists': {
      id: 'sore-wrists',
      kind: 'debuff',
      emoji: '⛓️',
      label: 'Pulsos Doridos (Algemas/Cordas)',
      effectText: '-6 Passe, -5 Triplos',
      mods: { passing: -6, shooting3: -5 },
      gamesLeft: 1
    },
    'bruised-ego': {
      id: 'bruised-ego',
      kind: 'debuff',
      emoji: '🐾',
      label: 'Marcas no Pescoço (Gozado!)',
      effectText: '-4 Defesa (distraído com piadas)',
      mods: { defense: -4 },
      gamesLeft: 1
    },
    'slippery-bruise': {
      id: 'slippery-bruise',
      kind: 'debuff',
      emoji: '🛁',
      label: 'Nódoa Negra do Duche',
      effectText: '-6 Velocidade, -3 Defesa',
      mods: { speed: -6, defense: -3 },
      gamesLeft: 1
    },
    'wax-burn': {
      id: 'wax-burn',
      kind: 'debuff',
      emoji: '🕯️',
      label: 'Costas a Arder da Cera',
      effectText: '-5 Defesa, -4 Velocidade',
      mods: { defense: -5, speed: -4 },
      gamesLeft: 1
    },
    'post-night-glow': {
      id: 'post-night-glow',
      kind: 'buff',
      emoji: '🔥',
      label: 'Confiança nas Nuvens',
      effectText: '+5 Lanç. 2PT, +4 Drible',
      mods: { shooting2: 5, dribbling: 4 },
      gamesLeft: 1
    },
    'zen-legs': {
      id: 'zen-legs',
      kind: 'buff',
      emoji: '💆',
      label: 'Músculos Soltos & Frescos',
      effectText: '+5 Velocidade, +4 Defesa',
      mods: { speed: 5, defense: 4 },
      gamesLeft: 1
    },
    'adrenaline-rush': {
      id: 'adrenaline-rush',
      kind: 'buff',
      emoji: '⚡',
      label: 'Adrenalina All-Star',
      effectText: '+6 Velocidade, +5 Drible',
      mods: { speed: 6, dribbling: 5 },
      gamesLeft: 1
    }
  };

  // =========================================================================
  // SINGLE LIFE ACTIVITIES (Enjoy being single without being forced to date!)
  // =========================================================================
  var SINGLE_ACTIVITIES = [
    {
      id: 'single-bros-night',
      emoji: '🎮',
      title: 'Noite de Solteiro com a Malta',
      costCash: 20,
      costEnergy: 4,
      desc: 'Torneio de consola, pizza e zero discussões sobre quem deixou a toalha molhada na cama.',
      tag: 'Solteiro Feliz 🎮 · +Equipa +Pessoal'
    },
    {
      id: 'single-zen-spa',
      emoji: '🧘',
      title: 'Modo Solteiro Zen & Spa',
      costCash: 30,
      costEnergy: 0,
      desc: 'Sauna, massagem e paz absoluta. O mister adora a tua calma e recuperas energia!',
      tag: 'Paz Total 🧘 · +Energia +Treinador'
    },
    {
      id: 'single-charm-bar',
      emoji: '🍸',
      title: 'Flirt Sem Compromisso no Bar',
      costCash: 25,
      costEnergy: 6,
      desc: 'Pagar uns copos, dar conversa fiada e ir para casa dormir sozinho como um senhor.',
      tag: 'Livre & Leve 🍸 · +Adeptos +Pessoal'
    },
    {
      id: 'single-house-party',
      emoji: '🎉',
      title: 'Festa de Solteiro em Casa',
      costCash: 45,
      costEnergy: 10,
      desc: 'Música alta, amigos e rumores deliciosos na imprensa — sem atar o nó com ninguém!',
      tag: 'Vida Loka 🎉 · +Adeptos +Equipa'
    }
  ];

  // =========================================================================
  // EXPANDED BDSM / POWER-PLAY SESSION CATALOG (54 UNIQUE SCENES!)
  // Organized by tier (tier0, tier1, tier2) x role (player_dom, girl_dom, switch)
  // Placeholders: {name}, {firstName}, {player}, {safeword}
  // =========================================================================
  var BDSM_SESSION_SCENES = {
    tier0: {
      player_dom: [
        {
          key: 'bd0-pdom-blindfold',
          emoji: '👑',
          title: 'Iniciação: Venda de Seda & Regras Tuas!',
          text: 'Vendaste os olhos a {name}, prendeste-lhe as mãos acima da cabeça e assumiste o controlo absoluto do ritmo! Entre palmadas leves e sussurros diretos ao ouvido, ela rendeu-se às tuas ordens sem hesitar!',
          effects: { personal: 22 },
          intimacyGain: 15,
          modifierId: 'post-night-glow',
          secretLabel: 'Sessão de iniciação BDSM com venda e algemas com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-pdom-lingerie-inspect',
          emoji: '👙',
          title: 'Inspeção Oficial de Lingerie & Saltos!',
          text: 'Mandaste {name} vestir o conjunto mais atrevido da gaveta, calçar saltos altos e desfilar devagar à tua frente sem dizer uma palavra! Cada volta lenta elevou a tensão do quarto até o jogo explodir de vez!',
          effects: { personal: 23 },
          intimacyGain: 15,
          modifierId: null,
          secretLabel: 'Desfile privado de lingerie sob as tuas ordens com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-pdom-rules-contract',
          emoji: '📜',
          title: 'Contrato de Regras Escrito no Guardanapo!',
          text: 'Sentaste {name} na cama e ditaste três regras claras para aquela noite — zero respostas tortas, mãos onde tu mandares e palmada imediata se quebrar o silêncio! Ela assinou a rir, mas levou cada ordem bem a sério!',
          effects: { personal: 22 },
          intimacyGain: 16,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Contrato picante de regras do quarto assinado com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-pdom-tie-cuffs',
          emoji: '👔',
          title: 'Algemas Improvisadas com a Gravata do Clube!',
          text: 'Como ainda não tinham algemas à mão, usaste a gravata oficial do clube para prender os pulsos de {name} à cabeceira! O controlo foi total — só vais ter de explicar ao roupeiro porque é que a gravata parece mastigada!',
          effects: { personal: 21 },
          intimacyGain: 14,
          modifierId: null,
          secretLabel: 'Sessão de iniciação usando a gravata oficial do clube com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-pdom-kneel-tease',
          emoji: '🔥',
          title: 'Provocação Lenta & Primeira Ordem Direta!',
          text: 'Com voz baixa e zero pressa, fizeste {name} esperar de joelhos pelo teu sinal enquanto testavam os primeiros limites! A mistura de nervosismo e arrepios deixou-a completamente presa ao teu comando!',
          effects: { personal: 23 },
          intimacyGain: 16,
          modifierId: 'post-night-glow',
          secretLabel: 'Primeira sessão de submissão e provocação verbal com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-pdom-spank-marks',
          emoji: '🖤',
          title: 'Palmadas Leves & Descoberta Sem Volta!',
          text: 'Começaste com provocações suaves e passaste às primeiras palmadas firmes e marcas leves nos ombros de {name} — ela mordeu o lábio e confessou sem fôlego que afinal adora perder o controlo contigo!',
          effects: { personal: 22, energy: -2 },
          intimacyGain: 15,
          modifierId: null,
          secretLabel: 'Noite de iniciação com palmadas e marcas com {name}',
          secretSeverity: 2,
          hitPress: false
        }
      ],
      girl_dom: [
        {
          key: 'bd0-gdom-heels-cuffs',
          emoji: '👠',
          title: 'Iniciação: Saltos Altos & Algemas na Cabeceira!',
          text: '{name} calçou os saltos altos, prendeu-te os pulsos à cabeceira com algemas de cabedal e disse com um sorriso cruel: "A partir de hoje, neste quarto quem manda sou eu — e só falas quando eu deixar!"',
          effects: { personal: 22 },
          intimacyGain: 15,
          modifierId: 'sore-wrists',
          secretLabel: 'Primeira sessão algemado sob o comando de {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-gdom-whisper-orders',
          emoji: '💋',
          title: 'Ordens Diretas da Poltrona (Zero Adereços!)',
          text: 'Sem precisar de chicote nem cordas, {name} sentou-se na poltrona só de renda preta e deu-te ordens secas durante uma hora inteira! Cada vez que hesitavas, ela subia a parada — saíste elétrico!',
          effects: { personal: 23 },
          intimacyGain: 15,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Noite de ordens diretas dada por {name} em lingerie',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-gdom-blindfold-ice',
          emoji: '🧊',
          title: 'Olhos Vendados, Gelo & Unhas de {firstName}!',
          text: '{name} vendou-te os olhos com um lenço de seda, atou-te as mãos atrás das costas e provocou-te com gelo, sussurros e unhas compridas até pedires por favor! Que estreia arrepiante!',
          effects: { personal: 22 },
          intimacyGain: 16,
          modifierId: null,
          secretLabel: 'Sessão vendado com gelo e provocação às mãos de {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-gdom-contract-kneel',
          emoji: '📋',
          title: 'O Regulamento Interno da Chefe!',
          text: '{name} redigiu o "Regulamento do Quarto" no telemóvel e mandou-te concordar de joelhos em frente à cama: quem responder torto ou chegar atrasado leva palmadas sem direito a recurso!',
          effects: { personal: 21 },
          intimacyGain: 15,
          modifierId: 'post-night-glow',
          secretLabel: 'Acordo de obediência assinado de joelhos perante {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-gdom-neck-claim',
          emoji: '🐾',
          title: 'Proibido Mexer & Marca de Posse no Pescoço!',
          text: '{name} obrigou-te a ficar imóvel contra o colchão enquanto te deixava dois chupões impossíveis de disfarçar no pescoço: "É para toda a gente no treino saber que tens dona!"',
          effects: { personal: 22, team: 4 },
          intimacyGain: 15,
          modifierId: 'bruised-ego',
          secretLabel: 'Marcas de posse deixadas por {name} antes do treino',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-gdom-belt-test',
          emoji: '🖤',
          title: 'O Estalo do Teu Próprio Cinto!',
          text: '{name} tirou-te o cinto de cabedal das calças, dobrou-o a meio e deu um estalo seco no ar com um sorriso perigoso! Testou palmadas leves e provocação verbal — percebeste na hora que ela tem jeito natural para mandar!',
          effects: { personal: 23, energy: -2 },
          intimacyGain: 16,
          modifierId: null,
          secretLabel: 'Iniciação com o cinto de cabedal conduzida por {name}',
          secretSeverity: 2,
          hitPress: false
        }
      ],
      switch: [
        {
          key: 'bd0-sw-key-steal',
          emoji: '🔄',
          title: 'Iniciação Switch: Roubo da Chave das Algemas!',
          text: 'Começaste tu a prender {name} com algemas à cabeceira, mas a meio da provocação ela roubou-te a chave do bolso, virou-te contra o colchão e tomou conta do resto! Tensão elétrica do princípio ao fim!',
          effects: { personal: 23 },
          intimacyGain: 16,
          modifierId: null,
          secretLabel: 'Duelo de algemas e inversão de papéis com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-sw-coin-flip',
          emoji: '🪙',
          title: 'Cara Mandas Tu, Coroa Manda {firstName}!',
          text: 'Atiraram uma moeda ao ar de meia em meia hora para decidir quem vestia a pele de chefe! Entre ordens de salto alto, vendas e vinganças imediatas, só apagaram a luz às 3h da manhã!',
          effects: { personal: 23, energy: -3 },
          intimacyGain: 16,
          modifierId: 'sleep-deprived',
          secretLabel: 'Noite de moeda ao ar e trocas de poder com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-sw-blindfold-swap',
          emoji: '🎀',
          title: 'Troca de Venda com Juros!',
          text: 'Na primeira parte mandaste tu de olhos vendados nela; na segunda, {name} tirou a venda, prendeu-te os pulsos e devolveu-te cada provocação a dobrar! Pulsos doridos, mas que estreia!',
          effects: { personal: 22 },
          intimacyGain: 15,
          modifierId: 'sore-wrists',
          secretLabel: 'Sessão de venda trocada e pulsos atados com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-sw-wrestle-bed',
          emoji: '⚡',
          title: 'Luta Pelo Comando em Cima do Colchão!',
          text: 'Desafiaram-se a ver quem conseguia algemar o outro primeiro — virou um combate corpo-a-corpo cheio de risos, provocações e zero pudores que disparou a adrenalina de ambos!',
          effects: { personal: 24 },
          intimacyGain: 16,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Combate divertido pelas algemas em cima da cama com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-sw-rules-negotiation',
          emoji: '📝',
          title: 'Lista de Fantasias Lida em Voz Alta!',
          text: 'Cada um escreveu cinco ordens sem filtros num papel e trocaram as folhas — só a leitura já deixou o quarto a ferver, e testaram quase tudo na mesma noite entre trocas constantes de controlo!',
          effects: { personal: 22 },
          intimacyGain: 16,
          modifierId: 'post-night-glow',
          secretLabel: 'Lista secreta de ordens e fantasias partilhada com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd0-sw-spank-duel',
          emoji: '😈',
          title: 'Provocação Verbal & Troca a Cada Palavra!',
          text: 'Combinaram que sempre que um provocasse o outro com lata, trocavam imediatamente de papel — acabou numa guerra deliciosa de palmadas, ordens ao ouvido e zero paciência para regras calmas!',
          effects: { personal: 23 },
          intimacyGain: 15,
          modifierId: null,
          secretLabel: 'Guerra de provocações e palmadas alternadas com {name}',
          secretSeverity: 2,
          hitPress: false
        }
      ]
    },

    tier1: {
      player_dom: [
        {
          key: 'bd1-pdom-shibari-silk',
          emoji: '🪢',
          title: 'Shibari Vermelho Sobre Lingerie Preta!',
          text: 'Ataste {name} em cordas de seda vermelha sobre a lingerie preta e tomaste conta de cada centímetro sem pressas! Ela perdeu a noção das horas entregue a ti — e tu saíste em modo alfa absoluto!',
          effects: { personal: 25 },
          intimacyGain: 16,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Sessão shibari com cordas de seda vermelha com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd1-pdom-rope-gymbag',
          emoji: '😂',
          title: 'Corda de Seda Caída no Balneário!',
          text: 'A sessão de coleira e bondage com {name} foi escaldante — o problema foi meteres por engano a corda vermelha no saco do treino! Quando caiu à frente da equipa, o capitão perguntou se viraste alpinista!',
          effects: { personal: 23, team: 7, coach: -3 },
          intimacyGain: 15,
          modifierId: null,
          secretLabel: 'Corda de bondage descoberta no saco do ginásio após noite com {name}',
          secretSeverity: 2,
          pressChance: 0.28,
          newsText: '🪢 Risota no balneário: colegas gozam com "corda de seda misteriosa" caída do saco de treino de {player}!'
        },
        {
          key: 'bd1-pdom-sailor-knots',
          emoji: '✂️',
          title: 'Nós de Marinheiro Impossíveis!',
          text: 'Tentaste replicar um nó shibari japonês em {name}, mas apertaste tanto que virou um nó de âncora impossível de desatar! Tiveste de ir buscar a tesoura da cozinha em boxers enquanto ela chorava a rir presa à cama!',
          effects: { personal: 24 },
          intimacyGain: 15,
          modifierId: null,
          secretLabel: 'Corda shibari cortada à tesoura durante sessão com {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd1-pdom-collar-kneel',
          emoji: '👑',
          title: 'Coleira de Cabedal & Submissão de Joelhos!',
          text: 'Estreaste a coleira de cabedal preta com argola metálica em {name}! Ela atravessou o quarto de joelhos só de ligas e saltos altos até aos teus pés, à espera da tua ordem seguinte — ego nas nuvens!',
          effects: { personal: 26 },
          intimacyGain: 17,
          modifierId: 'post-night-glow',
          secretLabel: 'Sessão de coleira e submissão total de {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd1-pdom-paddle-rhythm',
          emoji: '🖤',
          title: 'Paddle de Cabedal & Contagem em Voz Alta!',
          text: 'Vendaste {name} e estreaste o paddle de cabedal com uma regra simples: contar cada palmada em voz alta sem perder o fio! Ela falhou o número de propósito três vezes só para voltares ao início!',
          effects: { personal: 25 },
          intimacyGain: 16,
          modifierId: 'zen-legs',
          secretLabel: 'Sessão de paddle e contagem vendada com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd1-pdom-wax-drip',
          emoji: '🕯️',
          title: 'Cera Morna, Gelo & Privação Sensorial!',
          text: 'Com {name} de olhos vendados e pulsos presos, alternaste gotas de cera morna com cubos de gelo pelas costas dela! O contraste fê-la arrepiar dos pés à cabeça e quase sussurrar {safeword} de pura intensidade!',
          effects: { personal: 25, energy: -3 },
          intimacyGain: 16,
          modifierId: null,
          secretLabel: 'Sessão sensorial de cera quente e gelo com {name}',
          secretSeverity: 3,
          hitPress: false
        }
      ],
      girl_dom: [
        {
          key: 'bd1-gdom-collar-locker',
          emoji: '🐾',
          title: 'Coleira, Chicote & Marcas no Balneário!',
          text: '{name} pôs-te uma coleira de cabedal, mandou-te ajoelhar e não poupou no chicote nem nas unhas nas tuas costas! No duche do balneário os colegas viram as marcas todas e perguntaram se dormiste numa jaula com um leopardo!',
          effects: { personal: 25, team: 6, coach: -4 },
          intimacyGain: 16,
          modifierId: 'bruised-ego',
          secretLabel: 'Sessão de coleira e chicote às ordens de {name}',
          secretSeverity: 3,
          pressChance: 0.25,
          newsText: '🐾 Risota no balneário: colegas perguntam que "felino" deixou marcas suspeitas nas costas de {player}!'
        },
        {
          key: 'bd1-gdom-wrong-candle',
          emoji: '🕯️',
          title: 'A Vela Errada & {safeword} na Ponta da Língua!',
          text: '{name} amarrou-te de olhos vendados para testar cera quente — mas enganou-se na vela aromática da sala, que derrete a ferver! Saltaste tanto no colchão que quase berraste {safeword}, mas a noite acabou em fogo!',
          effects: { personal: 23, energy: -4 },
          intimacyGain: 15,
          modifierId: 'wax-burn',
          secretLabel: 'Incidente escaldante com cera quente às mãos de {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd1-gdom-shibari-bound',
          emoji: '🪢',
          title: 'Embrulhado em Cordas pela Dominatrix!',
          text: '{name} passou a tarde a ver vídeos de shibari e prendeu-te os pulsos e tornozelos como um presente de Natal! De botas de cabedal e lingerie vermelha, provocou-te durante uma hora sem te deixar soltar um milímetro!',
          effects: { personal: 25, energy: -3 },
          intimacyGain: 16,
          modifierId: 'sore-wrists',
          secretLabel: 'Sessão de shibari imobilizado por {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd1-gdom-courier-door',
          emoji: '📦',
          title: 'Estafeta Apanhou-te de Coleira à Porta!',
          text: 'No meio da sessão, a campainha tocou e {name} ordenou-te em tom de brincadeira que fosses buscar o sushi — só que te esqueceste da coleira de cabedal ao pescoço! O estafeta arregalou os olhos, largou o saco e desceu as escadas a voar!',
          effects: { personal: 22, fans: 4, coach: -3 },
          intimacyGain: 15,
          modifierId: 'bruised-ego',
          secretLabel: 'Estafeta que te viu de coleira de cabedal em casa de {name}',
          secretSeverity: 3,
          pressChance: 0.35,
          newsText: '📦 Rumor insólito: estafeta de entregas jura ter visto {player} à porta de casa com "um acessório muito pouco desportivo" ao pescoço!'
        },
        {
          key: 'bd1-gdom-paddle-count',
          emoji: '👠',
          title: 'Paddle de Cabedal & Disciplina Rígida!',
          text: '{name} estreou o paddle preto com uma regra cruel: por cada piada que fizesses, levavas mais cinco palmadas sem reclamar! Saíste com o ego perfeitamente domado e a adrenalina no teto!',
          effects: { personal: 26 },
          intimacyGain: 16,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Sessão de paddle e disciplina aplicada por {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd1-gdom-sensory-denial',
          emoji: '🖤',
          title: 'Privação Sensorial & Tortura Lenta!',
          text: 'Venda opaca, auscultadores com música grave e pulsos atados à cama: {name} manteve-te duas horas às cegas entre provocações, chicote suave e sussurros até ficares com as pernas de manteiga!',
          effects: { personal: 26, energy: -5 },
          intimacyGain: 17,
          modifierId: 'cant-walk',
          secretLabel: 'Sessão de privação sensorial de duas horas com {name}',
          secretSeverity: 3,
          hitPress: false
        }
      ],
      switch: [
        {
          key: 'bd1-sw-cuff-key-neighbor',
          emoji: '🔧',
          title: 'Chave das Algemas Atrás do Roupeiro!',
          text: 'Alternaram quem mandava com coleira e algemas até a chave cair atrás do roupeiro de 200kg! Tiveste de chamar o vizinho de alicate às 2h da manhã enquanto {name} se escondia sob o lençol a chorar a rir!',
          effects: { personal: 19, fans: 5, coach: -4 },
          intimacyGain: 14,
          modifierId: 'sore-wrists',
          secretLabel: 'Incidente das algemas cortadas pelo vizinho às 2h com {name}',
          secretSeverity: 2,
          pressChance: 0.42,
          newsText: '🔧 INSÓLITO: vizinho chamado a casa de {player} de madrugada com um alicate para "cortar equipamento preso"!'
        },
        {
          key: 'bd1-sw-whip-duel',
          emoji: '🖤',
          title: 'Duelo de Chicote, Unhas & Adrenalina!',
          text: 'Ninguém cedeu um milímetro — primeiro mandaste tu com a coleira, depois virou {name} o jogo de salto alto e chicote! Ficaram ambos marcados, sem pernas e completamente viciados um no outro!',
          effects: { personal: 26, energy: -4 },
          intimacyGain: 16,
          modifierId: 'cant-walk',
          secretLabel: 'Noite BDSM intensa de duelo de chicote com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd1-sw-wax-revenge',
          emoji: '🕯️',
          title: 'Vingança da Vela Quente!',
          text: 'Começaste tu a pingar cera quente pelas costas de {name} de sorriso maroto — mas ela soltou uma mão, roubou-te a vela, empurrou-te para o colchão e cobrou-te o dobro nas tuas omoplatas!',
          effects: { personal: 24, energy: -3 },
          intimacyGain: 15,
          modifierId: 'wax-burn',
          secretLabel: 'Troca de papéis com cera quente no quarto de {name}',
          secretSeverity: 2,
          hitPress: false
        },
        {
          key: 'bd1-sw-collar-pass',
          emoji: '⛓️',
          title: 'A Coleira Trocou de Pescoço Três Vezes!',
          text: 'Inventaram uma regra maluca: sempre que quem estava por baixo conseguisse arrancar um gemido alto ao outro, trocavam a coleira de cabedal na hora! Uma noite inteira de reviravoltas épicas!',
          effects: { personal: 26 },
          intimacyGain: 17,
          modifierId: 'post-night-glow',
          secretLabel: 'Duelo da coleira trocada três vezes com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd1-sw-neighbor-broom',
          emoji: '🧹',
          title: 'Vassourada no Teto da Vizinha de Baixo!',
          text: 'Entre estalos de paddle, cabeceira a bater na parede e ordens gritadas à vez, a vizinha do 2.º andar desatou a bater no teto com uma vassoura às 1h30 — e vocês só riram ainda mais alto!',
          effects: { personal: 24, fans: 3, coach: -2 },
          intimacyGain: 15,
          modifierId: null,
          secretLabel: 'Queixa da vizinha por barulho de sessão BDSM com {name}',
          secretSeverity: 2,
          pressChance: 0.30,
          newsText: '🧹 Condomínio em polvorosa: vizinhos queixam-se de "estalos misteriosos e música alta" de madrugada no apartamento de {player}!'
        },
        {
          key: 'bd1-sw-rope-tangle',
          emoji: '🪢',
          title: 'Emaranhado de Cordas Nível Ginástica Olímpica!',
          text: 'Quiseram atar-se ao mesmo tempo com cordas de seda e acabaram num nó humano absurdo no meio do colchão! Valia cada risada, mas as tuas costas ficaram a pedir fisioterapia!',
          effects: { personal: 23, energy: -4 },
          intimacyGain: 15,
          modifierId: 'back-spasm',
          secretLabel: 'Emaranhado acrobático de cordas de seda com {name}',
          secretSeverity: 2,
          hitPress: false
        }
      ]
    },

    tier2: {
      player_dom: [
        {
          key: 'bd2-pdom-dawn-marathon',
          emoji: '🥵',
          title: 'Maratona de Dominação Até Amanhecer!',
          text: 'Coleira, venda, cordas e três rounds sob o teu comando absoluto — {name} cumpriu todas as tuas ordens sem hesitar até o despertador tocar às 6h! Vais jogar sem dormir um único minuto!',
          effects: { personal: 28, energy: -8 },
          intimacyGain: 17,
          modifierId: 'sleep-deprived',
          secretLabel: 'Maratona BDSM até às 6h da manhã sob teu comando com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-pdom-mirror-neon',
          emoji: '👑',
          title: 'Espelho Gigante, Néon Vermelho & Lingerie!',
          text: 'Luz néon vermelha, espelho de parede inteira e {name} de lingerie de cabedal e coleira a ver refletida cada ordem tua! Saíste de casa com ego de MVP absoluto!',
          effects: { personal: 27 },
          intimacyGain: 16,
          modifierId: 'post-night-glow',
          secretLabel: 'Show privado de dominação em frente ao espelho com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-pdom-remote-dinner',
          emoji: '📳',
          title: 'Comando Remoto no Jantar de Luxo!',
          text: 'Levaste {name} a jantar fora com um brinquedo de controlo remoto escondido e o comando no teu bolso! Sempre que o empregado servia o vinho, carregavas no máximo — ela mordeu o guardanapo e fugiram antes do prato principal!',
          effects: { personal: 28, fans: 4, coach: -3 },
          intimacyGain: 17,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Sessão com brinquedo remoto em restaurante público com {name}',
          secretSeverity: 3,
          pressChance: 0.35,
          newsText: '🍷 Mistério gastronómico: {player} e {name} abandonaram um restaurante de luxo a correr sem tocar nos bifes!'
        },
        {
          key: 'bd2-pdom-secret-closet',
          emoji: '🚪',
          title: 'Inauguração do Armário +18 Secreto!',
          text: 'Abriste o armário trancado a chave cheio de arneses, chicote de cabedal, algemas pesadas e mordaça de seda! Foram três horas seguidas sem travões que deixaram até as tuas pernas a tremer!',
          effects: { personal: 29, energy: -7 },
          intimacyGain: 18,
          modifierId: 'cant-walk',
          secretLabel: 'Maratona de 3h com o armário +18 secreto com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-pdom-safeword-edge',
          emoji: '🔥',
          title: 'No Limite de {safeword}!',
          text: 'Levaste {name} ao limite exato com venda opaca, cera quente, gelo e ordens secas — ela esteve a meio segundo de gritar {safeword}, mas aguentou e desabou rendida nos teus braços num pós-cuidados perfeito!',
          effects: { personal: 27 },
          intimacyGain: 17,
          modifierId: 'zen-legs',
          secretLabel: 'Sessão extrema no limite da safeword com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-pdom-court-reward',
          emoji: '🏀',
          title: 'Prémio Por Cada Triplo do Treino!',
          text: 'Ligaste o basquetebol ao quarto: por cada triplo acertado no último treino, {name} cumpriu uma ordem tua de coleira, saltos altos e poses impossíveis! Acabaste de costas presas mas de sorriso rasgado!',
          effects: { personal: 27, energy: -5 },
          intimacyGain: 16,
          modifierId: 'back-spasm',
          secretLabel: 'Pacto picante de prémios por triplos cumprido por {name}',
          secretSeverity: 3,
          hitPress: false
        }
      ],
      girl_dom: [
        {
          key: 'bd2-gdom-3h-merciless',
          emoji: '🦵',
          title: 'Dominatrix Sem Piedade: 3 Horas de Joelhos!',
          text: '{name} vestiu cabedal dos pés à cabeça, pôs-te a coleira e deu-te uma sessão sem filtros de 3 horas — ordens, chicote, privação e zero descanso! Acordaste com pernas de gelatina e o mister vai estranhar!',
          effects: { personal: 28, energy: -8 },
          intimacyGain: 17,
          modifierId: 'cant-walk',
          secretLabel: 'Sessão extrema de 3h de submissão às mãos de {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-gdom-bdsm-cross',
          emoji: '⛓️',
          title: 'Preso na Cruz e Castigado!',
          text: 'Após te prender as mãos e os braços, {name} fez o que quis de ti e castigou-te até ao limite. Entre chibatas e chicotes, aquilo por que as tuas costas passaram vai lembrar-te sempre desta noite e de como lhe pertences',
          effects: { personal: 28, energy: -15 },
          intimacyGain: 20,
          modifierId: 'bruised-ego',
          secretLabel: 'Atado a uma cruz de BDSM',
          secretSeverity: 3,
          hitPress: false
        },
        {
        key: 'bd2-gdom-pegging-over-chair',
        emoji: '🪑',
        title: 'Dobrado Sobre a Cadeira de Escritório!',
        text: '{name} arrastou a cadeira de secretária para o centro do quarto, dobrou-te sobre o braço dela e apertou as correias do arnês antes de te abrir a passo lento e cruel! Cada estocada empurrava-te contra o assento até o couro ranger; ela contava as investidas em voz alta como quem conta séries no ginásio — "quarenta... os teus gritos são a melhor análise de vídeo que já fiz"! Quando te fodeu até as pernas darem, sentou-se exausta na cadeira e obrigou-te a descansar no chão, de joelhos, com a cabeça no colo dela!',
        effects: { personal: 29, energy: -12 },
        intimacyGain: 20,
        modifierId: 'bruised-ego',
        secretLabel: 'Pegging implacável sobre a cadeira de {name}',
        secretSeverity: 4,
        hitPress: false
        },
        {
        key: 'bd2-gdom-pegging-bench',
        emoji: '🛠️',
        title: 'Banco de Massagem Usado Para Outros Fins!',
        text: '{name} prendeu-te os tornozelos às pernas do banco de massagens e fudeu-te de barriga para baixo, com o rabo na borda e ela em pé! Cada empurrão fazia o banco retinir e a tua ficha de avaliação física parecer uma piada. Há dias em que só te possui, este é daqueles em que só acaba quando não conseguires pensar.',
        effects: { personal: 28, energy: -13, coach: -3 },
        intimacyGain: 20,
        modifierId: 'bruised-ego',
        secretLabel: 'Prendido ao banco de massagens por {name}',
        secretSeverity: 4,
        pressChance: 0.05,
        newsText: '🤔 Por que razão {player} pediu ao clube um banco de massagens "para casa"? O roupeiro não fez perguntas. A conta é outra.'
        },
        {
        key: 'bd2-gdom-face-sitting-double',
        emoji: '🍑',
        title: 'Usado, Montado e Virado ao Contrário!',
        text: '{name} usou-te como quis esta noite: primeiro sentou-se na tua cara para o primeiro orgasmo. Depois, mandou-te comeres-lhe o cu. Como um bom menino obedeceste',
        effects: { personal: 28, energy: -7 },
        intimacyGain: 19,
        modifierId: 'sleep-deprived',
        secretLabel: 'Noite inteira como trono oral da Dominatrix {name}',
        secretSeverity: 3,
        hitPress: false
        },
        {
        key: 'bd2-gdom-ride-and-edge',
        emoji: '🐎',
        title: 'Montada de Campeã, Ruína de Recorde!',
        text: '{name} empinou-te na cama, sentou-se no teu colo e comandou-te com o cu: subia devagar, descia de um golpe, e rodava enquanto te deixava louco por mais! Quando finalmente te deu o que querias, apertou-te tão fundo que viste estrelas e ainda te mandou limpar tudo com a boca, educadamente!',
        effects: { personal: 29, energy: -7 },
        intimacyGain: 20,
        modifierId: 'sleep-deprived',
        secretLabel: 'Montada com contagem de orgasmo controlada por {name}',
        secretSeverity: 3,
        hitPress: false
        },
        {
        key: 'bd2-gdom-spanking-aftermath',
        emoji: '🍑',
        title: 'O Rabo Ainda Não Recuperou!',
        text: '{name} decidiu dedicar a noite ao spanking e apareceu com uma coleção de paddles de couro, uma palmatória e um sorriso perversamente satisfeito. Entre palmadas e castigos previamente combinados, acabaste com as nádegas bastante sensíveis. De manhã, sentar-te para tomar o pequeno-almoço revelou-se uma tarefa surpreendentemente complicada!',
        effects: { personal: 31, energy: -10 },
        intimacyGain: 22,
        modifierId: 'bruised-ego',
        secretLabel: 'Marcas da sessão de spanking com {name}',
        secretSeverity: 3,
        hitPress: false
        },
        {
          key: 'bd2-gdom-court-discipline',
          emoji: '👠',
          title: 'Disciplina de Ferro & Aviso Para o Jogo!',
          text: '{name} encostou o salto alto ao teu peito, deixou-te uma marca escondida na clavícula e avisou-te com olhar gélido: "Se amanhã defenderes mal, hoje foi só o aquecimento!" Entraste em modo fera!',
          effects: { personal: 27 },
          intimacyGain: 16,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Pacto de disciplina pré-jogo imposto por {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-gdom-remote-cafe',
          emoji: '☕',
          title: 'Controlo Remoto na Esplanada Chique!',
          text: '{name} obrigou-te a acompanhá-la a uma esplanada cheia de gente com o brinquedo remoto ligado! Ela bebia o café impávida de perna cruzada enquanto te via suar em bica sempre que carregava no botão!',
          effects: { personal: 26, fans: 4, coach: -3 },
          intimacyGain: 17,
          modifierId: 'bruised-ego',
          secretLabel: 'Humilhação picante com comando remoto na esplanada com {name}',
          secretSeverity: 3,
          pressChance: 0.30,
          newsText: '☕ Insólito: clientes estranharam ver {player} a tremer e a entornar o café três vezes seguidas enquanto {name} sorria tranquila!'
        },
        {
          key: 'bd2-gdom-turtleneck-heat',
          emoji: '🥵',
          title: 'Gola Alta a 28ºC Para Esconder as Marcas!',
          text: '{name} não teve compaixão do teu pescoço nem dos teus ombros com o chicote e os dentes! Apareceste no treino de camisola de gola alta com 28 graus lá fora e os colegas arrancaram-ta a chorar a rir!',
          effects: { personal: 27, team: 8, coach: -3 },
          intimacyGain: 16,
          modifierId: 'bruised-ego',
          secretLabel: 'Marcas intensas de {name} descobertas sob gola alta no treino',
          secretSeverity: 3,
          pressChance: 0.32,
          newsText: '😂 Balneário em lágrimas de riso depois de {player} tentar treinar de camisola de gola alta com 28 graus!'
        },
        {
          key: 'bd2-gdom-neon-throne',
          emoji: '😈',
          title: 'Trono Néon, Champanhe & Zero Sono!',
          text: 'Quarto banhado a néon roxo, espelho gigante e {name} sentada na poltrona como rainha absoluta: obrigou-te a servir-lhe champanhe de coleira antes de três rounds implacáveis até às 5h!',
          effects: { personal: 28, energy: -7 },
          intimacyGain: 17,
          modifierId: 'sleep-deprived',
          secretLabel: 'Noite inteira a servir a Dominatrix {name} sob luz néon',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-gdom-safeword-limit',
          emoji: '🕯️',
          title: '{safeword} Quase Gritada no Limite!',
          text: 'Algemas nos tornozelos, venda preta, cera quente a pingar no peito e estalos de chicote: {name} levou-te tão perto do limite que já tinhas {safeword} na garganta — parou no segundo exato para te beijar!',
          effects: { personal: 28, energy: -5 },
          intimacyGain: 18,
          modifierId: 'wax-burn',
          secretLabel: 'Sessão de cera quente e chicote no limite absoluto com {name}',
          secretSeverity: 3,
          hitPress: false
        }
      ],
      switch: [
        {
          key: 'bd2-sw-broken-bed',
          emoji: '💥',
          title: 'Caos +18 Sem Travões — Estrado Partido!',
          text: 'Entre cordas, chicote, posições acrobáticas e inversões de comando a cada vinte minutos com {name}, o estrado da cama deu um estalo seco e desabou até ao chão! €40 num estrado novo e costas a pedir fisio!',
          effects: { cash: -40, personal: 28, energy: -6 },
          intimacyGain: 17,
          modifierId: 'back-spasm',
          secretLabel: 'Estrado da cama partido ao meio durante sessão Switch com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-sw-turtleneck-marks',
          emoji: '🐾',
          title: 'Gola Alta a 28ºC & Autocolante no Cacifo!',
          text: 'A inversão Switch com {name} foi tão selvagem que ficaram ambos marcados dos pés à cabeça! Tentaste disfarçar de gola alta no treino com 28 graus e o plantel colou um aviso "Cuidado: Fera à Solta" no teu cacifo!',
          effects: { personal: 27, team: 8 },
          intimacyGain: 16,
          modifierId: 'bruised-ego',
          secretLabel: 'Marcas por todo o corpo após guerra Switch com {name}',
          secretSeverity: 3,
          pressChance: 0.28,
          newsText: '😂 Plantel diverte-se depois de {player} aparecer de gola alta no calor de verão para esconder "arranhões de treino"!'
        },
        {
          key: 'bd2-sw-3h-war',
          emoji: '🦵',
          title: 'Guerra Total de 3 Horas Pela Coleira!',
          text: 'Três horas seguidas sem ninguém aceitar perder a coroa: mal prendias {name}, ela escapava, punha-te a coleira e aplicava castigo a dobrar! Acordaram ambos sem conseguir dobrar os joelhos!',
          effects: { personal: 29, energy: -8 },
          intimacyGain: 18,
          modifierId: 'cant-walk',
          secretLabel: 'Maratona Switch de 3 horas sem travões com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-sw-secret-armory',
          emoji: '🖤',
          title: 'Armário +18 Aberto + Cronómetro de 15 Min!',
          text: 'Despejaram o armário secreto na cama — espelho, néon, cordas, algemas e paddle — e meteram um alarme de 15 em 15 minutos para inverter quem manda! Zero horas dormidas, 100% loucura!',
          effects: { personal: 28, energy: -7 },
          intimacyGain: 17,
          modifierId: 'sleep-deprived',
          secretLabel: 'Noitada sem dormir com o armário +18 e cronómetro com {name}',
          secretSeverity: 3,
          hitPress: false
        },
        {
          key: 'bd2-sw-remote-bar',
          emoji: '🍸',
          title: 'Dois Comandos Remotos no Bar VIP!',
          text: 'Levaram DOIS brinquedos remotos para um bar VIP: quem se engasgasse primeiro com o cocktail passava o resto da noite de coleira em casa! O barman ainda tenta perceber porque saíram os dois vermelhos a correr!',
          effects: { personal: 28, fans: 5, coach: -3 },
          intimacyGain: 17,
          modifierId: 'adrenaline-rush',
          secretLabel: 'Duelo de comandos remotos num bar VIP com {name}',
          secretSeverity: 3,
          pressChance: 0.35,
          newsText: '🍸 Estranho: {player} e {name} deixaram dois cocktails intactos num bar VIP e saíram a correr de mãos dadas!'
        },
        {
          key: 'bd2-sw-safeword-tie',
          emoji: '⛓️',
          title: 'Empate Técnico no Limite de {safeword}!',
          text: '{name} esteve quase a gritar {safeword} quando a prendeste em shibari no espelho, e dez minutos depois eras tu a tremer sob o paddle dela! Pulsos doridos e química nuclear!',
          effects: { personal: 27, energy: -5 },
          intimacyGain: 17,
          modifierId: 'sore-wrists',
          secretLabel: 'Empate extremo no limite da safeword com {name}',
          secretSeverity: 3,
          hitPress: false
        }
      ]
    }
  };

  // =========================================================================
  // SPICY POST-MATCH BET TEMPLATES & OUTCOMES (PRIZES + PUNISHMENTS!)
  // =========================================================================
  var BDSM_BET_TEMPLATES = {
    player_dom: [
      {
        key: 'bet-tpl-pdom-1',
        targetRating: 7.0,
        desc: '👑 Aposta do Chefe: Faz Nota ≥ 7.0 e {firstName} fica sob as tuas ordens de lingerie e coleira sem dizer não; se falhares, manda ela!'
      },
      {
        key: 'bet-tpl-pdom-2',
        targetRating: 7.2,
        desc: '⛓️ Regra do MVP: Nota ≥ 7.2 dá-te direito a escolher a fantasia, as algemas e o ritmo hoje à noite; abaixo disso, ajoelhas-te tu!'
      },
      {
        key: 'bet-tpl-pdom-3',
        targetRating: 7.0,
        desc: '🔥 Contrato de Jogo: Supera Nota 7.0 para 3 horas no comando absoluto de {firstName}; nota fraca = castigo sem piedade!'
      },
      {
        key: 'bet-tpl-pdom-4',
        targetRating: 7.4,
        desc: '👑 Desafio Alto Risco: Faz ≥ 7.4 e {firstName} recebe-te à porta de renda e saltos às tuas ordens; se falhares, pega ela no chicote!'
      }
    ],
    girl_dom: [
      {
        key: 'bet-tpl-gdom-1',
        targetRating: 7.2,
        desc: '👠 Ordem de {firstName}: Faz Nota ≥ 7.2 ou há sessão de castigo com chicote e coleira logo após o apito final!'
      },
      {
        key: 'bet-tpl-gdom-2',
        targetRating: 7.0,
        desc: '⛓️ Disciplina da Chefe: Atinge Nota ≥ 7.0 para mereceres prémio em casa; abaixo disso, pagas cada bola perdida de joelhos!'
      },
      {
        key: 'bet-tpl-gdom-3',
        targetRating: 7.3,
        desc: '🕯️ Ameaça de Cabedal: {firstName} prometeu cera quente e paddle se ficares abaixo de 7.3 — joga pela tua pele!'
      },
      {
        key: 'bet-tpl-gdom-4',
        targetRating: 8.8,
        desc: '🐾 Coleira em Jogo: Nota ≥ 8.8 deixa-te negociar um prémio especial com {firstName}; se desiludires, ela não vai ter pena!'
      }
    ],
    switch: [
      {
        key: 'bet-tpl-sw-1',
        targetRating: 7.2,
        desc: '🔄 Duelo pelo Comando: Nota ≥ 7.2 mandas tu no quarto esta noite; abaixo disso entregas a coleira a {firstName}!'
      },
      {
        key: 'bet-tpl-sw-2',
        targetRating: 7.0,
        desc: '⚔️ Guerra das Algemas: Faz ≥ 7.0 para ficares com a chave hoje; se falhares, {firstName} prende-te à cabeceira!'
      },
      {
        key: 'bet-tpl-sw-3',
        targetRating: 7.3,
        desc: '😈 Tudo ou Nada Switch: Nota ≥ 7.3 dá-te controlo total sobre {firstName}; nota fraca e vais descobrir a vingança dela!'
      },
      {
        key: 'bet-tpl-sw-4',
        targetRating: 7.1,
        desc: '🖤 Troféu do Chicote: Supera Nota 7.1 para ditares as regras do quarto; se falhares, {firstName} cobra com juros!'
      }
    ]
  };

  var BDSM_BET_OUTCOMES = {
    won: [
      {
        key: 'bet-win-lingerie-boss',
        roles: ['player_dom', 'switch'],
        emoji: '👑',
        title: 'Prémio de MVP Cobrado em Casa!',
        text: '{name} cumpriu a aposta à risca: recebeu-te à porta só de lingerie transparente e saltos altos e entregou-te o comando total da noite! Valia cada cesto marcado!',
        effects: { personal: 24, energy: -10 },
        intimacyGain: 15,
        modifierId: 'post-night-glow',
        hitPress: false
      },
      {
        key: 'bet-win-collar-obedience',
        roles: ['player_dom'],
        emoji: '⛓️',
        title: 'Coleira Posta & Zero "Nãos"!',
        text: 'Mal entraste em casa, {name} já estava de joelhos no tapete com a coleira de cabedal colocada e um sorriso rendido: "Ganhaste, chefe — hoje fazes o que quiseres comigo!" Noite de rei!',
        effects: { personal: 26, energy: -10 },
        intimacyGain: 16,
        modifierId: 'adrenaline-rush',
        hitPress: false
      },
      {
        key: 'bet-win-dom-reward',
        roles: ['girl_dom'],
        emoji: '🔥',
        title: 'Recompensa da Dominatrix!',
        text: 'Impressionada com o teu jogão, {name} pousou o chicote na cómoda, vestiu o conjunto de renda mais provocador que tinha e recompensou o "bom menino" sem travões nem pressas!',
        effects: { personal: 25, energy: -10 },
        intimacyGain: 16,
        modifierId: 'post-night-glow',
        hitPress: false
      },
      {
        key: 'bet-win-dom-mercy',
        roles: ['girl_dom'],
        emoji: '💆',
        title: 'Prémio VIP: Óleo Quente & Rendição!',
        text: '{name} passou-te a mão pelo cabelo com orgulho: "Hoje provaste o teu valor!" Trocou a disciplina por uma massagem escaldante corpo-a-corpo que te deixou as pernas novas em folha!',
        effects: { personal: 24, energy: -6 },
        intimacyGain: 15,
        modifierId: 'zen-legs',
        hitPress: false
      },
      {
        key: 'bet-win-switch-crown',
        roles: ['switch', 'player_dom'],
        emoji: '🔑',
        title: 'Ficaste com a Chave das Algemas!',
        text: 'Ganhaste o duelo Switch! {name} ainda tentou negociar um desconto, mas rendeu-se à aposta, estendeu os pulsos e deixou-te comandar cada segundo até de madrugada!',
        effects: { personal: 26, energy: -10 },
        intimacyGain: 16,
        modifierId: 'adrenaline-rush',
        hitPress: false
      },
      {
        key: 'bet-win-mirror-mvp',
        roles: ['switch', 'girl_dom', 'player_dom'],
        emoji: '✨',
        title: 'Espetáculo de MVP em Frente ao Espelho!',
        text: 'Luz baixa, venda de seda, espelho grande e {name} a pagar a aposta sem censura nenhuma! No final sussurrou-te ao ouvido: "Se jogares sempre assim, aposto contigo todas as jornadas!"',
        effects: { personal: 25, energy: -9 },
        intimacyGain: 15,
        modifierId: 'post-night-glow',
        hitPress: false
      }
    ],
    lost: [
      {
        key: 'bet-loss-whip-collar',
        roles: ['girl_dom', 'switch', 'player_dom'],
        emoji: '👠',
        title: 'Castigo Cumprido: Coleira & Chicote!',
        text: '{name} não perdoou a tua nota fraca: pôs-te a coleira de cabedal, pegou no chicote e fez-te pagar cada lance falhado com uma sessão impiedosa! Acordaste sem pernas — mas a química explodiu!',
        effects: { personal: 26, energy: -14 },
        intimacyGain: 18,
        modifierId: 'cant-walk',
        hitPress: false
      },
      {
        key: 'bet-loss-marks-locker',
        roles: ['girl_dom', 'switch', 'player_dom'],
        emoji: '🐾',
        title: 'Castigo com Marcas Visíveis no Balneário!',
        text: '{name} cobrou a derrota com unhas nas costas, chupões no pescoço e palmadas sem dó! No treino seguinte os colegas viram as marcas e perguntaram se levaste falta flagrante em casa!',
        effects: { personal: 25, energy: -12, team: 5 },
        intimacyGain: 17,
        modifierId: 'bruised-ego',
        pressChance: 0.25,
        newsText: '🐾 Balneário às gargalhadas: colegas juram que {player} "pagou caro" a má exibição da última jornada!'
      },
      {
        key: 'bet-loss-wax-penalty',
        roles: ['girl_dom', 'switch', 'player_dom'],
        emoji: '🕯️',
        title: 'Castigo da Vela Quente & Olhos Vendados!',
        text: 'Por cada ponto abaixo da meta, {name} deixou cair cera quente nas tuas costas enquanto estavas vendado e atado à cama! Estiveste a um triz de berrar {safeword} — mas aguentaste como um valente!',
        effects: { personal: 25, energy: -13 },
        intimacyGain: 18,
        modifierId: 'wax-burn',
        hitPress: false
      },
      {
        key: 'bet-loss-cuffs-denial',
        roles: ['player_dom', 'switch', 'girl_dom'],
        emoji: '⛓️',
        title: 'Algemado & Torturado Sem Poder Tocar!',
        text: 'A vingança de {name} foi cirúrgica: algemou-te os pulsos à cabeceira, desfilou na lingerie mais transparente que tem e provocou-te durante duas horas sem te deixar mexer um dedo!',
        effects: { personal: 26, energy: -12 },
        intimacyGain: 17,
        modifierId: 'sore-wrists',
        hitPress: false
      },
      {
        key: 'bet-loss-marathon-legs',
        roles: ['girl_dom', 'switch', 'player_dom'],
        emoji: '🥵',
        title: '"Falta de Cardio? Eu Trato Já Disso!"',
        text: '{name} decidiu corrigir a tua falta de ritmo em campo com uma maratona implacável de três rounds sob as ordens dela até às 5h! Ficas sem dormir e com as pernas a tremer!',
        effects: { personal: 27, energy: -15 },
        intimacyGain: 18,
        modifierId: 'sleep-deprived',
        hitPress: false
      },
      {
        key: 'bet-loss-paddle-kneel',
        roles: ['player_dom', 'switch', 'girl_dom'],
        emoji: '🖤',
        title: 'De Joelhos & Paddle Sem Desconto!',
        text: 'Inversão brutal de papéis: {name} agarrou no paddle de cabedal, mandou-te contar cada castigo de joelhos e riu-se sem piedade: "Para a próxima acertas os lançamentos livres, campeão!"',
        effects: { personal: 26, energy: -14 },
        intimacyGain: 18,
        modifierId: 'cant-walk',
        hitPress: false
      },
      {
        key: 'bet-loss-gdom-boot-worship',
        roles: ['girl_dom'],
        emoji: '👢',
        title: 'Botas de Cabedal & Ordens de Joelhos!',
        text: '{name} sentou-se na poltrona de salto alto, apontou para o tapete e exigiu que lhe beijasses as botas e pedisses desculpa pela exibição miserável antes de te deixar sequer encostar à cama. Ego no chão, adrenalina no teto!',
        effects: { personal: 26, energy: -12 },
        intimacyGain: 19,
        modifierId: 'bruised-ego',
        hitPress: false
      },
      {
        key: 'bet-loss-gdom-leash-crawl',
        roles: ['girl_dom'],
        emoji: '🐕',
        title: 'De Coleira e Trela Pelo Apartamento!',
        text: 'A pena aplicada por {name} foi direta: coleira apertada no pescoço, trela na mão dela e ordem para a seguires pelo corredor até ao espelho grande, onde te marcou o peito com unhas e batom vermelho!',
        effects: { personal: 27, energy: -13 },
        intimacyGain: 19,
        modifierId: 'bruised-ego',
        hitPress: false
      },
      {
        key: 'bet-loss-gdom-chair-tease',
        roles: ['girl_dom'],
        emoji: '🪑',
        title: 'Atado à Cadeira Enquanto Ela Comanda!',
        text: '{name} atou-te com cordas de seda a uma cadeira de frente para ela, subiu ao teu colo em lingerie provocadora e só te deixou ir para a cama depois de suplicares três vezes por {safeword} — o que não fizeste!',
        effects: { personal: 28, energy: -14 },
        intimacyGain: 20,
        modifierId: 'sore-wrists',
        hitPress: false
      },
      {
        key: 'bet-loss-gdom-turnover-spank',
        roles: ['girl_dom'],
        emoji: '📋',
        title: 'Relatório de Erros com Palmadas!',
        text: '{name} imprimiu as tuas estatísticas do jogo e deu uma palmada forte de chicote ou mão aberta por cada bola perdida — obrigando-te a contar em voz alta até ficares vermelho e quase sem andar!',
        effects: { personal: 26, energy: -14, team: 4 },
        intimacyGain: 18,
        modifierId: 'cant-walk',
        pressChance: 0.20,
        newsText: '😂 Mistério no treino: colegas perguntam por que raio {player} corre como se lhe doesse sentar!'
      },
      {
        key: 'bet-loss-gdom-remote-replay',
        roles: ['girl_dom'],
        emoji: '📳',
        title: 'Revisão de Vídeo Sob Comando Remoto!',
        text: 'Para "nunca mais te esqueceres da derrota", {name} prendeu-te os pulsos, pôs o jogo a repetir na TV e carregou no modo máximo do brinquedo de controlo remoto em cada lance que falhaste. Noite interminável e sem dormir!',
        effects: { personal: 28, energy: -15 },
        intimacyGain: 20,
        modifierId: 'sleep-deprived',
        hitPress: false
      },
      {
        key: 'bet-loss-gdom-whip-count',
        roles: ['girl_dom'],
        emoji: '🩸',
        title: 'Chicote, Contagem & Costas em Brasa!',
        text: 'Sem piedade nem desculpas: {name} mandou-te ficar de joelhos no meio do quarto e cobrou cada falta e cada triplo falhado com estaladas secas de chicote nas costas e nádegas enquanto te obrigava a agradecer em voz alta. No duche seguinte, ninguém acreditou que foi "choque com o poste"!',
        effects: { personal: 28, energy: -16, team: 5 },
        intimacyGain: 21,
        modifierId: 'back-spasm',
        pressChance: 0.25,
        newsText: '🔥 Balneário em choque (e a rir): colegas perguntam se {player} foi chicoteado por um treinador clandestino!'
      },
      {
        key: 'bet-loss-gdom-no-mercy-edging',
        roles: ['girl_dom'],
        emoji: '🔒',
        title: 'Preso em X & Tortura Até Implorar!',
        text: '{name} atou-te em X à cama com cordas apertadas e algemas nos tornozelos, pôs uma mordaça de seda para te calar e passou duas horas a provocar-te no limite sem te deixar acabar uma única vez. Só te soltou quando já tremias dos pés à cabeça!',
        effects: { personal: 29, energy: -15 },
        intimacyGain: 21,
        modifierId: 'sore-wrists',
        hitPress: false
      },
      {
        key: 'bet-loss-gdom-cold-wax-belt',
        roles: ['girl_dom'],
        emoji: '🕯️',
        title: 'Vela Quente, Gelo & Olhos Vendados!',
        text: 'Em modo Dominatrix impiedosa, {name} alternou gotas de cera a arder no peito e coxas com gelo direto na pele enquanto te dava ordens secas ao ouvido — cada gemido valia mais um minuto de castigo. Deixaste a cama com a pele às riscas e as costas a arder!',
        effects: { personal: 28, energy: -16 },
        intimacyGain: 20,
        modifierId: 'wax-burn',
        hitPress: false
      },
      {
        key: 'bet-loss-gdom-collar-floor',
        roles: ['girl_dom'],
        emoji: '⛓️',
        title: 'Acorrentado ao Chão & Ordens Humilhantes!',
        text: 'Nada de colchão para quem joga mal: {name} pôs-te a coleira de cabedal, pisou-te o peito de salto alto com um sorriso sádico e obrigou-te a passar a noite aos pés dela a ouvir que "não passas de um brinquedo meu quando perdes". Acordaste sem pernas e completamente rendido!',
        effects: { personal: 30, energy: -16 },
        intimacyGain: 22,
        modifierId: 'cant-walk',
        hitPress: false
      }
    ],
    wonChill: [
      {
        key: 'bet-chill-wine',
        emoji: '🌹',
        title: 'Vitória Celebrada Sem Pressas!',
        text: 'Cobraste a aposta com classe: vinho tinto, lingerie nova e uma noite longa e intensa com {name} sem gastar energia a mais!',
        effects: { personal: 16 },
        intimacyGain: 10,
        modifierId: null,
        hitPress: false
      },
      {
        key: 'bet-chill-massage',
        emoji: '💆‍♀️',
        title: 'Prémio Zen: Óleos & Mimos Atrevidos!',
        text: '{name} celebrou a tua grande exibição com óleo quente, provocações suaves e descanso merecido — zero fadiga, máxima sintonia!',
        effects: { personal: 17, energy: 4 },
        intimacyGain: 11,
        modifierId: null,
        hitPress: false
      },
      {
        key: 'bet-chill-sofa',
        emoji: '🍷',
        title: 'Champanhe & Beijos de Campeão!',
        text: 'Trocou as algemas por champanhe gelado, provocações de renda e uma noite quente mas calma com {name} até adormecerem abraçados!',
        effects: { personal: 16 },
        intimacyGain: 10,
        modifierId: null,
        hitPress: false
      }
    ],
    chicken: [
      {
        key: 'bet-chicken-tease',
        emoji: '🐔',
        title: 'Fugiste à Aposta!',
        text: 'Tentaste negociar e fugir ao castigo, e {name} gozou contigo a noite inteira: "Falas muito antes do jogo mas depois tremes!"',
        effects: { personal: -10 },
        intimacyGain: 0,
        modifierId: null,
        hitPress: false
      },
      {
        key: 'bet-chicken-couch',
        emoji: '🛋️',
        title: 'Direto Para o Sofá!',
        text: 'Inventaste uma "contratura súbita no gémeo" para escapar à coleira — {name} riu-se na tua cara, atirou-te uma almofada e mandou-te dormir no sofá!',
        effects: { personal: -11 },
        intimacyGain: 0,
        modifierId: null,
        hitPress: false
      },
      {
        key: 'bet-chicken-interest',
        emoji: '😈',
        title: 'Dívida a Render Juros!',
        text: '{name} cruzou os braços de chicote na mão e avisou com sorriso gelado: "Podes fugir hoje, cobardolas, mas na próxima vais pagar a dobrar!"',
        effects: { personal: -10 },
        intimacyGain: 0,
        modifierId: null,
        hitPress: false
      }
    ]
  };

  NSB.modules.romanceData = {
    SPECTRUM_TIERS: SPECTRUM_TIERS,
    FIRST_NAMES: FIRST_NAMES,
    LAST_NAMES: LAST_NAMES,
    SKIN_TONES: SKIN_TONES,
    HAIR_COLORS: HAIR_COLORS,
    HAIR_STYLES: HAIR_STYLES,
    EYE_COLORS: EYE_COLORS,
    HEIGHTS: HEIGHTS,
    BUILDS_GOOD: BUILDS_GOOD,
    BUILDS_BAD: BUILDS_BAD,
    DETAILS_GOOD: DETAILS_GOOD,
    DETAILS_MID: DETAILS_MID,
    DETAILS_BAD: DETAILS_BAD,
    PROFESSIONS_BY_TIER: PROFESSIONS_BY_TIER,
    SPECIAL_GIRLS: SPECIAL_GIRLS,
    DATE_ACTIVITIES: DATE_ACTIVITIES,
    BEDROOM_EXPERIMENTS: BEDROOM_EXPERIMENTS,
    BDSM_ROLES: BDSM_ROLES,
    BDSM_TIERS: BDSM_TIERS,
    BDSM_SESSION_SCENES: BDSM_SESSION_SCENES,
    BDSM_BET_TEMPLATES: BDSM_BET_TEMPLATES,
    BDSM_BET_OUTCOMES: BDSM_BET_OUTCOMES,
    MATCH_MODIFIERS: MATCH_MODIFIERS,
    SINGLE_ACTIVITIES: SINGLE_ACTIVITIES,
    ONE_NIGHT_OUTCOMES: ONE_NIGHT_OUTCOMES,
    DATING_START_HEADLINES: DATING_START_HEADLINES
  };
})(window.NSB);
