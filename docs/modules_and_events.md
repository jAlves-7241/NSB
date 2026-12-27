# Guia de Módulos Extras & Motor de Dilemas — New Star Basket

Este documento explica como funciona o **sistema modular de eventos/dilemas** e o **registo de módulos opcionais** (`NSB.modules`), servindo de referência prática para criar futuros sistemas (ex.: *Redes Sociais*, *Rivalidades*, *Investimentos*, *Imprensa*, *Clube de Fãs*) sem acoplar código ao núcleo do jogo.

---

## 1. Filosofia de Isolamento

Todo o módulo extra deve respeitar 4 regras simples:

1. **Zero dependências rígidas no núcleo**: se os ficheiros `<script>` do módulo forem removidos do `index.html`, ou se o jogador o desligar em `⚙️ Opções`, o jogo principal continua a funcionar a 100% sem erros.
2. **Pasta própria**: todo o código do módulo vive em `src/modules/<id>/` (normalmente dividido em `<id>Data.js`, `<id>Module.js` e `<id>UI.js`).
3. **Estado isolado no save**: todos os dados persistidos ficam em `state.modules.<id>` (nunca poluir diretamente a raiz de `state` ou campos privados de outros sistemas).
4. **Registo declarativo**: o módulo liga-se ao jogo através de duas APIs oficiais:
   - `NSB.core.registerModule(...)` — metadados, toggle em Opções, migração de estado, sub-aba em *Fora de Campo* e chip no *Hub*.
   - `NSB.systems.event.registerProvider(...)` — dilemas pós-jogo, eventos prioritários/agendados e hooks pós-partida.

---

## 2. API de Registo de Módulos (`NSB.core`)

Definida em [src/core/gameState.js](../src/core/gameState.js).

```javascript
NSB.core.registerModule({
  id: 'meuModulo',                         // ID único (usado em state.modules.<id> e enabled.<id>)
  name: 'Nome Visível',                    // Aparece em ⚙️ Opções
  emoji: '📱',                             // Ícone em botões e banners
  description: 'Resumo curto do módulo.',
  lifeTabId: 'meuModulo',                  // Opcional: cria sub-aba em "Fora de Campo"
  lifeTabLabel: 'Social',                  // Opcional: texto curto da sub-aba
  onMigrate: function (state) {            // Opcional: inicializa/migra state.modules.<id>
    ensureState(state);
  },
  renderLifeTab: function (container, state) { // Opcional: renderiza a sub-aba em Fora de Campo
    NSB.modules.meuModuloUI.renderLifeTab(container, state);
  },
  getHubChip: function (state) {           // Opcional: devolve string para chip no cartão do jogador no Hub
    return '📱 12.4k Seguidores';
  },
  getSkillModifiers: function (state) {    // Opcional: devolve deltas temporários de skills (ex.: { speed: -10 })
    return null;                           // aplicados automaticamente em NSB.core.getEffectiveSkills()
  },
  getModifierSummaries: function (state) { // Opcional: lista de badges mostrados na Antevisão de Jogo
    return [];                             // [{ emoji, label, effectText, kind: 'buff'|'debuff', gamesLeft }]
  }
});
```

### Controlo de Estado Ligado / Desligado

| Função | Descrição |
|---|---|
| `NSB.core.isModuleEnabled(state, id)` | Devolve `true` se o módulo estiver ativo no save atual (por omissão `true` se registado). |
| `NSB.core.setModuleEnabled(state, id, bool)` | Ativa/desativa o módulo. Ao desligar, limpa automaticamente qualquer `state.pendingEvent` pendente daquele `providerId`. |
| `NSB.core.getRegisteredModules()` | Lista todos os módulos registados (usado automaticamente por `eventModal.js`, `lifeScreen.js` e `hubScreen.js`). |

> **Automação incluída**: assim que chamas `NSB.core.registerModule(...)`, o menu **⚙️ Opções** cria automaticamente o botão **LIGADO/DESLIGADO** e um botão **Forçar Dilema `<Nome>` (Teste)** para debug imediato!

---

## 3. Motor Modular de Dilemas (`NSB.systems.event`)

