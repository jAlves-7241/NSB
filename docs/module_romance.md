# Módulo Extra: Romance & Tabloides — New Star Basket

Documentação completa do primeiro módulo opcional do jogo (`id: 'romance'`), criado para enriquecer a vida fora de campo com humor, variabilidade, espectro **Good-Girl ↔ Bad-Girl**, descrições físicas, **One Night Stands**, **Atrizes Maturas (+18)** e consequências cómicas como **chantagem de ex-namoradas**.

---

## 1. Arquitetura & Ficheiros

Todo o módulo está isolado em `src/modules/romance/`:

| Ficheiro | Namespace | Responsabilidade |
|---|---|---|
| [romanceData.js](../src/modules/romance/romanceData.js) | `NSB.modules.romanceData` | Patamares do espectro, nomes, blocos de descrição física, profissões, perfis especiais (*Atrizes Maturas*, etc.), atividades de casal, resultados de *One Night Stands* e manchetes. |
| [romanceModule.js](../src/modules/romance/romanceModule.js) | `NSB.modules.romance` | Estado isolado, gerador procedural de perfis, ações (encontros, atividades, traição, separação), agendamento de chantagens, provider `'romance'` e registo em `NSB.core`. |
| [romanceUI.js](../src/modules/romance/romanceUI.js) | `NSB.modules.romanceUI` | Retratos SVG retro dinâmicos, barra visual do espectro, sub-aba **Romance** em *Fora de Campo*, banners de dilemas e modais de resultado. |

### Ativação / Desativação
- Em **⚙️ Opções**, o botão **💘 Módulo Romance & Tabloides** permite ligar ou desligar o módulo a qualquer momento.
- Quando ativo, sincroniza automaticamente `state.player.partner` (`active`, `name`, `metRound`) para que o *Hub* e a barra de *Vida Pessoal* continuem alinhados sem dependências diretas.
- Se um save antigo já tiver uma namorada simples (ex.: `"Inês"`), `onMigrate` promove-a automaticamente para um perfil completo com descrição física, retrato SVG e espectro.

---

## 2. Esquema de Estado (`state.modules.romance`)

```text
state.modules.romance
├── currentGirl            // Objeto da namorada atual ou null
│   ├── id, specialId?
│   ├── name, age, height, profession, isMatureActress
│   ├── spectrum (0..100), tierId
│   ├── physicalDesc, shortDesc, quirk
│   ├── look { skinHex, hairHex, hairStyle, eyeHex, lipHex, accessory, outfitHex }
│   ├── metRound
│   ├── intimacy (0..100)  // Confiança/intimidade construída com esta namorada
│   ├── bdsmRole           // 'vanilla' | 'player_dom' | 'girl_dom' | 'switch'
│   ├── bdsmTier (0..3)    // Progressão real BDSM (0=Sem, 1=Iniciação, 2=Assumido, 3=Sem Travões)
│   ├── bdsmSessions       // Nº de sessões BDSM feitas com esta parceira
│   ├── safeword           // Definida ao atingir Nv. 1 (ex.: "TEMPO MORTO!")
│   ├── activeBet          // Aposta picante ativa para o próximo jogo (ou null)
│   ├── secrets[]          // [{ id, type, label, severity, round }]
│   └── unlockedLightMoves[] // 5 ideias leves desbloqueadas APENAS com esta namorada!
├── exes[]                 // Últimas 12 ex-namoradas (mantêm secrets[], reason, spectrum)
├── pendingDrama[]         // [{ id, exId, type: 'blackmail' | 'tabloid_interview', triggerRound }]
├── matchPool[]            // 3 candidatas visíveis quando solteiro
├── matchPoolMode          // 'good' | 'balanced' | 'nightlife'
├── actedThisRound         // Limite/registo de atividade na jornada
├── seenNames[]            // Últimos 90 nomes gerados (garante zero repetições)
├── seenSpecialIds[]       // Perfis especiais já apresentados (nunca duplicam)
├── tempModifiers[]        // Buffs/debuffs temporários para o próximo jogo (ex.: -12 Velocidade!)
├── recentOutcomeKeys[]    // Últimos 40 desfechos para evitar piadas/sessões repetidas
└── stats { dates, romanticDates, wildNights, oneNightStands, singleNights, videosRecorded, threesomes, blackmailsSurvived, leaks, heartbreaks }
```

---

## 3. Espectro Good-Girl ↔ Bad-Girl (`0` a `100`)

Cada rapariga tem um valor `spectrum` que define o seu patamar, profissões possíveis, estilo visual, reações às tuas propostas e impacto na imprensa/balneário:

