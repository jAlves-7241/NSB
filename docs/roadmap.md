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

### v2.5 / Stage 2 — Ecossistema Europeu, Playoffs, Europa, FIBA & Quick-Sim (Atual)
- **Stage 2.1 — Mundo Europeu & Name Packs**: 9 países jogáveis, 27 divisões (3 escalões por país), 426 clubes domésticos + 12 convidados Rest-of-Europe = 438 clubes; Dual Name Packs (`safe-default` / `real-names` / `custom` com importação/exportação `.json`); PWA em cache `nsb-pwa-v9` com 55 scripts (`verify-stage2-data.js`: 31 checks).
- **Stage 2.2 — Calendário 18 Set → 30 Jun**: presets Compacto (1×, auto-escala para 2× em ligas ≤ 10 equipas) e Completo (2×); motor determinístico compacto para as 26 divisões de fundo; promoção automática de saves `v2 → v3` no fim da época via `upgradeLegacySaveToWorld` (`verify-stage2-schedule.js`: 34 checks).
- **Stage 2.3 — Playoffs, Taça Piramidal & Supertaça**: Playoffs de Campeão (Top 8, Play-In, Bo3/Bo5) e de Promoção com políticas reais por país; subidas/descidas físicas preservando os 426 lugares; Taça Nacional Piramidal de 6 rondas e Supertaça de pré-época; conservação de 10 épocas (`verify-stage2-playoffs.js`: 20 checks).
- **Stage 2.4 — Taças Europeias & Ciclo FIBA**: 102 clubes disjuntos na EuroLeague (18), EuroCup (20, com o campeão promovido à EuroLeague), BCL (32) e FIBA Europe Cup (32); 24 seleções, Janelas FIBA e ciclo de 4 anos (EuroBasket → Folga → Mundial FIBA → Jogos Olímpicos), com ~18% de sobreposição EuroLeague/Janelas e cláusula `fibaReleaseClause` (`verify-stage2-europe.js`: 17 checks).
- **Quick-Sim, Prémios & Mercado**: simulação rápida anti-exploit (`⏩ SIMULAR` e `⏭️ ATÉ JOGO CHAVE`, XP `0.60×`, nota conservadora 5.5–7.2, políticas configuráveis em Opções), escalamento orgânico de XP (`0.52×` Compacto / `0.34×` Completo), prémios de época e mercado europeu (`transfer-abroad`, `transfer-euroleague`); orçamentos de save `< 250 KB` e avanço de 27 divisões + 4 taças `< 35 ms`.
- **Stage 2.6 — Harness Mestre**: `tools/simulate-world.js --strict` valida o mundo europeu multi-época e o Quick-Sim anti-exploit com 21 checks; ferramentas Node-only excluídas de `index.html` e `sw.js`.

---

## Próximos Marcos Sugeridos (Stage 3+)

### Stage 3 — Profundidade de Carreira & Qualidade de Vida
- **Sistema de Lesões & Departamento Médico**: entorses e sobrecargas musculares ao jogar com energia crítica, diagnóstico, tratamento médico pago ou recuperação no banco, com impacto no calendário europeu.
- **Conquistas & Medalhas de Carreira**: *Triplo-Duplo*, *50 Pontos num Jogo*, *Campeão Invicto*, *Milionário do Casino*, medalhas FIBA/Olímpicas e troféus europeus no perfil do jogador.
- **Múltiplos Slots de Save**: várias carreiras em paralelo no menu de Opções, tirando partido do Export/Import JSON já existente.
- **Afinamento Tátil Mobile**: suporte opcional a modo *Swipe direto* além de *Slingshot* nas opções.

### Stage 3.x — Casino, Competição & Expansão
- **Corrida de Cavalos / Apostas na Liga & Desafio de Patrocinador**: corridas animadas e apostas nos resultados das outras partidas da jornada dentro do Casino; minijogo relâmpago de 3 triplos/alvos para desbloquear bónus extra de contrato.
- **All-Star Game & Concurso de Triplos**: evento de meio de época com jogo das estrelas e concurso de triplos.
- **Expansão para a América / NBA ou Draft**: novo continente com liga/franquias, draft de entrada e regras salariais próprias (fase exploratória).
