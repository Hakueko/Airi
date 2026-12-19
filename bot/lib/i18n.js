// v1.3: Italian, Spanish and Portuguese for the command list (what people see in Discord's / menu, in their own
// Discord language), and (#118) the first messages a player sees: the welcome, the comeback gift and the daily tip.
// Native speakers should check these.
const D = {
  order: ['Ordina qualcosa al café ☕', 'Pide algo en el café ☕', 'Peça algo no café ☕'],
  menu: ['Il menù del café: bevande, dolci e recensioni 📜', 'La carta del café: bebidas, dulces y reseñas 📜', 'O cardápio do café: bebidas, doces e avaliações 📜'],
  cafe: ['Il café di questo server ☕', 'El café de este servidor ☕', 'O café deste servidor ☕'],
  counter: ['Il bancone del barista: ordini dal mondo, turni e turni da solo ⏱️', 'La barra del barista: pedidos del mundo, turnos y turnos en solitario ⏱️', 'O balcão do barista: pedidos do mundo, turnos e turnos solo ⏱️'],
  academy: ['L\'Accademia dei baristi: allenati con Airi per la tua licenza 🎓', 'La Academia de baristas: entrena con Airi para tu licencia 🎓', 'A Academia de baristas: treine com a Airi para a sua licença 🎓'],
  hq: ['Le sedi di Airi: l\'Accademia e la bacheca degli ordini 🏛️', 'Las sedes de Airi: la Academia y el tablón de pedidos 🏛️', 'As sedes da Airi: a Academia e o quadro de pedidos 🏛️'],
  profile: ['Il tuo profilo nel mondo di Airi 🪪', 'Tu perfil en el mundo de Airi 🪪', 'Seu perfil no mundo da Airi 🪪'],
  daily: ['La mancia giornaliera dal barattolo del café 💰', 'La propina diaria del bote del café 💰', 'A gorjeta diária do pote do café 💰'],
  collection: ['La tua collezione: 166 oggetti, set, casse e la tua tazza 📖', 'Tu colección: 166 objetos, sets, cajas y tu taza 📖', 'Sua coleção: 166 itens, conjuntos, caixas e sua caneca 📖'],
  market: ['Il mercato del mondo: compra e vendi oggetti 🧺', 'El mercado del mundo: compra y vende objetos 🧺', 'O mercado do mundo: compre e venda itens 🧺'],
  trade: ['Scambia oggetti e crediti con un altro giocatore, in sicurezza 🤝', 'Intercambia objetos y créditos con otro jugador, de forma segura 🤝', 'Troque itens e créditos com outro jogador, com segurança 🤝'],
  gift: ['Regala crediti o un oggetto a qualcuno, ovunque 🎁', 'Regala créditos o un objeto a alguien, en cualquier lugar 🎁', 'Dê créditos ou um item para alguém, em qualquer lugar 🎁'],
  friends: ['I tuoi amici nel mondo di Airi 🫂', 'Tus amigos en el mundo de Airi 🫂', 'Seus amigos no mundo da Airi 🫂'],
  home: ['Il tuo café di casa: arredalo e visita quelli degli altri 🏡', 'Tu café en casa: decóralo y visita el de los demás 🏡', 'Seu café em casa: decore e visite o dos outros 🏡'],
  visit: ['Visita un altro café del mondo di Airi 🧳', 'Visita otro café del mundo de Airi 🧳', 'Visite outro café do mundo da Airi 🧳'],
  world: ['Il mondo di Airi: la Piazza, le stagioni e la Strada del mondo 🌍', 'El mundo de Airi: la Plaza, las temporadas y el Camino del mundo 🌍', 'O mundo da Airi: a Praça, as temporadas e a Estrada do mundo 🌍'],
  pet: ['Adotta, nutri e visita il tuo animaletto del café 🐾', 'Adopta, alimenta y visita a tu mascota del café 🐾', 'Adote, alimente e visite o seu pet do café 🐾'],
  errand: ['Fai una commissione di un minuto in città 🧺', 'Haz un recado de un minuto por el pueblo 🧺', 'Faça uma tarefa de um minuto pela cidade 🧺'],
  road: ['La Strada del café: livelli, capitoli e ricompense 🗺️', 'El Camino del café: niveles, capítulos y premios 🗺️', 'A Estrada do café: níveis, capítulos e prêmios 🗺️'],
  town: ['La città del café: costruisci insieme 🏘️', 'El pueblo del café: construid juntos 🏘️', 'A cidade do café: construam juntos 🏘️'],
  leaderboard: ['Le classifiche, del server o del mondo 🏆', 'Las clasificaciones, del servidor o del mundo 🏆', 'Os rankings, do servidor ou do mundo 🏆'],
  airi: ['Airi: il vostro legame, il suo diario e come chiacchiera qui ☕', 'Airi: vuestro vínculo, su diario y cómo charla aquí ☕', 'Airi: a amizade de vocês, o diário dela e como ela conversa aqui ☕'],
  help: ['Come funziona tutto ☕', 'Cómo funciona todo ☕', 'Como tudo funciona ☕'],
  settings: ['Impostazioni del server (staff) ⚙️', 'Ajustes del servidor (staff) ⚙️', 'Configurações do servidor (staff) ⚙️'],
  study: ['Studiate insieme: timer di concentrazione e pausa 📖', 'Estudiad juntos: temporizadores de concentración y descanso 📖', 'Estudem juntos: timers de foco e pausa 📖'],
  vote: ['Vota per Airi e ricevi una cassa 💌', 'Vota por Airi y recibe una caja 💌', 'Vote na Airi e ganhe uma caixa 💌'],
  tray: ['Il tuo vassoio: goditi o regala quello che hai ordinato 🍽️', 'Tu bandeja: disfruta o regala lo que pediste 🍽️', 'Sua bandeja: aproveite ou presenteie o que pediu 🍽️'],
};
const LOCALES = ['it', 'es-ES', 'pt-BR'];