Definido em [src/systems/eventSystem.js](../src/systems/eventSystem.js). Substitui a lista rígida original por um barramento de **Event Providers** (o próprio núcleo regista-se como provider `'core'`, com peso `55`).

### Contrato de um Event Provider

```javascript
NSB.systems.event.registerProvider({
  id: 'meuModulo',
  name: 'Dilemas do Meu Módulo',

  // Só entra no sorteio se retornar true
  isEnabled: function (state) {
    return NSB.core.isModuleEnabled(state, 'meuModulo');
  },

  // Peso relativo no sorteio pós-jogo (número ou função de state)
  weight: function (state) {
    return 35;
  },

  // Opcional: se retornar true, ganha prioridade absoluta sobre o sorteio normal
  // Ideal para consequências agendadas (ex.: chantagem, dívida, resposta de rival)
  hasPriorityEvent: function (state) {
    return false;
  },

  // Devolve um objeto de evento serializável em JSON (guardado em state.pendingEvent.event)
  // opts = { priorityOnly?: boolean, forced?: boolean }
  pickEvent: function (state, opts) {
    return {
      id: 'mod-ev-1',
      category: 'REDES SOCIAIS',
      emoji: '📱',
      title: 'Título do Dilema',
      text: 'Descrição da situação...',
      choices: [
        { label: 'Opção A', effects: { fans: 8, energy: -4 }, resultText: 'Correu bem!' },
        { label: 'Opção B', outcomes: [
          { weight: 60, text: 'Viralizou!', effects: { fans: 15 } },
          { weight: 40, text: 'Deu polémica!', effects: { coach: -8, fans: 6 } }
        ]}
      ]
    };
  },

  // Opcional: enriquece o evento com HTML visual (ex.: retratos SVG ou barras) antes de abrir o modal
  // Mantém o objeto em localStorage leve e livre de HTML!
  hydrateEvent: function (state, ev) {
    var copy = Object.assign({}, ev);
    copy.customHeaderHtml = '<div>...</div>';
    return copy;
  },

  // Opcional: resolução personalizada para escolhas com lógica complexa/estado interno.
  // Se omitido (ou devolver null), o motor usa o resolvedor genérico automaticamente!
  resolveEvent: function (state, ev, choiceIndex) {
    return {
      title: 'Título do Resultado',
      emoji: '🔥',
      text: 'Texto mostrado ao jogador.',
      deltas: [{ label: '+10 Adeptos', good: true }],
      newsIcon: '🔥',          // Opcional
      newsText: 'Manchete...', // Opcional (adicionada à Gazeta do Basket)
      newsAdded: false         // Coloca true se o módulo já chamou NSB.core.addNews()
    };
  },

  // Opcional: corre no fim de CADA jogo, imediatamente antes de maybeQueueDilemma()
  // Ideal para resetar ações por jornada, atualizar contadores e agendar consequências!
  onPostMatch: function (state, summary) {
    // ex.: reset actedThisRound, verificar gatilhos
  }
});
```

### Ciclo de Vida Pós-Jogo

```text
Fim da Partida (careerSystem.applyPostMatchCareer)
   │
   ├─► 1. NSB.systems.event.runPostMatchHooks(state, summary)
   │        └─ chama onPostMatch() em todos os providers ativos
   │
   └─► 2. NSB.systems.event.maybeQueueDilemma(state)
            ├─ 2a. Verifica hasPriorityEvent() nos providers ativos (consequências agendadas)
            ├─ 2b. Se não houver prioritário, faz roll (~72% com extras ativos / ~65% só core)
            ├─ 2c. Sorteio ponderado por weight(state) entre providers ativos
            ├─ 2d. Guarda snapshot serializável em state.pendingEvent
            └─ 2e. Regista ev.id em state.eventHistory (últimos 12) para evitar repetições
```

### Utilitários Disponíveis para Módulos

- `NSB.systems.event.applyGenericEffects(state, eff)`: aplica `cash`, `energy`, `coach`, `team`, `fans`, `personal` e `skillBoost: { key, amount }` (já com `clamp`) e devolve o array `deltas` pronto para mostrar pills verdes/vermelhas no modal.
- `NSB.systems.event.pickWeightedOutcome(outcomes)`: escolhe um resultado aleatório ponderado por `weight`.
- `NSB.core.addNews(state, icon, text)`: publica manchete na *Gazeta do Basket*.

