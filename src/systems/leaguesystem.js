(function (NSB) {
  'use strict';

  var RIVAL_NAMES = [
    'Tiago Mendes', 'Rui Costa Jr.', 'Diogo Martins', 'João Ferreira',
    'Bruno Tavares', 'Miguel Duarte', 'André Rocha', 'Gonçalo Pires',
    'Fábio Lopes', 'Nuno Almeida', 'Pedro Azevedo', 'Vasco Ribeiro'
  ];

  var CUP_STAGE_NAMES = ['Quartos-de-Final', 'Meias-Finais', 'FINAL DA TAÇA'];

  function generateDoubleRoundRobin(teamIds) {
    var list = teamIds.slice();
    if (list.length % 2 === 1) {
      list.push(null); // bye sentinel for odd-sized future leagues
    }
    var n = list.length;
    var firstHalf = [];

    for (var r = 0; r < n - 1; r++) {
      var matches = [];
      for (var i = 0; i < n / 2; i++) {
        var home = list[i];
        var away = list[n - 1 - i];
        if (home === null || away === null) continue;
        if (r % 2 === 1 && i === 0) {
          matches.push({ homeId: away, awayId: home, played: false, homeScore: null, awayScore: null });
        } else {
          matches.push({ homeId: home, awayId: away, played: false, homeScore: null, awayScore: null });
        }
      }
      firstHalf.push(matches);
      var last = list.pop();
      list.splice(1, 0, last);
    }

    var secondHalf = firstHalf.map(function (roundMatches) {
      return roundMatches.map(function (m) {
        return { homeId: m.awayId, awayId: m.homeId, played: false, homeScore: null, awayScore: null };
      });
    });

    return firstHalf.concat(secondHalf);
  }

  function sortStandings(standings) {
    standings.sort(function (a, b) {
      if (b.pts !== a.pts) return b.pts - a.pts;
      var diffA = a.pf - a.pa;
      var diffB = b.pf - b.pa;
      if (diffB !== diffA) return diffB - diffA;
      return b.pf - a.pf;
    });
  }

  function buildStandingsMap(standings) {
    var map = {};
    for (var i = 0; i < standings.length; i++) {
      map[standings[i].teamId] = standings[i];
    }
    return map;
  }

  function applyScoreToStandings(standingsOrMap, homeId, awayId, homeScore, awayScore) {
    var home, away;
    if (Array.isArray(standingsOrMap)) {
      home = standingsOrMap.find(function (s) { return s.teamId === homeId; });
      away = standingsOrMap.find(function (s) { return s.teamId === awayId; });
    } else {
      home = standingsOrMap[homeId];
      away = standingsOrMap[awayId];
    }
    if (!home || !away) return;

    home.played += 1;
    away.played += 1;
    home.pf += homeScore;
    home.pa += awayScore;
    away.pf += awayScore;
    away.pa += homeScore;

    if (homeScore >= awayScore) {
      home.wins += 1;
      home.pts += 2;
      away.losses += 1;
      away.pts += 1;
    } else {
      away.wins += 1;
      away.pts += 2;
      home.losses += 1;
      home.pts += 1;
    }
  }

  function simulateAiMatch(homeTeam, awayTeam) {
    var sim = NSB.match.model.simulateGame(homeTeam, awayTeam);
    return {
      homeScore: sim.homeScore,
      awayScore: sim.awayScore,
      quarterScores: sim.quarterScores,
      wentToOvertime: sim.wentToOvertime,
      // Stage 1.4 foul/FT telemetry passthrough (data-only; used by tools/simulate-match.js)
      fouls: sim.fouls,
      fta: sim.fta,
      ftm: sim.ftm,
      bonusTrips: sim.bonusTrips,
      andOnes: sim.andOnes,
      ftWithoutFoulViolations: sim.ftWithoutFoulViolations || 0
    };
  }

  function createLeagueState(div, seasonNumber, excludeScorerTeamId, divIndex) {
    var teamIds = div.teams.map(function (t) { return t.id; });
    var fixtures = generateDoubleRoundRobin(teamIds);
    var offset = (seasonNumber || 1) * 2 + (divIndex || 0) * 3;

    return {
      divisionId: div.id,
      round: 0,
      totalRounds: fixtures.length,
      finished: false,
      fixtures: fixtures,
      standings: div.teams.map(function (t) {
        return { teamId: t.id, played: 0, wins: 0, losses: 0, pf: 0, pa: 0, pts: 0 };
      }),
      topScorers: div.teams
        .filter(function (t) { return t.id !== excludeScorerTeamId; })
        .slice(0, 6)
        .map(function (t, idx) {
          return {
            name: RIVAL_NAMES[(idx + offset) % RIVAL_NAMES.length],
            teamId: t.id,
            points: 0,
            games: 0,
            skillBias: 11 + (t.rating - 50) * 0.25 + (idx % 3) * 2
          };
        })
    };
  }

  function advanceLeagueByAi(league, targetRound) {
    if (!league || !Array.isArray(league.fixtures)) return 0;
    var total = league.fixtures.length;
    league.totalRounds = total;
    var goal = Math.min(total, Math.max(league.round || 0, targetRound));
    if (goal <= (league.round || 0)) {
      league.finished = (league.round || 0) >= total;
      return 0;
    }

    var standingsMap = buildStandingsMap(league.standings || []);
    var simulated = 0;

    while (league.round < goal) {
      var roundMatches = league.fixtures[league.round] || [];
      for (var i = 0; i < roundMatches.length; i++) {
        var m = roundMatches[i];
        if (!m.played) {
          var hTeam = NSB.data.getTeamById(m.homeId);
          var aTeam = NSB.data.getTeamById(m.awayId);
          var sim = simulateAiMatch(hTeam, aTeam);
          m.homeScore = sim.homeScore;
          m.awayScore = sim.awayScore;
          m.played = true;
          applyScoreToStandings(standingsMap, m.homeId, m.awayId, m.homeScore, m.awayScore);
        }
      }

      if (Array.isArray(league.topScorers)) {
        for (var s = 0; s < league.topScorers.length; s++) {
          var sc = league.topScorers[s];
          sc.games += 1;
          sc.points += Math.max(4, Math.round(sc.skillBias + (Math.random() * 10 - 5)));
        }
      }

      league.round += 1;
      simulated += 1;
    }

    if (simulated > 0) {
      sortStandings(league.standings);
    }
    league.finished = league.round >= total;
    return simulated;
  }

  function getAllDivisions() {
    return NSB.data.getAllDivisions ? NSB.data.getAllDivisions() : NSB.data.DIVISIONS;
  }

  NSB.systems.league = {
    /**
     * Exposed for headless balance/simulation tooling (e.g. tools/simulate-match.js).
     * Uses only team ratings and never touches the DOM.
     */
    simulateAiMatch: simulateAiMatch,

    initCup: function (state) {
      // Pick 7 other clubs from all divisions for an exciting 8-team National Cup!
      var all = NSB.data.getAllClubTeams().map(function (x) { return x.team.id; });
      var pool = all.filter(function (id) { return id !== state.player.teamId; });
      // Shuffle pool
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
      var participants = [state.player.teamId].concat(pool.slice(0, 7));
      state.season.cup = {
        stageIndex: 0, // 0=QF, 1=SF, 2=Final
        alive: true,
        winnerId: null,
        playerWonCup: false,
        stages: [
          [
            { homeId: participants[0], awayId: participants[1], played: false, homeScore: null, awayScore: null },
            { homeId: participants[2], awayId: participants[3], played: false, homeScore: null, awayScore: null },
            { homeId: participants[4], awayId: participants[5], played: false, homeScore: null, awayScore: null },
            { homeId: participants[6], awayId: participants[7], played: false, homeScore: null, awayScore: null }
          ]
        ]
      };
    },

    getLeagueState: function (state, divisionId) {
      if (!state || !state.season || !state.season.leagues) return null;
      var key = String(typeof divisionId !== 'undefined' ? divisionId : state.player.divisionId);
      return state.season.leagues[key] || null;
    },

    syncActiveLeagueView: function (state) {
      var activeLeague = this.getLeagueState(state, state.player.divisionId);
      if (!activeLeague) return null;
      activeLeague.totalRounds = Array.isArray(activeLeague.fixtures) ? activeLeague.fixtures.length : 0;
      activeLeague.finished = activeLeague.round >= activeLeague.totalRounds && activeLeague.totalRounds > 0;

      // Mirror references so all existing UI/systems read the active division transparently
      state.season.fixtures = activeLeague.fixtures;
      state.season.standings = activeLeague.standings;
      state.season.topScorers = activeLeague.topScorers;
      state.season.round = activeLeague.round;
      state.season.finished = activeLeague.finished;
      return activeLeague;
    },

    /**
     * Ensures every configured division has a live league state in `state.season.leagues`.
     * Seamless migration for older saves AND for future updates that add new divisions/leagues.
     */
    ensureLeagues: function (state) {
      if (!state || !state.season) return null;
      var divs = getAllDivisions();
      var activeKey = String(state.player.divisionId);

      if (!state.season.leagues || typeof state.season.leagues !== 'object') {
        state.season.leagues = {};
        // Preserve existing single-league progress from legacy saves without resetting anything
        if (Array.isArray(state.season.fixtures) && state.season.fixtures.length && Array.isArray(state.season.standings) && state.season.standings.length) {
          var existingTotal = state.season.fixtures.length;
          var existingRound = NSB.core.clamp(Math.round(Number(state.season.round) || 0), 0, existingTotal);
          state.season.leagues[activeKey] = {
            divisionId: state.player.divisionId,
            round: existingRound,
            totalRounds: existingTotal,
            finished: Boolean(state.season.finished) || existingRound >= existingTotal,
            fixtures: state.season.fixtures,
            standings: state.season.standings,
            topScorers: Array.isArray(state.season.topScorers) ? state.season.topScorers : []
          };
        }
      }

      // Ensure active division exists first so we know the current season progress
      var activeLeague = state.season.leagues[activeKey];
      if (!activeLeague || !Array.isArray(activeLeague.fixtures) || !activeLeague.fixtures.length) {
        var activeDiv = NSB.data.getDivision(state.player.divisionId);
        activeLeague = createLeagueState(activeDiv, state.season.number, state.player.teamId, 0);
        state.season.leagues[activeKey] = activeLeague;
      }

      var refProgress = activeLeague.totalRounds > 0
        ? (activeLeague.round / activeLeague.totalRounds)
        : 0;

      // Initialize any missing division (migrated saves or newly added leagues) and catch it up to current progress
      for (var i = 0; i < divs.length; i++) {
        var div = divs[i];
        var key = String(div.id);
        var existing = state.season.leagues[key];
        if (!existing || !Array.isArray(existing.fixtures) || !existing.fixtures.length || !Array.isArray(existing.standings) || !existing.standings.length) {
          var created = createLeagueState(div, state.season.number, key === activeKey ? state.player.teamId : null, i);
          if (refProgress > 0 && key !== activeKey) {
            var targetRound = Math.min(created.totalRounds, Math.round(refProgress * created.totalRounds));
            advanceLeagueByAi(created, targetRound);
          }
          state.season.leagues[key] = created;
        } else {
          existing.divisionId = div.id;
          existing.totalRounds = existing.fixtures.length;
          existing.round = NSB.core.clamp(Math.round(Number(existing.round) || 0), 0, existing.totalRounds);
          existing.finished = existing.round >= existing.totalRounds;
          if (!Array.isArray(existing.topScorers)) existing.topScorers = [];
        }
      }

      return this.syncActiveLeagueView(state);
    },

    initSeason: function (state, divisionId) {
      var activeDiv = NSB.data.getDivision(typeof divisionId !== 'undefined' ? divisionId : state.player.divisionId);
      state.player.divisionId = activeDiv.id;
      var divs = getAllDivisions();
      var leagues = {};

      for (var i = 0; i < divs.length; i++) {
        var div = divs[i];
        var isPlayerDiv = String(div.id) === String(activeDiv.id);
        leagues[String(div.id)] = createLeagueState(
          div,
          state.season.number,
          isPlayerDiv ? state.player.teamId : null,
          i
        );
      }

      state.season.leagues = leagues;
      state.season.pendingSpecialMatch = null;
      this.syncActiveLeagueView(state);

      this.initCup(state);
      if (NSB.systems.calendar) {
        NSB.systems.calendar.initSeasonCalendar(state);
      }
    },

    getPlayerNextFixture: function (state) {
      if (state.season.pendingSpecialMatch) {
        return state.season.pendingSpecialMatch;
      }
      if (state.season.finished || state.season.round >= state.season.fixtures.length) {
        return null;
      }
      var roundMatches = state.season.fixtures[state.season.round];
      var pid = state.player.teamId;
      for (var i = 0; i < roundMatches.length; i++) {
        var m = roundMatches[i];
        if (m.homeId === pid || m.awayId === pid) {
          var isHome = m.homeId === pid;
          return {
            competition: 'league',
            label: 'Jornada ' + (state.season.round + 1) + '/' + state.season.fixtures.length,
            roundIndex: state.season.round,
            matchIndex: i,
            homeId: m.homeId,
            awayId: m.awayId,
            isHome: isHome,
            opponentId: isHome ? m.awayId : m.homeId
          };
        }
      }
      return null;
    },

    getTeamRank: function (state, teamId) {
      var idx = state.season.standings.findIndex(function (s) { return s.teamId === teamId; });
      return idx >= 0 ? idx + 1 : 1;
    },

    /**
     * Evaluates Match Importance (1★ to 5★), Load Management eligibility, and Rival Star Matchup.
     */
    getMatchImportance: function (state, fixture) {
      var comp = (fixture && fixture.competition) || 'league';
      var myTeam = comp === 'intl' ? NSB.data.NATIONAL_TEAM : NSB.data.getTeamById(state.player.teamId);
      var oppTeam = NSB.data.getTeamById(fixture.opponentId);
      var role = NSB.core.getSquadRole(state, myTeam);
      var level = 3;
      var label = 'Jogo de Liga';
      var reason = 'Jornada regular do campeonato.';

      if (comp === 'cup') {
        if (fixture.stageIndex === 2) {
          level = 5;
          label = 'FINAL DA TAÇA';
          reason = 'Troféu em jogo! Rotação curta e intensidade máxima.';
        } else if (fixture.stageIndex === 1) {
          level = 4;
          label = 'MEIA-FINAL DA TAÇA';
          reason = 'Eliminatória decisiva a um passo da Final.';
        } else {
          level = 4;
          label = 'TAÇA (ELIMINATÓRIA)';
          reason = 'Jogo a eliminar — sem margem para relaxar.';
        }
      } else if (comp === 'intl') {
        level = oppTeam.rating >= 83 ? 5 : 4;
        label = level === 5 ? 'CLÁSSICO INTERNACIONAL' : 'JOGO DE SELEÇÃO';
        reason = 'A representar Portugal contra ' + oppTeam.name + ' (OVR ' + oppTeam.rating + ').';
      } else {
        var myRank = this.getTeamRank(state, state.player.teamId);
        var oppRank = this.getTeamRank(state, fixture.opponentId);
        var totalRounds = (state.season.fixtures && state.season.fixtures.length) || 14;
        var roundNum = state.season.round + 1;
        var isLateSeason = roundNum >= totalRounds - 3;
        var ratingDiff = myTeam.rating - oppTeam.rating;

        if ((myRank <= 2 && oppRank <= 2 && roundNum >= 6) || (isLateSeason && Math.abs(myRank - oppRank) <= 1 && (myRank <= 3 || myRank >= 6))) {
          level = 5;
          label = myRank <= 2 ? 'DUELO PELO TÍTULO' : 'FINAL PELA MANUTENÇÃO';
          reason = myRank <= 2
            ? 'Confronto direto no topo (' + myRank + '.º vs ' + oppRank + '.º)!'
            : 'Jogo dramático na luta pela tabela (' + myRank + '.º vs ' + oppRank + '.º)!';
        } else if ((myRank <= 3 && oppRank <= 3) || (isLateSeason && (myRank <= 3 || myRank >= 6)) || oppTeam.rating >= myTeam.rating + 4) {
          level = 4;
          label = 'JOGO GRANDE';
          reason = oppTeam.rating >= myTeam.rating + 4
            ? 'Teste exigente frente a um adversário mais forte (OVR ' + oppTeam.rating + ').'
            : 'Confronto importante na tabela (' + myRank + '.º vs ' + oppRank + '.º).';
        } else if ((ratingDiff >= 4 && oppRank >= 6) || (myRank <= 2 && oppRank >= 7 && !isLateSeason)) {
          level = 1;
          label = 'JOGO ACESSÍVEL';
          reason = 'Favoritismo claro frente ao ' + oppRank + '.º classificado — ideal para gerir esforço ou rodar o banco.';
        } else if (ratingDiff >= 2 && oppRank >= 5 && !isLateSeason) {
          level = 2;
          label = 'BAIXA PRESSÃO';
          reason = 'Jogo controlado no calendário — oportunidade para poupar pernas.';
        } else {
          level = 3;
          label = 'LIGA REGULAR';
          reason = 'Duelo equilibrado na Jornada ' + roundNum + ' (' + myRank + '.º vs ' + oppRank + '.º).';
        }
      }

      var isHighStatus = role.id === 'star' || role.id === 'franchise' || (role.id === 'starter' && state.player.energy < 68);
      var schedInfo = NSB.systems.calendar ? NSB.systems.calendar.getScheduleInfo(state) : null;
      var tightTurnaround = Boolean(schedInfo && typeof schedInfo.afterRestDays === 'number' && schedInfo.afterRestDays <= 1);
      var tiredLoad = (state.player.fatigueLoad || 0) >= 35 || state.player.energy < 68 || tightTurnaround;
      var loadMgmtEligible = isHighStatus && (level <= 2 || (level === 3 && tiredLoad));
      var loadMgmtReason = level <= 2
        ? 'Jogo acessível: o mister sugere limitar os teus minutos (~' + Math.max(18, role.targetMinutes - 10) + ' min) para poupar energia.'
        : (tightTurnaround
          ? 'Semana apertada (próx. jogo em ' + (schedInfo.afterRestDays + 1) + 'd): gestão de minutos recomendada!'
          : 'Carga física elevada (' + Math.round(state.player.energy) + '% energia · ' + Math.round(state.player.fatigueLoad || 0) + ' carga): gestão recomendada.');

      // Generate deterministic Rival Star Matchup for medium/big games
      var seed = (oppTeam.id.charCodeAt(0) + oppTeam.id.charCodeAt(oppTeam.id.length - 1) + state.season.number * 7) % RIVAL_NAMES.length;
      var rivalStarOvr = NSB.core.clamp(oppTeam.rating + (level >= 4 ? 5 : 3), 50, 94);
      var rivalStar = {
        name: RIVAL_NAMES[seed],
        ovr: rivalStarOvr,
        position: state.player.position
      };

      var starsText = '';
      for (var s = 0; s < 5; s++) starsText += s < level ? '★' : '☆';

      return {
        level: level,
        starsText: starsText,
        label: label,
        reason: reason,
        loadMgmtEligible: loadMgmtEligible,
        loadMgmtReason: loadMgmtReason,
        blowoutMargin: level >= 4 ? 22 : (level <= 2 ? 15 : 18),
        rivalStar: rivalStar
      };
    },

    simulateCupStageAi: function (state) {
      var cup = state.season && state.season.cup;
      if (!cup || cup.winnerId || !cup.stages) return;
      var stageMatches = cup.stages[cup.stageIndex];
      if (!stageMatches || !stageMatches.length) return;

      var winners = [];
      stageMatches.forEach(function (m) {
        if (!m.played) {
          var hT = NSB.data.getTeamById(m.homeId);
          var aT = NSB.data.getTeamById(m.awayId);
          var sim = simulateAiMatch(hT, aT);
          m.homeScore = sim.homeScore;
          m.awayScore = sim.awayScore;
          m.played = true;
        }
        winners.push(m.homeScore >= m.awayScore ? m.homeId : m.awayId);
      });

      if (cup.stageIndex === 2) {
        cup.alive = false;
        cup.winnerId = winners[0] || null;
      } else {
        var nextStage = [];
        for (var i = 0; i < winners.length; i += 2) {
          nextStage.push({
            homeId: winners[i],
            awayId: winners[i + 1],
            played: false, homeScore: null, awayScore: null
          });
        }
        cup.stageIndex += 1;
        cup.stages.push(nextStage);
      }
    },

    syncCupAfterTransfer: function (state, oldTeamId, newTeamId) {
      var cup = state.season && state.season.cup;
      var pending = state.season && state.season.pendingSpecialMatch;
      var isPendingCup = Boolean(pending && pending.competition === 'cup');

      if (!cup || cup.winnerId || !cup.stages) {
        if (isPendingCup) state.season.pendingSpecialMatch = null;
        return;
      }

      var stageMatches = cup.stages[cup.stageIndex];
      var myCupMatch = stageMatches && stageMatches.find(function (m) {
        return !m.played && (m.homeId === newTeamId || m.awayId === newTeamId);
      });

      if (myCupMatch) {
        cup.alive = true;
        if (isPendingCup) {
          var isHome = myCupMatch.homeId === newTeamId;
          state.season.pendingSpecialMatch = {
            competition: 'cup',
            stageIndex: cup.stageIndex,
            label: '🏆 Taça Nacional · ' + CUP_STAGE_NAMES[cup.stageIndex],
            homeId: myCupMatch.homeId,
            awayId: myCupMatch.awayId,
            isHome: isHome,
            opponentId: isHome ? myCupMatch.awayId : myCupMatch.homeId
          };
        }
      } else {
        cup.alive = false;
        if (isPendingCup) {
          state.season.pendingSpecialMatch = null;
          // Resolve the pending Cup stage for AI clubs so the Cup bracket stays up to date
          this.simulateCupStageAi(state);
          NSB.core.addNews(state, '🏆', 'Nota da Taça: o teu novo clube não está em prova nesta eliminatória da Taça Nacional.');
        }
      }
    },

    maybeQueueSpecialMatch: function (state) {
      if (state.season.finished || state.season.pendingSpecialMatch) return;
      var roundDone = state.season.round; // 1..N
      var cup = state.season.cup;

      // Trigger Taça Nacional rounds after League Rounds 3, 7, and 11
      var cupSchedule = { 3: 0, 7: 1, 11: 2 };
      if (cup && !cup.winnerId && typeof cupSchedule[roundDone] === 'number' && cup.stageIndex === cupSchedule[roundDone]) {
        var stageMatches = cup.stages[cup.stageIndex];
        var myCupMatch = stageMatches && stageMatches.find(function (m) {
          return !m.played && (m.homeId === state.player.teamId || m.awayId === state.player.teamId);
        });
        if (myCupMatch) {
          cup.alive = true;
          var isHome = myCupMatch.homeId === state.player.teamId;
          state.season.pendingSpecialMatch = {
            competition: 'cup',
            stageIndex: cup.stageIndex,
            label: '🏆 Taça Nacional · ' + CUP_STAGE_NAMES[cup.stageIndex],
            homeId: myCupMatch.homeId,
            awayId: myCupMatch.awayId,
            isHome: isHome,
            opponentId: isHome ? myCupMatch.awayId : myCupMatch.homeId
          };
          var opp = NSB.data.getTeamById(state.season.pendingSpecialMatch.opponentId);
          if (NSB.systems.calendar) {
            NSB.systems.calendar.scheduleSpecialMatchDay(state, 'cup');
          }
          NSB.core.addNews(state, '🏆', 'Sorteio da Taça Nacional (' + CUP_STAGE_NAMES[cup.stageIndex] + '): defrontas o ' + opp.name + '!');
          return;
        } else {
          // Player's club is not in this Cup stage: advance the Cup bracket via AI
          cup.alive = false;
          this.simulateCupStageAi(state);
        }
      }

      // Trigger Seleção Nacional call-up after Rounds 5 and 10 if star rating >= 2.4★
      var stars = NSB.core.getStarRating(state);
      if ((roundDone === 5 || roundDone === 10) && stars >= 2.4) {
        var opps = NSB.data.INTERNATIONAL_OPPONENTS;
        var oppNat = opps[Math.floor(Math.random() * opps.length)];
        var isHomeNat = Math.random() > 0.45;
        state.season.pendingSpecialMatch = {
          competition: 'intl',
          label: '🇵🇹 Seleção Nacional · Jogo Internacional',
          homeId: isHomeNat ? NSB.data.NATIONAL_TEAM.id : oppNat.id,
          awayId: isHomeNat ? oppNat.id : NSB.data.NATIONAL_TEAM.id,
          isHome: isHomeNat,
          opponentId: oppNat.id
        };
        if (NSB.systems.calendar) {
          NSB.systems.calendar.scheduleSpecialMatchDay(state, 'intl');
        }
        NSB.core.addNews(state, '🇵🇹', 'CONVOCATÓRIA! Foste chamado à Seleção Nacional para defrontar ' + oppNat.name + '!');
      }
    },

    recordSpecialMatchResult: function (state, fixture, homeScore, awayScore, won) {
      state.season.pendingSpecialMatch = null;
      state.player.trainedThisRound = false;
      state.player.interactedThisRound = false;
      state.player.restedThisRound = false;

      var roundLog = [{
        homeId: fixture.homeId,
        awayId: fixture.awayId,
        homeScore: homeScore,
        awayScore: awayScore,
        isPlayerMatch: true
      }];

      if (fixture.competition === 'cup' && state.season.cup) {
        var cup = state.season.cup;
        var stageMatches = cup.stages[cup.stageIndex];
        var winners = [];

        stageMatches.forEach(function (m) {
          if (m.homeId === fixture.homeId && m.awayId === fixture.awayId) {
            m.homeScore = homeScore;
            m.awayScore = awayScore;
            m.played = true;
          } else {
            var hT = NSB.data.getTeamById(m.homeId);
            var aT = NSB.data.getTeamById(m.awayId);
            var sim = simulateAiMatch(hT, aT);
            m.homeScore = sim.homeScore;
            m.awayScore = sim.awayScore;
            m.played = true;
            roundLog.push({
              homeId: m.homeId, awayId: m.awayId,
              homeScore: m.homeScore, awayScore: m.awayScore,
              isPlayerMatch: false
            });
          }
          winners.push(m.homeScore >= m.awayScore ? m.homeId : m.awayId);
        });

        if (cup.stageIndex === 2) {
          cup.alive = false;
          cup.winnerId = winners[0] || null;
          if (won) {
            // WON THE NATIONAL CUP!!
            cup.playerWonCup = true;
            state.player.careerStats.trophies += 1;
            state.player.careerStats.cupTrophies += 1;
            state.player.trophyHistory.unshift({
              season: state.season.number,
              title: '🏆 Taça Nacional',
              teamId: state.player.teamId
            });
            NSB.core.addNews(state, '🏆', 'CAMPEÃO DA TAÇA NACIONAL!! Ergueste o troféu na Época ' + state.season.number + '!');
          } else {
            NSB.core.addNews(state, '💔', 'Derrota na FINAL DA TAÇA Nacional!');
          }
        } else {
          // Always build the next knockout stage so the Cup continues even if the player is knocked out
          var nextStage = [];
          for (var i = 0; i < winners.length; i += 2) {
            nextStage.push({
              homeId: winners[i],
              awayId: winners[i + 1],
              played: false, homeScore: null, awayScore: null
            });
          }
          var finishedStageName = CUP_STAGE_NAMES[cup.stageIndex];
          cup.stageIndex += 1;
          cup.stages.push(nextStage);

          if (!won) {
            cup.alive = false;
            NSB.core.addNews(state, '💔', 'Eliminado da Taça Nacional nos ' + finishedStageName + '!');
          } else {
            NSB.core.addNews(state, '🔥', 'Apurado para as ' + CUP_STAGE_NAMES[cup.stageIndex] + ' da Taça Nacional!');
          }
        }
      }

      return roundLog;
    },

    recordRoundResults: function (state, playerFixture, playerHomeScore, playerAwayScore) {
      var activeLeague = this.ensureLeagues(state);
      var roundMatches = activeLeague.fixtures[activeLeague.round];
      var standingsMap = buildStandingsMap(activeLeague.standings);
      var roundLog = [];

      roundMatches.forEach(function (m) {
        if (m.homeId === playerFixture.homeId && m.awayId === playerFixture.awayId) {
          m.homeScore = playerHomeScore;
          m.awayScore = playerAwayScore;
          m.played = true;
        } else {
          var hTeam = NSB.data.getTeamById(m.homeId);
          var aTeam = NSB.data.getTeamById(m.awayId);
          var sim = simulateAiMatch(hTeam, aTeam);
          m.homeScore = sim.homeScore;
          m.awayScore = sim.awayScore;
          m.played = true;
        }
        applyScoreToStandings(standingsMap, m.homeId, m.awayId, m.homeScore, m.awayScore);
        roundLog.push({
          homeId: m.homeId,
          awayId: m.awayId,
          homeScore: m.homeScore,
          awayScore: m.awayScore,
          isPlayerMatch: m.homeId === state.player.teamId || m.awayId === state.player.teamId
        });
      });

      sortStandings(activeLeague.standings);

      activeLeague.topScorers.forEach(function (sc) {
        sc.games += 1;
        sc.points += Math.max(4, Math.round(sc.skillBias + (Math.random() * 10 - 5)));
      });

      activeLeague.round += 1;
      activeLeague.finished = activeLeague.round >= activeLeague.totalRounds;
      this.syncActiveLeagueView(state);

      // Advance ALL other divisions/leagues in parallel proportional to season progress
      var progress = activeLeague.totalRounds > 0
        ? (activeLeague.round / activeLeague.totalRounds)
        : 1;
      var activeKey = String(activeLeague.divisionId);
      var allLeagues = state.season.leagues;
      Object.keys(allLeagues).forEach(function (divKey) {
        if (divKey === activeKey) return;
        var otherLeague = allLeagues[divKey];
        if (!otherLeague || otherLeague.finished) return;
        var targetRound = Math.min(
          otherLeague.totalRounds,
          Math.round(progress * otherLeague.totalRounds)
        );
        if (targetRound > otherLeague.round) {
          advanceLeagueByAi(otherLeague, targetRound);
        }
      });

      state.player.trainedThisRound = false;
      state.player.interactedThisRound = false;
      state.player.restedThisRound = false;

      if (!state.season.finished) {
        this.maybeQueueSpecialMatch(state);
      }

      return roundLog;
    },

    getSeasonSummaryAndOffers: function (state, isTransferRequest) {
      var rank = this.getTeamRank(state, state.player.teamId);
      var div = NSB.data.getDivision(state.player.divisionId);
      var promoted = rank <= 2 && state.player.divisionId > 1;
      var champion = rank === 1;
      var relegated = rank >= 7 && state.player.divisionId < 3;
      var stars = NSB.core.getStarRating(state);
      var agent = NSB.core.getActiveAgent(state);
      var agentMult = agent ? (1 + agent.wageBoostPct / 100) : 1.0;

      var offers = [];

      if (!isTransferRequest) {
        // Stay / Renew at current club (if promoted, club moves up conceptually or offers top div renewal)
        var stayDivId = promoted ? state.player.divisionId - 1 : state.player.divisionId;
        var stayDiv = NSB.data.getDivision(stayDivId);
        offers.push({
          type: 'stay',
          teamId: state.player.teamId,
          divisionId: state.player.divisionId,
          wage: Math.round((stayDiv.baseWage + stars * 13 + (rank <= 2 ? 15 : 0)) * agentMult),
          winBonus: stayDiv.winBonus,
          pointBonus: Math.max(1, Math.floor(stars)),
          seasons: 2,
          note: champion ? 'Renovar como Campeão!' : 'Renovar contrato no clube atual'
        });
      }

      // Offer from higher division if playing well, top 3, or have an Agent
      if (state.player.divisionId > 1 && (stars >= 1.7 || rank <= 3 || agent)) {
        var upperDiv = NSB.data.getDivision(state.player.divisionId - 1);
        var upperLeague = isTransferRequest ? this.getLeagueState(state, upperDiv.id) : null;
        if (!isTransferRequest || !upperLeague || !upperLeague.finished) {
          var upperClub = upperDiv.teams[Math.floor(Math.random() * upperDiv.teams.length)];
          offers.push({
            type: 'transfer-up',
            teamId: upperClub.id,
            divisionId: upperDiv.id,
            wage: Math.round((upperDiv.baseWage + stars * 15) * agentMult),
            winBonus: upperDiv.winBonus,
            pointBonus: Math.max(1, Math.floor(stars * 1.2)),
            seasons: 2,
            note: 'Salto para a ' + upperDiv.name + '!'
          });
        }
      }

      // Rival club in same division
      var otherSame = div.teams.filter(function (t) { return t.id !== state.player.teamId; });
      var rivalClub = otherSame[Math.floor(Math.random() * otherSame.length)];
      offers.push({
        type: 'transfer-same',
        teamId: rivalClub.id,
        divisionId: div.id,
        wage: Math.round((div.baseWage + stars * 11 + 12) * agentMult),
        winBonus: div.winBonus + 5,
        pointBonus: Math.max(1, Math.floor(stars)),
        seasons: 1,
        note: 'Novo desafio na ' + div.name
      });

      // Top club in Div 1 if already a superstar!
      if (state.player.divisionId === 1 && stars >= 3.2) {
        var eliteOthers = div.teams.filter(function (t) { return t.id !== state.player.teamId && t.id !== rivalClub.id; });
        var giant = eliteOthers[Math.floor(Math.random() * eliteOthers.length)];
        if (giant) {
          offers.push({
            type: 'transfer-elite',
            teamId: giant.id,
            divisionId: 1,
            wage: Math.round((div.baseWage + stars * 22 + 30) * agentMult),
            winBonus: div.winBonus + 20,
            pointBonus: Math.max(2, Math.floor(stars * 1.5)),
            seasons: 3,
            note: 'Oferta de Gigante da Superliga!'
          });
        }
      }

      return {
        rank: rank,
        champion: champion,
        promoted: promoted,
        relegated: relegated,
        offers: offers
      };
    },

    applyMidSeasonTransfer: function (state, deal) {
      if (state.season.finished) return;
      this.ensureLeagues(state);

      var oldDivisionId = state.player.divisionId;
      var oldTeamId = state.player.teamId;
      var targetDiv = NSB.data.getDivision(deal.divisionId);
      var existsInDiv = targetDiv.teams.some(function (t) { return t.id === deal.teamId; });
      var newTeamId = existsInDiv ? deal.teamId : targetDiv.teams[0].id;

      state.player.divisionId = targetDiv.id;
      state.player.teamId = newTeamId;
      state.player.wage = deal.wage;
      state.player.contract = {
        seasonsLeft: deal.seasons || 1,
        winBonus: deal.winBonus || targetDiv.winBonus,
        pointBonus: deal.pointBonus || 0
      };
      state.player.relations.coach = 46;
      state.player.relations.team = 42;
      state.player.clubHistory.push({
        season: state.season.number,
        teamId: newTeamId,
        divisionId: targetDiv.id
      });

      // Switch active league view cleanly without resetting any championship
      var activeLeague = this.getLeagueState(state, targetDiv.id);
      if (!activeLeague) {
        var prevLeague = this.getLeagueState(state, oldDivisionId);
        var progress = (prevLeague && prevLeague.totalRounds > 0)
          ? (prevLeague.round / prevLeague.totalRounds)
          : 0;
        activeLeague = createLeagueState(targetDiv, state.season.number, newTeamId, 0);
        var targetRound = Math.min(activeLeague.totalRounds, Math.round(progress * activeLeague.totalRounds));
        advanceLeagueByAi(activeLeague, targetRound);
        state.season.leagues[String(targetDiv.id)] = activeLeague;
      }

      this.syncActiveLeagueView(state);
      this.syncCupAfterTransfer(state, oldTeamId, newTeamId);

      if (NSB.systems.calendar && NSB.systems.calendar.syncCalendarForLeague) {
        NSB.systems.calendar.syncCalendarForLeague(state, activeLeague);
      }

      var team = NSB.data.getTeamById(newTeamId);
      var divChanged = String(oldDivisionId) !== String(targetDiv.id);
      var divNote = divChanged
        ? (' (' + targetDiv.name + ' · Jornada ' + Math.min(activeLeague.round + 1, activeLeague.totalRounds) + '/' + activeLeague.totalRounds + ')')
        : '';
      NSB.core.addNews(
        state,
        '✈️',
        'TRANSFERÊNCIA! Assinaste pelo ' + team.name + divNote + ' (€' + deal.wage + '/jogo + €' + (deal.pointBonus || 0) + '/PT)!'
      );
    },

    startNextSeason: function (state, deal) {
      var summary = this.getSeasonSummaryAndOffers(state, false);
      var oldDiv = NSB.data.getDivision(state.player.divisionId);
      if (summary.champion) {
        state.player.careerStats.trophies += 1;
        state.player.trophyHistory.unshift({
          season: state.season.number,
          title: '🏆 ' + oldDiv.name,
          teamId: state.player.teamId
        });
      }

      state.season.number += 1;
      state.player.age += 1;
      state.player.divisionId = deal.divisionId;

      var targetDiv = NSB.data.getDivision(deal.divisionId);
      var existsInDiv = targetDiv.teams.some(function (t) { return t.id === deal.teamId; });
      state.player.teamId = existsInDiv ? deal.teamId : targetDiv.teams[0].id;

      state.player.wage = deal.wage;
      state.player.contract = {
        seasonsLeft: deal.seasons || 1,
        winBonus: deal.winBonus || targetDiv.winBonus,
        pointBonus: deal.pointBonus || 0
      };
      state.player.energy = 100;
      state.player.seasonStats = {
        games: 0, minutes: 0, points: 0, assists: 0, steals: 0, rebounds: 0, mvps: 0, ratingSum: 0
      };
      state.player.fatigueLoad = 0;

      if (deal.type !== 'stay') {
        state.player.relations.coach = 46;
        state.player.relations.team = 42;
        state.player.clubHistory.push({
          season: state.season.number,
          teamId: state.player.teamId,
          divisionId: deal.divisionId
        });
      }

      var team = NSB.data.getTeamById(state.player.teamId);
      NSB.core.addNews(
        state,
        '✍️',
        'Época ' + state.season.number + ': contrato assinado com ' + team.name + ' (' + targetDiv.name + ') por €' + deal.wage + '/jogo!'
      );

      this.initSeason(state, deal.divisionId);
    }
  };
})(window.NSB);
