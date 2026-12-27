(function (NSB) {
  'use strict';

  NSB.data.DILEMMAS = [
    {
      id: 'team-dinner',
      category: 'BALNEÁRIO',
      emoji: '🍕',
      title: 'Jantar da Equipa',
      text: 'O capitão organizou um jantar de equipa depois do treino para unir o grupo antes da próxima jornada.',
      choices: [
        {
          label: 'Ir ao jantar (-€25, -8⚡)',
          effects: { cash: -25, energy: -8, team: 11, personal: 3 },
          resultText: 'A noite foi épica! A química no balneário subiu em flecha.'
        },
        {
          label: 'Ficar a descansar (+10⚡)',
          effects: { energy: 10, team: -6, coach: 5 },
          resultText: 'Dormiste bem e o treinador elogiou o teu profissionalismo, mas alguns colegas torceram o nariz.'
        }
      ]
    },
    {
      id: 'press-interview',
      category: 'IMPRENSA',
      emoji: '🎙️',
      title: 'Entrevista no Túnel',
      text: 'Um repórter pergunta-te se a equipa tem qualidade para lutar por títulos esta época.',
      choices: [
        {
          label: '"Temos um grupo incrível!"',
          effects: { team: 8, fans: 6, coach: 3 },
          resultText: 'Os colegas partilharam o vídeo da entrevista e os adeptos aplaudiram.'
        },
        {
          label: '"Eu vou carregar esta equipa!"',
          effects: { fans: 12, team: -8, coach: -4 },
          resultText: 'Ficaste nas capas dos jornais! Os adeptos adoram confiança, o balneário nem tanto.'
        },
        {
          label: '"Jogo a jogo, como diz o mister."',
          effects: { coach: 10, fans: -2 },
          resultText: 'Resposta certinha. O treinador sorriu de orelha a orelha.'
        }
      ]
    },
    {
      id: 'personal-date',
      category: 'VIDA PESSOAL',
      emoji: '❤️',
      title: 'Falta de Tempo Livre',
      text: 'A tua cara-metade e amigos reclamam que só falas de basquetebol e nunca apareces.',
      choices: [
        {
          label: 'Passar a tarde juntos (-€30, -10⚡)',
          effects: { cash: -30, energy: -10, personal: 15 },
          resultText: 'Recarregaste o espírito e mostraste que não esqueces quem está contigo.'
        },
        {
          label: 'Fazer sessão extra de lançamentos',
          effects: { personal: -10, energy: -8, skillBoost: { key: 'shooting3', amount: 2 } },
          resultText: 'Acertaste 200 triplos seguidos no pavilhão vazio, mas ficaste em dívida fora de campo.'
        }
      ]
    },
    {
      id: 'young-fan',
      category: 'ADEPTOS',
      emoji: '✍️',
      title: 'Fã à Porta do Pavilhão',
      text: 'Um miúdo esperou à chuva com uma bola antiga para te pedir um autógrafo e uns lançamentos.',
      choices: [
        {
          label: 'Ficar 15 min a lançar com ele (-6⚡)',
          effects: { energy: -6, fans: 13, personal: 4 },
          resultText: 'Alguém filmou o momento e tornou-se viral nas redes locais!'
        },
        {
          label: 'Dar autógrafo rápido e seguir',
          effects: { fans: 3 },
          resultText: 'O miúdo ficou feliz e tu mantiveste a rotina de recuperação.'
        }
      ]
    },
    {
      id: 'local-promo',
      category: 'COMERCIAL',
      emoji: '📸',
      title: 'Anúncio da Pizzaria Local',
      text: 'A "Pizzaria do Pavilhão" quer pagar-te €80 para gravares um vídeo curto a comer uma fatia com a camisola do clube.',
      choices: [
        {
          label: 'Aceitar (+€80)',
          effects: { cash: 80, fans: 5, coach: -5 },
          resultText: 'Dinheiro fácil no bolso! O mister avisou-te para teres cuidado com a dieta.'
        },
        {
          label: 'Recusar educadamente',
          effects: { coach: 6, fans: -2 },
          resultText: 'Mantiveste o foco total na forma física.'
        }
      ]
    },
    {
      id: 'locker-bet',
      category: 'TREINO',
      emoji: '🎯',
      title: 'Desafio de Lances Livres',
      text: 'No final do treino, o base suplente desafia-te para um concurso de lançamentos a valer €45.',
      choices: [
        {
          label: 'Aceitar o desafio! (-6⚡)',
          effects: { energy: -6, gambleFreeThrow: 45 },
          resultText: ''
        },
        {
          label: 'Passar — foco nos alongamentos (+5⚡)',
          effects: { energy: 5, team: -3, coach: 4 },
          resultText: 'Preferiste poupar as pernas. O preparador físico agradeceu.'
        }
      ]
    },
    {
      id: 'coach-film',
      category: 'TÁTICA',
      emoji: '📼',
      title: 'Sessão de Vídeo Extra',
      text: 'O treinador convida-te a ficar depois do treino para rever vídeos da defesa do próximo adversário.',
      choices: [
        {
          label: 'Ficar a estudar vídeo (-10⚡)',
          effects: { energy: -10, coach: 11, skillBoost: { key: 'passing', amount: 2 } },
          resultText: 'Aprendeste todas as rotações defensivas. O treinador ficou impressionado.'
        },
        {
          label: 'Ir para casa descansar (+6⚡)',
          effects: { energy: 6, coach: -6 },
          resultText: 'Chegaste fresco a casa, mas o mister esperava mais iniciativa.'
        }
      ]
    },
    {
      id: 'streetball-invite',
      category: 'BAIRRO',
      emoji: '🔥',
      title: 'Torneio 3x3 no Bairro',
      text: 'Os teus amigos de infância chamam-te para jogar meia hora no campo de cimento do bairro.',
      choices: [
        {
          label: 'Dar espetáculo no cimento (-12⚡)',
          effects: { energy: -12, fans: 8, personal: 8, coach: -6, skillBoost: { key: 'dribbling', amount: 2 } },
          resultText: 'Fizeste dois crossovers inesquecíveis! Só esperas que o treinador não veja o vídeo.'
        },
        {
          label: 'Ir só assistir e apoiar (+3⚡)',
          effects: { energy: 3, personal: 6, fans: 3 },
          resultText: 'Apoiaste a malta sem arriscar lesões. Equilíbrio perfeito!'
        }
      ]
    },
    {
      id: 'nightclub-invite',
      category: 'NOITE',
      emoji: '🪩',
      title: 'Festa VIP na Discoteca',
      text: 'Dois colegas convidam-te para uma festa VIP na véspera do treino matinal.',
      choices: [
        {
          label: 'Ir curtir até tarde (-€40, -16⚡)',
          effects: { cash: -40, energy: -16, team: 12, personal: 6, coach: -10 },
          resultText: 'Noite lendária! Apareceste nas revistas sociais mas chegaste cansado ao treino.'
        },
        {
          label: 'Ir 1 hora e beber água (-€10, -4⚡)',
          effects: { cash: -10, energy: -4, team: 5, coach: 2 },
          resultText: 'Mostraste presença e ainda dormiste 8 horas. Inteligente!'
        },
        {
          label: 'Recusar — foco total (+8⚡)',
          effects: { energy: 8, coach: 8, team: -6 },
          resultText: 'O mister adorou a disciplina, mas os colegas chamaram-te "chato".'
        }
      ]
    },
    {
      id: 'charity-clinic',
      category: 'SOLIDARIEDADE',
      emoji: '🤝',
      title: 'Clínica para Jovens',
      text: 'Uma escola local pede-te para dar uma aula de basquetebol gratuita no sábado de manhã.',
      choices: [
        {
          label: 'Participar e oferecer bolas (-€35, -10⚡)',
          effects: { cash: -35, energy: -10, fans: 16, coach: 5, personal: 6 },
          resultText: 'Foste ovacionado na cidade inteira! Verdadeiro exemplo dentro e fora do pavilhão.'
        },
        {
          label: 'Participar sem gastar dinheiro (-8⚡)',
          effects: { energy: -8, fans: 10, personal: 3 },
          resultText: 'Os miúdos adoraram os teus conselhos de lançamento!'
        },
        {
          label: 'Alegar cansaço físico (+6⚡)',
          effects: { energy: 6, fans: -7 },
          resultText: 'A imprensa local criticou a tua ausência, mas descansaste as pernas.'
        }
      ]
    },
    {
      id: 'sponsor-shoot',
      category: 'PATROCÍNIO',
      emoji: '🎬',
      title: 'Sessão Fotográfica Relâmpago',
      text: 'Uma marca desportiva quer tirar-te fotos com ténis retro para uma campanha nas redes.',
      choices: [
        {
          label: 'Fazer a sessão (+€110, -10⚡)',
          effects: { cash: 110, energy: -10, fans: 7, personal: -4 },
          resultText: 'Excelente cachê e grande exposição nas redes sociais!'
        },
        {
          label: 'Pedir para incluir um colega (+€60, -8⚡)',
          effects: { cash: 60, energy: -8, team: 10, fans: 5 },
          resultText: 'O teu colega ficou eternamente grato pelo gesto!'
        }
      ]
    },
    {
      id: 'rival-trash-talk',
      category: 'RIVALIDADE',
      emoji: '😤',
      title: 'Provocação nas Redes',
      text: 'A estrela da equipa rival publicou um post a dizer que és "só fogo de vista".',
      choices: [
        {
          label: 'Responder com confiança nas redes',
          effects: { fans: 10, team: 4, coach: -5 },
          resultText: 'Os adeptos incendiaram a caixa de comentários! O pavilhão vai ferver!'
        },
        {
          label: 'Responder em campo — treinar defesa (-8⚡)',
          effects: { energy: -8, coach: 8, skillBoost: { key: 'defense', amount: 2 } },
          resultText: 'Canalizaste a raiva no ginásio e afiaste a tua defesa!'
        }
      ]
    },
    {
      id: 'gym-challenge',
      category: 'VELOCIDADE',
      emoji: '💨',
      title: 'Circuito de Explosão',
      text: 'O preparador físico propõe um circuito intensivo de sprints e agilidade lateral.',
      choices: [
        {
          label: 'Completar o circuito extremo (-14⚡)',
          effects: { energy: -14, coach: 6, skillBoost: { key: 'speed', amount: 3 } },
          resultText: 'Estás um foguete! Ganhas velocidade explosiva para a defesa e contra-ataques.'
        },
        {
          label: 'Fazer versão ligeira (-5⚡)',
          effects: { energy: -5, coach: 2, skillBoost: { key: 'speed', amount: 1 } },
          resultText: 'Treino inteligente de agilidade sem sobrecarregar as pernas.'
        }
      ]
    },
    {
      id: 'referee-controversy',
      category: 'IMPRENSA',
      emoji: '🦓',
      title: 'Polémica de Arbitragem',
      text: 'Os jornalistas pedem-te opinião sobre as faltas polémicas marcadas na última jornada.',
      choices: [
        {
          label: '"Os árbitros precisam de óculos!"',
          effects: { cash: -40, fans: 11, team: 6, coach: -6 },
          resultText: 'Levaste multa de €40 da Federação, mas tornaste-te herói das bancadas!'
        },
        {
          label: '"Temos de focar no nosso basquetebol."',
          effects: { coach: 8, fans: 1 },
          resultText: 'Declaração diplomática que evitou multas e agradou à direção.'
        }
      ]
    },
    {
      id: 'casino-vip-chip',
      category: 'CASINO',
      emoji: '🎰',
      title: 'Convite do Casino Retro',
      text: 'O gerente do Casino da cidade oferece-te uma ficha promocional de €50 se fizeres uma visita.',
      choices: [
        {
          label: 'Aceitar o bónus e jogar uma mão (+€50)',
          effects: { cash: 50, personal: 3, coach: -4, fans: 2 },
          resultText: 'Dinheiro grátis no bolso! Mas o treinador não gosta de rumores no casino.'
        },
        {
          label: 'Recusar — manter imagem limpa',
          effects: { coach: 6, fans: 4 },
          resultText: 'Os patrocinadores apreciam a tua postura profissional.'
        }
      ]
    },
    {
      id: 'rookie-prank',
      category: 'BALNEÁRIO',
      emoji: '👟',
      title: 'Partida no Balneário',
      text: 'Esconderam os ténis do jovem suplente antes do treino e pedem-te para alinhares na brincadeira.',
      choices: [
        {
          label: 'Ajudar o miúdo a encontrá-los',
          effects: { coach: 6, team: 4, personal: 4 },
          resultText: 'Mostraste maturidade de líder. O miúdo vai passar-te sempre a bola!'
        },
        {
          label: 'Entrar na gargalhada com os veteranos',
          effects: { team: 9, coach: -5 },
          resultText: 'Os veteranos riram-se à grande, mas o mister deu um sermão.'
        }
      ]
    }
  ];

  NSB.data.AMBIENT_PLAYS = [
    'Boa circulação de bola no perímetro.',
    'O poste faz um bloqueio sólido no topo da área.',
    'A bancada vibra com o ritmo do jogo!',
    'Defesa homem-a-homem muito apertada neste quarto.',
    'Contra-ataque rápido travado com falta tática.',
    'O treinador pede calma e chama jogada ensaiada.',
    'Bola recuperada após ressalto ofensivo disputado.',
    'Troca de marcações inteligente perto da linha de 3 pontos.',
    'Bandeja rápida em transição faz levantar o pavilhão!',
    'Pressão a campo inteiro obriga a passe arriscado.'
  ];
})(window.NSB);