---

## 4. Passo a Passo: Criar um Novo Módulo (Template)

Imagina que queres adicionar um módulo de **Redes Sociais (`social`)**:

### Passo 1 — Criar os ficheiros em `src/modules/social/`
- `src/modules/social/socialData.js` — catálogos estáticos (posts, polémicas, marcas, memes).
- `src/modules/social/socialModule.js` — estado `state.modules.social`, ações, `registerProvider` e `registerModule`.
- `src/modules/social/socialUI.js` — renderização da sub-aba e/ou banner de eventos.

### Passo 2 — Carregar os scripts em `index.html`
Na secção `<!-- 7.5 Optional Extra Modules -->` de [index.html](../index.html), **depois** de `eventModal.js` e **antes** de `router.js` e `main.js`:

```html
<!-- Módulo Social -->
<script src="src/modules/social/socialData.js"></script>
<script src="src/modules/social/socialModule.js"></script>
<script src="src/modules/social/socialUI.js"></script>
```

> **Atenção à ordem**: os módulos têm de carregar **antes** de `main.js` para que, quando `NSB.core.store.init()` correr `migrateState()`, todos os `onMigrate()` já estejam registados.

### Passo 3 — Esqueleto Mínimo (`socialModule.js`)

```javascript
(function (NSB) {
  'use strict';

  function ensureState(state) {
    if (!state) return null;
    if (!state.modules) state.modules = { enabled: {} };
    if (!state.modules.social) {
      state.modules.social = {
        followers: 250,
        actedThisRound: false
      };
    }
    return state.modules.social;
  }

  NSB.modules.social = {
    ensureState: ensureState
    // ... ações do módulo
  };

  NSB.systems.event.registerProvider({
    id: 'social',
    name: 'Redes Sociais',
    isEnabled: function (state) { return NSB.core.isModuleEnabled(state, 'social'); },
    weight: 30,
    pickEvent: function (state) { /* ... */ },
    onPostMatch: function (state, summary) {
      var sm = ensureState(state);
      sm.actedThisRound = false;
      if (summary && summary.mvp) sm.followers += 150;
    }
  });

  NSB.core.registerModule({
    id: 'social',
    name: 'Redes Sociais',
    emoji: '📱',
    description: 'Feed de seguidores, posts virais e beefs online.',
    lifeTabId: 'social',
    lifeTabLabel: 'Social',
    onMigrate: function (state) { ensureState(state); },
    renderLifeTab: function (container, state) {
      if (NSB.modules.socialUI) NSB.modules.socialUI.renderLifeTab(container, state);
    },
    getHubChip: function (state) {
      var sm = ensureState(state);
      return '📱 ' + sm.followers + ' Seg.';
    }
  });
})(window.NSB);
```

---

## 5. Checklist de Boas Práticas para Novos Módulos

- **Persistência limpa**: guarda apenas dados JSON puros em `state.modules.<id>` e em `state.pendingEvent.event` (nunca funções nem referências DOM; gera HTML visual no `hydrateEvent`).
- **Compatibilidade com saves antigos**: garante sempre `ensureState(state)` defensivo em todas as funções públicas e regista `onMigrate`.
- **Respeitar o `store.update`**: toda a mutação disparada por cliques na UI deve ocorrer dentro de `NSB.core.store.update(function (st) { ... })` para gravar em `localStorage` e atualizar a TopBar/Hub automaticamente.
- **Limitar sub-abas em *Fora de Campo***: como a barra `.subtabs` tem largura limitada no modo telemóvel, usa `lifeTabLabel` curto (1 palavra) — ou, se acumulares muitos módulos, considera um menu/modal próprio aberto a partir de um cartão em *Relações*.
- **Prefixo de CSS**: prefixa classes próprias (ex.: `.soc-*`, `.rom-*`) para evitar colisões com o núcleo.
- **Testabilidade**: testa o módulo com o botão automático em **⚙️ Opções → Forçar Dilema** e verifica sempre o comportamento com o módulo **DESLIGADO**.