| Espectro | Patamar | Exemplos de Profissões | Impacto ao Assumir Namoro |
|---|---|---|---|
| `0–22` | **😇 Good-Girl** | Estudante de Medicina, Veterinária, Bibliotecária, Chef Pasteleira | `+6 Treinador` (o mister adora a tua disciplina!) |
| `23–44` | **💕 Romântica** | Arquiteta, Fotógrafa, Fisioterapeuta, Jornalista Desportiva | Equilibrado, foco em estabilidade |
| `45–64` | **🎭 Imprevisível** | Bailarina, Hospedeira de Bordo, Relações Públicas, Bartender | Surpresas para ambos os lados |
| `65–84` | **🔥 Bad-Girl** | DJ VIP, Modelo de Lingerie, Tatuadora, Influencer Polémica | `+7 Adeptos`, `-4 Treinador` |
| `85–100` | **😈 Caos VIP** | **Atriz Matura de Cinema Adulto (+18)**, OnlyFans VIP, Socialite | Se Atriz Matura: `+14 Adeptos`, `+8 Equipa`, `-8 Treinador` |

### Perfis Especiais Raros (`SPECIAL_GIRLS`)
Além do gerador procedural (que combina pele, cor/estilo de cabelo, olhos, altura, silhueta e acessórios para montar uma descrição em português e um retrato SVG correspondente), podem surgir perfis especiais memoráveis:
- **Verónica "Vênus" Vale (39 anos)** — *Atriz Matura de Cinema Adulto (+18)* (`spectrum: 92`).
- **Mónica "Velvet" Monteiro (42 anos)** — *Atriz Matura & Produtora +18* (`spectrum: 88`).
- **Clara "Marmitas" Oliveira (22 anos)** — *Nutricionista & Voluntária* (`spectrum: 8`, ultra Good-Girl).
- **Tatiana "Tati" Lux (25 anos)** — *DJ VIP & Rainha dos Tabloides* (`spectrum: 83`).

---

## 4. Mecânicas na Aba *Fora de Campo → Romance*

### Quando Estás Solteiro (*Vida de Solteiro* + *BasketMatch*)
- **😎 Vida de Solteiro (Sem Compromisso)**: 4 atividades próprias para curtir ser solteiro sem pressão de namorar (*Noite de Solteiro com a Malta*, *Modo Solteiro Zen & Spa*, *Flirt Sem Compromisso no Bar*, *Festa de Solteiro em Casa*).
- **Nomes Únicos**: piscina de `70 × 62` combinações (`4.340+`) + memória `seenNames[]` e `seenSpecialIds[]`, evitando repetições de nomes completos, primeiros nomes no mesmo pool ou personagens especiais duplicadas.
- **3 Ambientes de Pesquisa**:
  - `😇 Café / Good` — favorece Good-Girls e Românticas.
  - `🎭 Mistura` — garante variedade entre todo o espectro.
  - `🪩 Noite VIP` — favorece Bad-Girls, modelos e aumenta a hipótese de encontrar uma **Atriz Matura**.
- **Renovar Perfis**: `🔄 Procurar Novas Candidatas (-€10)`.
- **2 Ações por Candidata**:
  - `💘 Namorar (-€25)` — convite para encontro (perfis *Caos VIP* avaliam ligeiramente as tuas estrelas, lifestyle e adeptos, podendo dar uma tampa cómica).
  - `🔥 One Night Stand (-€35)` — aventura de uma noite com 6 desfechos cómicos ponderados:
    - Noite inesquecível (`+14 Pessoal`)
    - Fuga pela janela do ex-namorado ciumento (`+1 Velocidade` pelo sprint!)
    - Paparazzi à porta do hotel (`+12 Adeptos`, `-9 Treinador`)
    - Descobrir ao pequeno-almoço que era prima de um colega (`-7 Equipa`, risota no balneário)
    - Bilhete com batom e `-€40` desaparecidos
    - Ela adorou e propõe **transformar a aventura em namoro oficial**!

### Quando Estás a Namorar
As atividades dividem-se em dois blocos (1 programa por jornada, com desfechos que variam consoante `girl.spectrum` e `girl.isMatureActress`):

| Bloco | Atividades | Destaques & Progressão Real |
|---|---|---|
| **💕 Lado Romântico & Ligação (4)** | Jantar / Escapadinha (`+Intimidade`), Sofá & Mimos (`+Energia`), **🌹 Noite no Quarto Normal (`0% Segredos`, Privado)**, Fila VIP do Pavilhão | A *Noite no Quarto Normal* fica sempre **🔒 privada**, nunca gera segredos e incorpora os **5 truques leves** desbloqueados apenas com *esta* namorada (reinicia ao trocar de parceira!). |
| **🖤 Fetiches, BDSM & Sem Filtros (5 Pilares)** | **👙 Lingerie, Fantasias & Sedução (5 Ideias)**, **🖤 Sessão BDSM & Jogos de Poder (Nv. 0→3 · 54+ sessões únicas)**, 📹 Vídeo +18 Caseiro, 🥂 Noite a Três (Ménage), 🚨 Loucura Fora de Casa | Em **Sessão BDSM**, escolhes o sentido em cada sessão — **👑 Tu Dom**, **👠 Ela Dominatrix (Tu Sub)** ou **🔄 Switch** — e a dinâmica evolui do **Nv. 0 ao Nv. 3** através de 54+ cenas distintas em `BDSM_SESSION_SCENES` (com *safeword*, marcas no balneário, efeitos no próximo jogo como `🦵 Mal Consegues Andar -12 Vel` e **🎯 12 Apostas Picantes** com 18 desfechos variados de prémio ou castigo!). |
| **💔 Gestão & Tentação** | Aventura Secreta (Traição), Terminar a Bem, Acabar por SMS Seca | Traição tem alto risco de flagrante (`48%–80%` consoante fama), causando escândalo e separação imediata. |

