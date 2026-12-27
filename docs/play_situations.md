# Catálogo de Situações de Jogo & Diretor Dinâmico (`PlayDirector`)

Guia técnico e de *game design* para **criar, catalogar, balancear e afinar** todas as situações jogáveis do **New Star Basket**.

> **Laboratório de Testes Rápidos:** Abre [sandbox.html](../sandbox.html) diretamente no browser para testar isoladamente qualquer situação do catálogo, ajustar *skills* / OVR rival / energia / *Clutch* e validar em modo desktop ou telemóvel sem precisar de jogar uma partida completa.

---

## 1. Arquitetura do Sistema de Situações

O sistema separa **dados declarativos** (*o quê*), **alocação contextual** (*quando*) e **execução física 2.5D** (*como*):

```text
matchEngine.js (decide que ocorre uma Jogada Chave nesta posse)
       │
       ▼
playDirector.js (calcula distribuição de Dificuldade 1–4 + seleciona 1 entrada do catálogo)
       │
       ▼
playCatalog.js (fornece baseType, difficulty, rewardMult, missPenaltyMult, params físicos)
       │
       ▼
keyMomentAdapter.js (monta HUD, badge de dificuldade, botões táticos e injeta env.situationParams)
       │
       ▼
modes/*.js (executa física 2.5D usando env.situationParams e devolve kmResult)
       │
       ▼
matchEngine.js (aplica rewardMult / missPenaltyMult / momentumMult na nota, +/- e buffs)
```

---

## 2. Os 4 Escalões de Dificuldade (`PLAY_DIFFICULTY_META`)

Definidos em [src/match/playCatalog.js](../src/match/playCatalog.js). O sistema usa risco-recompensa assimétrico: converter jogadas difíceis vale muito mais nota e *momentum*, enquanto falhar um lançamento contestado penaliza menos do que desperdiçar uma bandeja livre.

| Tier | Estrelas | Etiqueta | Cor HUD | `rewardMult` (acerto) | `missPenaltyMult` (erro) | `momentumMult` (buffs equipa) | Quando deve aparecer |
|---:|---|---|---|---:|---:|---:|---|
| **1** | `★☆☆☆` | **VANTAGEM** | `#22C55E` | `0.88x` | `1.20x` | `0.85x` | Química alta, transição 1v0, *Série Fria* (jogada de confiança), adversário fraco |
| **2** | `★★☆☆` | **MÉDIA** | `#38BDF8` | `1.00x` | `1.00x` | `1.00x` | Núcleo do jogo em meia-quadra (`~35–45%` das jogadas) |
| **3** | `★★★☆` | **PRESSÃO** | `#F59E0B` | `1.24x` | `0.82x` | `1.28x` | Defesa forte, Q4, jogos `4★–5★`, *Em Chamas 🔥*, postura *Protagonista* |
| **4** | `★★★★` | **ELITE** | `#EF4444` | `1.48x` | `0.65x` | `1.55x` | *Clutch Time*, descontos de tempo, duplas marcações a estrelas *Em Chamas* |

---

## 3. Referência Completa das 23 Situações Atuais

### Tier 1 — Vantagem (`★☆☆☆`)

| `id` | Nome | `baseType` | Categoria | Afinidade (`PG/SF/C`) | Mecânica & Objetivo |
|---|---|---|---|---|---|
| `backdoor_layup` | Corte nas Costas | `open_layup` | `scoring2` | `0.9 / 1.1 / 1.35` | Bandeja limpa sem defesa; toque de aro generoso. |
| `wide_open_corner_3` | Canto Livre 3PT | `open_3` | `scoring3` | `1.05 / 1.35 / 0.45` | Receção livre nos cantos (`spotFilter: 'corners'`), 0 defesas. |
| `fastbreak_1v0` | Contra-Ataque 1v0 | `fastbreak` | `transition` | `1.15 / 1.2 / 0.75` | Fuga limpa (também encadeada após roubo); perseguidor longe atrás (`~5,5m`). |
| `easy_outlet_pass` | Passe de Transição | `pass` | `playmaking` | `1.55 / 0.9 / 0.8` | 1 único defesa lento e maior raio de receção (`+5 px`). |
| `freethrow_routine` | Lances Livres | `freethrow` | `freethrow` | `1.0 / 1.0 / 1.0` | Linha de lance livre sem marcação, mira ligeiramente mais longa. |

### Tier 2 — Média (`★★☆☆`)

