# Arquitetura — New Star Basket

Este documento descreve a organização do código, as camadas do projeto, o fluxo de estado e o esquema de persistência do **New Star Basket**.

---

## 1. Princípios Arquiteturais

- **Zero-Build / Zero-Dependências**: JavaScript puro (ES5/ES6 compatível com qualquer browser moderno) carregado diretamente via `<script>` em `index.html`, sem bundler nem servidor obrigatório.
- **Namespace Único (`window.NSB`)**: todos os módulos são envolvidos em IIFEs `(function (NSB) { ... })(window.NSB)` para evitar poluição do escopo global.
- **Separação Estrita de Responsabilidades**:
  - `data/` contém apenas catálogos estáticos (sem estado mutável).
  - `core/` gere estado, migrações, persistência e áudio sintetizado.
  - `systems/` contém toda a lógica de regras de negócio (liga, carreira, treino, dilemas).
  - `match/` isola simulação de jogo, radar 2D e física 2.5D de jogadas chave.
  - `ui/` apenas renderiza HTML/DOM e encaminha ações para `systems/` ou `match/`.

---

## 2. Mapa de Camadas e Ordem de Carregamento

A ordem de `<script>` em `index.html` respeita a hierarquia de dependências (de baixo para cima):

```text
1. data/        (leagues, items, sponsors, events)
      ↓
2. core/        (audio, storage, gameState, stateStore)
      ↓
3. systems/     (match/model: matchmodel.js → leagueSystem, calendarSystem, careerSystem, trainingSystem, eventSystem)
      ↓
4. match/       (courtRenderer, passHelper, dunkHelper, matchRadar, modes/*, trainingDrill, playCatalog, playDirector, keyMomentAdapter, matchEngine)
      ↓
5. ui/          (icons, components/*, screens/*, modals/*)
      ↓
6. modules/     (módulos extras opcionais e isolados, ex.: romance/*)
      ↓
7. router & main.js (bootstrap da aplicação)
```

> **Nota:** `src/match/matchmodel.js` é carregado na camada de sistemas, **antes de `src/systems/leaguesystem.js`**, porque a simulação rápida da IA (`NSB.systems.league.simulateAiMatch`) depende de `NSB.match.model.simulateGame`. Em `sandbox.html` o mesmo ficheiro é carregado antes dos modos de física (`shootingMode.js`, `defenseMode.js`, etc.).

### Mapa do Namespace `window.NSB`

| Sub-namespace | Responsabilidade | Módulos |
|---|---|---|
| `NSB.data` | Catálogos estáticos (divisões, clubes, seleções, itens, staff, patrocinadores, dilemas) | `src/data/*.js` |
| `NSB.core` | Utilitários, síntese WebAudio, `localStorage`, factory/migração de estado, registo de módulos extras, store reativa | `src/core/*.js` |
| `NSB.systems` | Regras de competição, carreira/economia, treino/decaimento, motor modular de eventos/dilemas (`registerProvider`) | `src/systems/*.js` |
| `NSB.modules` | Módulos opcionais isolados (ex.: `romance`: espectro Good-Girl↔Bad-Girl, descrições físicas, atividades, chantagem) | `src/modules/<mod>/*.js` |
| `NSB.match` | Modelo partilhado posse-a-posse (`model`: jogos ao vivo e IA), máquina de estados da partida, radar 2D, renderizador de quadra, modos 2.5D, adaptador | `src/match/matchmodel.js`, `src/match/**/*.js` |
| `NSB.ui.components` | Componentes reutilizáveis de layout (`topBar`, `bottomNav`) | `src/ui/components/*.js` |
| `NSB.ui.screens` | Ecrãs de página inteira (`onboarding`, `hub`, `life`, `skills`, `shop`, `league`, `preMatch`, `match`, `postMatch`) | `src/ui/screens/*.js` |
| `NSB.ui.modals` | Overlays modais autónomos (`casino`, `contract`, `event`) | `src/ui/modals/*.js` |
| `NSB.ui.router` | Navegação por rotas, ciclo de vida `cleanup()`, camada de modais e toasts | `src/ui/router.js` |

### Ferramentas Node-only (`tools/`)

- `tools/simulate-match.js`: harness headless de calibração e validação do motor de partida (`--strict` com 13 guardrails; `matrix` com 49 checks). É ferramenta de desenvolvimento em Node, **não é referenciada por `index.html` nem pelo `sandbox.html` e está excluída de `APP_ASSETS` no `sw.js`**.
- `tools/verify-integration.js`: verificação de integração Stage 1.7 (carrega todos os scripts do browser pela ordem do `index.html` em Node VM, exercita o fluxo partida → carreira → pós-jogo → liga/Taça/Seleção e valida `migrateState` em saves antigos). Também é Node-only e excluída do `sw.js`.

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

## 4. Esquema do Save (v2) e Migração

A chave de armazenamento é `nsb_career_save_v1`. Estrutura principal de `state`:

```text
state
├── version: 2
├── player
│   ├── name, age, number, position, avatar { skin, hair, band }
│   ├── teamId, divisionId, cash, energy, wage
│   ├── contract { seasonsLeft, winBonus, pointBonus }
│   ├── skills { shooting2, shooting3, passing, dribbling, defense, speed }
│   ├── skillXp { ... }
│   ├── skillLastUsed { ... }           // usado para decaimento NSS
│   ├── relations { coach, team, fans, personal }
│   ├── partner { active, name, metRound }
│   ├── staff { agentId, trainerId }
│   ├── inventory { consumables, gearOwned, gearEquipped, lifestyleOwned }
│   ├── sponsor { id, gamesLeft } | null
│   ├── careerStats { games, wins, points, assists, steals, rebounds, made3, mvps, trophies, cupTrophies, intlCaps, intlPoints, ratingSum, bestMatchPoints, bestMatchRating, winStreak, bestWinStreak }
│   ├── seasonStats { games, points, assists, steals, rebounds, mvps, ratingSum }
│   ├── trophyHistory[]                 // [{ season, title, teamId }]
│   └── clubHistory[]                   // [{ season, teamId, divisionId }]
├── season
│   ├── number, round, finished
│   ├── fixtures[][]                    // 14 jornadas (dupla volta)
│   ├── standings[]
│   ├── topScorers[]
│   ├── cup { stageIndex, alive, winnerId, playerWonCup, stages[][] }
│   └── pendingSpecialMatch             // Taça Nacional ou Seleção Nacional
├── casinoStats { netProfit, handsPlayed }
├── news[]
├── pendingEvent
└── lastMatchSummary
```

Saves antigos (`version: 1`) são atualizados automaticamente por `NSB.core.migrateState()` sem perda de progresso.

---

## 5. Organização de Estilos (`src/styles/`)

- `tokens.css`: variáveis CSS (paleta retro arcade, fontes, sombras rígidas, raios, alturas HUD).
- `phone-frame.css`: palco desktop, barra superior de controlo e moldura de smartphone com modo `frameless`.
- `base.css`: shell, TopBar, BottomNav, cartões (`.card`, `.card-dark`, `.card-hardwood`, `.card-cup`, `.card-intl`), botões, barras/meters, pills, sub-tabs, modais e toasts.
- `screens.css`: estilos específicos de Hub, Onboarding, Loja/Vida/Skills, Tabela de Liga e Pré-Jogo.
- `match-and-minigames.css`: marcador, radar 2D, barra de intensidade ao vivo, ticker, overlay de física 2D, mini-bola NSS, mesa/cartas/slots do Casino e negociação de contratos.
