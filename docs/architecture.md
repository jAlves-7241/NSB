# Arquitetura — New Star Basket

Este documento descreve a organização do código, as camadas do projeto, o fluxo de estado e o esquema de persistência do **New Star Basket**.

---

## 1. Princípios Arquiteturais

- **Zero-Build / Zero-Dependências**: JavaScript puro (ES5/ES6 compatível com qualquer browser moderno) carregado diretamente via `<script>` em `index.html`, sem bundler nem servidor obrigatório.
- **Namespace Único (`window.NSB`)**: todos os módulos são envolvidos em IIFEs `(function (NSB) { ... })(window.NSB)` para evitar poluição do escopo global.
- **Separação Estrita de Responsabilidades**:
  - `data/` contém apenas catálogos estáticos (sem estado mutável).
  - `core/` gere estado, migrações, persistência e áudio sintetizado.
  - `systems/` contém toda a lógica de regras de negócio (liga, calendário, playoffs, Europa/FIBA, carreira, treino, dilemas e Quick-Sim).
  - `match/` isola simulação de jogo, radar 2D e física 2.5D de jogadas chave.
  - `ui/` apenas renderiza HTML/DOM e encaminha ações para `systems/` ou `match/`.

---

## 2. Mapa de Camadas e Ordem de Carregamento

A ordem de `<script>` em `index.html` respeita a hierarquia de dependências (de baixo para cima). O `index.html` carrega **56 scripts** no total, todos incluídos na cache `nsb-pwa-v10` do `sw.js`:

```text
1. data/        (leagues.js, namepacks.js, clubs.js, namepack_real.js, items.js, sponsors.js, events.js)
      ↓
2. core/        (audio, storage, gameState, stateStore)
      ↓
3. systems/     (match/matchmodel.js → playoffsystem.js, europesystem.js, leaguesystem.js, calendarsystem.js, careersystem.js, trainingsystem.js, eventsystem.js, quicksim.js)
      ↓
4. match/       (courtRenderer, passHelper, dunkHelper, looseBallHelper, matchRadar, modes/*, trainingDrill, playCatalog, playDirector, keyMomentAdapter, matchEngine)
      ↓
5. ui/          (icons, components/*, screens/*, modals/*)
      ↓
6. modules/     (módulos extras opcionais e isolados, ex.: romance/*)
      ↓
7. router & main.js (bootstrap da aplicação)
```

> **Nota:** `src/match/matchmodel.js` é carregado na camada de sistemas, **antes de `src/systems/leaguesystem.js`**, porque a simulação rápida da IA (`NSB.systems.league.simulateAiMatch` / `simulateBackgroundAiMatch`, incluindo o Quick-Sim) depende de `NSB.match.model.simulateGame`. Em `sandbox.html` o mesmo ficheiro é carregado antes dos modos de física (`shootingMode.js`, `defenseMode.js`, etc.).

### Mapa do Namespace `window.NSB`

| Sub-namespace | Responsabilidade | Módulos |
|---|---|---|
| `NSB.data` | Catálogos estáticos (9 países, 27 divisões, 438 clubes europeus, seleções, itens, staff, patrocinadores, dilemas) e **Dual Name Packs** (`namePacks`); catálogo mundial `WORLD_COUNTRIES`, `WORLD_DIVISIONS`, `WORLD_CLUBS`, `GUEST_CLUBS` (426 clubes domésticos + 12 convidados Rest-of-Europe) | `src/data/*.js` |
| `NSB.core` | Utilitários, síntese WebAudio, `localStorage`, factory/migração de estado, registo de módulos extras, store reativa | `src/core/*.js` |
| `NSB.systems` | Regras de competição, calendário compacto, **Playoff/Cup/Supercup engine** (`playoffs`), **Continental & FIBA engine** (`europe`), carreira/economia, treino/decaimento, motor modular de eventos/dilemas (`registerProvider`) e **Anti-Exploit Quick-Sim** (`quickSim`) | `src/systems/*.js` (`playoffsystem.js`, `europesystem.js`, `leaguesystem.js`, `calendarsystem.js`, `careersystem.js`, `trainingsystem.js`, `eventsystem.js`, `quicksim.js`) |
| `NSB.modules` | Módulos opcionais isolados (ex.: `romance`: espectro Good-Girl↔Bad-Girl, descrições físicas, atividades, chantagem) | `src/modules/<mod>/*.js` |
| `NSB.match` | Modelo partilhado posse-a-posse (`model`: jogos ao vivo e IA), máquina de estados da partida, radar 2D, renderizador de quadra, modos 2.5D, adaptador | `src/match/matchmodel.js`, `src/match/**/*.js` |
| `NSB.ui.components` | Componentes reutilizáveis de layout (`topBar`, `bottomNav`) | `src/ui/components/*.js` |
| `NSB.ui.screens` | Ecrãs de página inteira (`onboarding`, `hub`, `life`, `skills`, `shop`, `league`, `preMatch`, `match`, `postMatch`) | `src/ui/screens/*.js` |
| `NSB.ui.modals` | Overlays modais autónomos (`casino`, `contract`, `event`) | `src/ui/modals/*.js` |
| `NSB.ui.router` | Navegação por rotas, ciclo de vida `cleanup()`, camada de modais e toasts | `src/ui/router.js` |

