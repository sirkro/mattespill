"use strict";
/* =========================================================
   Norskoppgaver for 1.–7. klasse (bokmål).
   NORSK.skills[trinn] = øvelsene, NORSK.gen[trinn][øvelse](d) = én oppgave, d = nivå 1–3.
   Hjelperne (pick, shuffle, mcFrom, ri, fresh, mcQ, wordFig) ligger i index.html.
   Radene er [oppgave, riktig svar, [feil svar]].
   ========================================================= */
const NORSK = (() => {
  // [emoji, ord, stavelser]
  const BILDER = [
    ["🐟", "fisk", 1], ["☀️", "sol", 1], ["🏠", "hus", 1], ["🚗", "bil", 1], ["🐱", "katt", 1], ["🐭", "mus", 1], ["⚽", "ball", 1],
    ["🐻", "bjørn", 1], ["🌳", "tre", 1], ["🐸", "frosk", 1], ["🦊", "rev", 1], ["🐴", "hest", 1], ["🐷", "gris", 1], ["🐑", "sau", 1],
    ["📖", "bok", 1], ["🧀", "ost", 1], ["🥛", "melk", 1], ["🚂", "tog", 1], ["⛵", "båt", 1], ["🍦", "is", 1], ["🥚", "egg", 1],
    ["🐄", "ku", 1], ["🧦", "sokk", 1], ["🛏️", "seng", 1], ["🪑", "stol", 1],
    ["🍎", "eple", 2], ["🍌", "banan", 2], ["🐯", "tiger", 2], ["🦁", "løve", 2], ["🍋", "sitron", 2], ["🚀", "rakett", 2], ["🐵", "ape", 2],
    ["🥕", "gulrot", 2], ["🍅", "tomat", 2], ["👑", "krone", 2], ["👃", "nese", 2], ["👂", "øre", 2], ["🚲", "sykkel", 2], ["🌙", "måne", 2],
    ["🐍", "slange", 2], ["🐧", "pingvin", 2], ["🎸", "gitar", 2], ["🥔", "potet", 2], ["🔑", "nøkkel", 2], ["🥒", "agurk", 2],
    ["🐘", "elefant", 3], ["🐢", "skilpadde", 3], ["🦋", "sommerfugl", 3], ["🌈", "regnbue", 3], ["🍍", "ananas", 3], ["🐨", "koala", 3],
    ["🐊", "krokodille", 4], ["🚁", "helikopter", 4], ["🍫", "sjokolade", 4],
  ];
  const KORTE = BILDER.filter((b) => b[1].length <= 4);
  const VOKALER = [..."aeiouyæøå"];
  const RIM = [
    ["katt", "hatt", "natt", "skatt"], ["hus", "mus", "lus", "grus"], ["sol", "stol", "pol"], ["bil", "pil", "smil", "fil"], ["ball", "fall", "stall"],
    ["bok", "klok", "krok", "tok"], ["båt", "våt", "gråt"], ["fisk", "disk", "frisk", "pisk"], ["hest", "fest", "gjest", "best"], ["ring", "ting", "sving", "spring"],
    ["seng", "streng", "eng", "gjeng"], ["sand", "land", "strand"], ["snø", "sjø", "frø"], ["is", "gris", "pris", "ris"], ["fot", "rot", "sot"],
    ["kake", "rake", "drake"], ["løve", "prøve", "støve"], ["sokk", "lokk", "flokk"], ["lampe", "rampe", "dampe"], ["lys", "nys", "frys"], ["jente", "vente", "hente"],
    ["rev", "brev", "skrev"], ["dør", "rør", "hør"],
  ];
  const LETTE_ORD = [
    ["___ heter Emil.", "Jeg", ["Jei", "Jæ", "Jæi"]], ["Det ___ fint vær i dag.", "er", ["ær", "e", "err"]], ["Jeg vil ___ sove ennå.", "ikke", ["ike", "ikk", "ige"]],
    ["___ heter du?", "Hva", ["Va", "Vha", "Hav"]], ["Hunden løper ___ på jordet.", "ute", ["utte", "ote", "uhte"]], ["Vi har en ___ bil.", "rød", ["rø", "røt", "rødd"]],
    ["___ skal på skolen i dag.", "Vi", ["Hvi", "Vii", "Vy"]], ["Jeg har en bror ___ en søster.", "og", ["å", "åg", "ogg"]], ["Katten sover i ___.", "senga", ["sænga", "senna", "sengga"]],
    ["Vi ___ fotball på skolen.", "spiller", ["spiler", "spilder", "sbiller"]], ["Jeg ___ is.", "liker", ["likker", "ligger", "liger"]], ["Han ___ på skolen hver dag.", "går", ["gor", "gårr", "gåt"]],
    ["___ er boka mi?", "Hvor", ["Vor", "Hvår", "Vår"]], ["___ kommer der?", "Hvem", ["Vem", "Hven", "Vemm"]], ["Jeg har nye ___ på beina.", "sko", ["skå", "sgo", "skoo"]],
    ["Vi skal ___ en bok.", "lese", ["lesse", "læse", "leise"]], ["Det er mye ___ om vinteren.", "snø", ["snød", "snøo", "sny"]],
  ];
  const DOBBEL = [
    ["Pusen er en ___.", "katt", ["kat", "kadt", "catt"]], ["Trollmannen har en høy ___ på hodet.", "hatt", ["hat", "hadt", "hått"]], ["Vi sparker ___ i friminuttet.", "ball", ["bal", "bald", "bahl"]],
    ["Det er mørkt om ___.", "natta", ["nata", "nadta", "nahta"]], ["Fisken svømmer i ___.", "vannet", ["vanet", "vandet", "vantet"]], ["Jeg drikker ___ når jeg er tørst.", "vann", ["van", "vand", "vahn"]],
    ["Jeg må ___ tennene før jeg legger meg.", "pusse", ["puse", "pussje", "pudse"]], ["Hun kan ___ høyt på trampolinen.", "hoppe", ["hope", "hobbe", "håppe"]], ["Jeg har mistet en ___.", "tann", ["tan", "tand", "tahn"]],
    ["Vi ___ en snømann.", "bygger", ["byger", "bykker", "bygjer"]], ["Jeg har hull i den ene ___.", "sokken", ["soken", "såkken", "socken"]], ["Det er mange skyer på ___.", "himmelen", ["himelen", "himmlen", "hymmelen"]],
    ["I dag skinner ___.", "sola", ["solla", "såla", "soola"]], ["Jeg ___ på en stol.", "sitter", ["siter", "sidder", "sither"]], ["Læreren skriver på ___.", "tavla", ["tavvla", "tafla", "tavlla"]],
    ["Vi skal spise ___ til middag.", "suppe", ["supe", "subbe", "såppe"]], ["Broren min er seks år ___.", "gammel", ["gamel", "gammell", "gamle"]], ["Bamsen er så ___ å klemme.", "myk", ["mykk", "myg", "myck"]],
    ["Vi ___ hjem etter skolen.", "løper", ["løpper", "løber", "løpr"]],
  ];
  const KJLYD = [
    ["Jeg drikker varm ___.", "sjokolade", ["skjokolade", "kjokolade", "sjokkolade"]], ["Vi seiler ute på ___.", "sjøen", ["skjøen", "kjøen", "shøen"]], ["Hun har en fin ___ på seg.", "kjole", ["skjole", "sjole", "tjole"]],
    ["Pappa har hvit ___ og slips.", "skjorte", ["sjorte", "kjorte", "skorte"]], ["Vi skal ___ bil til byen.", "kjøre", ["skjøre", "sjøre", "tjøre"]], ["Jeg spiser suppe med ___.", "skje", ["sje", "kje", "shje"]],
    ["Vi skal ___ mat i butikken.", "kjøpe", ["sjøpe", "skjøpe", "tjøpe"]], ["___ går sakte og har skall på ryggen.", "Skilpadda", ["Sjilpadda", "Skjilpadda", "Kjilpadda"]], ["Jeg ___ ikke hva du mener.", "skjønner", ["sjønner", "kjønner", "skønner"]],
    ["Kapteinen styrer ___.", "skipet", ["sjipet", "skjipet", "kjipet"]], ["Hun ble rød i begge ___.", "kinnene", ["kjinnene", "sjinnene", "tjinnene"]], ["Det er ___ ute, så ta på deg jakke.", "kjølig", ["skjølig", "sjølig", "tjølig"]],
    ["Vi går på ___ om vinteren.", "ski", ["skji", "sji", "kji"]], ["Stjernene ___ på himmelen.", "skinner", ["sjinner", "skjinner", "kjinner"]], ["Vi fant et ___ på stranda.", "skjell", ["sjell", "kjell", "sjæll"]],
    ["___ du den nye læreren?", "Kjenner", ["Skjenner", "Sjenner", "Tjenner"]], ["Seks pluss én er ___.", "sju", ["skju", "kju", "schu"]],
  ];
  const STUM = [
    ["___ er klokka?", "Hva", ["Va", "Vha", "Hvad"]], ["Snøen er ___.", "hvit", ["vit", "vhit", "hvitt"]], ["Bilen har fire ___.", "hjul", ["jul", "gjul", "hjull"]], ["Vi skal dra ___ nå.", "hjem", ["jem", "gjem", "hjemm"]],
    ["Kan du ___ meg med leksene?", "hjelpe", ["jelpe", "gjelpe", "hjælpe"]], ["___ banker i brystet.", "Hjertet", ["Jertet", "Gjertet", "Hjærtet"]], ["Hva vil du ___ i dag?", "gjøre", ["jøre", "hjøre", "gjørre"]],
    ["Vi har et ___ rundt hagen.", "gjerde", ["jerde", "hjerde", "gjære"]], ["Jeg vasker ___ før maten.", "hendene", ["henene", "hennene", "hentene"]], ["Norge er et langt ___.", "land", ["lan", "lann", "lant"]],
    ["Det blåser sterk ___ i dag.", "vind", ["vin", "vinn", "hvind"]], ["Jeg er ___ i dag, for jeg har bursdag!", "glad", ["gla", "glatt", "gladd"]], ["Boka ligger på ___.", "bordet", ["boret", "borde", "bortet"]],
    ["Jeg vil gjerne ha litt ___ med ost.", "brød", ["brø", "brødd", "brøt"]], ["I går var det søndag, så i dag er det ___.", "mandag", ["manda", "manndag", "mandagg"]], ["___ mange epler har du?", "Hvor", ["Vor", "Hvår", "Vhor"]],
    ["Vi satt rundt bålet om ___.", "kvelden", ["kvellen", "kvelen", "hvelden"]],
  ];
  const VANSKELIGE = [
    ["Jeg har ___ lest den boka.", "allerede", ["alerede", "allerde", "allered"]], ["Vi spiste på en ___.", "restaurant", ["resturant", "restaurang", "restorant"]], ["Det var en ___ film!", "spennende", ["spenende", "spennene", "spenndende"]],
    ["Vi låner bøker på ___.", "biblioteket", ["bibloteket", "bibliotekket", "biblioteke"]], ["Vi har ___ hver onsdag.", "gymnastikk", ["gymnastik", "gymastikk", "gynmastikk"]], ["De ble ___ da de fikk vite det.", "overrasket", ["overasket", "overraskt", "oversket"]],
    ["Det er ___ å spise grønnsaker.", "viktig", ["vigtig", "viktik", "vikti"]], ["Jeg er ___ i dinosaurer.", "interessert", ["interesert", "intressert", "interrisert"]], ["Hva betyr ___ det ordet?", "egentlig", ["egentli", "eigentlig", "ejentlig"]],
    ["Vi gjorde et ___ i naturfag.", "eksperiment", ["experiment", "ekspriment", "eksperimant"]], ["Familien min skal på ___ til Spania.", "ferie", ["færie", "ferrie", "ferje"]], ["Hun spiller ___ i korpset.", "trompet", ["trompett", "trumpet", "tråmpet"]],
    ["___ skal vi ha prøve.", "I morgen", ["Imorgen", "I mårgen", "I morjen"]], ["Vi ses senere ___!", "i dag", ["idag", "i dagg", "i da"]], ["Jeg tror ___ jeg vet svaret.", "kanskje", ["kansje", "kanskjæ", "kannskje"]],
    ["Vi skal på ___ i kveld.", "konsert", ["konsært", "consert", "konsertt"]], ["Alle ___ Per var der.", "unntatt", ["untatt", "unntat", "undtatt"]], ["Jeg er så ___ på hva som er i pakken.", "nysgjerrig", ["nyskjerrig", "nysgjerig", "nysjerrig"]],
    ["Det er mange ___ på skolen.", "aktiviteter", ["aktivitetter", "aktivteter", "aktiviteterer"]], ["Hun er den ___ i klassen som spiller fiolin.", "eneste", ["enneste", "enste", "enesste"]],
  ];
  const FLERTALL = [
    [["bil", "biler", ["bils", "bile", "bilen"]], ["katt", "katter", ["katts", "katte", "katten"]], ["stol", "stoler", ["stols", "stole", "stolen"]], ["jente", "jenter", ["jentes", "jenteer", "jenta"]],
      ["blomst", "blomster", ["blomsts", "blomstrer", "blomsten"]], ["lampe", "lamper", ["lampes", "lampeer", "lampa"]], ["båt", "båter", ["båts", "båte", "båten"]], ["stein", "steiner", ["steins", "steine", "steinen"]],
      ["hest", "hester", ["hests", "heste", "hesten"]], ["ball", "baller", ["balls", "balle", "ballen"]]],
    [["hus", "hus", ["huser", "huset", "huse"], 1], ["barn", "barn", ["barner", "barns", "barnet"], 1], ["tog", "tog", ["toger", "togs", "toget"], 1], ["mus", "mus", ["muser", "mysser", "musa"]], ["eple", "epler", ["eples", "epleer", "eplet"], 1],
      ["lærer", "lærere", ["lærers", "lærerer", "læreren"]], ["bakke", "bakker", ["bakkes", "bakkeer", "bakken"]], ["sykkel", "sykler", ["sykkeler", "sykkels", "sykkelen"]]],
    [["mann", "menn", ["manner", "menner", "mannen"]], ["bok", "bøker", ["boker", "bøk", "boka"]], ["fot", "føtter", ["foter", "føtt", "foten"]], ["bror", "brødre", ["brorer", "brødrer", "broren"]],
      ["tre", "trær", ["treer", "trærer", "treet"], 1], ["natt", "netter", ["natter", "nettre", "natta"]], ["tann", "tenner", ["tanner", "tennre", "tanna"]], ["hånd", "hender", ["hånder", "hendrer", "hånda"]],
      ["ku", "kyr", ["kur", "kyrer", "kua"]], ["øye", "øyne", ["øyr", "øynere", "øyet"], 1], ["gås", "gjess", ["gåsr", "gjesser", "gåsa"]]],
  ];
  // [ord, motsatt, gruppe]. Ord i samme gruppe brukes aldri som feil svar for hverandre.
  const MOTSATT = [
    [["stor", "liten", "s"], ["lang", "kort", "s"], ["høy", "lav", "s"], ["tykk", "tynn", "s"], ["sterk", "svak", "s"], ["tung", "lett", "s"], ["hard", "myk", "s"], ["varm", "kald"], ["glad", "trist"], ["ung", "gammel"],
      ["våt", "tørr"], ["mørk", "lys"], ["åpen", "lukket"], ["full", "tom"], ["opp", "ned", "u"], ["inne", "ute"], ["ren", "skitten"], ["først", "sist"], ["over", "under", "u"], ["natt", "dag"], ["sulten", "mett"], ["rask", "treg"]],
    [["modig", "feig"], ["rik", "fattig"], ["spørre", "svare"], ["huske", "glemme"], ["kjøpe", "selge"], ["venn", "fiende"], ["krig", "fred"], ["alltid", "aldri"], ["begynne", "slutte"], ["gråte", "le"], ["tidlig", "sent"],
      ["mange", "få"], ["vinne", "tape"], ["foran", "bak"], ["enkel", "vanskelig"], ["billig", "dyr"]],
    [["angrep", "forsvar"], ["maksimum", "minimum"], ["fortid", "framtid"], ["synke", "stige"], ["offentlig", "privat"], ["gjerrig", "gavmild"], ["høflig", "frekk"], ["synlig", "usynlig"], ["lovlig", "ulovlig"], ["moderne", "gammeldags"],
      ["seier", "nederlag"], ["ankomst", "avreise"], ["øke", "minke"], ["ekte", "falsk"], ["optimist", "pessimist"], ["likhet", "forskjell"]],
  ];
  const SYNONYM = [
    [["rask", "kjapp"], ["morsom", "gøyal", "g"], ["flink", "dyktig", "g"], ["redd", "skremt", "f"], ["sint", "rasende", "f"], ["trist", "lei seg", "f"], ["begynne", "starte"], ["snakke", "prate"], ["fin", "pen", "g"], ["stor", "svær"],
      ["rar", "merkelig"], ["trøtt", "søvnig"], ["løpe", "springe", "m"], ["kaste", "hive"], ["gave", "presang"], ["jobb", "arbeid"], ["reise", "dra", "m"]],
    [["omtrent", "cirka"], ["ofte", "stadig", "t"], ["forsøke", "prøve"], ["kjedelig", "langtekkelig", "k"], ["modig", "tapper"], ["sannsynligvis", "trolig"], ["plutselig", "brått", "t"], ["øyeblikkelig", "straks", "t"], ["viktig", "betydningsfull"],
      ["krangel", "konflikt"], ["hjelpe", "bistå"], ["hemmelig", "skjult"], ["årsak", "grunn", "h"], ["resultat", "utfall", "h"], ["mål", "hensikt", "h"], ["slitsom", "anstrengende", "k"], ["tydelig", "klar"], ["fattig", "ubemidlet"]],
  ];
  const KLASSER = {
    substantiv: ["hund", "skole", "bord", "jente", "sykkel", "blomst", "eple", "lærer", "fjell", "vennskap", "frihet", "banan"],
    verb: ["løpe", "spise", "hoppe", "synge", "skrive", "sove", "tegne", "kjøpe", "tenke", "svømme", "krype", "gråte"],
    adjektiv: ["rask", "snill", "rød", "modig", "morsom", "glad", "tykk", "vakker", "sulten", "farlig", "lang", "sterk"],
    pronomen: ["jeg", "hun", "vi", "dere", "oss", "meg", "ham"],
    preposisjon: ["på", "mellom", "gjennom", "hos", "til", "fra"],
    konjunksjon: ["og", "men", "eller"],
    adverb: ["aldri", "alltid", "snart", "ofte", "kanskje"],
  };
  const KLASSEHINT = {
    substantiv: "Et substantiv er navn på ting, dyr, personer eller følelser. Du kan ofte sette en, ei eller et foran.",
    verb: "Et verb forteller hva noen gjør. Du kan sette å foran: å …", adjektiv: "Et adjektiv forteller hvordan noe er. Prøv: «Den er veldig …»",
    pronomen: "Et pronomen står i stedet for et navn, for eksempel i stedet for «Kari».", preposisjon: "En preposisjon er et lite ord som ofte forteller hvor noe er: … huset.",
    konjunksjon: "En konjunksjon binder sammen ord eller setninger.", adverb: "Disse adverbene forteller når, hvor ofte eller hvor sikkert noe skjer.",
  };
  // [nåtid, fortid, feil, resten av setningen]
  const FORTID = [
    [["hopper", "hoppet", ["hoppte", "hoppde", "hopper"], " høyt"], ["spiser", "spiste", ["spiset", "spisde", "spis"], " fisk"], ["leser", "leste", ["leset", "lesde", "les"], " en bok"], ["kjøper", "kjøpte", ["kjøpet", "kjøpde", "kjøp"], " melk"],
      ["hører", "hørte", ["høret", "hørde", "hør"], " på musikk"], ["danser", "danset", ["danste", "dansde", "dans"], " på festen"], ["bor", "bodde", ["bodte", "bote", "bor"], " i telt"], ["tenker", "tenkte", ["tenket", "tenkde", "tank"], " på deg"],
      ["sykler", "syklet", ["syklte", "syklde", "sykler"], " til skolen"], ["kaster", "kastet", ["kastte", "kastde", "kaster"], " ball"]],
    [["går", "gikk", ["gådde", "gåtte", "gådd"], " en tur"], ["ser", "så", ["sedde", "sette", "sett"], " en film"], ["sover", "sov", ["sovde", "sovte", "sovet"], " lenge"], ["skriver", "skrev", ["skrivde", "skrivte", "skrevet"], " et brev"],
      ["drikker", "drakk", ["drikket", "drikte", "drukket"], " saft"], ["synger", "sang", ["syngte", "synget", "sunget"], " en sang"], ["kommer", "kom", ["kommet", "komte", "kommde"], " for sent"], ["finner", "fant", ["finnet", "finte", "funnet"], " en mynt"],
      ["sitter", "satt", ["sittet", "sitte", "sittde"], " i sofaen"], ["får", "fikk", ["fådde", "fåtte", "fått"], " en gave"], ["drar", "dro", ["dradde", "drart", "dratt"], " på hytta"], ["vinner", "vant", ["vinnet", "vinte", "vunnet"], " løpet"]],
    [["ligger", "lå", ["ligget", "liggde", "ligde"], " i senga"], ["gir", "ga", ["gidde", "givde", "gitt"], " bort en is"], ["bærer", "bar", ["bærte", "båret", "bærde"], " en tung sekk"], ["vet", "visste", ["vetet", "vette", "visst"], " svaret"],
      ["slår", "slo", ["slådde", "slåtte", "slått"], " på tromma"], ["står", "sto", ["stådde", "ståtte", "stått"], " i kø"], ["er", "var", ["erte", "værte", "vært"], " hjemme"], ["bryter", "brøt", ["brytet", "brytte", "brutt"], " en regel"]],
  ];
  const HAR = [
    ["Jeg har ___ opp all saften.", "drukket", ["drakk", "drikket", "drukk"]], ["Hun har ___ et langt brev.", "skrevet", ["skrev", "skrivet", "skrivd"]], ["Vi har ___ mange sanger.", "sunget", ["sang", "synget", "sangt"]], ["Har du ___ nøkkelen?", "funnet", ["fant", "finnet", "funt"]],
    ["De har ___ hjem.", "gått", ["gikk", "gådd", "gikket"]], ["Jeg har ___ den filmen.", "sett", ["så", "sedd", "sådd"]], ["Bussen har ___.", "kommet", ["kom", "kommt", "komt"]], ["Det har ___ mørkt ute.", "blitt", ["ble", "blidd", "blet"]],
    ["Laget har ___ kampen.", "vunnet", ["vant", "vinnet", "vunt"]], ["Han har ___ sekken hele veien.", "båret", ["bar", "bært", "bæret"]], ["Hun har ___ armen.", "brukket", ["brakk", "brekket", "brukk"]], ["Jeg har ___ en gave.", "fått", ["fikk", "fådd", "fikket"]],
  ];
  const OG_A = [
    ["Jeg liker ___ lese.", "å"], ["Husk ___ ta med matpakke.", "å"], ["Det er gøy ___ svømme.", "å"], ["De begynte ___ le.", "å"], ["Kan du slutte ___ mase?", "å"], ["Er det lov ___ bade her?", "å"], ["Jeg klarte ___ løse oppgaven.", "å"], ["Jeg gleder meg til ___ reise.", "å"],
    ["Det er vanskelig ___ vente.", "å"], ["Hun fikk lov til ___ være oppe lenge.", "å"], ["Han løp ut uten ___ se seg for.", "å"], ["Hun prøvde ___ hoppe over.", "å"],
    ["Katten ___ hunden leker.", "og"], ["Vi sitter ___ leser.", "og"], ["Han gikk ___ la seg.", "og"], ["Jeg har blå ___ røde blyanter.", "og"], ["Vi skal ut ___ gå på ski.", "og"], ["Vær snill ___ lukk døra.", "og"], ["Hun står ___ venter på bussen.", "og"], ["Kom ___ se!", "og"],
    ["Vi spiste pølser ___ is.", "og"], ["Han ligger ___ sover.", "og"], ["Vi dro hjem ___ spiste.", "og"], ["Gå ___ hent ballen!", "og"],
  ];
  const DA_NAR = [
    ["___ jeg var liten, bodde vi i Bergen.", "Da"], ["___ jeg blir stor, vil jeg bli pilot.", "Når"], ["___ det regner, blir jeg våt.", "Når"], ["___ Sara fylte ti år i fjor, spiste vi kake.", "Da"], ["___ jeg får besøk, blir jeg glad.", "Når"], ["___ postmannen kom i går, bjeffet hunden.", "Da"],
    ["___ krigen var slutt, feiret alle.", "Da"], ["___ du kommer fram, må du ringe meg.", "Når"], ["___ lyset gikk i går kveld, ble jeg redd.", "Da"], ["___ sommeren kommer, skal vi bade.", "Når"], ["___ vi våknet i dag tidlig, var det snø ute.", "Da"], ["___ det er fredag, spiser vi alltid taco.", "Når"],
  ];
  const LIKE_ORD = [
    ["Jeg trener ___ dag.", "hver", ["vær", "være", "hvær"]], ["Det er fint ___ i dag.", "vær", ["hver", "være", "vert"]], ["Kan jeg få ___ med?", "være", ["vær", "hver", "værre"]], ["Han er høyere ___ meg.", "enn", ["en", "end", "ænn"]], ["Jeg har ___ hund.", "en", ["enn", "end", "hen"]],
    ["Hun la seg ___ hun var trøtt.", "fordi", ["for di", "fordig", "fori"]], ["Jeg vil ___ bli med.", "gjerne", ["hjerne", "jerne", "gjærne"]], ["Det ___ noe rart i går.", "skjedde", ["skjede", "sjedde", "kjedde"]], ["Hun ___ boka på bordet da hun gikk.", "la", ["lå", "lagt", "ligget"]],
    ["Boka ___ på bordet i går.", "lå", ["la", "lagde", "lagt"]], ["Han ___ seg på stolen i stad.", "satte", ["satt", "sitter", "sittet"]], ["I går ___ vi ved siden av hverandre.", "satt", ["satte", "sette", "setter"]], ["Vi ___ alle leksene i går.", "gjorde", ["jorde", "gjore", "gjort"]],
  ];
  const STOR_BOKSTAV = ["Per og Kari bor i Oslo.", "Katten til Nora heter Pus.", "Vi reiser til Bergen med Ola.", "Ali spiller fotball med Emma.", "Bussen kjører til Trondheim.", "Farmor bor i Norge.", "Læreren vår heter Jonas.", "Sara har en hund som heter Bamse."];
  const TEGN = [
    ["Hvor bor du", "?"], ["Jeg har en hund", "."], ["Hva heter du", "?"], ["Vi spiste fisk i går", "."], ["Kan jeg få et eple", "?"], ["Boka ligger på bordet", "."], ["Når kommer bussen", "?"], ["Katten sover i senga", "."], ["Hvem banker på døra", "?"], ["Det er mandag i dag", "."], ["Liker du is", "?"], ["Gresset er grønt", "."],
  ];
  const KOMMA = ["Når jeg kommer hjem, skal jeg spise.", "Hvis det regner, blir vi inne.", "Jeg ville gå ut, men det var for kaldt.", "Da vi kom fram, var alle borte.", "Mamma, kan jeg få en is?", "Jeg har en hund, og søsteren min har en katt.", "Ja, jeg vil gjerne være med.",
    "Hun er flink til å tegne, men hun liker best å synge.", "Selv om han var trøtt, leste han ferdig boka.", "Fordi bussen var sen, kom vi ikke i tide.", "Vi må skynde oss, for toget går snart.", "Hvis du vil, kan du låne boka mi.", "Nei, det har jeg ikke sett.", "Gutten som bor i det røde huset, heter Ali."];
  // [første del, andre del, setning]
  const SAMMEN = [["sol", "briller"], ["snø", "mann"], ["regn", "jakke"], ["tann", "børste"], ["fot", "ball"], ["brann", "bil"], ["is", "bjørn"], ["bok", "hylle"], ["skole", "sekk"], ["eple", "kake"], ["lese", "lampe"], ["blå", "bær"]];
  const ENKLE = ["banan", "elefant", "tomat", "gitar", "sykkel", "appelsin", "melk", "tiger", "lampe", "katt", "blomst", "potet", "konge", "bamse"];
  const SAERSKRIVING = [
    ["Vi bakte en ___.", "sjokolade", "kake"], ["Jeg har på meg en varm ___.", "ull", "genser"], ["Vi spiste ___ til middag.", "kylling", "suppe"], ["Det er ___ på skolen.", "røyk", "forbud"], ["Jeg liker ___ på pizzaen.", "ananas", "biter"], ["Han fikk en ny ___.", "fotball", "drakt"],
    ["Vi tok ___ til byen.", "ekspress", "bussen"], ["Hun er ___ i klassen.", "tillits", "valgt"], ["Vi må kjøpe ___ til turen.", "grill", "pølser"], ["Vi møtes i ___.", "svømme", "hallen"],
  ];
  const TO_ORD = [["Jeg skal på kino ___.", "i", "dag"], ["Det koster hundre kroner ___.", "til", "sammen"], ["Kan jeg få vann ___ for melk?", "i", "stedet"], ["Vi ses ___!", "i", "morgen"], ["Hun kom ___ kveld.", "i", "går"]];
  const GRADER = [
    ["stor", "større", "størst", ["storest", "størrest", "storst"], ["storere", "størrere", "storre"]], ["liten", "mindre", "minst", ["litenst", "mindrest", "litest"], ["litenere", "minre", "minstere"]], ["god", "bedre", "best", ["godest", "bedrest", "bedst"], ["godere", "bedere", "bestere"]],
    ["ung", "yngre", "yngst", ["ungest", "yngrest", "ungst"], ["ungere", "yngere", "ungre"]], ["gammel", "eldre", "eldst", ["gamlest", "eldrest", "gammelst"], ["gamlere", "eldere", "gammelere"]], ["mange", "flere", "flest", ["mangest", "flerest", "mest"], ["mangere", "flerere", "mer"]],
    ["lang", "lengre", "lengst", ["langest", "lengrest", "langst"], ["langere", "lengere", "langre"]], ["tung", "tyngre", "tyngst", ["tungest", "tyngrest", "tungst"], ["tungere", "tyngere", "tungre"]], ["rask", "raskere", "raskest", ["raskst", "raskerest", "røskest"], ["raskre", "raskerere", "røskere"]],
    ["mye", "mer", "mest", ["myest", "merest", "flest"], ["myere", "merere", "flere"]],
  ];
  const ORDTAK = [
    ["Borte bra, men …", "hjemme best"], ["Mange bekker små …", "gjør en stor å"], ["Den som ler sist, …", "ler best"], ["Øvelse …", "gjør mester"], ["Morgenstund har …", "gull i munn"], ["Like barn …", "leker best"], ["Ingen røyk …", "uten ild"], ["Når katten er borte, …", "danser musene på bordet"],
    ["Eplet faller ikke …", "langt fra stammen"], ["Brent barn …", "skyr ilden"], ["Den som intet våger, …", "intet vinner"], ["Det er ikke gull …", "alt som glimrer"], ["Jo flere kokker, …", "jo mer søl"], ["Bedre føre var …", "enn etter snar"], ["Smi mens …", "jernet er varmt"], ["Liten tue …", "kan velte stort lass"],
  ];
  const UTTRYKK = [
    ["å ha sommerfugler i magen", "å være spent eller nervøs"], ["å tråkke i salaten", "å dumme seg ut"], ["å være på bærtur", "å ta helt feil"], ["å ta beina på nakken", "å løpe fort"], ["å få blod på tann", "å få lyst på mer"], ["å kaste inn håndkleet", "å gi opp"], ["å ha is i magen", "å være rolig og vente"],
    ["å slå to fluer i én smekk", "å få gjort to ting på en gang"], ["å gå på limpinnen", "å la seg lure"], ["å snakke rett fra levra", "å si akkurat det man mener"], ["å ha grønne fingre", "å være flink med planter"], ["å få kalde føtter", "å angre seg og ville trekke seg"], ["det er ugler i mosen", "det er noe mistenkelig"],
  ];
  // [subjekt, verbal, direkte objekt, resten]
  const LEDD = [["Hunden", "spiste", "maten", "på kjøkkenet"], ["Den gamle mannen", "kjøpte", "en avis", "i går"], ["Vi", "så", "en film", "på kino"], ["Sara", "leser", "en bok", "hver kveld"], ["Elevene", "skrev", "en fortelling", "på skolen"], ["Broren min", "vant", "løpet", "på lørdag"],
    ["Den lille katten", "fanget", "en mus", "i låven"], ["Bestemor", "bakte", "boller", "på søndag"], ["Læreren", "fortalte", "en historie", "etter lunsj"], ["Fotballaget", "spilte", "kampen", "i regnet"], ["Jeg", "mistet", "lommeboka", "på bussen"], ["Naboene", "maler", "huset", "om sommeren"]];
  const VIRKEMIDLER = {
    sammenligning: ["Han er sterk som en bjørn.", "Hun var stille som en mus.", "Håret var gult som smør.", "Hendene var kalde som is."], metafor: ["Livet er en reise.", "Rommet hans er en svinesti.", "Tiden er en tyv.", "Læreren vår er en engel."],
    besjeling: ["Vinden hvisker i trærne.", "Sola smiler til oss.", "Havet sover i natt.", "Trærne strekker armene mot himmelen."], bokstavrim: ["Blide Bente bakte boller.", "Fem flinke fiskere fisket flyndre.", "Store, sterke steiner sto ved stien.", "Mor maler mange mønstre."],
    gjentakelse: ["Han løp og løp og løp.", "Aldri, aldri, aldri mer!", "Borte, borte, borte var den."], overdrivelse: ["Jeg har sagt det en million ganger!", "Jeg kunne spist en hel hest!", "Sekken min veier hundre tonn!", "Jeg ventet i tusen år på bussen."],
  };
  const VIRKEHINT = {
    sammenligning: "Se etter ordet som: noe er likt noe annet.", metafor: "Noe blir kalt noe helt annet, uten ordet som.", besjeling: "Naturen eller en ting oppfører seg som et menneske.", bokstavrim: "Hør på den første lyden i ordene.",
    gjentakelse: "Det samme ordet kommer flere ganger.", overdrivelse: "Kan dette virkelig være sant?",
  };
  const NYNORSK = [["jeg", "eg"], ["ikke", "ikkje"], ["hva", "kva"], ["hvor", "kvar"], ["hvem", "kven"], ["hvordan", "korleis"], ["hun", "ho"], ["noe", "noko"], ["mye", "mykje"], ["uke", "veke"], ["skole", "skule"], ["melk", "mjølk"], ["en", "ein"], ["bare", "berre"], ["hvorfor", "kvifor"], ["kjærlighet", "kjærleik"], ["fra", "frå"], ["forskjell", "skilnad"]];
  const FREMMEDORD = [["demokrati", "styreform der folket bestemmer"], ["argument", "grunn for en mening"], ["alternativ", "en annen mulighet"], ["konsekvens", "det som skjer som følge av noe"], ["symbol", "tegn som står for noe annet"], ["anonym", "uten kjent navn"], ["fiksjon", "noe som er diktet opp"], ["objektiv", "saklig og nøytral"], ["tradisjon", "skikk som går i arv"],
    ["produsere", "lage eller framstille"], ["importere", "kjøpe varer fra utlandet"], ["eksportere", "selge varer til utlandet"], ["permanent", "varig"], ["illustrasjon", "bilde som hører til en tekst"], ["kronologisk", "i den rekkefølgen det skjedde"], ["repetere", "gjenta"]];
  const LESE = [
    [["Pus er en katt. Pus er svart. Hvilken farge har Pus?", "Svart", ["Hvit", "Brun", "Grå"]], ["Ola har en rød ball. Han sparker ballen til Mia. Hvem får ballen?", "Mia", ["Ola", "Pus", "Per"]], ["Det regner. Nora tar på seg støvler. Hvorfor tar hun på støvler?", "Det regner", ["Det er varmt", "Hun skal sove", "Hun er sulten"]],
      ["Per har to epler. Han gir ett til Ali. Hva gir Per bort?", "Et eple", ["En banan", "En ball", "En bok"]], ["Hunden graver i hagen. Den finner et bein. Hvor graver hunden?", "I hagen", ["På kjøkkenet", "På skolen", "I bilen"]], ["Emma er trøtt. Hun legger seg i senga. Hva skal Emma gjøre?", "Sove", ["Spise", "Bade", "Løpe"]], ["Fisken bor i vannet. Fuglen bor i treet. Hvem bor i treet?", "Fuglen", ["Fisken", "Katten", "Hunden"]]],
    [["Jonas skulle på tur. Han pakket matpakke, drikkeflaske og kart, men glemte lua. På toppen frøs han på ørene. Hva glemte Jonas?", "Lua", ["Kartet", "Matpakka", "Drikkeflaska"]], ["Biblioteket åpner klokka ti og stenger klokka fire. På søndager er det stengt. Når kan du ikke låne bøker?", "På søndager", ["Klokka elleve", "På mandager", "Klokka tre"]],
      ["Sara hadde øvd hele uka. Likevel skalv hendene da hun gikk opp på scenen. Hvordan følte Sara seg?", "Nervøs", ["Sint", "Søvnig", "Sulten"]], ["Bjørnen sover i hiet om vinteren. Før det spiser den mye for å bli tykk. Hvorfor spiser bjørnen så mye om høsten?", "For å klare seg gjennom vinteren", ["For å løpe fortere", "Fordi den kjeder seg", "For å holde seg våken"]],
      ["Det var helt stille i huset. Mamma hvisket: «Babyen har endelig sovnet.» Hvorfor hvisket mamma?", "For ikke å vekke babyen", ["Hun hadde mistet stemmen", "Hun fortalte en hemmelighet", "Hun var sint"]], ["Ahmed så på klokka, tok sekken og løp mot holdeplassen. Bussen kjørte akkurat. Hva skjedde?", "Han rakk ikke bussen", ["Han mistet sekken", "Han kom for tidlig", "Han gikk hjem for å sove"]], ["Reven går i stor bue rundt gården. Den har ikke glemt hunden som jaget den sist. Hvorfor holder reven seg unna?", "Den er redd for hunden", ["Den er mett", "Den finner ikke gården", "Den vil leke med hunden"]]],
    [["Vannet var så klart at vi kunne telle steinene på bunnen. Likevel hadde ingen lyst til å bade, for det lå fremdeles is langs kanten. Hvorfor badet de ikke?", "Vannet var for kaldt", ["Vannet var for skittent", "Vannet var for dypt", "Det var for mange steiner"]], ["«Så hyggelig at du også kom», sa Lina og himlet med øynene. Hva mener Lina egentlig?", "Hun er ikke glad for at personen kom", ["Hun er veldig glad", "Hun ser ikke personen", "Hun er overrasket og takknemlig"]],
      ["Mobilfrie skoledager gjør at elevene snakker mer sammen, mener rektor. Elevrådet er uenig og vil ha mobilen i friminuttene. Hva er de uenige om?", "Mobilbruk på skolen", ["Lengden på friminuttene", "Hvem som er rektor", "Skolemat"]], ["Bestefar la hånda på det tomme hundehalsbåndet og så lenge ut av vinduet. Hvordan har bestefar det?", "Han savner hunden", ["Han er sint på hunden", "Han leter etter en ny frakk", "Han gleder seg til tur"]],
      ["Bier flyr fra blomst til blomst etter nektar. Samtidig frakter de pollen, slik at plantene kan lage frø. Hvorfor er biene viktige for plantene?", "De frakter pollen", ["De spiser bladene", "De vanner plantene", "De planter frø i jorda"]], ["Nettsiden lovet at du kan bli rik på en uke. Det sto ikke hvem som hadde skrevet den. Hvorfor bør du være skeptisk?", "Avsenderen er ukjent", ["Teksten er for kort", "Siden er på internett", "Det står et tall der"]]],
  ];

  const STAVEHINT = { dobbel: "Si ordet høyt. Etter en kort vokal kommer det ofte to like konsonanter, etter en lang vokal bare én.", kj: "Lytt til den første lyden. Lyden i «kino» skrives ofte kj, og bare k foran i og y. Lyden i «sju» skrives ofte sj eller skj, og bare sk foran i og y.", stum: "Noen bokstaver skrives selv om vi ikke hører dem, som h i hv og hj, og d til slutt i mange ord.", ord: "Si ordet sakte, og se for deg hvordan det ser ut i en bok.", vanskelig: "Del ordet i stavelser, og sjekk én del om gangen." };
  const row = (list, hint, o) => { const [t, a, w] = fresh(list); return mcQ(t, a, w, hint, o); };
  const stave = (list, hint) => (d) => row(list, hint);
  const lese = (list) => row(list, "Les teksten én gang til, og let etter det spørsmålet handler om.", { wide: true });
  const others = (list, it, i) => shuffle(list.filter((x) => x !== it && x[i] !== it[i] && !(it[2] && x[2] === it[2]))).map((x) => x[i]);
  const par = (list, sporsmal, hint) => { const it = fresh(list), [a, b] = !it[3] && Math.random() < 0.5 ? [1, 0] : [0, 1]; return mcQ(sporsmal(it[a]), it[b], others(list, it, b), hint); };
  const motsatt = (list) => par(list, (w) => `Hva er det motsatte av «${w}»?`, "Tenk på en setning med ordet, og bytt det ut med et som betyr det stikk motsatte.");
  const synonym = (list) => par(list, (w) => `Hvilket ord betyr omtrent det samme som «${w}»?`, "Bytt ut ordet i en setning. Betyr setningen fortsatt det samme?");
  
  function rim(d) {
    const g = fresh(RIM), [a, b] = shuffle(g), ut = shuffle(RIM.filter((x) => x !== g)), start = ut.filter((x) => x[0][0] === a[0]);
    const feil = (d === 3 ? start.concat(ut) : ut).map((x) => pick(x));
    return mcQ(`Hvilket ord rimer på «${a}»?`, b, feil, "Ord som rimer, slutter likt. Si ordene høyt og hør på slutten.");
  }
  function ordklasse(klasser, d) {
    const k = pick(klasser), w = fresh(KLASSER[k]);
    if (d === 1 || Math.random() < 0.5) return mcQ(`Hvilket ord er ${k === "preposisjon" || k === "konjunksjon" ? "en" : "et"} ${k}?`, w, shuffle(klasser.concat(Object.keys(KLASSER).slice(0, 4)).filter((x, i, l) => x !== k && l.indexOf(x) === i)).slice(0, 3).map((x) => pick(KLASSER[x])), KLASSEHINT[k]);
    return mcQ(`Hvilken ordklasse er «${w}»?`, k, shuffle(Object.keys(KLASSER).slice(0, klasser.length > 3 ? 7 : 4).filter((x) => x !== k)), KLASSEHINT[k]);
  }
  function fortid(list) {
    const [na, da, feil, rest] = fresh(list);
    return mcQ(`I dag ${na} jeg${rest}. I går ___ jeg${rest}.`, da, feil, "Si setningen høyt med «i går». Noen verb får -et, -te eller -dde, andre bytter vokal.");
  }
  function flertall(d) {
    const [en, fl, feil, et] = fresh(FLERTALL[d - 1]);
    return mcQ(`${et ? "Ett" : "Én"} ${en}, mange ___.`, fl, feil, d === 1 ? "De fleste ord får -er når det er flere." : d === 2 ? "Noen korte ord er helt like når det er flere av dem." : "Noen ord bytter vokal når det er flere, som «and – ender».");
  }
  function komma() {
    const s = fresh(KOMMA), w = s.replace(",", "").split(" "), at = s.split(",")[0].split(" ").length;
    const alt = shuffle(w.map((_, i) => i).filter((i) => i > 0 && i < w.length && i !== at)).slice(0, 2).map((i) => w.slice(0, i).join(" ") + ", " + w.slice(i).join(" "));
    return mcQ("Hvor skal kommaet stå?", s, alt.concat(w.join(" ")), "Les setningen høyt. Kommaet står ofte mellom to deler som hver har sitt eget verb, og foran men, og, eller og for når de binder sammen to setninger.", { wide: true });
  }
  function setning(d) {
    if (d === 1 || Math.random() < 0.4) { const [s, t] = fresh(TEGN); return mcQ(`Hvilket tegn mangler til slutt? «${s} _»`, t, t === "?" ? [".", ","] : ["?", ","], "Spør setningen om noe? Da skal det være spørsmålstegn. Forteller den noe, skal det være punktum."); }
    const s = fresh(STOR_BOKSTAV), names = s[0] + s.slice(1).toLowerCase();
    const low = s[0].toLowerCase() + s.slice(1);
    return mcQ("Hvilken setning er riktig skrevet?", s, [names, low, s.slice(0, -1)], "En setning begynner med stor bokstav og slutter med punktum. Navn på folk, dyr og steder har også stor bokstav.", { wide: true });
  }
  function sammensatt(d) {
    if (d === 1) { const [a, b] = fresh(SAMMEN); return mcQ("Hvilket ord er satt sammen av to ord?", a + b, shuffle(ENKLE), "Se om du kan dele ordet i to deler som begge er ord."); }
    const [a, b] = fresh(SAMMEN), x = pick(SAMMEN.filter((s) => s[0] !== a)), y = pick(SAMMEN.filter((s) => s[0] !== a && s !== x));
    if (d === 2) return mcQ(`Hva får du når du setter sammen «${a}» og «${b}»?`, a + b, [b + a, a + x[1], y[0] + b], "Sett ordene etter hverandre, med det første ordet først.");
    return mcQ(`Hvilke to ord finner du i «${a + b}»?`, `${a} + ${b}`, [`${a} + ${x[1]}`, `${y[0]} + ${b}`, `${a.slice(0, -1)} + ${a.slice(-1) + b}`], "Si ordet sakte og hør hvor det første ordet slutter.");
  }
  function saerskriving(d) {
    const to = d > 1 && Math.random() < 0.4, [s, a, b] = fresh(to ? TO_ORD : SAERSKRIVING), stor = b[0].toUpperCase() + b.slice(1);
    const alt = [a + b, `${a} ${b}`, `${a}-${b}`, a + stor];
    const ok = to ? alt[1] : alt[0];
    return mcQ(`Hva er riktig? ${s}`, ok, alt.filter((x) => x !== ok), to ? "Dette er et fast uttrykk som skrives i to ord." : "Når to ord blir navnet på én ting, skrives de sammen på norsk, uten bindestrek.");
  }
  function gradboy(d) {
    const [p, k, s, fs, fk] = fresh(GRADER);
    return d < 3 || Math.random() < 0.5 ? mcQ(`${p} – ${k} – ___`, s, fs, "Den siste formen brukes når ingen har mer: «den aller …».") : mcQ(`${p} – ___ – ${s}`, k, fk, "Den midterste formen brukes når du sammenligner to: «… enn meg».");
  }
  function ledd(d) {
    const it = fresh(LEDD), [su, ve, ob, re] = it, liten = su === "Sara" ? su : su[0].toLowerCase() + su.slice(1);
    const s = d === 1 ? `${su} ${ve} ${ob} ${re}.` : `${re[0].toUpperCase() + re.slice(1)} ${ve} ${liten} ${ob}.`;
    const del = d === 1 ? [su, ve, ob, re] : [liten, ve, ob, re], i = d === 3 ? ri(0, 2) : ri(0, 1);
    return mcQ(`Hva er ${["subjektet", "verbalet", "det direkte objektet"][i]} i setningen? «${s}»`, del[i], del.filter((x) => x !== del[i]),
      ["Subjektet er den eller det som gjør noe. Finn verbet, og spør «hvem?».", "Verbalet er det som blir gjort. Se etter verbet.", "Finn subjekt og verbal først, og spør så «hva?»."][i]);
  }
  function virkemiddel(d) {
    const keys = Object.keys(VIRKEMIDLER).slice(0, 3 + d), k = pick(keys);
    return mcQ(`Hvilket språklig virkemiddel er brukt? «${fresh(VIRKEMIDLER[k])}»`, k, shuffle(keys.filter((x) => x !== k)), VIRKEHINT[k]);
  }
  const betyr = (list) => { const it = fresh(list); return mcQ(`Hva betyr «${it[0]}»?`, it[1], others(list, it, 1), "Tenk på en gang du har hørt uttrykket. Stryk først de svarene som ikke kan passe.", { wide: true }); };
  const ordtak = () => { const it = fresh(ORDTAK); return mcQ(`Hvordan slutter ordtaket? «${it[0]}»`, it[1], others(ORDTAK, it, 1), "Si begynnelsen høyt med hvert av svarene. Hva passer i mening og rytme?", { wide: true }); };
  const ogA = () => { const [s, a] = fresh(OG_A); return mcQ(s, a, [a === "å" ? "og" : "å"], "«Og» binder sammen to ting. «Å» står foran et verb: å lese, å løpe. Prøv å bytte ut med «også». Går det, er det «og»."); };
  const daNar = () => { const [s, a] = fresh(DA_NAR); return mcQ(s, a, [a === "Da" ? "Når" : "Da"], "«Den gang da, hver gang når»: da brukes om noe som skjedde én gang før. Når brukes om noe som skjer flere ganger eller kommer til å skje."); };

  return {
    skills: {
      1: [{ k: "bokstav", n: "Bokstaver og lyder" }, { k: "rim", n: "Rim" }, { k: "leseord", n: "Les ordet" }, { k: "stavelser", n: "Stavelser" }],
      2: [{ k: "rim", n: "Rim" }, { k: "skrive", n: "Skriv ordet riktig" }, { k: "setning", n: "Stor bokstav og tegn" }, { k: "motsatt", n: "Motsetninger" }, { k: "sammensatt", n: "Sammensatte ord" }, { k: "lese", n: "Les og svar" }],
      3: [{ k: "dobbel", n: "Enkel eller dobbel konsonant" }, { k: "stum", n: "Stumme bokstaver" }, { k: "flertall", n: "Én og flere" }, { k: "setning", n: "Stor bokstav og tegn" }, { k: "motsatt", n: "Motsetninger" }, { k: "lese", n: "Les og svar" }],
      4: [{ k: "kjlyd", n: "Kj, sj og skj" }, { k: "stum", n: "Stumme bokstaver" }, { k: "ordklasse", n: "Ordklasser" }, { k: "fortid", n: "Verb i fortid" }, { k: "synonym", n: "Ord som betyr det samme" }, { k: "lese", n: "Les og svar" }],
      5: [{ k: "oga", n: "Og eller å" }, { k: "vanskelig", n: "Vanskelige ord" }, { k: "ordklasse", n: "Ordklasser" }, { k: "fortid", n: "Verbbøying" }, { k: "synonym", n: "Synonymer og motsetninger" }, { k: "komma", n: "Komma" }, { k: "lese", n: "Les og svar" }],
      6: [{ k: "likeord", n: "Ord som ligner" }, { k: "gradboy", n: "Gradbøying" }, { k: "saerskriving", n: "Ett eller to ord" }, { k: "uttrykk", n: "Uttrykk og ordtak" }, { k: "ordklasse", n: "Ordklasser" }, { k: "komma", n: "Komma" }, { k: "lese", n: "Les og svar" }],
      7: [{ k: "ledd", n: "Setningsledd" }, { k: "virkemiddel", n: "Språklige virkemidler" }, { k: "fremmedord", n: "Fremmedord" }, { k: "nynorsk", n: "Nynorsk" }, { k: "saerskriving", n: "Ett eller to ord" }, { k: "uttrykk", n: "Uttrykk og ordtak" }],
    },
    gen: {
      1: {
        bokstav(d) {
          if (d < 3) {
            const [e, w] = fresh(BILDER), c = d === 1 ? w[0] : w[w.length - 1];
            return mcQ(d === 1 ? "Hvilken bokstav begynner ordet på?" : "Hvilken bokstav slutter ordet på?", c.toUpperCase(), shuffle([..."ABDEFGHIKLMNOPRSTUVØÅ"]).filter((x) => x !== c.toUpperCase()), d === 1 ? `Ordet er _${w.slice(1)}. Si det sakte. Hva hører du først?` : `Ordet er ${w.slice(0, -1)}_. Si det sakte. Hva hører du til slutt?`, { figure: wordFig(e) });
          }
          const [e, w] = fresh(KORTE), i = [...w].findIndex((c) => VOKALER.includes(c)), c = w[i];
          return mcQ(`Hvilken bokstav mangler? ${w.slice(0, i)}_${w.slice(i + 1)}`, c, shuffle(VOKALER.filter((v) => v !== c)), "Si ordet på bildet høyt og dra ut lyden.", { figure: wordFig(e) });
        },
        rim,
        leseord(d) {
          const list = d === 1 ? KORTE : BILDER, it = fresh(list), ut = shuffle(list.filter((x) => x !== it)), like = ut.filter((x) => x[1][0] === it[1][0]);
          return d === 2 ? mcQ(`Hvilket bilde passer til ordet «${it[1]}»?`, it[0], ut.map((x) => x[0]), `Ordet begynner på ${it[1][0].toUpperCase()}. Les én bokstav om gangen.`)
            : mcQ("Hvilket ord passer til bildet?", it[1], (d === 3 ? like.concat(ut) : ut).map((x) => x[1]), "Si hva du ser på bildet. Hvilken lyd begynner det på?", { figure: wordFig(it[0]) });
        },
        stavelser(d) {
          const [e, w, n] = fresh(BILDER.filter((b) => b[2] <= d + 1));
          return { kind: "num", small: true, text: `Hvor mange stavelser er det i «${w}»?`, ans: n, figure: wordFig(e), hint: "Klapp mens du sier ordet. Ett klapp for hver stavelse." };
        },
      },
      2: { rim: (d) => rim(Math.max(2, d)), skrive: stave(LETTE_ORD, STAVEHINT.ord), setning, motsatt: () => motsatt(MOTSATT[0]), sammensatt, lese: () => lese(LESE[0]) },
      3: { dobbel: stave(DOBBEL, STAVEHINT.dobbel), stum: stave(STUM, STAVEHINT.stum), flertall, setning, motsatt: (d) => motsatt(MOTSATT[d === 1 ? 0 : 1]), lese: (d) => lese(LESE[d === 1 ? 0 : 1]) },
      4: { kjlyd: stave(KJLYD, STAVEHINT.kj), stum: stave(STUM, STAVEHINT.stum), ordklasse: (d) => ordklasse(["substantiv", "verb", "adjektiv"], d), fortid: (d) => fortid(FORTID[d === 1 ? 0 : d - 1]), synonym: () => synonym(SYNONYM[0]), lese: () => lese(LESE[1]) },
      5: {
        oga: ogA, vanskelig: stave(VANSKELIGE, STAVEHINT.vanskelig), ordklasse: (d) => ordklasse(d === 1 ? ["substantiv", "verb", "adjektiv"] : ["substantiv", "verb", "adjektiv", "pronomen"], d),
        fortid: (d) => (d === 3 ? row(HAR, "Etter «har» trenger du en egen form av verbet: jeg har spist, jeg har sovet.") : fortid(FORTID[d])),
        synonym: (d) => (Math.random() < 0.5 ? synonym(SYNONYM[d === 1 ? 0 : 1]) : motsatt(MOTSATT[d === 1 ? 1 : 2])), komma, lese: (d) => lese(LESE[d === 3 ? 2 : 1]),
      },
      6: {
        likeord: (d) => (d === 1 || Math.random() < 0.6 ? row(LIKE_ORD, "Les hele setningen. Hva betyr hvert av ordene?") : daNar()), gradboy, saerskriving,
        uttrykk: (d) => (d === 1 ? betyr(UTTRYKK) : pick([() => betyr(UTTRYKK), ordtak])()), ordklasse: (d) => ordklasse(d === 1 ? ["substantiv", "verb", "adjektiv", "pronomen"] : ["adjektiv", "pronomen", "preposisjon", "konjunksjon", "adverb"], d), komma, lese: () => lese(LESE[2]),
      },
      7: {
        ledd, virkemiddel, fremmedord: () => betyr(FREMMEDORD), saerskriving: (d) => saerskriving(Math.max(2, d)), uttrykk: () => pick([() => betyr(UTTRYKK), ordtak])(),
        nynorsk: (d) => { const it = fresh(NYNORSK), til = d < 3 || Math.random() < 0.5; return mcQ(til ? `Hva heter «${it[0]}» på nynorsk?` : `Hva heter det nynorske ordet «${it[1]}» på bokmål?`, it[til ? 1 : 0], others(NYNORSK, it, til ? 1 : 0), til ? "Mange ord som begynner på hv på bokmål, begynner på kv på nynorsk." : "Si ordet høyt. Hvilket bokmålsord ligner?"); },
      },
    },
  };
})();
