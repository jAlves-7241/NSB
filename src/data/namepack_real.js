(function (NSB) {
  'use strict';

  /**
   * Optional Real Names Pack (Stage 2.1)
   * Isolated from core data: removing this script leaves a 100% trademark-safe build.
   */
  if (!NSB || !NSB.data || !NSB.data.namePacks) return;

  NSB.data.namePacks.registerPack({
    "id": "real-names",
    "label": "Nomes Reais (Europa + FIBA)",
    "description": "Nomes reais dos clubes, ligas nacionais, EuroLeague, EuroCup e competições FIBA.",
    "builtIn": true,
    "countries": {
      "esp": {
        "name": "Espanha",
        "short": "ESP"
      },
      "tur": {
        "name": "Turquia",
        "short": "TUR"
      },
      "gre": {
        "name": "Grécia",
        "short": "GRE"
      },
      "ita": {
        "name": "Itália",
        "short": "ITA"
      },
      "fra": {
        "name": "França",
        "short": "FRA"
      },
      "ger": {
        "name": "Alemanha",
        "short": "GER"
      },
      "adr": {
        "name": "Adriático / Sérvia",
        "short": "SRB"
      },
      "ltu": {
        "name": "Lituânia",
        "short": "LTU"
      },
      "prt": {
        "name": "Portugal",
        "short": "POR"
      },
      "roe": {
        "name": "Resto da Europa",
        "short": "EUR"
      }
    },
    "divisions": {
      "1": {
        "name": "Liga Betclic Masculina",
        "shortName": "Liga Betclic"
      },
      "2": {
        "name": "Proliga",
        "shortName": "Proliga"
      },
      "3": {
        "name": "CN1 Masculina",
        "shortName": "CN1"
      },
      "esp-1": {
        "name": "Liga Endesa (ACB)",
        "shortName": "ACB"
      },
      "esp-2": {
        "name": "Primera FEB",
        "shortName": "1ª FEB"
      },
      "esp-3": {
        "name": "Segunda FEB",
        "shortName": "2ª FEB"
      },
      "tur-1": {
        "name": "Basketbol Süper Ligi",
        "shortName": "BSL"
      },
      "tur-2": {
        "name": "Türkiye Basketbol Ligi",
        "shortName": "TBL"
      },
      "tur-3": {
        "name": "TB2L",
        "shortName": "TB2L"
      },
      "gre-1": {
        "name": "Greek Basket League",
        "shortName": "GBL"
      },
      "gre-2": {
        "name": "Elite League (A2)",
        "shortName": "Elite A2"
      },
      "gre-3": {
        "name": "National League 1",
        "shortName": "NL1"
      },
      "ita-1": {
        "name": "LBA Serie A",
        "shortName": "Serie A"
      },
      "ita-2": {
        "name": "Serie A2",
        "shortName": "Serie A2"
      },
      "ita-3": {
        "name": "Serie B Nazionale",
        "shortName": "Serie B"
      },
      "fra-1": {
        "name": "Betclic ÉLITE",
        "shortName": "ÉLITE"
      },
      "fra-2": {
        "name": "LNB Pro B",
        "shortName": "Pro B"
      },
      "fra-3": {
        "name": "Nationale Masculine 1",
        "shortName": "NM1"
      },
      "ger-1": {
        "name": "easyCredit BBL",
        "shortName": "BBL"
      },
      "ger-2": {
        "name": "BARMER 2. BBL ProA",
        "shortName": "ProA"
      },
      "ger-3": {
        "name": "2. BBL ProB",
        "shortName": "ProB"
      },
      "adr-1": {
        "name": "AdmiralBet ABA League",
        "shortName": "ABA"
      },
      "adr-2": {
        "name": "NLB ABA League 2",
        "shortName": "ABA 2"
      },
      "adr-3": {
        "name": "Košarkaška Liga Srbije",
        "shortName": "KLS"
      },
      "ltu-1": {
        "name": "Betsafe-LKL",
        "shortName": "LKL"
      },
      "ltu-2": {
        "name": "7bet-NKL",
        "shortName": "NKL"
      },
      "ltu-3": {
        "name": "RKL",
        "shortName": "RKL"
      },
      "prt-1": {
        "name": "Liga Betclic Masculina",
        "shortName": "Liga Betclic"
      },
      "prt-2": {
        "name": "Proliga",
        "shortName": "Proliga"
      },
      "prt-3": {
        "name": "CN1 Masculina",
        "shortName": "CN1"
      }
    },
    "competitions": {
      "euroleague": {
        "name": "Turkish Airlines EuroLeague",
        "shortName": "EuroLeague"
      },
      "eurocup": {
        "name": "BKT EuroCup",
        "shortName": "EuroCup"
      },
      "fiba_bcl": {
        "name": "Basketball Champions League",
        "shortName": "FIBA BCL"
      },
      "fiba_europe_cup": {
        "name": "FIBA Europe Cup",
        "shortName": "FIBA EC"
      },
      "fiba_windows": {
        "name": "FIBA Qualification Windows",
        "shortName": "FIBA Qual."
      },
      "fiba_eurobasket": {
        "name": "FIBA EuroBasket",
        "shortName": "EuroBasket"
      },
      "fiba_world_cup": {
        "name": "FIBA Basketball World Cup",
        "shortName": "World Cup"
      },
      "fiba_olympics": {
        "name": "Olympic Basketball Tournament",
        "shortName": "Olympics"
      },
      "cup-esp": {
        "name": "Copa del Rey",
        "shortName": "Copa del Rey"
      },
      "cup-tur": {
        "name": "Turkish Basketball Cup",
        "shortName": "TR Cup"
      },
      "cup-gre": {
        "name": "Greek Basketball Cup",
        "shortName": "GR Cup"
      },
      "cup-ita": {
        "name": "Coppa Italia LBA",
        "shortName": "Coppa Italia"
      },
      "cup-fra": {
        "name": "Leaders Cup / Coupe de France",
        "shortName": "Coupe FR"
      },
      "cup-ger": {
        "name": "BBL-Pokal",
        "shortName": "BBL-Pokal"
      },
      "cup-adr": {
        "name": "Radivoj Korać Cup",
        "shortName": "Korać Cup"
      },
      "cup-ltu": {
        "name": "King Mindaugas Cup (KMT)",
        "shortName": "KMT"
      },
      "cup-prt": {
        "name": "Taça de Portugal",
        "shortName": "Taça PT"
      },
      "supercup-esp": {
        "name": "Supercopa Endesa",
        "shortName": "Supercopa"
      },
      "supercup-tur": {
        "name": "Turkish Presidential Cup",
        "shortName": "TR Supercup"
      },
      "supercup-gre": {
        "name": "Greek Super Cup",
        "shortName": "GR Supercup"
      },
      "supercup-ita": {
        "name": "Supercoppa Italiana LBA",
        "shortName": "Supercoppa"
      },
      "supercup-fra": {
        "name": "Match des Champions",
        "shortName": "Supercup FR"
      },
      "supercup-adr": {
        "name": "ABA League Supercup",
        "shortName": "ABA Super"
      },
      "supercup-prt": {
        "name": "Supertaça Mário Saldanha",
        "shortName": "Supertaça"
      }
    },
    "clubs": {
      "esp-1-01": {
        "name": "Real Madrid",
        "short": "RMB"
      },
      "esp-1-02": {
        "name": "FC Barcelona",
        "short": "FCB"
      },
      "esp-1-03": {
        "name": "Saski Baskonia",
        "short": "BKN"
      },
      "esp-1-04": {
        "name": "Unicaja",
        "short": "UNI"
      },
      "esp-1-05": {
        "name": "Valencia Basket",
        "short": "VBC"
      },
      "esp-1-06": {
        "name": "Club Joventut Badalona",
        "short": "JOV"
      },
      "esp-1-07": {
        "name": "Dreamland Gran Canaria",
        "short": "GCA"
      },
      "esp-1-08": {
        "name": "Lenovo Tenerife",
        "short": "TNF"
      },
      "esp-1-09": {
        "name": "UCAM Murcia CB",
        "short": "UCM"
      },
      "esp-1-10": {
        "name": "Bàsquet Manresa",
        "short": "MAN"
      },
      "esp-1-11": {
        "name": "Casademont Zaragoza",
        "short": "ZAR"
      },
      "esp-1-12": {
        "name": "MoraBanc Andorra",
        "short": "MBA"
      },
      "esp-1-13": {
        "name": "Surne Bilbao Basket",
        "short": "SBB"
      },
      "esp-1-14": {
        "name": "Río Breogán",
        "short": "BRE"
      },
      "esp-1-15": {
        "name": "Bàsquet Girona",
        "short": "BGI"
      },
      "esp-1-16": {
        "name": "Leyma Coruña",
        "short": "LCO"
      },
      "esp-1-17": {
        "name": "Covirán Granada",
        "short": "CGR"
      },
      "esp-1-18": {
        "name": "Hiopos Lleida",
        "short": "HLL"
      },
      "esp-2-01": {
        "name": "San Pablo Burgos",
        "short": "SPB"
      },
      "esp-2-02": {
        "name": "Real Betis Baloncesto",
        "short": "RBB"
      },
      "esp-2-03": {
        "name": "Baloncesto Fuenlabrada",
        "short": "BFU"
      },
      "esp-2-04": {
        "name": "Movistar Estudiantes",
        "short": "EST"
      },
      "esp-2-05": {
        "name": "Palencia Baloncesto",
        "short": "PBC"
      },
      "esp-2-06": {
        "name": "Monbus Obradoiro",
        "short": "OBR"
      },
      "esp-2-07": {
        "name": "Basket Cartagena",
        "short": "BCA"
      },
      "esp-2-08": {
        "name": "Gipuzkoa Basket",
        "short": "GIP"
      },
      "esp-2-09": {
        "name": "CB Tizona",
        "short": "TIZ"
      },
      "esp-2-10": {
        "name": "Oviedo CB",
        "short": "OVC"
      },
      "esp-2-11": {
        "name": "Ourense Baloncesto",
        "short": "COB"
      },
      "esp-2-12": {
        "name": "Cantabria Baloncesto",
        "short": "CBB"
      },
      "esp-2-13": {
        "name": "HLA Alicante",
        "short": "HLA"
      },
      "esp-2-14": {
        "name": "CB Zamora",
        "short": "CBZ"
      },
      "esp-2-15": {
        "name": "Hestia Menorca",
        "short": "HES"
      },
      "esp-2-16": {
        "name": "Real Valladolid Baloncesto",
        "short": "RVB"
      },
      "esp-2-17": {
        "name": "Amics Castelló",
        "short": "ACA"
      },
      "esp-2-18": {
        "name": "CB Morón",
        "short": "CBM"
      },
      "esp-3-01": {
        "name": "Palmer Basket Mallorca Palma",
        "short": "PBP"
      },
      "esp-3-02": {
        "name": "Melilla Ciudad del Deporte",
        "short": "MCD"
      },
      "esp-3-03": {
        "name": "Class Bàsquet Sant Antoni",
        "short": "CSA"
      },
      "esp-3-04": {
        "name": "Cáceres Patrimonio de la Humanidad",
        "short": "CPH"
      },
      "esp-3-05": {
        "name": "Lobe Huesca La Magia",
        "short": "LHL"
      },
      "esp-3-06": {
        "name": "Cultural y Deportiva Leonesa",
        "short": "CUL"
      },
      "esp-3-07": {
        "name": "CB Prat",
        "short": "PRT"
      },
      "esp-3-08": {
        "name": "CB L'Horta Godella",
        "short": "HOR"
      },
      "esp-3-09": {
        "name": "CB Ciudad de Ponferrada",
        "short": "CDP"
      },
      "esp-3-10": {
        "name": "CEB Llíria",
        "short": "CEB"
      },
      "esp-3-11": {
        "name": "CB Benicarló",
        "short": "BCL"
      },
      "esp-3-12": {
        "name": "Iraurgi SB",
        "short": "ISB"
      },
      "esp-3-13": {
        "name": "Albacete Basket",
        "short": "ABK"
      },
      "esp-3-14": {
        "name": "CB Clavijo",
        "short": "CLV"
      },
      "esp-3-15": {
        "name": "UPB Gandia",
        "short": "UPB"
      },
      "esp-3-16": {
        "name": "Coto Córdoba CB",
        "short": "CCB"
      },
      "ita-1-01": {
        "name": "Olimpia Milano",
        "short": "OLM"
      },
      "ita-1-02": {
        "name": "Virtus Bologna",
        "short": "VBO"
      },
      "ita-1-03": {
        "name": "Basket Brescia Leonessa",
        "short": "BSL"
      },
      "ita-1-04": {
        "name": "Reyer Venezia",
        "short": "REY"
      },
      "ita-1-05": {
        "name": "Aquila Basket Trento",
        "short": "ABT"
      },
      "ita-1-06": {
        "name": "Derthona Basket Tortona",
        "short": "DER"
      },
      "ita-1-07": {
        "name": "Dinamo Sassari",
        "short": "DSS"
      },
      "ita-1-08": {
        "name": "Pallacanestro Reggiana",
        "short": "PGR"
      },
      "ita-1-09": {
        "name": "Pallacanestro Trieste",
        "short": "PST"
      },
      "ita-1-10": {
        "name": "Trapani Shark",
        "short": "TSH"
      },
      "ita-1-11": {
        "name": "Universo Treviso Basket",
        "short": "UTB"
      },
      "ita-1-12": {
        "name": "Napoli Basket",
        "short": "NPB"
      },
      "ita-1-13": {
        "name": "Pallacanestro Varese",
        "short": "PVA"
      },
      "ita-1-14": {
        "name": "Vanoli Cremona",
        "short": "VCR"
      },
      "ita-1-15": {
        "name": "Scafati Basket",
        "short": "SCB"
      },
      "ita-1-16": {
        "name": "Pistoia Basket 2000",
        "short": "PSB"
      },
      "ita-2-01": {
        "name": "APU Udine",
        "short": "APU"
      },
      "ita-2-02": {
        "name": "Rinascita Basket Rimini",
        "short": "RBR"
      },
      "ita-2-03": {
        "name": "Pallacanestro Cantù",
        "short": "PCT"
      },
      "ita-2-04": {
        "name": "Real Sebastiani Rieti",
        "short": "RSR"
      },
      "ita-2-05": {
        "name": "UEB Cividale",
        "short": "UEB"
      },
      "ita-2-06": {
        "name": "Pallacanestro Forlì 2.015",
        "short": "PFO"
      },
      "ita-2-07": {
        "name": "Urania Milano",
        "short": "URA"
      },
      "ita-2-08": {
        "name": "Fortitudo Bologna",
        "short": "FBO"
      },
      "ita-2-09": {
        "name": "Scaligera Basket Verona",
        "short": "SBV"
      },
      "ita-2-10": {
        "name": "Avellino Basket",
        "short": "AVB"
      },
      "ita-2-11": {
        "name": "Victoria Libertas Pesaro",
        "short": "VLP"
      },
      "ita-2-12": {
        "name": "Basket Torino",
        "short": "BTO"
      },
      "ita-2-13": {
        "name": "New Basket Brindisi",
        "short": "NBB"
      },
      "ita-2-14": {
        "name": "OrziBasket",
        "short": "OZB"
      },
      "ita-2-15": {
        "name": "Benedetto XIV Cento",
        "short": "BEN"
      },
      "ita-2-16": {
        "name": "Juvi Cremona 1952",
        "short": "JUV"
      },
      "ita-2-17": {
        "name": "Libertas Livorno 1947",
        "short": "LIB"
      },
      "ita-2-18": {
        "name": "Nuova Pallacanestro Vigevano 1955",
        "short": "NPV"
      },
      "ita-2-19": {
        "name": "Nardò Basket",
        "short": "NDB"
      },
      "ita-2-20": {
        "name": "UCC Piacenza",
        "short": "UCC"
      },
      "ita-3-01": {
        "name": "Pallacanestro Roseto",
        "short": "PRO"
      },
      "ita-3-02": {
        "name": "Ruvo di Puglia Basket",
        "short": "RDP"
      },
      "ita-3-03": {
        "name": "Treviglio Brianza Basket",
        "short": "TBB"
      },
      "ita-3-04": {
        "name": "Legnano Basket Knights",
        "short": "LBK"
      },
      "ita-3-05": {
        "name": "Rucker San Vendemiano",
        "short": "RSV"
      },
      "ita-3-06": {
        "name": "Orlandina Basket",
        "short": "ORL"
      },
      "ita-3-07": {
        "name": "Basket Mestre 1958",
        "short": "BME"
      },
      "ita-3-08": {
        "name": "Fulgor Omegna",
        "short": "FUL"
      },
      "ita-3-09": {
        "name": "Fortitudo Agrigento",
        "short": "FAG"
      },
      "ita-3-10": {
        "name": "Raggisolaris Faenza",
        "short": "RAF"
      },
      "ita-3-11": {
        "name": "Monferrato Basket",
        "short": "MFB"
      },
      "ita-3-12": {
        "name": "Fulgor Fidenza",
        "short": "FFI"
      },
      "ita-3-13": {
        "name": "Pallacanestro Vicenza",
        "short": "PVI"
      },
      "ita-3-14": {
        "name": "Virtus Roma 1960",
        "short": "VRM"
      },
      "ita-3-15": {
        "name": "Pielle Livorno",
        "short": "PIE"
      },
      "ita-3-16": {
        "name": "Juvecaserta",
        "short": "JCE"
      },
      "fra-1-01": {
        "name": "AS Monaco",
        "short": "ASM"
      },
      "fra-1-02": {
        "name": "Paris Basketball",
        "short": "PBB"
      },
      "fra-1-03": {
        "name": "LDLC ASVEL",
        "short": "ASV"
      },
      "fra-1-04": {
        "name": "Cholet Basket",
        "short": "CHB"
      },
      "fra-1-05": {
        "name": "JL Bourg Basket",
        "short": "JLB"
      },
      "fra-1-06": {
        "name": "Le Mans Sarthe Basket",
        "short": "MSB"
      },
      "fra-1-07": {
        "name": "Élan Chalon",
        "short": "ECH"
      },
      "fra-1-08": {
        "name": "JDA Dijon",
        "short": "JDA"
      },
      "fra-1-09": {
        "name": "Saint-Quentin Basket-Ball",
        "short": "SQB"
      },
      "fra-1-10": {
        "name": "SLUC Nancy Basket",
        "short": "SLU"
      },
      "fra-1-11": {
        "name": "SIG Strasbourg",
        "short": "SIG"
      },
      "fra-1-12": {
        "name": "BCM Gravelines-Dunkerque",
        "short": "BCM"
      },
      "fra-1-13": {
        "name": "Nanterre 92",
        "short": "N92"
      },
      "fra-1-14": {
        "name": "Limoges CSP",
        "short": "CSP"
      },
      "fra-1-15": {
        "name": "ESSM Le Portel",
        "short": "ESS"
      },
      "fra-1-16": {
        "name": "Stade Rochelais Basket",
        "short": "SRB"
      },
      "fra-2-01": {
        "name": "Boulazac Basket Dordogne",
        "short": "BBD"
      },
      "fra-2-02": {
        "name": "ADA Blois",
        "short": "ADA"
      },
      "fra-2-03": {
        "name": "Orléans Loiret Basket",
        "short": "OLB"
      },
      "fra-2-04": {
        "name": "Chorale Roanne Basket",
        "short": "CRB"
      },
      "fra-2-05": {
        "name": "Élan Béarnais Pau-Lacq-Orthez",
        "short": "EBA"
      },
      "fra-2-06": {
        "name": "Alliance Sport Alsace",
        "short": "ASA"
      },
      "fra-2-07": {
        "name": "Poitiers Basket 86",
        "short": "P86"
      },
      "fra-2-08": {
        "name": "Aix Maurienne Savoie Basket",
        "short": "AMS"
      },
      "fra-2-09": {
        "name": "JA Vichy",
        "short": "JAV"
      },
      "fra-2-10": {
        "name": "Sharks d'Antibes",
        "short": "SHA"
      },
      "fra-2-11": {
        "name": "Saint-Chamond Basket",
        "short": "SCB"
      },
      "fra-2-12": {
        "name": "Denain Voltaire",
        "short": "DVH"
      },
      "fra-2-13": {
        "name": "Rouen Métropole Basket",
        "short": "RMB"
      },
      "fra-2-14": {
        "name": "Caen Basket Calvados",
        "short": "CBC"
      },
      "fra-2-15": {
        "name": "Champagne Basket",
        "short": "CHB"
      },
      "fra-2-16": {
        "name": "Nantes Basket Hermine",
        "short": "NBH"
      },
      "fra-2-17": {
        "name": "ALM Évreux Basket",
        "short": "ALM"
      },
      "fra-2-18": {
        "name": "Hyères Toulon Var Basket",
        "short": "HTV"
      },
      "fra-2-19": {
        "name": "Fos Provence Basket",
        "short": "FPB"
      },
      "fra-2-20": {
        "name": "C' Chartres Métropole Basket",
        "short": "CCM"
      },
      "fra-3-01": {
        "name": "UJAP Quimper",
        "short": "UJQ"
      },
      "fra-3-02": {
        "name": "Vendée Challans Basket",
        "short": "VCB"
      },
      "fra-3-03": {
        "name": "STB Le Havre",
        "short": "STB"
      },
      "fra-3-04": {
        "name": "Mulhouse Basket Agglomération",
        "short": "MBA"
      },
      "fra-3-05": {
        "name": "ALSB Andrézieux-Bouthéon",
        "short": "ALB"
      },
      "fra-3-06": {
        "name": "Union Tarbes-Lourdes",
        "short": "UTL"
      },
      "fra-3-07": {
        "name": "Tours Métropole Basket",
        "short": "TMB"
      },
      "fra-3-08": {
        "name": "Les Sables Vendée Basket",
        "short": "LSV"
      },
      "fra-3-09": {
        "name": "BC Orchies",
        "short": "BCO"
      },
      "fra-3-10": {
        "name": "Aurore de Vitré",
        "short": "AVI"
      },
      "fra-3-11": {
        "name": "Levallois Sporting Club",
        "short": "LSC"
      },
      "fra-3-12": {
        "name": "Saint-Vallier Basket Drôme",
        "short": "SVD"
      },
      "fra-3-13": {
        "name": "Besançon AC",
        "short": "BAC"
      },
      "fra-3-14": {
        "name": "SOM Boulogne",
        "short": "SOM"
      },
      "fra-3-15": {
        "name": "CEP Lorient",
        "short": "CEP"
      },
      "fra-3-16": {
        "name": "Union Rennes basket 35",
        "short": "URB"
      },
      "prt-1-01": {
        "name": "SL Benfica",
        "short": "SLB"
      },
      "prt-1-02": {
        "name": "FC Porto",
        "short": "FCP"
      },
      "prt-1-03": {
        "name": "Sporting CP",
        "short": "SCP"
      },
      "prt-1-04": {
        "name": "UD Oliveirense",
        "short": "UDO"
      },
      "prt-1-05": {
        "name": "Ovarense Gavex",
        "short": "OVR"
      },
      "prt-1-06": {
        "name": "Vitória SC",
        "short": "VSC"
      },
      "prt-1-07": {
        "name": "Imortal Basket Club",
        "short": "IMO"
      },
      "prt-1-08": {
        "name": "Galitos Barreiro",
        "short": "GAL"
      },
      "prt-1-09": {
        "name": "Esgueira Basket",
        "short": "ESG"
      },
      "prt-1-10": {
        "name": "CA Queluz",
        "short": "CAQ"
      },
      "prt-1-11": {
        "name": "CD Póvoa",
        "short": "CDP"
      },
      "prt-1-12": {
        "name": "AD Galomar",
        "short": "GOM"
      },
      "prt-2-01": {
        "name": "SC Vasco da Gama",
        "short": "VAS"
      },
      "prt-2-02": {
        "name": "Sporting Clube de Braga",
        "short": "SCB"
      },
      "prt-2-03": {
        "name": "CAB Madeira",
        "short": "CAB"
      },
      "prt-2-04": {
        "name": "Clube Basket de Queluz",
        "short": "CBQ"
      },
      "prt-2-05": {
        "name": "Portimonense SC",
        "short": "PSC"
      },
      "prt-2-06": {
        "name": "Illiabum Clube",
        "short": "ILL"
      },
      "prt-2-07": {
        "name": "Aliança Sangalhos",
        "short": "ALI"
      },
      "prt-2-08": {
        "name": "Imortal BC Sub23",
        "short": "IMB"
      },
      "prt-2-09": {
        "name": "SC Lusitânia",
        "short": "SCL"
      },
      "prt-2-10": {
        "name": "Maia Basket Clube",
        "short": "MBC"
      },
      "prt-2-11": {
        "name": "Basquetebol Santo André",
        "short": "BSA"
      },
      "prt-2-12": {
        "name": "Sampaense Basket",
        "short": "SAM"
      },
      "prt-2-13": {
        "name": "SL Benfica B",
        "short": "SBB"
      },
      "prt-2-14": {
        "name": "Ginásio Figueirense",
        "short": "GIN"
      },
      "prt-2-15": {
        "name": "FC Barreirense",
        "short": "FCB"
      },
      "prt-2-16": {
        "name": "Galitos Aveiro",
        "short": "GAV"
      },
      "prt-3-01": {
        "name": "Estoril BC",
        "short": "EBC"
      },
      "prt-3-02": {
        "name": "Paço de Arcos BC",
        "short": "PDA"
      },
      "prt-3-03": {
        "name": "Carnide Clube",
        "short": "CAR"
      },
      "prt-3-04": {
        "name": "SC Beira-Mar",
        "short": "SCB"
      },
      "prt-3-05": {
        "name": "Olivais Coimbra",
        "short": "OLC"
      },
      "prt-3-06": {
        "name": "Guifões SC",
        "short": "GSC"
      },
      "prt-3-07": {
        "name": "Famalicense AC",
        "short": "FAC"
      },
      "prt-3-08": {
        "name": "Clube 5Basket",
        "short": "C5B"
      },
      "prt-3-09": {
        "name": "Chamusca BC",
        "short": "CHB"
      },
      "prt-3-10": {
        "name": "Física Torres Vedras",
        "short": "FTV"
      },
      "prt-3-11": {
        "name": "Scalipus CS",
        "short": "SCA"
      },
      "prt-3-12": {
        "name": "Angra Basket",
        "short": "ABK"
      },
      "tur-1-01": {
        "name": "Fenerbahçe Beko",
        "short": "FNB"
      },
      "tur-1-02": {
        "name": "Anadolu Efes",
        "short": "EFS"
      },
      "tur-1-03": {
        "name": "Beşiktaş Fibabanka",
        "short": "BJK"
      },
      "tur-1-04": {
        "name": "Bahçeşehir Koleji",
        "short": "BHC"
      },
      "tur-1-05": {
        "name": "Galatasaray",
        "short": "GSM"
      },
      "tur-1-06": {
        "name": "Türk Telekom",
        "short": "TTS"
      },
      "tur-1-07": {
        "name": "Pınar Karşıyaka",
        "short": "KSK"
      },
      "tur-1-08": {
        "name": "Tofaş",
        "short": "TOF"
      },
      "tur-1-09": {
        "name": "Bursaspor",
        "short": "BUR"
      },
      "tur-1-10": {
        "name": "Petkim Spor",
        "short": "PET"
      },
      "tur-1-11": {
        "name": "Mersin MSK",
        "short": "MSK"
      },
      "tur-1-12": {
        "name": "Manisa Basket",
        "short": "MBB"
      },
      "tur-1-13": {
        "name": "Darüşşafaka Lassa",
        "short": "DSK"
      },
      "tur-1-14": {
        "name": "Yukatel Merkezefendi Basket",
        "short": "MEB"
      },
      "tur-1-15": {
        "name": "ONVO Büyükçekmece",
        "short": "BUK"
      },
      "tur-1-16": {
        "name": "Yalovaspor Basketbol",
        "short": "YAL"
      },
      "tur-2-01": {
        "name": "Trabzonspor",
        "short": "TRA"
      },
      "tur-2-02": {
        "name": "Esenler Erokspor",
        "short": "ERO"
      },
      "tur-2-03": {
        "name": "iLab Basketbol",
        "short": "ILB"
      },
      "tur-2-04": {
        "name": "MKE Ankaragücü",
        "short": "AGU"
      },
      "tur-2-05": {
        "name": "Çağdaş Bodrumspor",
        "short": "CBS"
      },
      "tur-2-06": {
        "name": "Çayırova Belediyesi",
        "short": "CAY"
      },
      "tur-2-07": {
        "name": "Gaziantep Basketbol",
        "short": "GZB"
      },
      "tur-2-08": {
        "name": "Haremspor",
        "short": "HRM"
      },
      "tur-2-09": {
        "name": "Konya Büyükşehir Belediyespor",
        "short": "KBS"
      },
      "tur-2-10": {
        "name": "Bandırma Bordo Basketbol",
        "short": "BOR"
      },
      "tur-2-11": {
        "name": "Balıkesir Büyükşehir Belediyespor",
        "short": "BKS"
      },
      "tur-2-12": {
        "name": "Fenerbahçe Koleji Novotel",
        "short": "FKN"
      },
      "tur-2-13": {
        "name": "TED Ankara Kolejliler",
        "short": "TED"
      },
      "tur-2-14": {
        "name": "Final Spor",
        "short": "FIN"
      },
      "tur-2-15": {
        "name": "OGM Ormanspor",
        "short": "OGM"
      },
      "tur-2-16": {
        "name": "Pizza Bulls CO Basket",
        "short": "PIZ"
      },
      "tur-2-17": {
        "name": "Kapaklıspor",
        "short": "KPK"
      },
      "tur-2-18": {
        "name": "İstanbul Anka Spor",
        "short": "ANS"
      },
      "tur-3-01": {
        "name": "Keçiören Belediye Bağlumspor",
        "short": "KBB"
      },
      "tur-3-02": {
        "name": "Kütahya Belediyespor",
        "short": "KTB"
      },
      "tur-3-03": {
        "name": "İlkler Şehri Uşak",
        "short": "USK"
      },
      "tur-3-04": {
        "name": "Ege Üniversitesi Daçka",
        "short": "EUD"
      },
      "tur-3-05": {
        "name": "Eskişehir Birey Koleji",
        "short": "EBK"
      },
      "tur-3-06": {
        "name": "Etimesgut Belediyespor",
        "short": "ETB"
      },
      "tur-3-07": {
        "name": "İstanbul İBB Spor",
        "short": "IBB"
      },
      "tur-3-08": {
        "name": "Sakarya Büyükşehir Belediyespor",
        "short": "SBB"
      },
      "tur-3-09": {
        "name": "Akhisar Belediyespor Basketbol",
        "short": "AKB"
      },
      "tur-3-10": {
        "name": "Beylikdüzü Basketbol",
        "short": "BYL"
      },
      "tur-3-11": {
        "name": "ABB Egospor",
        "short": "ABB"
      },
      "tur-3-12": {
        "name": "Çorlu Belediyespor",
        "short": "CRB"
      },
      "tur-3-13": {
        "name": "High Touch HT",
        "short": "HTH"
      },
      "tur-3-14": {
        "name": "Güngören Doruk",
        "short": "GUD"
      },
      "tur-3-15": {
        "name": "Sertaş Spor",
        "short": "SER"
      },
      "tur-3-16": {
        "name": "Teşvikiye SK",
        "short": "TSK"
      },
      "gre-1-01": {
        "name": "Panathinaikos",
        "short": "PAO"
      },
      "gre-1-02": {
        "name": "Olympiacos",
        "short": "OLY"
      },
      "gre-1-03": {
        "name": "AEK Athens",
        "short": "AEK"
      },
      "gre-1-04": {
        "name": "Promitheas Patras",
        "short": "PRO"
      },
      "gre-1-05": {
        "name": "PAOK mateco",
        "short": "POK"
      },
      "gre-1-06": {
        "name": "Aris",
        "short": "ARI"
      },
      "gre-1-07": {
        "name": "Peristeri",
        "short": "PER"
      },
      "gre-1-08": {
        "name": "Panionios",
        "short": "PNN"
      },
      "gre-1-09": {
        "name": "ASK Karditsa",
        "short": "KAR"
      },
      "gre-1-10": {
        "name": "Kolossos Rodou",
        "short": "KOL"
      },
      "gre-1-11": {
        "name": "Lavrio",
        "short": "LAV"
      },
      "gre-1-12": {
        "name": "Maroussi",
        "short": "MAR"
      },
      "gre-2-01": {
        "name": "Mykonos",
        "short": "MYK"
      },
      "gre-2-02": {
        "name": "Iraklis",
        "short": "IRA"
      },
      "gre-2-03": {
        "name": "Megarida",
        "short": "MEG"
      },
      "gre-2-04": {
        "name": "Koroivos",
        "short": "KOR"
      },
      "gre-2-05": {
        "name": "Psychiko",
        "short": "PSY"
      },
      "gre-2-06": {
        "name": "Proteas Voulas",
        "short": "PRV"
      },
      "gre-2-07": {
        "name": "Vikos Ioannina",
        "short": "VIK"
      },
      "gre-2-08": {
        "name": "Panerythraikos",
        "short": "PNE"
      },
      "gre-2-09": {
        "name": "Doxa Lefkadas",
        "short": "DOX"
      },
      "gre-2-10": {
        "name": "Papagou",
        "short": "PAP"
      },
      "gre-2-11": {
        "name": "Trikala",
        "short": "TRI"
      },
      "gre-2-12": {
        "name": "Ermis Schimatariou",
        "short": "ERM"
      },
      "gre-2-13": {
        "name": "Eleftheroupoli",
        "short": "ELP"
      },
      "gre-2-14": {
        "name": "HANTH",
        "short": "HAN"
      },
      "gre-2-15": {
        "name": "Near East",
        "short": "NEA"
      },
      "gre-2-16": {
        "name": "Esperos Lamias",
        "short": "ESP"
      },
      "gre-3-01": {
        "name": "Machites Peiramatiko",
        "short": "MAC"
      },
      "gre-3-02": {
        "name": "Lefkippos Xanthis",
        "short": "LFX"
      },
      "gre-3-03": {
        "name": "KAOCh Europi '87",
        "short": "EUR"
      },
      "gre-3-04": {
        "name": "Niki Volou",
        "short": "NIK"
      },
      "gre-3-05": {
        "name": "Panserraikos",
        "short": "PSR"
      },
      "gre-3-06": {
        "name": "DEKA",
        "short": "DEK"
      },
      "gre-3-07": {
        "name": "Gefyra",
        "short": "GFY"
      },
      "gre-3-08": {
        "name": "Komotini",
        "short": "KMT"
      },
      "gre-3-09": {
        "name": "Filippos Veroias",
        "short": "FIL"
      },
      "gre-3-10": {
        "name": "KAOD",
        "short": "KAD"
      },
      "gre-3-11": {
        "name": "Aretsou Kalamarias",
        "short": "ARE"
      },
      "gre-3-12": {
        "name": "Panellinios",
        "short": "PNL"
      },
      "gre-3-13": {
        "name": "OFI",
        "short": "OFI"
      },
      "gre-3-14": {
        "name": "Milon",
        "short": "MIL"
      },
      "ger-1-01": {
        "name": "FC Bayern Munich",
        "short": "FCB"
      },
      "ger-1-02": {
        "name": "ratiopharm Ulm",
        "short": "ULM"
      },
      "ger-1-03": {
        "name": "ALBA Berlin",
        "short": "ALB"
      },
      "ger-1-04": {
        "name": "Niners Chemnitz",
        "short": "NIN"
      },
      "ger-1-05": {
        "name": "Würzburg Baskets",
        "short": "WZB"
      },
      "ger-1-06": {
        "name": "MHP Riesen Ludwigsburg",
        "short": "RIE"
      },
      "ger-1-07": {
        "name": "Telekom Baskets Bonn",
        "short": "TBB"
      },
      "ger-1-08": {
        "name": "EWE Baskets Oldenburg",
        "short": "EWE"
      },
      "ger-1-09": {
        "name": "Basketball Löwen Braunschweig",
        "short": "BLB"
      },
      "ger-1-10": {
        "name": "Rostock Seawolves",
        "short": "SEA"
      },
      "ger-1-11": {
        "name": "Hamburg Towers",
        "short": "HHT"
      },
      "ger-1-12": {
        "name": "Bamberg Baskets",
        "short": "BAM"
      },
      "ger-1-13": {
        "name": "SC Rasta Vechta",
        "short": "RAS"
      },
      "ger-1-14": {
        "name": "Syntainics MBC",
        "short": "MBC"
      },
      "ger-1-15": {
        "name": "MLP Academics Heidelberg",
        "short": "ACA"
      },
      "ger-1-16": {
        "name": "Skyliners Frankfurt",
        "short": "SKY"
      },
      "ger-1-17": {
        "name": "BG Göttingen",
        "short": "BGG"
      },
      "ger-1-18": {
        "name": "Crailsheim Merlins",
        "short": "MER"
      },
      "ger-2-01": {
        "name": "VET-CONCEPT Gladiators Trier",
        "short": "TRI"
      },
      "ger-2-02": {
        "name": "Science City Jena",
        "short": "SCJ"
      },
      "ger-2-03": {
        "name": "Eisbären Bremerhaven",
        "short": "EIS"
      },
      "ger-2-04": {
        "name": "Gießen 46ers",
        "short": "G46"
      },
      "ger-2-05": {
        "name": "Phoenix Hagen",
        "short": "PHO"
      },
      "ger-2-06": {
        "name": "Tigers Tübingen",
        "short": "TIG"
      },
      "ger-2-07": {
        "name": "VfL SparkassenStars Bochum",
        "short": "VFL"
      },
      "ger-2-08": {
        "name": "Kirchheim Knights",
        "short": "KNT"
      },
      "ger-2-09": {
        "name": "Uni Baskets Münster",
        "short": "UBM"
      },
      "ger-2-10": {
        "name": "PS Karlsruhe Lions",
        "short": "PSK"
      },
      "ger-2-11": {
        "name": "BBC Bayreuth",
        "short": "BBC"
      },
      "ger-2-12": {
        "name": "Nürnberg Falcons BC",
        "short": "NFC"
      },
      "ger-2-13": {
        "name": "ART Giants Düsseldorf",
        "short": "AGD"
      },
      "ger-2-14": {
        "name": "EPG Guardians Koblenz",
        "short": "EPG"
      },
      "ger-2-15": {
        "name": "Artland Dragons",
        "short": "ART"
      },
      "ger-2-16": {
        "name": "Dresden Titans",
        "short": "TIT"
      },
      "ger-2-17": {
        "name": "Paderborn Baskets",
        "short": "PBB"
      },
      "ger-2-18": {
        "name": "Rasta Vechta II",
        "short": "RV2"
      },
      "ger-3-01": {
        "name": "Bayer Giants Leverkusen",
        "short": "BGL"
      },
      "ger-3-02": {
        "name": "SBB Baskets Wolmirstedt",
        "short": "SBB"
      },
      "ger-3-03": {
        "name": "BSW Sixers",
        "short": "BSW"
      },
      "ger-3-04": {
        "name": "Iserlohn Kangaroos",
        "short": "ISE"
      },
      "ger-3-05": {
        "name": "SC Rist Wedel",
        "short": "RIS"
      },
      "ger-3-06": {
        "name": "SSV Lokomotive Bernau",
        "short": "LOK"
      },
      "ger-3-07": {
        "name": "ETB Miners Essen",
        "short": "ETB"
      },
      "ger-3-08": {
        "name": "EN Baskets Schwelm",
        "short": "ENS"
      },
      "ger-3-09": {
        "name": "Berlin Braves 2000",
        "short": "BBR"
      },
      "ger-3-10": {
        "name": "Itzehoe Eagles",
        "short": "ITH"
      },
      "ger-3-11": {
        "name": "TKS 49ers",
        "short": "TKS"
      },
      "ger-3-12": {
        "name": "TSV Neustadt Temps Shooters",
        "short": "NTS"
      },
      "ger-3-13": {
        "name": "BG Hessing Leitershofen",
        "short": "LEI"
      },
      "ger-3-14": {
        "name": "RheinStars Köln",
        "short": "RHE"
      },
      "ger-3-15": {
        "name": "SV Fellbach Flashers",
        "short": "FLA"
      },
      "ger-3-16": {
        "name": "BIS Baskets Speyer",
        "short": "BIS"
      },
      "adr-1-01": {
        "name": "Partizan Mozzart Bet",
        "short": "PAR"
      },
      "adr-1-02": {
        "name": "Crvena zvezda Meridianbet",
        "short": "CZV"
      },
      "adr-1-03": {
        "name": "Budućnost VOLI",
        "short": "BUD"
      },
      "adr-1-04": {
        "name": "Cedevita Olimpija",
        "short": "COL"
      },
      "adr-1-05": {
        "name": "Igokea m:tel",
        "short": "IGO"
      },
      "adr-1-06": {
        "name": "Spartak Office Shoes",
        "short": "SPA"
      },
      "adr-1-07": {
        "name": "Mega Superbet",
        "short": "MEG"
      },
      "adr-1-08": {
        "name": "Zadar",
        "short": "ZAD"
      },
      "adr-1-09": {
        "name": "FMP Soccerbet",
        "short": "FMP"
      },
      "adr-1-10": {
        "name": "SC Derby",
        "short": "SCD"
      },
      "adr-1-11": {
        "name": "Borac Mozzart",
        "short": "BOR"
      },
      "adr-1-12": {
        "name": "Split",
        "short": "SPL"
      },
      "adr-1-13": {
        "name": "Krka",
        "short": "KRK"
      },
      "adr-1-14": {
        "name": "Cibona",
        "short": "CIB"
      },
      "adr-1-15": {
        "name": "Mornar Barsko zlato",
        "short": "MOR"
      },
      "adr-1-16": {
        "name": "KK Ilirija",
        "short": "ILI"
      },
      "adr-2-01": {
        "name": "KK Bosna Visit Sarajevo",
        "short": "BOS"
      },
      "adr-2-02": {
        "name": "KK Vojvodina mts",
        "short": "VOJ"
      },
      "adr-2-03": {
        "name": "Kansai Helios Domžale",
        "short": "HEL"
      },
      "adr-2-04": {
        "name": "HKK Široki",
        "short": "SIR"
      },
      "adr-2-05": {
        "name": "KK Sutjeska Elektroprivreda",
        "short": "SUT"
      },
      "adr-2-06": {
        "name": "KK Podgorica",
        "short": "POD"
      },
      "adr-2-07": {
        "name": "KK Joker Sombor",
        "short": "JOK"
      },
      "adr-2-08": {
        "name": "KK Vršac Meridianbet",
        "short": "VRS"
      },
      "adr-2-09": {
        "name": "OKK Borac Banja Luka",
        "short": "BBL"
      },
      "adr-2-10": {
        "name": "KK Cedevita Junior",
        "short": "CEJ"
      },
      "adr-2-11": {
        "name": "KK MZT Skopje Aerodrom",
        "short": "MZT"
      },
      "adr-2-12": {
        "name": "GKK Šibenka",
        "short": "SIB"
      },
      "adr-2-13": {
        "name": "KK Pelister",
        "short": "PEL"
      },
      "adr-2-14": {
        "name": "OKK Sloboda Tuzla",
        "short": "SLO"
      },
      "adr-2-15": {
        "name": "KK Teodo Tivat",
        "short": "TEO"
      },
      "adr-2-16": {
        "name": "KK Rabotnički",
        "short": "RAB"
      },
      "adr-3-01": {
        "name": "OKK Beograd",
        "short": "OKK"
      },
      "adr-3-02": {
        "name": "KK Sloboda Užice",
        "short": "SLU"
      },
      "adr-3-03": {
        "name": "KK Mladost MaxBet",
        "short": "MLA"
      },
      "adr-3-04": {
        "name": "KK Dynamic Balkan Bet",
        "short": "DYN"
      },
      "adr-3-05": {
        "name": "SPD Radnički",
        "short": "SPD"
      },
      "adr-3-06": {
        "name": "BKK Radnički",
        "short": "BKK"
      },
      "adr-3-07": {
        "name": "KK Sloga",
        "short": "SLG"
      },
      "adr-3-08": {
        "name": "KK Tamiš",
        "short": "TAM"
      },
      "adr-3-09": {
        "name": "KK Čačak 94",
        "short": "C94"
      },
      "adr-3-10": {
        "name": "KK Metalac Valjevo",
        "short": "MET"
      },
      "adr-3-11": {
        "name": "KK Mladost SP",
        "short": "MSP"
      },
      "adr-3-12": {
        "name": "OKK Novi Pazar",
        "short": "NPZ"
      },
      "adr-3-13": {
        "name": "KK Dinamo Zagreb",
        "short": "DZG"
      },
      "adr-3-14": {
        "name": "KK Šenčur",
        "short": "SNC"
      },
      "ltu-1-01": {
        "name": "Žalgiris Kaunas",
        "short": "ZAL"
      },
      "ltu-1-02": {
        "name": "BC Rytas Vilnius",
        "short": "RYT"
      },
      "ltu-1-03": {
        "name": "BC Lietkabelis",
        "short": "LIE"
      },
      "ltu-1-04": {
        "name": "BC Wolves",
        "short": "WOL"
      },
      "ltu-1-05": {
        "name": "BC Jonava",
        "short": "JON"
      },
      "ltu-1-06": {
        "name": "BC Juventus Utena",
        "short": "JUV"
      },
      "ltu-1-07": {
        "name": "BC Neptūnas",
        "short": "NEP"
      },
      "ltu-1-08": {
        "name": "BC Šiauliai",
        "short": "SIA"
      },
      "ltu-1-09": {
        "name": "BC Nevėžis",
        "short": "NEV"
      },
      "ltu-1-10": {
        "name": "BC Mažeikiai",
        "short": "MBK"
      },
      "ltu-2-01": {
        "name": "BC Telšiai",
        "short": "TEL"
      },
      "ltu-2-02": {
        "name": "KK Perlas Vilkaviškis",
        "short": "PER"
      },
      "ltu-2-03": {
        "name": "BC Žalgiris-2",
        "short": "ZAL"
      },
      "ltu-2-04": {
        "name": "BC Sūduva-Mantinga",
        "short": "SUD"
      },
      "ltu-2-05": {
        "name": "BC Jurbarkas-Karys",
        "short": "JKB"
      },
      "ltu-2-06": {
        "name": "BC Kretinga",
        "short": "KRT"
      },
      "ltu-2-07": {
        "name": "BC Vytis-VDU",
        "short": "VYT"
      },
      "ltu-2-08": {
        "name": "BC Olimpas Palanga",
        "short": "OLP"
      },
      "ltu-2-09": {
        "name": "BC Olimpas Plungė",
        "short": "OLI"
      },
      "ltu-2-10": {
        "name": "BC Neptūnas-Akvaservis",
        "short": "NAK"
      },
      "ltu-2-11": {
        "name": "BC Šilutė",
        "short": "SLT"
      },
      "ltu-2-12": {
        "name": "BC Stekas Ukmergė",
        "short": "STE"
      },
      "ltu-2-13": {
        "name": "BC Delikatesas Joniškis",
        "short": "DEL"
      },
      "ltu-2-14": {
        "name": "BC Alytus",
        "short": "ALT"
      },
      "ltu-2-15": {
        "name": "BC Omega-Tauras",
        "short": "OMT"
      },
      "ltu-2-16": {
        "name": "BC Rytas-2",
        "short": "RY2"
      },
      "ltu-3-01": {
        "name": "Birštono Milasta",
        "short": "MIL"
      },
      "ltu-3-02": {
        "name": "BC Žalgiris-3",
        "short": "Z3K"
      },
      "ltu-3-03": {
        "name": "BC Rytas-MRU",
        "short": "RMR"
      },
      "ltu-3-04": {
        "name": "Prienų Tikodenta",
        "short": "TIK"
      },
      "ltu-3-05": {
        "name": "Klaipėdos LCC Tarptautinis Universitetas",
        "short": "LCC"
      },
      "ltu-3-06": {
        "name": "KK Trakai-Traku SC",
        "short": "TRA"
      },
      "ltu-3-07": {
        "name": "Rinkuškių alus Biržai-KKSC",
        "short": "BIZ"
      },
      "ltu-3-08": {
        "name": "Šilalės Lūšis",
        "short": "LUS"
      },
      "ltu-3-09": {
        "name": "Kazlų Rūdos SC Ataka-Danilus",
        "short": "KAZ"
      },
      "ltu-3-10": {
        "name": "Raseinių Raseiniai",
        "short": "RAS"
      },
      "ltu-3-11": {
        "name": "KK Kupiškis",
        "short": "KUP"
      },
      "ltu-3-12": {
        "name": "Akmenės Patriotas",
        "short": "PAT"
      },
      "ltu-3-13": {
        "name": "BC Druskininkai",
        "short": "DRK"
      },
      "ltu-3-14": {
        "name": "Širvintos UHB Group",
        "short": "UHB"
      },
      "roe-guest-01": {
        "name": "Maccabi Tel Aviv",
        "short": "MAC"
      },
      "roe-guest-02": {
        "name": "Hapoel Tel Aviv",
        "short": "HTA"
      },
      "roe-guest-03": {
        "name": "Dubai Basketball",
        "short": "DBC"
      },
      "roe-guest-04": {
        "name": "Hapoel Jerusalem",
        "short": "HJE"
      },
      "roe-guest-05": {
        "name": "U-BT Cluj-Napoca",
        "short": "UBT"
      },
      "roe-guest-06": {
        "name": "London Lions",
        "short": "LIO"
      },
      "roe-guest-07": {
        "name": "ERA Nymburk",
        "short": "NYM"
      },
      "roe-guest-08": {
        "name": "Filou Oostende",
        "short": "OOS"
      },
      "roe-guest-09": {
        "name": "Falco Szombathely",
        "short": "FAL"
      },
      "roe-guest-10": {
        "name": "Śląsk Wrocław",
        "short": "SLA"
      },
      "roe-guest-11": {
        "name": "VEF Rīga",
        "short": "VEF"
      },
      "roe-guest-12": {
        "name": "Kalev/Cramo",
        "short": "KAL"
      },
      "bairro-alto": {
        "name": "Estoril BC",
        "short": "EBC"
      },
      "douro-atl": {
        "name": "Paço de Arcos BC",
        "short": "PDA"
      },
      "beira-bsk": {
        "name": "Carnide Clube",
        "short": "CAR"
      },
      "algarve-suns": {
        "name": "SC Beira-Mar",
        "short": "SCB"
      },
      "minho-hawks": {
        "name": "Olivais Coimbra",
        "short": "OLC"
      },
      "setubal-sharks": {
        "name": "Guifões SC",
        "short": "GSC"
      },
      "coimbra-acad": {
        "name": "Famalicense AC",
        "short": "FAC"
      },
      "madeira-waves": {
        "name": "Clube 5Basket",
        "short": "C5B"
      },
      "lisboa-norte": {
        "name": "SC Vasco da Gama",
        "short": "VAS"
      },
      "invicta-bc": {
        "name": "Sporting Clube de Braga",
        "short": "SCB"
      },
      "aveiro-rockets": {
        "name": "CAB Madeira",
        "short": "CAB"
      },
      "braga-titans": {
        "name": "Clube Basket de Queluz",
        "short": "CBQ"
      },
      "leiria-knights": {
        "name": "Portimonense SC",
        "short": "PSC"
      },
      "viseu-wolves": {
        "name": "Illiabum Clube",
        "short": "ILL"
      },
      "faro-heat": {
        "name": "Aliança Sangalhos",
        "short": "ALI"
      },
      "acores-storm": {
        "name": "Imortal BC Sub23",
        "short": "IMB"
      },
      "real-lusitania": {
        "name": "UD Oliveirense",
        "short": "UDO"
      },
      "dragoes-bc": {
        "name": "FC Porto",
        "short": "FCP"
      },
      "aguias-metro": {
        "name": "SL Benfica",
        "short": "SLB"
      },
      "leoes-arena": {
        "name": "Sporting CP",
        "short": "SCP"
      },
      "atlantico-sc": {
        "name": "Ovarense Gavex",
        "short": "OVR"
      },
      "porto-galacticos": {
        "name": "Vitória SC",
        "short": "VSC"
      },
      "estrela-dourada": {
        "name": "Imortal Basket Club",
        "short": "IMO"
      },
      "lisboa-kings": {
        "name": "Galitos Barreiro",
        "short": "GAL"
      }
    }
  });
})(window.NSB);
