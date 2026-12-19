// v1.3: Italian, Spanish and Portuguese for the command list (what people see in Discord's / menu, in their own
// Discord language). The texts inside Airi's messages stay English for now; native speakers should check these.
const D = {
  order: ['Ordina qualcosa al café ☕', 'Pide algo en el café ☕', 'Peça algo no café ☕'],
  menu: ['Il menù del café: bevande, dolci e recensioni 📜', 'La carta del café: bebidas, dulces y reseñas 📜', 'O cardápio do café: bebidas, doces e avaliações 📜'],
  cafe: ['Il café di questo server ☕', 'El café de este servidor ☕', 'O café deste servidor ☕'],
  counter: ['Il bancone del barista: ordini dal mondo, turni e turni da solo ⏱️', 'La barra del barista: pedidos del mundo, turnos y turnos en solitario ⏱️', 'O balcão do barista: pedidos do mundo, turnos e turnos solo ⏱️'],
  academy: ['L\'Accademia dei baristi: allenati con Airi per la tua licenza 🎓', 'La Academia de baristas: entrena con Airi para tu licencia 🎓', 'A Academia de baristas: treine com a Airi para a sua licença 🎓'],
  hq: ['Le sedi di Airi: l\'Accademia e la bacheca degli ordini 🏛️', 'Las sedes de Airi: la Academia y el tablón de pedidos 🏛️', 'As sedes da Airi: a Academia e o quadro de pedidos 🏛️'],
  profile: ['Il tuo profilo nel mondo di Airi 🪪', 'Tu perfil en el mundo de Airi 🪪', 'Seu perfil no mundo da Airi 🪪'],
  daily: ['La mancia giornaliera dal barattolo del café 💰', 'La propina diaria del bote del café 💰', 'A gorjeta diária do pote do café 💰'],
  collection: ['La tua collezione: 150 oggetti, set, casse e la tua tazza 📖', 'Tu colección: 150 objetos, sets, cajas y tu taza 📖', 'Sua coleção: 150 itens, conjuntos, caixas e sua caneca 📖'],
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

module.exports = { D, LOCALES, localize };
