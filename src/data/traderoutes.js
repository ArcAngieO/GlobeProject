// Hand-curated historical trade routes drawn on the Explore globe, only when the AI chat is asked
// about one by name (see matchTradeRoute() in app.js) -- not a toggleable layer like VOYAGES/EVENTS.
// Unlike voyages.js's forensic, day-by-day ship track, these are schematic: a historical trade
// network was never a single fixed line, so every point here is `certainty:"approximate"` -- a
// well-known hub city's real location, standing in for a route that in reality branched, shifted
// over centuries, and had no single path. Don't present these as precise historical tracks; the
// `note` on each route says so plainly, and the chat reply says it too.
//
// `years` (log.md entry 45): the span the line is shown on the timeline when the VOYAGES layer is on,
// as plain numbers (BCE negative) for the code to compare against; `period` stays the prose version.
// `why` says where the numbers come from. They're approximate like the line itself, and taken from
// the route's own `period`/points rather than invented: change them together.
const TRADE_ROUTES=[
{
  id:"silk-road",
  name:"The Silk Road",
  keywords:["silk road","silk route","silk roads","marco polo route"],
  years:{from:-120,to:1453,why:"The period above: ~120 BCE to the Ottoman conquest of Constantinople (1453), the line's western terminus."},
  period:"~120 BCE – 1450s CE (overland trade peaked in the 13th–14th century, under the Mongol Empire's Pax Mongolica)",
  summary:"A network of overland caravan routes linking China to the Mediterranean, carrying silk, spices, paper and ideas (and diseases) both ways for over a thousand years. \"Silk Road\" is a 19th-century name (coined by the geographer Ferdinand von Richthofen in 1877) for a network of routes that shifted over the centuries and was never a single road.",
  note:"Shown here as one schematic line through its best-known hub cities, not a precise historical track -- the real network had many parallel and branching paths.",
  sources:[{title:"Wikipedia, \"Silk Road\"",url:"https://en.wikipedia.org/wiki/Silk_Road"}],
  points:[
    {name:"Chang'an (Xi'an), China",lat:34.27,lon:108.95,note:"Eastern terminus; capital of the Han and Tang dynasties."},
    {name:"Dunhuang, China",lat:40.14,lon:94.66,note:"Gateway to the Taklamakan Desert; site of the Mogao Buddhist cave temples."},
    {name:"Kashgar, China",lat:39.47,lon:75.99,note:"Where the northern and southern routes around the Taklamakan rejoined."},
    {name:"Samarkand, Uzbekistan",lat:39.65,lon:66.96,note:"A major Silk Road hub under successive Central Asian empires."},
    {name:"Merv (near Mary, Turkmenistan)",lat:37.60,lon:61.83,note:"Once one of the largest cities in the world; a key Central Asian oasis city."},
    {name:"Baghdad, Iraq",lat:33.31,lon:44.36,note:"Capital of the Abbasid Caliphate, a major trade and scholarship hub."},
    {name:"Antioch (Antakya, Turkey)",lat:36.20,lon:36.16,note:"A terminus linking the overland route to Mediterranean shipping."},
    {name:"Constantinople (Istanbul), Turkey",lat:41.01,lon:28.98,note:"Western terminus; the Ottoman conquest of 1453 is often cited among the reasons overland trade declined in favor of sea routes."},
  ],
},
{
  id:"spice-trade",
  name:"The Spice Trade (Indian Ocean maritime route)",
  keywords:["spice trade","spice route","spice routes","indian ocean trade","nutmeg trade","clove trade","the spice islands","moluccas"],
  years:{from:1400,to:1511,why:"The line as drawn, Malacca to Venice via Alexandria, describes the Venetian-era route: from Malacca's founding (c. 1400) to the Portuguese capture of Malacca (1511). The wider trade is far older."},
  period:"Active for well over a millennium; Portugal's sea route to India (Vasco da Gama, 1498) broke the Venetian/Arab middlemen's hold on it, and European control (Portuguese, then Dutch) peaked in the 16th–17th centuries CE",
  summary:"The maritime trade in spices -- nutmeg and cloves from a handful of small Indonesian islands, pepper from India -- that for centuries passed through Arab, Indian and Venetian middlemen before reaching Europe, and that Portugal's and the Netherlands' sea voyages were explicitly trying to seize control of.",
  note:"Shown here as one schematic line through its best-known ports, not a precise historical track -- real cargo moved in stages, through many hands and ports, not one ship end to end.",
  sources:[{title:"Wikipedia, \"Spice trade\"",url:"https://en.wikipedia.org/wiki/Spice_trade"},{title:"Wikipedia, \"Malacca Sultanate\" (founded c. 1400; captured by Portugal in 1511)",url:"https://en.wikipedia.org/wiki/Malacca_Sultanate"}],
  points:[
    {name:"Banda Islands, Maluku, Indonesia",lat:-4.53,lon:129.90,note:"The only known source of nutmeg and mace until the 19th century."},
    {name:"Malacca, Malaysia",lat:2.19,lon:102.25,note:"A chokepoint port where goods from the Spice Islands met ships bound west."},
    {name:"Calicut (Kozhikode), India",lat:11.26,lon:75.78,note:"A major pepper port on India's Malabar Coast; Vasco da Gama's destination in 1498."},
    {name:"Aden, Yemen",lat:12.78,lon:45.04,note:"Gateway to the Red Sea route toward Egypt and the Mediterranean."},
    {name:"Alexandria, Egypt",lat:31.20,lon:29.92,note:"Where spices were transferred to Venetian ships for the final leg to Europe."},
    {name:"Venice, Italy",lat:45.44,lon:12.33,note:"Held a near-monopoly on the spice trade into Europe for centuries, via its Red Sea/Alexandria connections."},
  ],
},
{
  id:"trans-saharan",
  name:"The Trans-Saharan Trade Route",
  keywords:["trans-saharan trade","trans saharan trade","saharan trade route","timbuktu trade","west african gold trade","gold-salt trade","gold salt trade"],
  years:{from:700,to:1600,why:"The period above: camel caravan trade peaked from the 8th century to the early 17th century CE."},
  period:"Trade across the Sahara is ancient, but caravan trade organized around camels peaked from the 8th century to the early 17th century CE, especially under the Mali and Songhai Empires (13th–16th century)",
  summary:"Camel caravan routes across the Sahara exchanging West African gold for North African (and ultimately European) salt and goods -- the trade that built the wealth of the Mali and Songhai Empires and made Timbuktu a center of trade and Islamic scholarship.",
  note:"Shown here as one schematic line through its best-known stops, not a precise historical track -- caravans used several parallel desert routes depending on season and politics.",
  sources:[
    {title:"Wikipedia, \"Trans-Saharan trade\"",url:"https://en.wikipedia.org/wiki/Trans-Saharan_trade"},
    {title:"The Metropolitan Museum of Art, \"The Trans-Saharan Gold Trade (7th–14th Century)\"",url:"https://www.metmuseum.org/en/essays/the-trans-saharan-gold-trade-7th-14th-century"},
  ],
  points:[
    {name:"Fez, Morocco",lat:34.03,lon:-5.00,note:"A northern terminus and major Islamic scholarly center."},
    {name:"Sijilmasa (near Rissani, Morocco)",lat:31.29,lon:-4.27,note:"The main northern staging post for caravans heading south across the desert."},
    {name:"Taghaza, Mali",lat:23.33,lon:-3.92,note:"A salt-mining settlement in the desert; its slabs of salt were carried south and traded, reportedly, for their weight in gold."},
    {name:"Timbuktu, Mali",lat:16.77,lon:-3.01,note:"A major trade and Islamic scholarship center under the Mali and Songhai Empires."},
    {name:"Gao, Mali",lat:16.27,lon:-0.04,note:"Capital of the Songhai Empire and a Niger River trade hub."},
  ],
},
];