| `id` | Nome | `baseType` | Categoria | Afinidade (`PG/SF/C`) | Mecânica & Objetivo |
|---|---|---|---|---|---|
| `midrange_pullup` | Meia-Distância | `shoot2` | `scoring2` | `0.95 / 1.15 / 1.35` | Lançamento 2PT clássico nos cotovelos/alas contra 1 defesa. |
| `catch_shoot_wing_3` | Triplo na Ala | `shoot3` | `scoring3` | `1.1 / 1.35 / 0.4` | Triplo nas alas (`spotFilter: 'wings'`) contra 1 defesa a fechar. |
| `pnr_classic` | Pick & Roll Clássico | `pick_and_roll` | `playmaking` | `1.75 / 0.95 / 0.65` | Bloqueio direto: poste corta (`★`), extremo no canto (`3PT`), opção de atacar o bloqueio. |
| `read_react_offense` | Leitura de Ataque | `read_react` | `playmaking` | `1.35 / 1.15 / 0.95` | 1 defesa + ajuda: lançar se recuar ou assistir o corte. |
| `fastbreak_2v1` | Contra-Ataque 2v1 | `fastbreak` | `transition` | `1.5 / 1.15 / 0.7` | **1 único defesa à frente** (sem perseguidor): lê se fecha em ti (passa `★`) ou no colega (ataca cesto). |
| `iso_wing_drive` | Penetração 1v1 | `drive` | `slashing` | `1.1 / 1.15 / 1.05` | Isolamento 1v1 reativo por gestos: *Crossovers* (`⬅/➡`) com *Ankle Breaker* em contra-finta, arranque (`⬆`) e finalização 2.5D ou *Pull-Up* (`↓`). |
| `perimeter_contain` | Defesa 1v1 | `defense` | `defense` | `1.05 / 1.1 / 0.95` | Duelo 1v1 *Read & React* só por gestos (arrastar + tap): velocidade limitada por `speed`, *Pump Fakes* com risco de falta/And-One e roubos arriscados. |
| `passing_lane_steal` | Linha de Passe | `defense` | `defense` | `1.45 / 1.25 / 0.7` | Base rival faz olhar falso antes do passe real: arrasta para fechar e toca para intercetar (→ 1v0) ou abafar no *closeout*. |

### Tier 3 — Pressão (`★★★☆`)

| `id` | Nome | `baseType` | Categoria | Afinidade (`PG/SF/C`) | Mecânica & Objetivo |
|---|---|---|---|---|---|
| `pnr_blitz_trap` | Blitz ao Pick & Roll | `pick_and_roll` | `playmaking` | `1.8 / 0.9 / 0.55` | Defesa colada (`guardGap: 28`) e rápida — obriga a Passe Picado/Lob rápido ou ataque imediato. |
| `triple_threat_tight` | Ameaça Tripla Apertada | `triple_threat` | `slashing` | `1.2 / 1.3 / 0.85` | Marcação cerrada (`guardGap: 26`) + ajuda rápida no garrafão (*Drive & Kick*). |
| `post_fadeaway` | Fadeaway Contestado | `shoot2` | `scoring2` | `0.8 / 1.15 / 1.55` | Poste baixo/linha final (`spotFilter: 'post'`) com defesa colado — favorece arco alto/tabela. |
| `pass_needle` | Passe pela Agulha | `pass` | `playmaking` | `1.7 / 0.85 / 0.7` | 2 defesas velozes (`defSpeedMult: 1.22`) — exige `⬇ PICADO` ou `★ LOB`. |
| `contested_iso_drive` | Isolamento contra Pressão | `drive` | `slashing` | `1.15 / 1.25 / 0.95` | Defesa reativo veloz (`1.22x`) com menor atraso de reação — contra-fintas limpas ou *Bump & Step-Back*. |
| `iso_drive_help_read` | 1v1 · Ajuda no Garrafão | `drive` | `slashing` | `1.35 / 1.30 / 0.85` | Isolamento 1v1 com defesa de ajuda (`AJD`) e colega no canto (`3PT`): lê se a ajuda fecha (*Charge* → abre para `3PT`), fica no canto (ataca/afunda) ou finta (*stunt*) e recua! |
| `fastbreak_1v1_euro` | 1v1 · Euro-Step | `fastbreak` | `transition` | `1.2 / 1.35 / 0.85` | 1 defesa recua neutro e fixa um lado **tarde** (escalado pelo OVR): *Swipe* (`⬅/➡`) no timing certo bate o defesa; cedo → defesa recupera; tarde/lado errado → **Falta Atacante**; `↓` → *Pull-Up* antes! |
| `lockdown_star_iso` | Travar a Estrela Rival | `defense` | `defense` | `1.05 / 1.15 / 0.95` | Duelo 1v1 contra atacante mais rápido (`1.16x`) e janela de roubo mais curta (`0.88x`). |
| `help_rim_protect` | Ajuda & Proteção de Aro | `defense` | `defense` | `0.75 / 1.2 / 1.7` | Colega batido: sincroniza a ajuda no garrafão (Abafão) sem dar triplo livre no *Drive & Kick*. |