### Ferramentas Node-only (`tools/`)

Todas as ferramentas abaixo são Node-only, usadas apenas em desenvolvimento, e ficam **excluídas de `index.html`, de `sandbox.html` e de `APP_ASSETS` no `sw.js`**:

- `tools/simulate-match.js`: calibração e validação do motor de partida Stage 1 (`--strict` com **13 guardrails**; `matrix` com **49 checks**).
- `tools/verify-integration.js`: verificação de integração legada da carreira Stage 1 / save `v2` (**149 checks**).
- `tools/verify-stage2-data.js`: catálogo mundial Stage 2.1 — 9 países, 27 divisões, 438 clubes, Dual Name Packs e paridade de cache PWA (**31 checks**).
- `tools/verify-stage2-schedule.js`: calendário Stage 2.2 `18 Set → 30 Jun`, motor compacto de 27 divisões e upgrade `v2 → v3` (**34 checks**).
- `tools/verify-stage2-playoffs.js`: playoffs, Taça Piramidal de 6 rondas, Supertaça e conservação de 10 épocas (**20 checks**).
- `tools/verify-stage2-europe.js`: taças europeias disjuntas de 102 clubes, promoção EuroCup → EuroLeague e ciclo FIBA de 4 anos (**17 checks**).
- `tools/simulate-world.js`: harness mestre multi-época do mundo europeu Stage 2.6 e Quick-Sim anti-exploit (`--strict` com **21 checks**).
- `tools/verify-stage3-gameplay.js`: verificação headless Stage 3 — corte portrait `340 × 436`, temas de pavilhão, áudio, `looseBall`, Shot-Clock/Buzzer-Beater FIBA, drible unificado e todas as 37 situações do catálogo.

---

## 3. Fluxo de Estado & Renderização

1. **Store Unidirecional (`NSB.core.store`)**:
   - `store.init()` lê `localStorage` (`nsb_career_save_v1`) e aplica `NSB.core.migrateState(state)` automaticamente.
   - Qualquer mutação ocorre dentro de `store.update(function (state) { ... })`, que persiste em `localStorage` e notifica os subscritores.
2. **Router (`NSB.ui.router`)**:
   - Mantém três contentores irmãos dentro de `#app-viewport`: `#shell-root`, `#modal-root` e `#toast-stack`.
   - Ao receber notificações do `store`, re-renderiza `#shell-root` (exceto durante `match` e `onboarding`, que gerem o seu próprio ciclo), mantendo `#modal-root` intacto (ex.: o saldo na TopBar atualiza em direto enquanto o jogador aposta no Casino sem fechar o modal).
   - Ao trocar de rota, invoca `screen.cleanup()` (parando `requestAnimationFrame` e `setInterval` de jogos/drills).

---

## 4. Esquema do Save v3 & Armazenamento Compacto

A chave de armazenamento continua a ser `nsb_career_save_v1`. O save atual é **`v3` (Mundo Europeu)**, com compatibilidade retroativa para **`v2` (Portugal legado)**: um save `v2` é carregado normalmente e promovido automaticamente para `v3` no fim da época através de `upgradeLegacySaveToWorld`. Saves `v1` continuam a ser migrados automaticamente por `NSB.core.migrateState()` sem perda de progresso.

Estrutura principal de `state` (`v3`):

