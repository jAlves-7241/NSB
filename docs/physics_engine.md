# Motor de Física 2.5D & Jogadas Chave (`physics-2d-v1`)

Este documento explica a geometria FIBA da quadra, a projeção 2.5D unificada (tabela + aro + bola), a física de ressalto e o contrato modular do motor em `<canvas>`.

---

## 1. Estrutura de Ficheiros (`src/match/`)

```text
src/match/
├── matchEngine.js          # Máquina de estados dos 4 quartos, intensidade ao vivo e ticker
├── matchRadar.js           # Radar 2D horizontal (336×180, proporção FIBA 28:15 real sem distorção)
├── courtRenderer.js        # Quadra FIBA (340×312), tabela de vidro 2.5D, aro/rede, sprites e Mini-Bola
├── passHelper.js           # Passes (Picado/Direto/Lob), setas de corte e animações de Alley-Oop/Assistência
├── keyMomentAdapter.js     # Orquestrador pluggable (monta overlay, despacha modo, devolve resultado)
├── trainingDrill.js        # Drill 2D interativo de 3 tentativas com física de tabela
└── modes/
    ├── shootingMode.js     # 2PT, 3PT, Lances Livres, Bandeja Livre e Triplo Livre
    ├── fastbreakMode.js    # Contra-Ataque em transição com perseguidor (Chasedown Block)
    ├── mixedAttackMode.js  # Ataque Misto: Lê o Ataque (Lança/Passa) e Ameaça Tripla (Drible/Passe/Lançamento)
    ├── passingMode.js      # Passes de várias origens com colegas em corte + Alley-Oop
    ├── drivingMode.js      # Penetração 1v1 (topo, ala esq., ala dir.), crossover e afundanço
    └── defenseMode.js      # Defesa 1v1 física com zona de marcação, pressão, roubo e abafão
```

---

## 2. Geometria FIBA & Projeção 2.5D Unificada

Para eliminar qualquer distorção visual e alinhar 100% a bola com a tabela e o cesto:

- **Dimensão lógica do canvas**: `340 × 312 px` (`aspect-ratio: 340 / 312`, DPR até `2x`).
  - Área útil da meia-quadra: `x ∈ [12, 328]` (`316 px` ≈ 15 m), `y ∈ [44, 304]` (`260 px`).
  - Margem superior de `44 px` garante espaço para a tabela elevada em 2.5D e lançamentos de arco alto.
  - **Linha de 3 Pontos** com união tangencial exata: retas laterais em `x = 32` e `x = 308` ligadas ao arco de raio `143 px` centrado em `(170, 70)` no ângulo `acos(138 / 143) ≈ 0.2652 rad`.
- **Projeção 2.5D comum a TODOS os objetos (`R.projectY(y, z)`)**:
  - `screenY = y - z * 0.52`
  - **Tabela de vidro**: plano vertical em `y = 58`, largura `56 px` (`142..198`), altura `z ∈ [36, 78]`, com suporte traseiro, moldura branca e quadrado vermelho de tabela.
  - **Aro & Rede**: centro em `(170, 70, z = 42)` desenhado em perspetiva elíptica, com **ordenação de profundidade (`drawBasketAndBall`)**: bola atrás da tabela, bola à frente da tabela e bola a atravessar a rede atrás da metade frontal do aro.

---

## 3. Física de Lançamento, Tabela & Aro (`shootingMode.js`)

- **Sub-stepping (`2 substeps/frame`)**: impede que bolas rápidas atravessem a tabela ou o aro sem detetar colisão.
- **Colisão Contínua com a Tabela (`y = 58`)**:
  - Verifica interseção do segmento `(prevY → y)` com o plano `BACKBOARD_Y` dentro dos limites `x` e `z` da tabela.
  - Aplica restituição amortecida (`vy *= -0.52`, `vx *= 0.68`, `vz *= 0.78`), efeito lateral (*english*) e flash luminoso no vidro.
  - Acertar dentro do **quadrado vermelho de tabela** aplica assistência realista de ressalto em direção ao cilindro do aro (*bank shot*).
- **Colisão com o Aro (`z = 42` em descida)**:
  - Centro do cilindro (`dHoop <= swishR`): **SWISH / TABELA** — a bola abranda na rede e cai naturalmente para o chão.
  - Anel metálico (`swishR < dHoop <= rimOuterR`): ressalto físico real no aro — pode fazer *shooter's roll* para dentro no segundo salto ou ressaltar radialmente para o parquet com quiques reais.
