// Generic starting data. Nothing personal belongs in this file: it is public.
// Personal setup lives in my-settings.json, which is never uploaded.

// "Store types" decide how many points a purchase earns.
// parent = the type whose rate applies when a card has no rate for this one.
// budget = the budget category a purchase of this type usually belongs to.
export const STORE_TYPES = [
  { id: 'dining', name: 'Dining', emoji: '🍽️', budget: 'eat', grid: true },
  { id: 'grocery', name: 'Groceries in-store', emoji: '🛒', budget: 'home', grid: true },
  { id: 'onlineGrocery', name: 'Online groceries', emoji: '🥬', budget: 'home', grid: true },
  { id: 'gas', name: 'Gas', emoji: '⛽', budget: 'gas', grid: true },
  { id: 'online', name: 'Amazon / online', emoji: '📦', budget: 'fun', grid: true },
  { id: 'travel', name: 'Travel', emoji: '✈️', budget: null, grid: true },
  { id: 'hotel', name: 'Hotels', emoji: '🛏️', budget: null, parent: 'travel', grid: true },
  { id: 'drugstore', name: 'Drugstore', emoji: '💊', budget: 'home', grid: true },
  { id: 'streaming', name: 'Streaming', emoji: '📺', budget: 'subs', grid: true },
  { id: 'subscriptions', name: 'Subscriptions', emoji: '🔁', budget: 'subs', grid: true },
  { id: 'other', name: 'Other', emoji: '🛍️', budget: null, grid: true },
  { id: 'travelPortal', name: 'Chase Travel', emoji: '🧳', budget: null },
  { id: 'hotelPortal', name: 'Hotel via Chase Travel', emoji: '🏨', budget: null, parent: 'travelPortal' },
  { id: 'lyft', name: 'Lyft', emoji: '🚗', budget: null, parent: 'travel' },
  { id: 'vacationHome', name: 'Airbnb / Vrbo', emoji: '🏡', budget: null, parent: 'travel' },
  { id: 'bigbox', name: 'Walmart / Target', emoji: '🏬', budget: 'home' },
  { id: 'wholesale', name: 'Warehouse club', emoji: '📦', budget: 'home' },
  { id: 'sporting', name: 'Sporting goods', emoji: '🎿', budget: 'fun' },
  { id: 'charity', name: 'Donation', emoji: '❤️', budget: 'gift' },
  { id: 'medical', name: 'Medical', emoji: '🩺', budget: 'medical' },
];

export const DEFAULT_CARDS = [
  {
    id: 'sapphire', name: 'Chase Sapphire Preferred', short: 'Sapphire', color: '#1f4e8c', network: 'Visa',
    program: 'chase', base: 1, foreignFee: 0, csv: 'chase',
    rates: [
      { type: 'travelPortal', x: 5 },
      { type: 'hotelPortal', x: 5 },
      { type: 'lyft', x: 5, until: '2027-09-30' },
      { type: 'dining', x: 3 },
      { type: 'onlineGrocery', x: 3 },
      { type: 'gas', x: 3 },
      { type: 'streaming', x: 3 },
      { type: 'vacationHome', x: 3 },
      { type: 'travel', x: 2 },
    ],
    promos: [],
  },
  {
    id: 'flex', name: 'Chase Freedom Flex', short: 'Flex', color: '#5b6b7b', network: 'Mastercard',
    program: 'chase', base: 1, foreignFee: 3, csv: 'chase',
    rates: [
      { type: 'travelPortal', x: 5 },
      { type: 'hotelPortal', x: 5 },
      { type: 'dining', x: 3 },
      { type: 'drugstore', x: 3 },
    ],
    promos: [],
    rotating: { x: 5, cap: 1500 },
  },
  {
    id: 'debit', name: 'Debit card', short: 'Debit', color: '#6e6e73', network: 'Visa',
    program: 'none', base: 0, foreignFee: null, csv: 'bank', never: true,
    rates: [], promos: [],
  },
];