```text
state
├── version: 3
├── player
│   ├── name, age, number, position, avatar { skin, hair, band }
│   ├── countryId, nationality
│   ├── teamId, divisionId, cash, energy, wage
│   ├── contract { seasonsLeft, winBonus, pointBonus, fibaReleaseClause }   // 'free' | 'club_priority'
│   ├── skills { shooting2, shooting3, passing, dribbling, defense, speed }
│   ├── skillXp { ... }
│   ├── skillLastUsed { ... }             // usado para decaimento NSS
│   ├── relations { coach, team, fans, personal }
│   ├── partner { active, name, metRound }
│   ├── staff { agentId, trainerId }
│   ├── inventory { consumables, gearOwned, gearEquipped, lifestyleOwned }
│   ├── sponsor { id, gamesLeft } | null
│   ├── euroTrophies[]                    // troféus continentais (EuroLeague, EuroCup, BCL, FEC)
│   ├── fibaMedals[]                      // medalhas de seleção (EuroBasket, Mundial, Jogos Olímpicos)
│   ├── careerStats { games, wins, points, assists, steals, rebounds, made3, mvps, trophies, cupTrophies, intlCaps, intlPoints, ratingSum, bestMatchPoints, bestMatchRating, winStreak, bestWinStreak }
│   ├── seasonStats { games, points, assists, steals, rebounds, mvps, ratingSum }
│   ├── trophyHistory[]                   // [{ season, title, teamId }]
│   └── clubHistory[]                     // [{ season, teamId, divisionId }]
├── settings
│   ├── namePackId: 'safe-default' | 'real-names' | 'custom'
│   ├── scheduleRules { preset: 'compact' | 'full', quickSimPolicy: 'regular_only' | 'all' | 'off' }
│   └── ...                               // restantes preferências do jogador
├── world
│   ├── clubDivisionMap                   // 426 clubes domésticos (27 divisões)
│   ├── clubRatings                       // 438 clubes com drift inter-época
│   ├── euroQualifiers                    // 102 clubes disjuntos: 18 EL + 20 EC + 32 BCL + 32 FEC
│   └── history { championsBySeason, euroWinnersBySeason }
├── season
│   ├── number, phase, currentDay         // currentDay 1–286: 18 Set → 30 Jun
│   ├── leagues[]                         // 27 divisões; fixtures completas só na divisão ativa do jogador; 26 divisões de fundo em modo compacto determinístico (compact: true), reconstruído a partir de (clubIds, legs, seed)
│   ├── domesticCups                      // Taça Piramidal (6 rondas)
│   ├── supercups                         // Supertaças de pré-época
│   ├── playoffs                          // Playoffs de Campeão e Promoção
│   ├── europe                            // 4 taças continentais
│   ├── intl                              // Janelas FIBA + ciclo olímpico de 4 anos
│   └── awards                            // Prémios individuais de época
├── casinoStats { netProfit, handsPlayed }
├── news[]
├── pendingEvent
└── lastMatchSummary
```

> **Nota:** `world.clubDivisionMap` cobre os **426 clubes domésticos**; `world.clubRatings` cobre os **438 clubes** totais (426 domésticos + 12 convidados Rest-of-Europe); `world.euroQualifiers` mantém **102 clubes disjuntos** entre as 4 competições europeias. As 26 divisões de fundo não persistem fixtures completas — são reconstruídas de forma determinística a partir de `(clubIds, legs, seed)`, mantendo o save compacto.

### Orçamentos de Desempenho e Tamanho (Stage 2)

- **Tamanho do Save `v3`**: `< 250 KB` (pico de ~`241 KB` após 5 épocas completas).
- **Avanço paralelo**: 27 divisões + 4 taças europeias em `< 35 ms` em média (~`19.5 ms`), usando `simulateGame` no país/taça ativa do jogador e `simulateBackgroundAiMatch` calibrado nas divisões estrangeiras.

---

## 5. Organização de Estilos (`src/styles/`)

- `tokens.css`: variáveis CSS (paleta retro arcade, fontes, sombras rígidas, raios, alturas HUD).
- `phone-frame.css`: palco desktop, barra superior de controlo e moldura de smartphone com modo `frameless`.
- `base.css`: shell, TopBar, BottomNav, cartões (`.card`, `.card-dark`, `.card-hardwood`, `.card-cup`, `.card-intl`), botões, barras/meters, pills, sub-tabs, modais e toasts.
- `screens.css`: estilos específicos de Hub, Onboarding, Loja/Vida/Skills, Tabela de Liga e Pré-Jogo.
- `match-and-minigames.css`: marcador, radar 2D, barra de intensidade ao vivo, ticker, overlay de física 2D, mini-bola NSS, mesa/cartas/slots do Casino e negociação de contratos.