// Adds description_localizations to the command JSON before it's registered
function localize(json) {
  const t = D[json.name];
  if (!t || json.type === 2 || json.type === 3) return json;
  return { ...json, description_localizations: { ...(json.description_localizations ?? {}), it: t[0].slice(0, 100), 'es-ES': t[1].slice(0, 100), 'es-419': t[1].slice(0, 100), 'pt-BR': t[2].slice(0, 100) } };
}


// Messages by Discord locale: t(interaction.locale)('key', { vars }) → text (English when there's no translation)
const M = {
  'welcome.title': ['☕ **Welcome to the Airi world, {name}!**', '☕ **Benvenuto nel mondo di Airi, {name}!**', '☕ **¡Bienvenido al mundo de Airi, {name}!**', '☕ **Bem-vindo ao mundo da Airi, {name}!**'],
  'welcome.gift': ['-# here\'s **{gift} credits** and **Your First Mug** (a keepsake with your name on it) · your wallet, pets and collection follow you to every server with Airi', '-# ecco **{gift} crediti** e **la tua prima tazza** (un ricordo col tuo nome) · portafoglio, animaletti e collezione ti seguono in ogni server con Airi', '-# aquí tienes **{gift} créditos** y **tu primera taza** (un recuerdo con tu nombre) · tu cartera, mascotas y colección te siguen a cada servidor con Airi', '-# aqui estão **{gift} créditos** e **sua primeira caneca** (uma lembrança com seu nome) · carteira, pets e coleção te seguem em todo servidor com a Airi'],
  'welcome.here': ['-# {n} people here already play: {names}', '-# {n} persone qui giocano già: {names}', '-# {n} personas de aquí ya juegan: {names}', '-# {n} pessoas daqui já jogam: {names}'],
  'welcome.try': ['-# press the button and Airi brews your first drink right now, on the house', '-# premi il pulsante e Airi ti prepara subito il primo drink, offre la casa', '-# pulsa el botón y Airi te prepara tu primera bebida ahora mismo, invita la casa', '-# aperte o botão e a Airi prepara sua primeira bebida agora, por conta da casa'],
  'welcome.button': ['Brew my first drink', 'Preparami il primo drink', 'Prepárame mi primera bebida', 'Prepare minha primeira bebida'],
  'welcome.served': ['☕ **Your first {drink}, on the house!** Airi slides it across the counter with a little heart in the foam.', '☕ **Il tuo primo {drink}, offre la casa!** Airi te lo porge con un cuoricino nella schiuma.', '☕ **¡Tu primer {drink}, invita la casa!** Airi te lo acerca con un corazoncito en la espuma.', '☕ **Seu primeiro {drink}, por conta da casa!** A Airi entrega com um coraçãozinho na espuma.'],
  'welcome.next': ['-# it\'s on your tray now · next: {order} for anything on the menu, {daily} for a tip every day, {academy} to become a barista', '-# ora è sul tuo vassoio · poi: {order} per tutto il menù, {daily} per una mancia ogni giorno, {academy} per diventare barista', '-# ya está en tu bandeja · después: {order} para todo el menú, {daily} para una propina diaria, {academy} para ser barista', '-# já está na sua bandeja · depois: {order} para todo o cardápio, {daily} para uma gorjeta por dia, {academy} para virar barista'],
  'comeback.title': ['🤍 **{name}, you\'re back!**', '🤍 **{name}, sei tornato!**', '🤍 **¡{name}, has vuelto!**', '🤍 **{name}, você voltou!**'],
  'comeback.line': ['-# Airi saved your favourite seat · you were away {days} days, so there\'s a 💌 **Vote Crate** waiting in /collection', '-# Airi ti ha tenuto il posto preferito · sei stato via {days} giorni, ti aspetta una 💌 **Cassa del voto** in /collection', '-# Airi te guardó tu sitio favorito · estuviste fuera {days} días, te espera una 💌 **Caja de voto** en /collection', '-# A Airi guardou seu lugar favorito · você ficou fora {days} dias, tem uma 💌 **Caixa de voto** te esperando em /collection'],
  'comeback.fav': ['-# "The usual? One {drink}, coming right up."', '-# "Il solito? Un {drink}, arriva subito."', '-# "¿Lo de siempre? Un {drink}, enseguida."', '-# "O de sempre? Um {drink}, saindo já."'],
  'daily.got': ['💰 **+{total} credits** · Airi slides your tip across the counter at {cafe}', '💰 **+{total} crediti** · Airi ti fa scivolare la mancia sul bancone di {cafe}', '💰 **+{total} créditos** · Airi te pasa la propina por la barra de {cafe}', '💰 **+{total} créditos** · A Airi passa sua gorjeta pelo balcão de {cafe}'],
  'daily.already': ['💰 **Already collected today**', '💰 **Già ritirata oggi**', '💰 **Ya la recogiste hoy**', '💰 **Já pegou hoje**'],
  'daily.goals': ['Today\'s goals', 'Obiettivi di oggi', 'Metas de hoy', 'Metas de hoje'],
};
const IDX = (loc) => (String(loc ?? '').startsWith('it') ? 1 : String(loc ?? '').startsWith('es') ? 2 : String(loc ?? '').startsWith('pt') ? 3 : 0);
const t = (locale) => (key, vars = {}) => String(M[key]?.[IDX(locale)] ?? M[key]?.[0] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

module.exports = { D, M, LOCALES, localize, t };
