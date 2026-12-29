# Sistemas de Jogo & Balanceamento — New Star Basket

Referência completa das mecânicas clássicas estilo **New Star Soccer** implementadas na carreira de basquetebol.

---

## 1. Posições & Atributos

Cada jogador possui 6 atributos (`1` a `99`) com bónus aditivos de equipamento:

| Posição | Foco Inicial | Jogadas Chave Mais Frequentes |
|---|---|---|
| **Base (`PG`)** | Passe (34), Velocidade (32), Drible (30) | Passe (30%), Triplos (22%), Penetração (20%) |
| **Extremo (`SF`)** | Triplos (31), Lançamento 2PT (30), Velocidade (27) | Triplos (32%), 2PT (24%), Penetração (18%) |
| **Poste (`C`)** | 2PT (35), Defesa (35), Velocidade (19) | 2PT (36%), Penetração (22%), Defesa (20%) |

- **Classificação em Estrelas (`0.5★` – `5.0★`)**: calculada a partir da média dos 6 atributos efetivos (base + equipamento).
- **Estilo Dinâmico & Frequência de Jogadas (`NSB.core.getDynamicProfile`)**: os teus atributos treinados moldam em 70% (vs 30% da posição inicial) o tipo de oportunidades que recebes em campo e atualizam o teu arquétipo (`🔥 Sniper 3PT`, `🎯 Scorer Clássico`, `🤝 Maestro`, `⚡ Slasher 1v1`, `🛡️ Muralha Defensiva`, `💨 Relâmpago` ou `⭐ Estrela Polivalente`). A química com a **Equipa** aumenta diretamente a frequência de jogadas fáceis (`open_layup`, `open_3` e `fastbreak`).
- **Pontuação Realista FIBA (Stage 1 — Motor Partilhado)**: os jogos jogados e os simulados pela IA usam o mesmo motor posse-a-posse (`NSB.match.model`), com **74 posses/equipa** em 40 minutos, ~`77–82` pontos por equipa conforme a divisão, `6–10` Jogadas Chave por partida e estatísticas individuais derivadas dos eventos reais da posse (ver [Motor de Partida Stage 1](#motor-de-partida-stage-1-nsbmatchmodel--matchenginejs)).
- **Energia, Calendário & Recuperação (`calendarSystem.js`)**:
  - Os jogos consomem energia de forma realista consoante os minutos em campo, intensidade (`POUPAR` `1.35/min`, `NORMAL` `1.95/min`, `DAR TUDO` `2.50/min`), Velocidade, **Carga Física (`fatigueLoad`)**, `Load Management` e estado `🧊 Fresco`. A recuperação no banco (`0.30/min`) e no intervalo (`+3%`) nunca ultrapassa a energia inicial do jogo.
  - **Calendário & Dias de Descanso**: cada época gera datas reais (`Out`→`Abr`) com intervalos variáveis (incluindo semanas apertadas de `1–2` dias de descanso nas rondas de Taça e Seleção, e semanas longas de `4–5` dias). A recuperação natural entre jogos é transparente e exibida no pós-jogo (`0d = 0%`, `1d = +7%`, `2d = +14%`, `3d = +22%`, `4d = +29%`, `5d = +36%`).
  - **Consumíveis**: NRG Retro (`€12` → `+35%`), Massagem Desportiva (`€16` → `+25%` + `-35` Carga), Batido Proteico (`€22` → `+60%` + `-20` Carga) e Fisioterapia (`€38` → `100%` + `-45` Carga + `🧊 Fresco -40%` desgaste).
  - **Descanso Total (`Vida → Relações`)**: `+32%` Energia e `-28` Carga (+ bónus de Lifestyle e Preparador Físico) — limitado a **1x por intervalo** para evitar energia infinita. Restantes atividades sociais e românticas são **ilimitadas** enquanto houver energia/saldo.

### Motor de Partida Stage 1 (`NSB.match.model` + `matchengine.js`)

O motor de jogo da carreira foi unificado numa única simulação posse-a-posse, partilhada entre as partidas ao vivo (Jogadas Chave 2.5D) e os resultados rápidos simulados pela IA.

- **Modelo Partilhado (`src/match/matchmodel.js`)**: tanto os jogos jogados pelo utilizador como os jogos simulados pela IA da liga e da Taça Nacional usam a mesma simulação posse-a-posse (`NSB.match.model.simulatePossession` / `simulateGame`). As constantes de calibração vivem em `CONFIG` e a atribuição individual em `attributePossession`.
- **Ritmo & Posse de Bola**: ritmo fixo de **74 posses/equipa em 40 minutos** (`18.5` por quarto e `9.25` por prolongamento), com fila ordenada de posses e seta alternada — independente dos minutos em campo ou do número de Jogadas Chave (`6–10` em partidas com minutos relevantes). O intervalo `Q2→Q3` mantém a pausa de resumo da 1.ª parte e a recuperação de energia (sem táticas de intervalo).
- **Pontuação & Escalão**: média calibrada por rating — ~`77–78` pts/equipa na Div. 3, ~`80` na Div. 2 e ~`81–82` na Div. 1 — com banda normal de `66–94` pts por equipa, ~`1.07` pontos por posse (PPP), vantagem da casa ~`56%` e prolongamento (OT) em ~`3%` dos jogos.
- **Faltas FIBA, Bónus & Lances Livres**: 4 faltas de equipa por quarto; a **5.ª falta defensiva sem lançamento** e seguintes concedem **2 lances livres de bónus**. As faltas de equipa reiniciam em `Q1→Q2`, `Q2→Q3` e `Q3→Q4`, mas **transitam do 4.º quarto para o Prolongamento (regra FIBA)**. Inclui faltas de lançamento (2/3 LL), *and-ones* (cesto + 1 LL), faltas atacantes e exclusão à 5.ª falta pessoal.
- **Estatísticas Individuais Guiadas por Eventos (`attributePossession`)**: pontos, FG/3P/FT, assistências, ressaltos, roubos, abafões e turnovers do jogador vêm dos eventos reais da posse (sem duplicação de pontos nem estatísticas gratuitas fora da posse), escalando por posição, papel/uso (`usageRate`), postura e desempenho nas Jogadas Chave.
- **Harness Headless de Validação**: ferramenta Node-only (`tools/simulate-match.js`, excluída do `sw.js` e do browser):
  - `node tools/simulate-match.js` — relatório completo (unit, full, AI e resumo de alvos);
  - `node tools/simulate-match.js --strict` — falha com exit 1 se algum dos **13 guardrails** congelados não passar;
  - `node tools/simulate-match.js matrix` — matriz de sensibilidade (divisões, papéis, controlos ao vivo, economia da carreira e invariantes) com **49/49 checks** (pode ser limitada com `--matrix-matches=200`).

### Stage 3 — Jogabilidade em Campo, Drible Unificado & 37 Situações 2.5D

- **Corte Portrait Otimizado para Mobile (`340 × 436`)**: mantém as coordenadas exatas FIBA da meia-quadra (`BASELINE_Y = 44..HALFCOURT_Y = 304`) enquanto revela o círculo central completo e a pista de transição, ocupando ~`78%` da altura móvel com *thumb pad* compacto.
- **Temas de Pavilhão, Trilhos, Micro-Shake & Áudio**: tintagem de garrafão/círculo central por clube ou competição (EuroLeague, EuroCup, FIBA BCL, Seleções FIBA), trilho de bola + chamas em **🔥 Em Chamas** (`+0.8px` de margem de swish), micro-shake em afundanços/abafões/buzzers e novos sons (`buzzer`, `dunkSlam`, `squeak`, `clockTick`).
- **Drible Unificado (`drivingmode.js`)**: remove o antigo botão automático de drible em `mixedAttack`, unificando Pick & Roll (bloqueio físico `SCR` → roll `★` com cobertura `drop`/`hedge`), Poste Baixo (`low_post`) e Isolamento 5v5 nos mesmos gestos (`⬅➡`, `⬆`, `↓`, `tap`).
- **37 Situações Multi-Jogador (`1v0` a `5v5`) & Bola Solta (`looseballhelper.js`)**: variedade de atacantes/defesas consoante a dificuldade (incl. Pick & Roll Drop/Hedge, Poste Baixo 3v3, 5-Out 5v5, Dupla Marcação 5v5, Contra-Ataque 3v2 / Perseguição, Entrada Hi-Lo, Passe Cruzado vs Zona 4v4, Closeout 3v3, Defesa PnR 3v3 e Buzzer-Beater 5v5), com disputa dinâmica de ressaltos e bolas soltas após falhanços, abafões ou desvios.
- **Relógio de Posse & Buzzer-Beater (Regra FIBA)**: contagem decrescente situacional em finais de período e jogadas de pressão; lançamentos soltos antes de `0.0` mantêm-se válidos no ar com bónus `🚨 BUZZER BEATER!!`.

---

## 2. Competições — Ecossistema Europeu Stage 2

> Saves `v2` legados (Portugal, 3 divisões de 8 clubes) continuam compatíveis e são promovidos automaticamente para `v3` no fim da época via `upgradeLegacySaveToWorld`.

### 9 Países Jogáveis & 27 Divisões (426 clubes domésticos + 12 convidados Rest-of-Europe = 438 clubes)
- **Países e códigos**: Espanha (`esp`), Turquia (`tur`), Grécia (`gre`), Itália (`ita`), França (`fra`), Alemanha (`ger`), Liga Adriática (`adr`), Lituânia (`ltu`) e Portugal (`prt`).
- Cada país tem **3 escalões** (Div. 1, Div. 2, Div. 3) com o número autêntico de clubes, totalizando **426 clubes domésticos**; juntam-se **12 clubes convidados Rest-of-Europe** (`GUEST_CLUBS`) para um catálogo europeu de **438 clubes**.

### Pacotes de Nomes Duplos (`safe-default` / `real-names` / `custom`)
- A carreira arranca com nomes seguros (`safe-default`), com troca instantânea de **1 clique** em **Opções** ou na **Criação de Carreira** para o pacote de nomes reais (`real-names`).
- O pacote `custom` permite **importação/exportação `.json`** de nomes personalizados.

### Calendário Baseado em Datas (18 Set → 30 Jun) & Presets de Ritmo
- **Compacto Autêntico (Padrão)**: 1 volta (`1×`) em ligas com >10 equipas (com auto-escala para `2×` / 18 jornadas em ligas `≤ 10` equipas, como a Lituânia Div. 1), mantendo cadência realista de **4–7 dias** entre jogos de liga (**1–3 dias** em semanas de Taça/Europa).
- **Completo Autêntico (`2×`)**: época regular a duas voltas, selecionável na criação de carreira.
- A época decorre entre **18 de Setembro e 30 de Junho** (`currentDay` 1–286).

### Playoffs Autênticos & Políticas Reais de Subida/Descida
- **Playoffs de Campeão**: Top 8, com **Play-In** onde aplicável e séries **Bo3/Bo5**.
- **Playoffs de Promoção** consoante cada país:
  - `direct_plus_playoff`: Espanha, Turquia, Itália, França, Grécia, Adriática-3 e Lituânia-3.
  - `playoff_finalists`: Alemanha ProA/ProB e Portugal Proliga/CN1.
  - `playoff_champion`: ABA 2 e Lituânia NKL.
- **Subidas e descidas reais**: movimentam fisicamente os clubes entre divisões de época para época, conservando sempre os **426 lugares** domésticos.

### Taça Nacional Piramidal (6 Rondas) & Supertaça de Pré-Época
- **Taça Nacional Piramidal**: permite a clubes da Div. 3 e Div. 2 entrar mais cedo — **Ronda 0 Prelim** (Div. 3) → **Ronda 1 Qualif** (Div. 2 + 3) → **Ronda 2 Oitavos** (os 8 qualificados recebem o Top 8 da Div. 1) → **Final 8** (Quartos → Meias → Final).
- **Supertaça**: em Setembro (**Final** ou **Final 4**) entre os campeões/finalistas da época anterior.

### Competições Europeias (102 Clubes Disjuntos)
- **EuroLeague (18 clubes)**: licenças permanentes + campeão da EuroCup + melhores classificados; fase regular + Play-In + Playoffs Bo5 + Final Four.
- **EuroCup (20 clubes)**: 2 grupos de 10 + Playoffs; o campeão sobe automaticamente à EuroLeague na época seguinte.
- **FIBA Basketball Champions League (32 clubes)**: grupos de 4 + Play-In / Oitavos / Quartos / Final Four.
- **FIBA Europe Cup (32 clubes)**: grupos de 4 + Play-In / Oitavos / Quartos / Final Four.
- Total de **102 clubes disjuntos** (18 EL + 20 EC + 32 BCL + 32 FEC), garantindo que nenhum clube participa em duas taças continentais na mesma época.

### Ciclo Internacional FIBA (4 Anos) & Cláusula de Seleção
- **24 Seleções Nacionais**; convocatórias guiadas por `player.nationality` nas **Janelas FIBA** (Nov/Fev) e nos grandes torneios de Verão.
- Ciclo real de 4 anos: **Época 1: EuroBasket** → **Época 2: Folga** → **Época 3: Mundial FIBA** → **Época 4: Jogos Olímpicos**, com medalhas **Ouro/Prata/Bronze**.
- **Sobreposição realista** EuroLeague vs. Janelas FIBA (~**18%** de conflito), respeitando a cláusula negociável `🌍 Cláusula Seleção (FIBA)` (`'free'` vs `'club_priority'`) nos contratos de clubes de EuroLeague.

### Prémios de Época & Mercado Europeu de Transferências
- **Prémios individuais** no fim da época (`MVP da Liga`, `Melhor Marcador`, `MVP das Finais`, etc.) exibidos no modal de fim de época.
- **Mercado livre completo** no fim de cada época, com ofertas locais, mudança de país (`transfer-abroad`) e propostas de gigantes da EuroLeague (`transfer-euroleague`).

---

## 3. Relações, Papel na Equipa & Cara-Metade

| Barra | Impacto Direto |
|---|---|
| **Treinador** | Define o papel: `≥72` Estrela Titular (+2 jogadas), `48–71` Titular (+1), `25–47` 6.º Homem (0), `<25` Banco (-1). |
| **Equipa** | Química no balneário, influenciada por assistências, vitórias, jantares e dilemas. |
| **Adeptos** | Desbloqueia patrocinadores superiores na Loja. Sobe com boas notas, MVPs e estilo de vida. |
| **Vida Pessoal / Cara-Metade** | Cai naturalmente `-2%` (ou `-3%` se estiveres a namorar) após cada jogo. Ao realizar *Jantar Romântico* com Vida Pessoal `≥68%`, podes iniciar namoro; se descer abaixo de `15%`, há separação! |

---

## 4. Treino, XP, Decaimento & Quick-Sim Anti-Exploit

- **Drills 2D ilimitados entre jogos** enquanto tiveres energia suficiente: custo base **`-40⚡`** (reduzido pelos Preparadores Físicos: Prof. Ricardo **`38⚡`**, Coach Helena **`35⚡`**, Mestre Kazuo **`33⚡`**). Composto por 3 tentativas em `<canvas>`:
  - `3/3★` (Perfeito): **105 XP** base + `+3%` Treinador
  - `2/3★` (Bom): **68 XP** base + `+1%` Treinador
  - `0–1/3★` (Concluído): **34 XP** base + `+1%` Treinador
- **XP necessário por nível**: `40 + floor(nível * 1.45)`.
- **Escalamento Orgânico de XP (Mundo `v3`)**: o XP é escalado pelo preset de calendário — **`0.52×` no Compacto** e **`0.34×` no Completo** — com um amortecimento adicional de **`0.80×` acima do nível 78**. Isto produz uma progressão orgânica de **~`+5–7 OVR` por época**, sem bloqueios artificiais nos treinos.
- **Decaimento (Clássico NSS)**: qualquer skill não usada ou treinada durante **7+ jogos no Compacto** ou **10+ jogos no Completo** (e com nível > 18) ganha o aviso `⚠️ Risco -1` e tem 22% de probabilidade por jogo de perder 1 ponto — salvo se tiveres um **Preparador Físico** contratado.

### Simulação Rápida Anti-Exploit (`quickSim.js`)

- **Botões no Hub**: `⏩ SIMULAR` (avança 1 jogo) e `⏭️ ATÉ JOGO CHAVE` (avança até ao próximo jogo relevante), ambos com **Resumo de Simulação** detalhado.
- **Motor e desempenho conservador**: usa o mesmo `NSB.match.model.simulateGame` das partidas ao vivo/IA, com nota média ~`5.5–7.2`, sem estatísticas inflacionadas, **multiplicador estrito de `0.60× XP`** e desgaste real de energia/carga.
- **Política configurável em Opções**:
  - `🔒 Playoffs/Finais Só Jogáveis` **(padrão)**;
  - `⏩ Permitir em Todos os Jogos` (com modal de confirmação em eliminatórias);
  - `⛔ Desativar Simulação`.
- **Critérios de paragem do `ATÉ JOGO CHAVE`**: pára automaticamente em jogos de **4★/5★**, eliminatórias/Taça/Europa/FIBA, **energia `< 35%`** ou **dilemas pendentes**.

---

## 5. Economia, Staff, Patrocínios & Contratos

### Staff (`Vida → Staff`)
- **Agentes (3 níveis)**: aumentam as ofertas salariais (`+12%`, `+24%`, `+40%`), dão paciência extra nas negociações (`+1` a `+3` barras) e reduzem requisitos de adeptos em patrocinadores (`-5%` / `-10%`), cobrando `5%–10%` de comissão por jogo.
- **Preparadores Físicos (3 níveis)**: multiplicam o XP de treino (`1.25x`, `1.5x`, `1.85x`), reduzem o custo de energia do treino (`40%` → `38%` / `35%` / `33%`), reduzem ou eliminam totalmente o decaimento de skills e dão recuperação passiva entre jogos (`+6%` a `+18%` Energia e `-5` a `-16` Carga), com taxa fixa por jogo (€8 / €18 / €35).

### Estilo de Vida & Liquidez
- Itens de Estilo de Vida dão boosts imediatos de relações e recuperação passiva por intervalo de descanso (`+6%` a `+20%` Energia e `-4` a `-18` Carga; Jato Privado protege em *back-to-backs*).
- Qualquer bem de Estilo de Vida pode ser **vendido a 60% do valor original** na Loja (`-3%` Adeptos), tal como no NSS clássico.

### Negociação de Contratos (`contractModal.js`)
- Disponível no **fim de cada época** ou a qualquer momento via **Pedido de Transferência** (`Vida → Clube`).
- Permite negociar **Salário/Jogo**, **Prémio de Vitória**, **Bónus por Ponto** e **Duração (1–3 épocas)**.
- Cada clube tem um teto escondido baseado na oferta inicial + tier do Agente. Pedidos excessivos consomem `1–2` barras de **Paciência do Presidente**; a 0 barras a proposta é retirada da mesa.
- **Cláusula de Seleção (FIBA)**: em contratos de clubes de EuroLeague, é negociável a cláusula `🌍 Cláusula Seleção (FIBA)` (`contract.fibaReleaseClause`): `'free'` liberta o jogador para as Janelas FIBA; `'club_priority'` dá prioridade ao clube em caso de sobreposição de calendário.

---

## 6. Casino Retro (`casinoModal.js`)

Acessível em `Hub → Casino` ou `Vida → Casino`:

- **🃏 Blackjack (21)**: banca pede até 17; vitória paga `2x`, Blackjack natural paga `2.5x`, opção de **Dobrar (2x)** nas duas primeiras cartas.
- **🎰 Slots Arcade 777**: 3 símbolos iguais pagam até `15x` (`7️⃣7️⃣7️⃣ = 15x`, `🏆 = 8x`, `⭐ = 5x`, restantes `4x`); 2 símbolos iguais devolvem `1.5x`.
- **🔺 Maior / Menor (Hi-Lo)**: cada acerto consecutivo multiplica o pote por `1.6x`, com opção de recolher (*Cash Out*) a qualquer momento.
