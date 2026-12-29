# Roadmap & Histórico de Versões — New Star Basket

---

## Histórico de Versões

### v0.1 — Retro Mobile Mock
- Moldura mobile responsiva, criação de jogador e save em `localStorage`.
- 3 divisões de liga (14 jornadas), hub de carreira, relações básicas, loja e dilemas iniciais.
- Jogadas chave em barra de timing 1D (`arcade-mock-v1`).

### v1.0 — Classic NSS Edition
- **Física 2.5D em `<canvas>` (`physics-2d-v1`)** modularizada em `courtRenderer`, `modes/*` e `trainingDrill`.
- **Mini-Bola de Efeito / Arco** estilo NSS clássico, abafões, tabela, swish e lances livres.
- **Jogo Ao Vivo**: radar 2D, mudança de intensidade em direto, intervalo (Q2→Q3) e consumo de NRG durante a partida.
- **Competições**: Taça Nacional em eliminatórias e convocatórias para a Seleção Nacional.
- **Carreira & Vida**: Casino Retro (Blackjack, Slots 777, Hi-Lo), Staff (Agentes e Preparadores), Cara-Metade (romance/separação), decaimento de skills, venda de bens de estilo de vida, negociação interativa de contratos e pedidos de transferência.
- **Áudio Retro Arcade** sintetizado via Web Audio API e arquitetura/CSS modularizados.

### v2.0 — Stage 1 (Motor de Partida Unificado Posse-a-Posse)
- **Motor único posse-a-posse (`NSB.match.model` + `matchengine.js`)**: partidas ao vivo (Jogadas Chave 2.5D) e simulações da IA passam a usar a mesma simulação (`simulatePossession` / `simulateGame`), com 74 posses/equipa em 40 minutos.
- **Pontuação e regras FIBA realistas**: ~`77–82` pontos por equipa conforme a divisão, prolongamentos, faltas de equipa/bónus, lances livres, *and-ones* e exclusão à 5.ª falta; 6–10 Jogadas Chave por partida.
- **Estatísticas individuais derivadas dos eventos reais da posse** (`attributePossession`), integradas no resultado e na avaliação do jogador.
- **Validação headless**: `tools/simulate-match.js` (`--strict` com 13 guardrails; `matrix` com 49 checks) e `tools/verify-integration.js` (149 checks da carreira legada `v2`).

### v2.5 / Stage 2 — Ecossistema Europeu, Playoffs, Europa, FIBA & Quick-Sim
- **Stage 2.1 — Mundo Europeu & Name Packs**: 9 países jogáveis, 27 divisões (3 escalões por país), 426 clubes domésticos + 12 convidados Rest-of-Europe = 438 clubes; Dual Name Packs (`safe-default` / `real-names` / `custom` com importação/exportação `.json`); PWA em cache `nsb-pwa-v9` com 55 scripts (`verify-stage2-data.js`: 31 checks).
- **Stage 2.2 — Calendário 18 Set → 30 Jun**: presets Compacto (1×, auto-escala para 2× em ligas ≤ 10 equipas) e Completo (2×); motor determinístico compacto para as 26 divisões de fundo; promoção automática de saves `v2 → v3` no fim da época via `upgradeLegacySaveToWorld` (`verify-stage2-schedule.js`: 34 checks).
- **Stage 2.3 — Playoffs, Taça Piramidal & Supertaça**: Playoffs de Campeão (Top 8, Play-In, Bo3/Bo5) e de Promoção com políticas reais por país; subidas/descidas físicas preservando os 426 lugares; Taça Nacional Piramidal de 6 rondas e Supertaça de pré-época; conservação de 10 épocas (`verify-stage2-playoffs.js`: 20 checks).
- **Stage 2.4 — Taças Europeias & Ciclo FIBA**: 102 clubes disjuntos na EuroLeague (18), EuroCup (20, com o campeão promovido à EuroLeague), BCL (32) e FIBA Europe Cup (32); 24 seleções, Janelas FIBA e ciclo de 4 anos (EuroBasket → Folga → Mundial FIBA → Jogos Olímpicos), com ~18% de sobreposição EuroLeague/Janelas e cláusula `fibaReleaseClause` (`verify-stage2-europe.js`: 17 checks).
- **Quick-Sim, Prémios & Mercado**: simulação rápida anti-exploit (`⏩ SIMULAR` e `⏭️ ATÉ JOGO CHAVE`, XP `0.60×`, nota conservadora 5.5–7.2, políticas configuráveis em Opções), escalamento orgânico de XP (`0.52×` Compacto / `0.34×` Completo), prémios de época e mercado europeu (`transfer-abroad`, `transfer-euroleague`); orçamentos de save `< 250 KB` e avanço de 27 divisões + 4 taças `< 35 ms`.
- **Stage 2.6 — Harness Mestre**: `tools/simulate-world.js --strict` valida o mundo europeu multi-época e o Quick-Sim anti-exploit com 21 checks; ferramentas Node-only excluídas de `index.html` e `sw.js`.