- **Sem Vento Indoor**: removido qualquer desvio lateral artificial — os lançamentos seguem a mira real e o *english* escolhido na Mini-Bola, com indicador superior esquerdo de cobertura defensiva (`🟢 LIVRE!`, `🟡 CONTESTADO`, `🔴 DUPLA MARCAÇÃO`).
- **Diversidade de Posições & Oportunidades Fáceis**:
  - `10` zonas de 3PT e `12` zonas de 2PT com memória anti-repetição dos últimos 4 lançamentos.
  - **`fastbreak`** (`src/match/modes/fastbreakMode.js` — Contra-Ataque em Transição): banner inicial claro (`CONTRA-ATAQUE!`), corrida em direção ao cesto com defesa perseguidor (*Chasedown Block*), abrandamento tático (*bullet-time*) ao apontar e finalização real 2.5D com física de tabela/aro.
  - **`open_layup`** (Corte Livre junto à tabela) e **`open_3`** (Triplo sem marcação).
  - **`pass` & `mixedAttack` (`passHelper.js`)**:
    - **Setas de corte & halo aéreo `★LOB`**: mostram a direção dos colegas em movimento para antecipar o passe e assinalam a altura aérea de Alley-Oop.
    - **3 estilos de passe via Mini-Bola**: **⬇ Passe Picado** (quique físico real no parquet com anel ciano e menor raio de interceção), **➡ Passe Direto** e **★ Lob / Alley-Oop** (rasto dourado em arco alto por cima das defesas).
    - **Animações reais de finalização pós-receção**: **Alley-Oop** (salto no ar até à altura do aro + afundanço com ondas de choque douradas e *micro-shake*), **Bandeja em corte** e **Catch & Shoot** (lançamento parabólico 2.5D do colega em *Drive & Kick*, podendo valer +3 pontos para a equipa!).
    - **Lê o Ataque (`read_react`)**: slingshot unificado — aponta ao cesto para lançar (2PT/3PT com física de tabela/aro) ou ao colega verde para assistir/Alley-Oop.
    - **Ameaça Tripla (`triple_threat`)**: podes lançar ou passar de imediato, OU tocar no círculo azul `⚡ DRIBLE` / botão `⚡ DRIBLAR 1v1` para penetrar no garrafão, atrair a ajuda defensiva e concluir num **Drive & Kick** (passe livre) ou bandeja/tabela!
- **6 Drills Mobile-First (`trainingDrill.js`)**:
  - `shooting2` & `shooting3`: arrasta em qualquer zona da quadra (sem tapar o jogador com o polegar) + Mini-Bola.
  - `passing`: 4 passes entre defesas com arrasto livre.
  - `dribbling`: Slalom com avanço automático — basta deslizar o dedo esquerda/direita para cruzar os 5 portões verdes.
  - `defense`: Footwork lateral (Y automático à distância ideal) + botão dedicado `⚡ ROUBAR!`.
  - `speed`: 6 sprints *Tap-to-Sprint* — basta tocar no círculo dourado onde a bola vai cair para correr em velocidade e ganhar ao rival.

---

## 4. Defesa Mobile-First Sem Botões (`defenseMode.js`)

- **Controlo 100% por gestos (zero botões exteriores):**
  - **Arrastar (trackpad relativo)** no `#km-thumb-pad` ou no campo move o defesa com **velocidade máxima e inércia lateral limitadas pelo stat `Velocidade` (`speed`)** + energia.
  - **Tocar rápido (`Tap`)** — ou **2.º dedo simultâneo** em *multi-touch*, ou clique / `Espaço` no PC — dispara a **Ação Semi-Automática** que alterna inteligentemente entre **⚡ Roubar / Intercetar** e **🛡️ Abafar / Contestar** (com *micro-slowmo* tático nas janelas de decisão).
- **Castigos Autênticos de Basquetebol:**
  - **Cair num *Pump Fake* perto do cesto:** apito imediato → **Falta de Lançamento** (2 lances livres ou **AND-ONE +3 PTS** para o rival + falta pessoal garantida).
  - **Cair num *Pump Fake* no perímetro:** desequilíbrio pesado (`~1.08s`) + arranque explosivo (*blow-by*) ou triplo livre (`+3 PTS`).
  - **Roubo precipitado (tocar fora de janela perto do atacante):** alta probabilidade de **Falta de Roubo imediata** ou desequilíbrio grave com vantagem imediata ao atacante.
  - **Roubo / Interceção perfeita:** devolve `triggersFastbreak: true` e encadeia **imediatamente num Contra-Ataque 1v0 jogável** (`fastbreakMode.js`)!
  - **`🛡️ ABAFAR!`** quando o atacante sobe para lançar → Abafão (`perfect`, com hipótese de contra-ataque).

---

## 5. Contrato do Adaptador (`NSB.match.keyMomentAdapter`)

Mantém o contrato padrão `mount(containerEl, context, onComplete)` com devolução de `{ success, quality, points, made2, made3, assist, steal, rebound, drive, ratingDelta, triggersFastbreak?, commentary }`.