// What comes with the Sapphire besides points. Dollar amounts are fine here.
export const BENEFITS = [
  { text: '$100 hotel credit', note: 'Each year, for hotels booked through Chase Travel' },
  { text: '$120 Global Entry/TSA credit' },
  { text: '$10/month DoorDash' },
  { text: '$156 Apple TV' },
  { text: '$500 purchase protection' },
];
export const BOOST = { text: 'Points worth up to 1.5x on select Chase Travel hotels and flights', dollarsPerPoint: 0.015 };
export const WELCOME = { points: 75000, spend: 5000 };

export const DEFAULT_PROGRAMS = [
  { id: 'chase', name: 'Chase points', cents: 1.0 },
  { id: 'none', name: 'No rewards', cents: 0 },
];

// Ships without limits. Limits are personal.
export const DEFAULT_BUDGETS = [
  { id: 'eat', name: 'Eating out', emoji: '🍔' },
  { id: 'gas', name: 'Gas', emoji: '⛽' },
  { id: 'home', name: 'Groceries / household', emoji: '🧺' },
  { id: 'fun', name: 'Fun / personal shopping', emoji: '🎉' },
  { id: 'gift', name: 'Gifting', emoji: '🎁' },
  { id: 'subs', name: 'Subscriptions', emoji: '🔁' },
  { id: 'social', name: 'Venmo / social', emoji: '💬' },
  { id: 'invest', name: 'Self-investing', emoji: '📚' },
  { id: 'medical', name: 'Medical', emoji: '🩺' },
  { id: 'business', name: 'Business', emoji: '💼' },
  { id: 'other', name: 'Other', emoji: '🛍️' },
];

// The store type to assume when only the budget category is known.
export const TYPE_FOR = { eat: 'dining', gas: 'gas', home: 'grocery', subs: 'subscriptions', medical: 'medical' };

// Rules. `also` = other spellings, including how it looks on a statement.
// `exact` = only when it is the whole text (for words that are too common).
// kind 'word' = something you'd type; never used to sort bank statements.
const m = (name, cat, extra = {}) => ({ name, cat, ...extra });
const w = (name, cat, extra = {}) => ({ name, cat, kind: 'word', ...extra });