---

## 5. Segredos, Ex-Namoradas & Chantagem

Sempre que fazes atividades picantes (`bedroom_stunt`, `tape`, `third_party`, `photos`), a relação guarda esse segredo em `girl.secrets[]`.

Ao terminar a relação — por iniciativa própria (`gentle` / `cold`), por **traição apanhada** (`cheated`), ou por **Vida Pessoal ≤ 15%** (`neglect`) — ela entra em `exes[]` e o módulo calcula a probabilidade de agendar um evento prioritário em `pendingDrama[]` (2 a 4 jornadas depois):

1. **📹 Chantagem da Ex (`blackmail`)** *(quando existem segredos)*:
   - **Pagar o silêncio (`-€120` a `-€650`)**: apaga o segredo em segurança.
   - **Usar o Agente Desportivo** *(desbloqueado se tiveres Agente contratado)*: NDA legal por apenas `45%` do valor + `+4 Treinador`.
   - **Fazer Bluff ("Publica! Só me dá fama!")**: `35%` de ela desistir (`+8 Pessoal`); `65%` de **Leak Viral** (`+18 Adeptos`, `+7 Equipa`, `-16 Treinador`, `-12 Pessoal` e manchete explosiva!).
   - **Jantar de Emergência (`-€40`)**: `55%` tréguas pacíficas; `45%` copo de vinho tinto na cara no restaurante!
2. **📰 Entrevista na Revista Cor-de-Rosa (`tabloid_interview`)** *(ex-Bad-Girl irritada sem vídeo)*:
   - Escolhes entre rir-te na conferência de imprensa (`+11 Adeptos`), emitir comunicado sério ou mandar flores.

---

## 6. Dilemas Pós-Jogo do Módulo

Quando o provider `'romance'` é sorteado após uma partida (ou forçado em **⚙️ Opções → Forçar Dilema Romance**):

- **Se Solteiro**: dilemas próprios de solteiro (*Único Solteiro no Jantar de Casais*, *Entrevista: "Quando é que assentas?"*, *Chuva de Números no Banco*, *Encontro às Cegas do Capitão*) + encontros opcionais (*Atriz Matura nos Bastidores*, *Olhar Trocado no Café/Bar*, *DM Picante no Instagram*) — sempre com opção recompensada para continuar solteiro.
- **Se a Namorar**: *Almoço de Bacalhau com a Tua Mãe* (com reação única para Good-Girl, Bad-Girl e Atriz Matura), *Colega Mandou Foguinhos nas Fotos Dela*, *Estreia do Filme +18 no Tapete Vermelho* (exclusivo Atriz Matura), *Ela Propõe Vídeo Caseiro ou 3.ª Pessoa*, *Paparazzo na Varanda*, *Surpresa Fofa*, e *Mensagem da Ex às 3h da Manhã*.
- **Prioritários**: *Chantagem da Ex* e *Entrevista na Revista Cor-de-Rosa* (passam à frente do sorteio normal quando chega a jornada agendada).

---

## 7. Como Expandir Este Módulo

- **Adicionar uma nova Atriz Matura ou perfil especial**: acrescenta um objeto ao array `SPECIAL_GIRLS` em [romanceData.js](../src/modules/romance/romanceData.js).
- **Adicionar novos traços físicos ou profissões**: edita `HAIR_COLORS`, `DETAILS_GOOD` / `DETAILS_BAD` ou `PROFESSIONS_BY_TIER` em [romanceData.js](../src/modules/romance/romanceData.js).
- **Adicionar uma nova atividade de casal**: adiciona a entrada em `DATE_ACTIVITIES` (`side: 'romantic'` ou `'spicy'`) e o respetivo `if (act.id === '...')` em `resolveCoupleActivity()` no [romanceModule.js](../src/modules/romance/romanceModule.js).
- **Adicionar um novo dilema pós-jogo**: inclui o cenário em `buildSingleDilemma()` ou `buildCoupleDilemma()` e o respetivo caso em `resolveCoupleScenario()` no [romanceModule.js](../src/modules/romance/romanceModule.js).