### Tier 4 — Elite (`★★★★`)

| `id` | Nome | `baseType` | Categoria | Afinidade (`PG/SF/C`) | Mecânica & Objetivo |
|---|---|---|---|---|---|
| `deep_logo_3_double` | Triplo sob Dupla Marcação | `shoot3` | `scoring3` | `1.15 / 1.45 / 0.35` | 2 defesas em zona longa (`spotFilter: 'deep'`), linha de mira mais curta (`0.86x`). |
| `clutch_hero_iso` | Isolamento Decisivo | `triple_threat` | `slashing` | `1.35 / 1.35 / 0.95` | Marcação sufocante (`guardGap: 24`, `defSpeedMult: 1.26`) — herói ou passe na ajuda. |
| `clutch_freethrows` | Lances Livres sob Pressão | `freethrow` | `freethrow` | `1.0 / 1.0 / 1.0` | Falta tática nos últimos segundos; mira reduzida (`0.84x`), impacto máximo no marcador. |

---

## 4. Dicionário de `params` por Modo 2.5D

Todos os parâmetros são opcionais (cada modo tem valores *default* seguros):

### `shootingMode.js` (`shoot2`, `shoot3`, `open_layup`, `open_3`, `freethrow`)
| Parâmetro | Tipo / Default | Efeito na Física |
|---|---|---|
| `defendersCount` | `0 \| 1 \| 2` | Número exato de defesas a contestar o lançamento. |
| `spotFilter` | `'corners' \| 'wings' \| 'deep' \| 'post'` | Restringe a lista de zonas do campo onde o jogador nasce. |
| `defSpeedMult` | `number` (`1.0`) | Multiplicador de velocidade lateral dos defesas. |
| `guardGapScale` | `number` (`1.0`) | `< 1.0` aproxima o defesa do lançador (maior risco de abafão). |
| `openTouchBonus` | `number` | Margem extra (em px) adicionada ao cilindro de *swish* / aro. |
| `aimHintMult` | `number` (`1.0`) | Comprimento da linha pontilhada de pré-visualização da trajetória. |

### `mixedAttackMode.js` (`read_react`, `triple_threat`, `pick_and_roll`)
| Parâmetro | Tipo / Default | Efeito na Física |
|---|---|---|
| `guardGap` | `number` (`30`–`54` px) | Distância inicial do defesa direto (ex.: `24` = colado, `46` = recuado). |
| `defSpeedMult` | `number` (`1.0`) | Velocidade lateral do defesa direto. |
| `helpSpeedMult` | `number` (`1.0`) | Velocidade do defesa de ajuda no garrafão. |

### `passingMode.js` (`pass`)
| Parâmetro | Tipo / Default | Efeito na Física |
|---|---|---|
| `passDefsCount` | `1 \| 2` (`2`) | Número de defesas na linha de passe. |
| `defSpeedMult` | `number` (`1.0`) | Velocidade de oscilação dos defesas. |
| `catchRadiusBonus` | `number` (`0`) | Ajuste em px ao raio de receção dos colegas (positivo = mais fácil). |

### `drivingMode.js` (`drive`)
| Parâmetro | Tipo / Default | Efeito na Física |
|---|---|---|
| `defSpeedMult` | `number` (`1.0`) | Velocidade, aceleração, atraso de reação e regeneração de equilíbrio do defesa no perímetro. |
| `chaseMult` | `number` (`1.0`) | Velocidade de perseguição/recuperação do defesa durante a penetração (contraposta pela `Velocidade` do jogador). |
| `hasHelpRead` | `boolean` (`false`) | Ativa defesa de ajuda (`AJD`) no garrafão (fecha para *Charge*, fica no canto ou finta *stunt*) + colega no canto (`3PT`) para *Drive & Kick*. |