export const DEFAULT_RULES = [
  // Groceries
  m('Whole Foods', 'grocery', { also: ['wholefds', 'whole foods market'] }),
  m("Trader Joe's", 'grocery'), m('Kroger', 'grocery'), m('Safeway', 'grocery'),
  m('Albertsons', 'grocery'), m('Sprouts', 'grocery', { also: ['sprouts farmers'] }), m('Aldi', 'grocery'), m('WinCo', 'grocery'),
  m('Instacart', 'onlineGrocery'), m('Amazon Fresh', 'onlineGrocery'),
  // NOT grocery stores for Chase
  m('Walmart', 'bigbox', { also: ['wal mart', 'wm supercenter', 'walmart com'] }),
  m('Target', 'bigbox', { also: ['target com'] }),
  m('Costco', 'wholesale', { also: ['costco whse'], networks: ['Visa'] }),
  m('Costco Gas', 'gas', { networks: ['Visa'], budget: 'gas' }),
  m("Sam's Club", 'wholesale', { also: ['samsclub'] }),
  // Gas
  m('Chevron', 'gas'), m('Sinclair', 'gas'), m('Shell', 'gas', { also: ['shell oil', 'shell service'] }), m('Exxon', 'gas', { also: ['exxonmobil'] }),
  m('Conoco', 'gas'), m('Phillips 66', 'gas'), m('Texaco', 'gas'), m('7-Eleven', 'gas', { also: ['7 eleven'] }), m('Circle K', 'gas'),
  m('Tesla Supercharger', 'gas'), m('ChargePoint', 'gas'), m('Electrify America', 'gas'),
  // Dining
  m('Chipotle', 'dining'), m('Five Guys', 'dining'), m("McDonald's", 'dining'), m('Chick-fil-A', 'dining'), m('Starbucks', 'dining'),
  m('Subway', 'dining'), m("Wendy's", 'dining'), m('Taco Bell', 'dining'), m('Panda Express', 'dining'), m("Domino's", 'dining'), m("Menchie's", 'dining'),
  m('In-N-Out', 'dining', { also: ['in n out'] }), m('DoorDash', 'dining', { also: ['dd doordash'] }), m('Uber Eats', 'dining'), m('Grubhub', 'dining'), m('Texas Roadhouse', 'dining'), m('Olive Garden', 'dining'),
  // Drugstores
  m('Walgreens', 'drugstore'), m('CVS', 'drugstore', { also: ['cvs pharmacy'] }), m('Rite Aid', 'drugstore'),
  // Online and shopping
  m('Amazon', 'online', { also: ['amzn', 'amazon com', 'amazon mktpl'] }),
  m('eBay', 'online'), m('Etsy', 'online'), m('Best Buy', 'other', { also: ['bestbuy'], budget: 'fun' }), m('Apple Store', 'other', { budget: 'fun' }),
  m('REI', 'sporting'), m("Dick's Sporting Goods", 'sporting', { also: ['dicks sporting'] }),
  // Travel
  m('Lyft', 'lyft'), m('Uber', 'travel', { also: ['uber trip'] }), m('Airbnb', 'vacationHome'), m('Vrbo', 'vacationHome'),
  m('Delta Air', 'travel', { also: ['delta airlines', 'delta air lines'] }), m('Southwest Airlines', 'travel', { also: ['southwes'] }), m('United Airlines', 'travel'), m('American Airlines', 'travel'),
  m('Marriott', 'hotel'), m('Hilton', 'hotel'), m('Hyatt', 'hotel'), m('Holiday Inn', 'hotel'), m('Hampton Inn', 'hotel'),
  m('Chase Travel', 'travelPortal', { also: ['cl chase travel', 'chase travel portal'] }),
  // Streaming and subscriptions
  m('Netflix', 'streaming'), m('Hulu', 'streaming'), m('Disney Plus', 'streaming', { also: ['disneyplus'] }), m('Spotify', 'streaming'), m('YouTube', 'streaming', { also: ['youtubepremium', 'google youtube'] }), m('HBO Max', 'streaming', { also: ['hbomax'] }), m('Peacock', 'streaming'), m('Apple Music', 'streaming'),
  m('Claude', 'subscriptions', { also: ['anthropic', 'claude ai'] }), m('iCloud', 'subscriptions', { also: ['apple com bill'] }),
  // Sorted by request. keepName = show the name from the file, not this one.
  m('BYU Concession', 'dining', { also: ['byu concessions'] }),
  m('Parking', 'travel', { also: ['pspt'], budget: 'other', keepName: true }),
  m('Taykus', 'other', { budget: 'fun' }),
  // People and giving
  m('Venmo', 'other', { budget: 'social' }), m('Zelle', 'other', { budget: 'social' }),
  m('American Red Cross', 'charity', { also: ['red cross'] }),
  // Words you might type
  w('gas', 'gas', { also: ['gasoline', 'fuel', 'ev charging', 'charging', 'gas station'] }),
  w('groceries', 'grocery', { also: ['grocery', 'grocery store', 'milk', 'food for home', 'supermarket'] }),
  w('online groceries', 'onlineGrocery', { also: ['online grocery', 'grocery delivery'] }),
  w('dinner', 'dining', { also: ['lunch', 'breakfast', 'restaurant', 'dining', 'eating out', 'takeout', 'fast food', 'food', 'coffee', 'soda', 'ice cream', 'pizza', 'burger', 'tacos', 'sushi', 'frozen yogurt', 'date night'] }),
  w('prescription', 'drugstore', { also: ['medicine', 'pharmacy', 'drugstore', 'vitamins'] }),
  w('doctor', 'medical', { also: ['dentist', 'copay', 'hospital', 'medical'] }),
  w('transit', 'travel', { also: ['train', 'bus', 'toll', 'taxi', 'rental car', 'car rental', 'cruise'] }),
  w('streaming', 'streaming', { also: ['tv subscription', 'music subscription'] }),
  w('subscription', 'subscriptions', { also: ['app', 'software'] }),
  w('donation', 'charity', { also: ['charity', 'donate'] }),
];