### v2.6 / Stage 3 — Jogabilidade 2.5D, Corte Mobile, 37 Situações & Bola Solta (Atual)
- **Corte Portrait Otimizado para Mobile (`340 × 436`)**: coordenadas FIBA exatas da meia-quadra (`BASELINE_Y = 44..HALFCOURT_Y = 304`), com o círculo central completo e a pista de transição visíveis, ~`78%` da altura móvel e *thumb pad* compacto.
- **Temas de Pavilhão, Trilhos, Micro-Shake & Áudio**: tintagem de garrafão/círculo central por clube ou competição (EuroLeague, EuroCup, FIBA BCL, Seleções FIBA), trilho de bola + chamas em **🔥 Em Chamas** (`+0.8px` de margem de swish), micro-shake em afundanços/abafões/buzzers e novos sons (`buzzer`, `dunkSlam`, `squeak`, `clockTick`).
- **Drible Unificado (`drivingmode.js`)**: remove o antigo botão automático de drible em `mixedAttack` e unifica Pick & Roll (bloqueio físico `SCR` → roll `★` com cobertura `drop`/`hedge`), Poste Baixo (`low_post`) e Isolamento 5v5 nos mesmos gestos (`⬅➡`, `⬆`, `↓`, `tap`).
- **37 Situações Multi-Jogador (`1v0` a `5v5`) & Bola Solta (`looseballhelper.js`)**: catálogo completo com Pick & Roll Drop/Hedge, Poste Baixo 3v3, 5-Out 5v5, Dupla Marcação 5v5, Contra-Ataque 3v2 / Perseguição, Entrada Hi-Lo, Passe Cruzado vs Zona 4v4, Closeout 3v3, Defesa PnR 3v3 e Buzzer-Beater 5v5; disputa dinâmica de ressaltos e bolas soltas (`looseBall`) após falhanços, abafões ou desvios.
- **Relógio de Posse & Buzzer-Beater (Regra FIBA)**: contagem decrescente situacional em finais de período e jogadas de pressão; lançamentos soltos antes de `0.0` mantêm-se válidos no ar com bónus `🚨 BUZZER BEATER!!`.
- **Sandbox Lab & PWA `nsb-pwa-v10`**: laboratório com controlos de Shot-Clock/Buzzer, 🔥 Em Chamas e Pavilhão/Tema, badges de lineup (`3v3`/`4v4`/`5v5`), preview mobile `340 × 436` e cache PWA com 56 scripts (`looseballhelper.js` incluído); `tools/verify-stage3-gameplay.js` cobre corte portrait, temas, áudio, `looseBall`, regra FIBA e todas as 37 situações.

---

## Próximos Marcos Sugeridos (Stage 4+)

> **Próximo marco imediato:** **Stage 4 — UI Revamp Completo**.

### Stage 4 — UI Revamp Completo (🎯 Próximo Marco Imediato)
- **Identidade Visual & Navegação**: revisão completa de ecrãs, componentes, tipografia, ícones e hierarquia visual, mantendo a estética retro arcade e a fluidez mobile-first.
- **HUD & Feedback em Campo**: polimento do marcador, radar 2D, overlays de Jogadas Chave, animações, transições e estados de jogo (fadiga, clutch, 🔥 Em Chamas, shot-clock).
- **Laboratório Sandbox & Consistência**: paridade total entre `sandbox.html` e o jogo ao vivo, com preview mobile `340 × 436` e temas de pavilhão alinhados.
- **Acessibilidade & Responsividade**: alvos táteis confortáveis, contraste, legibilidade em ecrãs pequenos e suporte consistente a portrait/landscape.

### Stage 5 — Profundidade de Carreira & Qualidade de Vida
- **Lesões Light Arcade**: entorses e sobrecargas musculares ao jogar com energia crítica, diagnóstico simples, tratamento médico pago ou recuperação no banco, sem burocracia pesada e com impacto no calendário europeu.
- **3 Slots de Save**: três carreiras em paralelo no menu de Opções, com seleção/cópia/remoção e tirando partido do Export/Import JSON já existente.
- **Conquistas & Medalhas de Prestígio**: *Triplo-Duplo*, *50 Pontos num Jogo*, *Campeão Invicto*, *Milionário do Casino*, medalhas FIBA/Olímpicas e troféus europeus no perfil do jogador.
- **Afinamento Tátil Mobile & QoL**: suporte opcional a modo *Swipe direto* além de *Slingshot*, atalhos de repetição no Sandbox e melhorias de conforto na carreira.

### Stage 5.x — Casino, Competição & Expansão
- **Corrida de Cavalos / Apostas na Liga & Desafio de Patrocinador**: corridas animadas e apostas nos resultados das outras partidas da jornada dentro do Casino; minijogo relâmpago de 3 triplos/alvos para desbloquear bónus extra de contrato.
- **All-Star Game & Concurso de Triplos**: evento de meio de época com jogo das estrelas e concurso de triplos.
- **Expansão para a América / NBA ou Draft**: novo continente com liga/franquias, draft de entrada e regras salariais próprias (fase exploratória).