### Afundanço a 1 Toque & Poster Dunk Elite (`dunkHelper.js` — Transversal)
- **Escalão 1 — Afundanço Sozinho (`🔥 TOCA: AFUNDAR!`):** desbloqueia com `Velocidade ≥ 80` **e** (`Drible ≥ 75` **ou** `2PT ≥ 75`). Ativa quando estás perto do cesto (`≤ 68 px`) e **sozinho** (ou com defesa nas tuas costas a `≥ 14–16 px`).
- **Escalão 2 — Poster Dunk em Contacto (`💥 TOCA: POSTERIZAR!!` — Elite):** desbloqueia com `Velocidade ≥ 88` **e** `Drible ≥ 85` **e** `2PT ≥ 85`. Permite tentar afundar **por cima de um defesa ou ajuda junto ao aro (`≤ 74 px`)** com hipótese de **Poster + AND-ONE `+3 PTS`**. Contra **Protetores de Aro de alto nível (`OVR ≥ 76`)** que saltam para abafar, abre-se um *micro-slowmo* no ar onde um **Swipe Lateral (`⬅`/`➡` ou `A`/`D`)** executa um **✨ Double-Clutch** acrobático por baixo dos braços do defesa!
- **Modos suportados:** `fastbreak` (`1v0`, `2v1`, `1v1_euro`), `drive` (incl. `iso_drive_help_read`), `triple_threat` / `pick_and_roll` (após penetração) e `open_layup` (sozinho).

### `fastbreakMode.js` (`fastbreak`)
| Parâmetro | Tipo / Default | Efeito na Física |
|---|---|---|
| `fbVariant` | `'1v0' \| '2v1' \| '1v1_euro'` | Seleciona a variante tática (e o botão `⚡ EURO-STEP` ou barra de passe no adapter). |
| `hasTrailer` | `boolean` | Ativa o colega `★` no flanco oposto (`2v1`). |
| `chaserSpeedMult` | `number` (`1.0`) | Velocidade do defesa frontal (`2v1`/`1v1_euro`) ou perseguidor (`1v0`). |

### `defenseMode.js` (`defense`)
| Parâmetro | Tipo / Default | Efeito na Física |
|---|---|---|
| `defVariant` | `'1v1_duel' \| 'passing_lane' \| 'help_rim'` | Seleciona qual dos 3 sub-modos defensivos é instanciado. |
| `attackerSpeedMult` | `number` (`1.0`) | Velocidade de drible/cortes do ataque rival. |
| `exposeMult` | `number` (`1.0`) | Multiplicador da duração da janela de roubo (`1v1_duel`). |

---

## 5. Como Funciona o `PlayDirector` (Alocação Dinâmica)

Definido em [src/match/playDirector.js](../src/match/playDirector.js), opera em **2 passos**:

1. **Distribuição dos Escalões (`computeDifficultyDistribution`):**
   - Base inicial: **`T1: 24` · `T2: 48` · `T3: 23` · `T4: 5`**.
   - **Defesa rival vs. OVR do jogador:** `oppRating - playerOvr >= 10` desloca peso de T1/T2 para T3/T4; `<= -8` abre mais T1/T2.
   - **Química & Postura:** Química alta (`≥ 68`) ou postura `collective` aumenta T1/T2; postura `star` (*Protagonista*) desloca para T3/T4.
   - **Importância (`1★–5★`), Quarto & Fadiga:** Jogos `4★–5★`, Q4 e energia `< 32%` comprimem T1 e aumentam T3/T4.
   - **Ajuste Tático Imediato (Prioridade Alta):**
     - **`Clutch Time`:** força `T1: 4 · T2: 24 · T3: 44 · T4: 28`.
     - **`Em Chamas 🔥` (`session.onFire === true`):** defesa rival ajusta com *traps* e duplas marcações (`T3 +18, T4 +15, T1 -10`).
     - **`Série Fria ❄️` (`coldStreak >= 2 || rating <= 5.0`):** treinador desenha jogada de confiança (`T1 +24, T2 +16, T3 -14, T4 = 0`).

2. **Seleção da Situação dentro do Escalão (`selectSituation`):**
   - Pondera cada situação do tier escolhido por:
     - `posAffinity[playerPosition]` (ex.: Bases recebem muito mais *Pick & Roll*, *Passe* e *2v1*; Postes recebem mais *Post Fadeaway* e *Ajuda no Aro*);
     - Média das `skillKeys` treinadas pelo jogador (`0.55 + (skAvg / 99) * 1.15`);
     - Modificadores de postura (`collective` / `star`) e tática de intervalo (`defense` / `pace` / `teamplay`);
     - **Memória anti-repetição (`recentSituations`):** `0.06x` se saiu na jogada anterior, `0.22x` se saiu nas últimas 3, `0.52x` se for a mesma categoria da última jogada.