// Things that can be bought in several places. Each place gets its own best card.
const online = { label: 'Online store', cat: 'online' };
const amazon = { label: 'Amazon', cat: 'online', merchant: 'Amazon' };
export const PRODUCTS = [
  { words: ['ski boots', 'skis', 'ski', 'snowboard', 'bike', 'running shoes', 'tent', 'backpack', 'golf', 'hiking boots', 'goggles', 'helmet'], places: [online, { label: 'Sporting goods store', cat: 'sporting' }, amazon] },
  { words: ['laptop', 'macbook', 'computer', 'ipad', 'tablet', 'remarkable', 'phone', 'iphone', 'headphones', 'airpods', 'tv', 'camera', 'monitor', 'electronics'], places: [{ label: "Maker's website", cat: 'online' }, { label: 'Electronics store', cat: 'other', merchant: 'Best Buy' }, amazon] },
  { words: ['shoes', 'clothes', 'shirt', 'pants', 'jeans', 'dress', 'suit', 'jacket', 'coat', 'socks', 'hat'], places: [online, { label: 'Clothing store', cat: 'other' }, amazon] },
  { words: ['book', 'books', 'course', 'textbook'], places: [{ label: 'Bookstore', cat: 'other' }, online, amazon], budget: 'invest' },
  { words: ['furniture', 'desk', 'chair', 'mattress', 'lamp', 'couch'], places: [online, { label: 'Furniture store', cat: 'other' }, amazon] },
  { words: ['gift', 'gifts', 'present', 'flowers', 'toy', 'toys'], places: [online, { label: 'In a store', cat: 'other' }, amazon], budget: 'gift' },
  { words: ['hotel', 'hotels', 'motel', 'resort'], places: [{ label: 'Through Chase Travel', cat: 'hotelPortal' }, { label: 'Direct with the hotel', cat: 'hotel' }] },
  { words: ['flight', 'flights', 'plane ticket', 'airfare', 'airline', 'trip', 'vacation', 'travel'], places: [{ label: 'Through Chase Travel', cat: 'travelPortal' }, { label: 'Direct with the airline or site', cat: 'travel' }] },
  { words: ['paper towels', 'toilet paper', 'soap', 'laundry detergent', 'household', 'cleaning supplies'], places: [{ label: 'Grocery store', cat: 'grocery' }, { label: 'Walmart or Target', cat: 'bigbox' }, amazon], budget: 'home' },
];

export const ABROAD_WORDS = ['international', 'abroad', 'overseas', 'foreign', 'outside the us', 'mexico', 'canada', 'europe', 'bolivia', 'peru', 'brazil', 'japan', 'london', 'paris', 'spain', 'italy', 'germany', 'france', 'uk', 'england'];

// Phrases in a card issuer's quarterly announcement -> store types.
export const ROTATING_WORDS = [
  [/online grocer|grocery delivery/, ['onlineGrocery']],
  [/grocer|supermarket/, ['grocery']],
  [/dining|restaurant/, ['dining']],
  [/\bgas\b|fuel|ev charging/, ['gas']],
  [/drug ?store|pharmac/, ['drugstore']],
  [/streaming/, ['streaming']],
  [/wholesale|warehouse/, ['wholesale']],
  [/hotel/, ['hotel']],
  [/online shopping|online retail/, ['online']],
  [/sporting goods/, ['sporting']],
  [/charit|donation/, ['charity']],
  [/\btravel\b/, ['travel', 'hotel', 'lyft', 'vacationHome']],
];

export function freshState() {
  return {
    version: 1,
    cards: structuredClone(DEFAULT_CARDS),
    programs: structuredClone(DEFAULT_PROGRAMS),
    quarters: [],            // { id, start, end, text, activated }
    bonusMode: false,
    bonusCard: 'sapphire',
    bonusBy: null,           // last day to earn the welcome bonus
    nearby: true,
    budgets: DEFAULT_BUDGETS.map(b => ({ ...b, limits: [{ from: '0000-00', amount: null }], overrides: {}, items: [], archived: false })),
    limitChanges: [],        // { id, budget, date, month, from, to, reason, scope }
    rules: [],               // your own rules; they beat the built-in ones
    hiddenRules: [],
    purchases: [],
    buckets: [],             // { id, name, deposit }
    goals: [],
    lastBackup: null,
  };
}
