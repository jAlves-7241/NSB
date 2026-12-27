# 🏀 New Star Basket — Classic NSS Edition (v1.0)

Clone fiel ao espírito do clássico **New Star Soccer**, adaptado ao basquetebol com estética **retro arcade** e física 2.5D jogável em `<canvas>`.

Corre diretamente no browser sem instalação, dependências ou build: basta abrir **`index.html`** no Chrome, Edge ou num telemóvel.

---

## Funcionalidades Principais

- **Física 2.5D Interativa (`physics-2d-v1`)**: drag-to-aim estilo slingshot, **Mini-Bola de Efeito & Arco** (clássico NSS), tabela, aro, swish, abafões, passes/alley-oops em movimento, penetrações 1v1, defesa em tempo real e drills 2D de treino.
- **Jogo Ao Vivo**: radar 2D horizontal da quadra, mudança de intensidade ao vivo (`Poupar` / `Normal` / `Dar Tudo`), intervalo com bebidas NRG e *Buzzer Beaters* decisivos.
- **Competições**: 3 divisões de liga com subidas/descidas, **🏆 Taça Nacional** em eliminatórias e convocatórias para a **🇵🇹 Seleção Nacional**.
- **Vida, Relações, Casino & Staff**: Treinador, Equipa, Adeptos e Cara-Metade (romance/separação), **🎰 Casino Retro** (Blackjack 21, Slots 777, Maior/Menor), **👔 Agentes & Preparadores Físicos**, **decaimento de skills**, venda de propriedades e **negociação interativa de contratos**.
- **Áudio Retro Arcade (Web Audio API)** e **save persistente em `localStorage`** com migração automática.

---

## Documentação Dedicada

| Documento | Conteúdo |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Camadas, namespace `window.NSB`, ordem de carregamento, store reativa, esquema de save v2 e estilos |
| [docs/GAMEPLAY_SYSTEMS.md](docs/GAMEPLAY_SYSTEMS.md) | Regras e fórmulas de ligas, Taça, Seleção, relações, treino/decaimento, staff, contratos e Casino |
| [docs/MODULES_AND_EVENTS.md](docs/MODULES_AND_EVENTS.md) | Guia de criação de módulos extras opcionais (`NSB.modules`) e motor modular de dilemas (`registerProvider`) |
| [docs/MODULE_ROMANCE.md](docs/MODULE_ROMANCE.md) | Documentação do módulo extra **Romance & Tabloides** (espectro Good↔Bad, descrições físicas, Atriz Matura, ONS e chantagem) |
| [docs/PHYSICS_ENGINE.md](docs/PHYSICS_ENGINE.md) | Cinemática 2.5D, Mini-Bola NSS, deteção de colisões, contrato do adaptador e guia de extensão |
| [docs/PLAY_SITUATIONS.md](docs/PLAY_SITUATIONS.md) | Catálogo das 23 situações por dificuldade (Tiers 1–4), `PlayDirector`, dicionário de `params`, guia de criação e afinação (`sandbox.html`) |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Histórico de versões (`v0.1` → `v1.0`) e próximos marcos planeados |

---

## Estrutura de Pastas

```text
Jogo/
├── index.html
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── GAMEPLAY_SYSTEMS.md
│   ├── MODULES_AND_EVENTS.md
│   ├── MODULE_ROMANCE.md
│   ├── PHYSICS_ENGINE.md
│   ├── PLAY_SITUATIONS.md
│   └── ROADMAP.md
└── src/
    ├── main.js
    ├── modules/
    │   └── romance/
    │       ├── romanceData.js
    │       ├── romanceModule.js
    │       └── romanceUI.js
    ├── styles/
    │   ├── tokens.css
    │   ├── phone-frame.css
    │   ├── base.css
    │   ├── screens.css
    │   └── match-and-minigames.css
    ├── data/
    │   ├── leagues.js
    │   ├── items.js
    │   ├── sponsors.js
    │   └── events.js
    ├── core/
    │   ├── audio.js
    │   ├── storage.js
    │   ├── gameState.js
    │   └── stateStore.js
    ├── systems/
    │   ├── leagueSystem.js
    │   ├── careerSystem.js
    │   ├── trainingSystem.js
    │   └── eventSystem.js
    ├── match/
    │   ├── courtRenderer.js
    │   ├── matchRadar.js
    │   ├── trainingDrill.js
    │   ├── keyMomentAdapter.js
    │   ├── matchEngine.js
    │   └── modes/
    │       ├── shootingMode.js
    │       ├── passingMode.js
    │       ├── drivingMode.js
    │       └── defenseMode.js
    └── ui/
        ├── icons.js
        ├── router.js
        ├── components/
        │   ├── topBar.js
        │   └── bottomNav.js
        ├── screens/
        │   ├── onboardingScreen.js
        │   ├── hubScreen.js
        │   ├── lifeScreen.js
        │   ├── skillsScreen.js
        │   ├── shopScreen.js
        │   ├── leagueScreen.js
        │   ├── preMatchScreen.js
        │   ├── matchScreen.js
        │   └── postMatchScreen.js
        └── modals/
            ├── casinoModal.js
            ├── contractModal.js
            └── eventModal.js
```