---

## 6. Guia Passo-a-Passo: Criar uma Nova Situação

Para adicionar uma nova jogada ao jogo sem partir nada:

1. **Adicionar a entrada em [src/match/playCatalog.js](../src/match/playCatalog.js)** usando o template abaixo:
   ```js
   {
     id: 'stepback_midrange_iso',
     label: 'STEPBACK MEIA-DISTÂNCIA',
     shortDesc: 'Cria espaço contra defesa colado para lançar em equilíbrio!',
     baseType: 'shoot2', // shooting | mixedAttack | passing | driving | fastbreak | defense
     difficulty: 3,      // 1..4
     category: 'scoring2', // scoring2 | scoring3 | playmaking | slashing | transition | defense | freethrow
     posAffinity: { PG: 1.2, SF: 1.3, C: 0.7 },
     skillKeys: ['shooting2', 'dribbling'],
     params: { defendersCount: 1, defSpeedMult: 1.15, guardGapScale: 0.85, aimHintMult: 0.92 }
   }
   ```
2. **Se precisares de um novo comportamento físico** (além dos `params` já suportados na Secção 4):
   - Lê `env.situationParams.<novoParam>` dentro do modo respetivo em `src/match/modes/`.
   - Só precisas de editar [src/match/keyMomentAdapter.js](../src/match/keyMomentAdapter.js) se a situação precisar de um **novo botão na barra inferior** (como o `⚡ EURO-STEP` ou os 2 botões da Defesa).
3. **Se quiseres guia específico no Sandbox:** adiciona o `if` correspondente em `getGuideHtml(sit)` em [sandbox.html](../sandbox.html) (a entrada em si já aparece automaticamente na lista!).
4. **Checklist de Testes antes de fechar:**
   - Abrir [sandbox.html](../sandbox.html) e testar a nova situação em **Rookie (30)**, **Titular (62)** e **Estrela (88)**;
   - Ativar **📱 Ver Modo Telemóvel** para confirmar que o *thumb-pad* e os botões não sobrepõem o campo;
   - Verificar que falhar/acertar devolve os campos certos em `kmResult` (`points`, `assist`, `steal`, `block`, `rebound`, `committedFoul`, `ratingDelta`).

---

## 7. Guia Rápido de Afinação (*Tuning Knobs*)

| Sintoma sentido ao jogar | Onde mexer | Ajuste recomendado |
|---|---|---|
| Lançamentos fáceis/difíceis demais num escalão | `shootingMode.js` → `diffTighten`, `swishR`, `friendlyRollProb` | Ajustar `diffTighten` em incrementos de `±0.35 px` ou `friendlyRollProb` em `±0.05`. |
| Defesa 1v1 rápida demais / *Pump Fake* confuso | `defenseMode.js` → `atkSpdX`, `shootWindup` (`0.54s`), `phaseTimer` do `pump_fake` (`0.54s`) | Aumentar `shootWindup` para `0.60–0.65s` torna a contestação mais acessível; diminuir `atkSpdX` facilita cortar o ângulo. |
| Passes na *Linha de Passe* demasiado rápidos | `defenseMode.js` → `createPassingLaneDefense` → `spd` (`205`) e `telegraph` (`0.62s`) | Baixar `spd` para `180` ou subir `telegraph` para `0.72s` dá mais tempo de leitura. |
| *Ajuda no Aro* faz *Drive & Kick* demais/de menos | `defenseMode.js` → `createHelpRimDefense` → `0.62` (probabilidade de kickout) | Ajustar entre `0.45` e `0.70` para equilibrar abafões no aro vs. *closeouts* no canto. |
| Contra-Ataque `2v1` fecha demasiado cedo/tarde | `fastbreakMode.js` → `runner.y < 214` (ponto de decisão do defesa) | Subir para `226` dá leitura mais cedo; baixar para `198` exige reação mais rápida. |
| Uma situação aparece demasiado ou raramente | `playCatalog.js` → `posAffinity` · `playDirector.js` → `computeDifficultyDistribution` | Ajustar `posAffinity` (`0.4` a `1.8`) ou pesos base `w1..w4`. |
| Escala de metros no campo | `courtRenderer.js` → `PX_PER_METER` (`21.0`) | Mantém coerência com o arco de 3PT FIBA (`143 px = 6,75 m`). |
