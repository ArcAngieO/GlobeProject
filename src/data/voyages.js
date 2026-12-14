// Historical voyages drawn on the Explore globe (log.md entry 28). Hand-assembled from cited sources:
// every point carries `src` (keys into `sources`) and `certainty`:
//   "recorded"      — stated in a primary or official source (1912 inquiry records, UK legislation, survey positions)
//   "reconstructed" — a researcher's estimate from the evidence (e.g. Samuel Halpern's track analysis)
//   "approximate"   — a place's general location, or a waypoint added only so the line stays at sea; not a recorded position
// Coordinates are decimal degrees (south / west negative). 1912 notation like "41.51 N" in the Senate
// report means degrees.minutes (41°51′), and is converted that way here.
// Track `leg`: the segment arriving at that entry. "sailed" (where the ship actually went), "drift" (after the
// engines stopped, or carried by the ice), "boat" (in the lifeboats), "foot" (overland), "gap" (no positions in
// the sources: drawn faint and dashed, never as a route, and the ship marker is hidden while on it). `line:false`
// skips drawing the segment arriving at that entry, for a gap whose straight line would cross land and look like a route.
// `planned` is a separate list for a route that was never sailed.
//
// Ship marker (log.md entry 48): either `days` (a hand-written position per date, as for the Titanic), or,
// with no `days`, from the dated track points: a point's `date` (and optional `until`, for a stay) puts the
// ship exactly there on those dates; between two dated points it's placed in proportion to time along the
// track (an estimate, labelled as one). A track entry's optional `who` names whoever the marker follows from
// there on (e.g. the boat party after the ship sank). `focus` is the date/point "Near this date" jumps to;
// `shipSrc`/`shipNote` are the sources and note on the ship marker's card.
//
// Chat (log.md entry 49): a question naming one of the voyage's `keywords` is answered from this file,
// never by the AI model. `ask` picks which point the answer is about: the first entry with a word in the
// question wins (whole words, so list "sank" and "sink" separately), otherwise `focus.point`. `date` is
// where the timeline goes for that answer (default: the point's own `date`, then `focus.date`).
const VOYAGES=[
{
  id:"titanic-1912",
  name:"RMS Titanic's maiden voyage",
  ship:"RMS Titanic",
  from:{y:1912,m:4,d:10}, to:{y:1912,m:4,d:15},
  focus:{date:"1912-04-14",point:"collision"},
  keywords:["titanic","rms titanic"],
  ask:[
    {words:["wreck","wreckage","found","discovered","seabed","sea floor","seafloor","lies","rest","resting","ballard"],point:"stern",date:"1912-04-15"},
    {words:["sank","sink","sinking","sunk","went down"],point:"sinking",date:"1912-04-15"},
    {words:["distress","cqd","sos","radio","radioed","wireless","carpathia","rescue","rescued"],point:"cqd",date:"1912-04-15"},
    {words:["warning","warnings","warned","ice report","ice reports","californian"],point:"ice-californian",date:"1912-04-14"},
    {words:["iceberg","hit","struck","strike","collision","collided"],point:"collision",date:"1912-04-14"},
    {words:["new york","destination","heading","bound","arrive","arrival","pier"],point:"pier59",date:"1912-04-14"},
    {words:["cherbourg"],point:"cherbourg",date:"1912-04-10"},
    {words:["queenstown","cobh","ireland"],point:"queenstown",date:"1912-04-11"},
    {words:["southampton","depart","departed","left","leave","start","started","began","sailed from","maiden"],point:"southampton",date:"1912-04-10"}],
  shipSrc:["halpernTrack","senate"],
  shipNote:"Ship's position for the selected day, placed from the recorded and reconstructed positions along the track.",
  summary:"Southampton → Cherbourg → Queenstown → New York. Struck an iceberg at 11:40 p.m. ship's time on 14 April 1912 and sank at 2:20 a.m. on 15 April; about 1,500 people died.",
  sources:{
    botRoute:{title:"British Wreck Commissioner's Inquiry report, \"Route Followed\" (Titanic Inquiry Project)",url:"https://www.titanicinquiry.org/BOTInq/BOTReport/botRepRoute.php"},
    boxhallBOT:{title:"Boxhall, British Inquiry day 13, Q15315–16 (course altered 5.50 p.m., S. 86 W. true) and Q15389/Q15642 (CQD position)",url:"https://www.titanicinquiry.org/BOTInq/BOTInq13Boxhall01.php"},
    boxhallUS:{title:"Boxhall, US Senate Inquiry day 3: \"Forty-one, forty-six, north; fifty, fourteen west\"",url:"https://www.titanicinquiry.org/USInq/AmInq03Boxhall04.php"},
    lightoller:{title:"Lightoller, British Inquiry day 11, Q13498–99 (\"S. 86 W.\" true)",url:"https://www.titanicinquiry.org/BOTInq/BOTInq11Lightoller01.php"},
    senate:{title:"US Senate Inquiry report, \"The Voyage\" (daily runs 464/519/546 nmi; ice warnings)",url:"https://www.titanicinquiry.org/USInq/USReport/AmInqRep04.php"},
    halpernTrack:{title:"Samuel Halpern, \"Eleven Hours and 40 Minutes\" (reconstructed track; noon 14 April; 5:50 p.m. turn; 7:30 p.m. fix)",url:"http://www.titanicology.com/GroundTrack.htm"},
    halpernNoon12:{title:"Samuel Halpern, \"Working Them Up\" (approximate noon position 12 April)",url:"http://titanicology.com/WorkingThemUp.htm"},
    halpernCollision:{title:"Samuel Halpern, \"Collision Point\" (collision and stopping point; Ballard's wreck positions; MAIB 1992 estimate)",url:"http://www.glts.org/articles/halpern/collision_point.html"},
    ukOrder:{title:"The Protection of Wrecks (RMS Titanic) Order 2003, article 3 (designated area: 1 km around 41° 43·84′N 49° 57·23′W)",url:"https://www.legislation.gov.uk/uksi/2003/2496/article/3/made"},
    wikiWreck:{title:"Wikipedia, \"Wreck of the Titanic\"",url:"https://en.wikipedia.org/wiki/Wreck_of_the_Titanic"},
    wikidata:{title:"Wikidata Q25173 (RMS Titanic), coordinate location",url:"https://www.wikidata.org/wiki/Q25173"},
    wikiSinking:{title:"Wikipedia, \"Sinking of the Titanic\" (itinerary and times)",url:"https://en.wikipedia.org/wiki/Sinking_of_the_Titanic"},
    noaa:{title:"NOAA, RMS Titanic (depth about 3,800 m; protection)",url:"https://www.noaa.gov/rms-titanic"},
    wikiSouthampton:{title:"Wikipedia, \"Port of Southampton\"",url:"https://en.wikipedia.org/wiki/Port_of_Southampton"},
    wikiCherbourg:{title:"Wikipedia, \"Cherbourg Harbour\"",url:"https://en.wikipedia.org/wiki/Cherbourg_Harbour"},
    wikiRoches:{title:"Wikipedia, \"Roche's Point Lighthouse\"",url:"https://en.wikipedia.org/wiki/Roche%27s_Point_Lighthouse"},
    wikiFastnet:{title:"Wikipedia, \"Fastnet Lighthouse\"",url:"https://en.wikipedia.org/wiki/Fastnet_Lighthouse"},
    wikiNantucket:{title:"Wikipedia, \"Lightship Nantucket\"",url:"https://en.wikipedia.org/wiki/Lightship_Nantucket"},
    wikiAmbrose:{title:"Wikipedia, \"Ambrose Light\"",url:"https://en.wikipedia.org/wiki/Ambrose_Light"},
    wikiChelsea:{title:"Wikipedia, \"Chelsea Piers\" (White Star Line Pier 59)",url:"https://en.wikipedia.org/wiki/Chelsea_Piers"},
  },
  // the line on the globe, in order
  track:[
    {ref:"southampton",leg:"sailed"},
    {lat:50.667,lon:-0.95,leg:"sailed",approx:true,note:"via the Solent and Spithead, east of the Isle of Wight (approximate)"},
    {ref:"cherbourg",leg:"sailed"},
    {lat:49.95,lon:-5.95,leg:"sailed",approx:true,note:"round Land's End (approximate)"},
    {ref:"queenstown",leg:"sailed"},
    {lat:51.55,lon:-8.53,leg:"sailed",approx:true,note:"off the Old Head of Kinsale (approximate)"},
    {lat:51.48,lon:-8.95,leg:"sailed",approx:true,note:"off Galley Head (approximate)"},
    {ref:"fastnet",leg:"sailed"},
    {ref:"noon12",leg:"sailed"},
    {ref:"noon14",leg:"sailed"},
    {ref:"turn",leg:"sailed"},
    {ref:"fix730",leg:"sailed"},
    {ref:"collision",leg:"sailed"},
    {ref:"stop",leg:"sailed"},
    {ref:"sinking",leg:"drift"},
  ],
  planned:[ // the rest of the intended route, from the collision
    {ref:"collision"},
    {ref:"nantucket"},
    {ref:"ambrose"},
    {ref:"pier59"},
  ],
  points:[
    {id:"southampton",kind:"port",name:"Southampton",lat:50.8965,lon:-1.3968,when:"Departed shortly after noon, 10 April 1912",certainty:"approximate",note:"Port of Southampton (the general port position, not the exact berth).",src:["wikiSouthampton","wikiSinking","botRoute"]},
    {id:"cherbourg",kind:"port",name:"Cherbourg",lat:49.659072,lon:-1.611729,when:"Evening of 10 April 1912",certainty:"approximate",note:"Called at Cherbourg Harbour; passengers came out on the tenders Nomadic and Traffic.",src:["wikiCherbourg","wikiSinking"]},
    {id:"queenstown",kind:"port",name:"Queenstown (Cobh)",lat:51.793,lon:-8.2546,when:"Around midday 11 April 1912; sailed in the afternoon",certainty:"approximate",note:"Anchored off Roche's Point at the mouth of Cork Harbour; the marker is the lighthouse position. Her last port of call.",src:["wikiRoches","wikiSinking","botRoute"]},
    {id:"fastnet",kind:"waypoint",name:"Fastnet Light",lat:51.39328,lon:-9.60494,when:"11 April 1912",certainty:"recorded",note:"Start of the Outward Southern Track: a great circle from the Fastnet Light to 42° N 47° W.",src:["botRoute","wikiFastnet"]},
    {id:"noon12",kind:"position",name:"Noon, 12 April",lat:50.1,lon:-20.7167,when:"Noon, 12 April 1912",certainty:"reconstructed",note:"Approximate noon position (50° 06′ N, 20° 43′ W). Day's run to noon: 464 nmi per the US Senate report, 484 per Halpern.",src:["halpernNoon12","senate"]},
    {id:"noon14",kind:"position",name:"Noon, 14 April",lat:43.0283,lon:-44.5233,when:"Noon, 14 April 1912",certainty:"reconstructed",note:"43° 01.7′ N, 44° 31.4′ W, about 126 nmi before the Corner. Day's run: 546 nmi.",src:["halpernTrack","senate"]},
    {id:"corner",kind:"waypoint",name:"\"The Corner\" (42° N 47° W)",lat:42,lon:-47,when:"Planned turning point",certainty:"recorded",note:"The turning point of the Outward Southern Track, where ships turned for New York.",src:["botRoute","boxhallBOT"]},
    {id:"turn",kind:"position",name:"Course altered, 5:50 p.m.",lat:41.9333,lon:-47.0667,when:"5:50 p.m. ship's time, 14 April 1912",certainty:"reconstructed",note:"\"The course was altered at 5.50\" to S. 86 W. true (Boxhall; Lightoller). Position 41° 56′ N, 47° 04′ W from Halpern's reconstruction.",src:["boxhallBOT","lightoller","halpernTrack"]},
    {id:"fix730",kind:"position",name:"Star sight, 7:30 p.m.",lat:41.875,lon:-47.9,when:"7:30 p.m. ship's time, 14 April 1912",certainty:"reconstructed",note:"Lightoller's stellar fix, as reconstructed (41° 52.5′ N, 47° 54′ W). Boxhall worked the CQD position forward from it.",src:["halpernTrack","boxhallBOT"]},
    {id:"ice-baltic",kind:"ice",name:"Ice reported by the Baltic",lat:41.85,lon:-49.8667,when:"Warning received 14 April 1912",certainty:"recorded",note:"\"latitude 41.51 north, longitude 49.52 west\" (41° 51′ N, 49° 52′ W): icebergs and field ice.",src:["senate"]},
    {id:"ice-californian",kind:"ice",name:"Ice reported by the Californian",lat:42.05,lon:-49.15,when:"Warning sent 14 April 1912",certainty:"recorded",note:"\"Latitude 42.3 north, longitude 49.9 west. Three large bergs 5 miles to southward of us.\" About 19 miles north of the track.",src:["senate"]},
    {id:"ice-amerika",kind:"ice",name:"Ice reported by the Amerika",lat:41.45,lon:-50.1333,when:"Warning relayed 14 April 1912",certainty:"recorded",note:"\"41.27 N., 50.8 W.\" (41° 27′ N, 50° 08′ W), about 19 miles south of the course.",src:["senate"]},
    {id:"collision",kind:"collision",name:"Iceberg collision (estimated)",lat:41.7583,lon:-49.9167,when:"11:40 p.m. ship's time, 14 April 1912 (about 02:38 GMT, 15 April)",certainty:"reconstructed",note:"No collision position was ever recorded. Halpern's estimate: 41° 45.5′ N, 49° 55′ W, worked back from the wreck. The UK MAIB's 1992 estimate is about 1.5 nmi further north (41° 47′ N, 49° 55′ W).",src:["halpernCollision"]},
    {id:"stop",kind:"position",name:"Where she stopped",lat:41.7667,lon:-49.9333,when:"Shortly after midnight, 15 April 1912",certainty:"reconstructed",note:"41° 46′ N, 49° 56′ W. She then drifted south with the current while sinking.",src:["halpernCollision"]},
    {id:"cqd",kind:"cqd",name:"Distress position radioed (CQD)",lat:41.7667,lon:-50.2333,when:"Sent about 00:15, 15 April 1912",certainty:"recorded",note:"\"Forty-one, forty-six, north; fifty, fourteen west\" (Boxhall), worked up from the 7:30 p.m. fix at an assumed 22 knots. About 13 nmi west of where she really was; the Carpathia still found the lifeboats.",src:["boxhallUS","boxhallBOT"]},
    {id:"sinking",kind:"wreck",name:"Sinking point (boiler field)",lat:41.72556,lon:-49.94694,when:"Sank 2:20 a.m. ship's time, 15 April 1912",certainty:"recorded",note:"41° 43′ 32″ N, 49° 56′ 49″ W: centre of the boiler field, where she broke apart (Ballard's survey position). Depth about 3,800 m.",src:["halpernCollision","wikiWreck","noaa"]},
    {id:"stern",kind:"wreck",name:"Wreck: stern section",lat:41.72667,lon:-49.94833,when:"On the seabed since 15 April 1912; found 1 September 1985",certainty:"recorded",note:"41° 43.6′ N, 49° 56.9′ W (Ballard's position, as quoted in the MAIB's 1992 report). The stern is about 105 m long and badly broken up.",src:["halpernCollision","wikiWreck"]},
    {id:"bow",kind:"wreck",name:"Wreck: bow section (probable)",lat:41.7325,lon:-49.94694,when:"On the seabed since 15 April 1912; found 1 September 1985",certainty:"approximate",note:"41° 43′ 57″ N, 49° 56′ 49″ W: the position published on Wikidata and Wikipedia, which doesn't say which part of the ship it marks. It sits about 750 m north of the stern, matching the ~600 m bow–stern gap, so it's probably the bow. The bow is about 140 m long and largely intact.",src:["wikidata","wikiWreck"]},
    {id:"ukzone",kind:"zone",name:"Protected wreck site (UK)",lat:41.73067,lon:-49.95383,radiusKm:1,when:"Designated 2003",certainty:"recorded",note:"The UK's designated area: everything within 1 km of 41° 43·84′ N, 49° 57·23′ W. The wreck is also protected under the UK–US international agreement (in force 2019) and, since 2012, UNESCO's underwater heritage convention.",src:["ukOrder","noaa","wikiWreck"]},
    {id:"nantucket",kind:"planned",name:"Nantucket lightship (planned)",lat:40.61722,lon:-69.61833,when:"Never reached",certainty:"approximate",note:"The route passed just south of the Nantucket Shoals lightship before New York (lightship station shown).",src:["botRoute","wikiNantucket"]},
    {id:"ambrose",kind:"planned",name:"Ambrose Channel (planned)",lat:40.45,lon:-73.8,when:"Never reached",certainty:"approximate",note:"Approach to New York Harbor (Ambrose Light position shown; the 1912 lightship station was nearby).",src:["wikiAmbrose"]},
    {id:"pier59",kind:"planned",name:"New York, Pier 59 (planned)",lat:40.74667,lon:-74.01028,when:"Due about 17 April 1912; never reached",certainty:"approximate",note:"White Star Line Pier 59, Chelsea Piers. The Carpathia landed Titanic's lifeboats here (complex position shown).",src:["wikiChelsea"]},
  ],
  // where to put the ship marker for each day of the voyage
  days:[
    {date:"1912-04-10",ref:"cherbourg",label:"Evening of 10 April: off Cherbourg"},
    {date:"1912-04-11",ref:"queenstown",label:"11 April: off Queenstown"},
    {date:"1912-04-12",ref:"noon12",label:"Noon, 12 April (reconstructed)"},
    {date:"1912-04-13",along:{from:"noon12",nm:519},label:"Noon, 13 April (estimated from the 519 nmi day's run)"},
    {date:"1912-04-14",ref:"noon14",label:"Noon, 14 April (reconstructed)"},
    {date:"1912-04-15",ref:"sinking",label:"15 April: sank at 2:20 a.m."},
  ],
},
{
 id: "endurance-1914",
 name: "Shackleton's Endurance expedition",
 ship: "Endurance",
 from: {
  y: 1914,
  m: 8,
  d: 8
 },
 to: {
  y: 1916,
  m: 5,
  d: 20
 },
 focus: {
  date: "1915-11-21",
  point: "sinking"
 },
 keywords: ["endurance expedition","the endurance","endurance ship","ship endurance","shackleton","shackletons","imperial trans antarctic","trans antarctic expedition","james caird","elephant island","worsley"],
 ask: [
  {words:["wreck","wreckage","found","discovered","seabed","sea floor","seafloor","lies","rest","resting","2022","endurance22"],point:"wreck"},
  {words:["sank","sink","sinking","sunk","went down"],point:"sinking"},
  {words:["abandon","abandoned","crushed","crush"],point:"abandon"},
  {words:["trapped","stuck","beset","frozen","froze","ice","pack"],point:"beset"},
  {words:["elephant island","point wild","cape valentine","rescue","rescued","yelcho"],point:"pointwild"},
  {words:["james caird","boat journey","open boat","boat","boats","king haakon"],point:"kinghaakon"},
  {words:["south georgia","stromness","crossing","crossed","walk","walked","mountains"],point:"stromness"},
  {words:["grytviken","whaling station"],point:"grytviken"},
  {words:["buenos aires"],point:"buenosaires"},
  {words:["plymouth","depart","departed","left","leave","start","started","began"],point:"plymouth"}],
 summary: "Plymouth → Buenos Aires → South Georgia → the Weddell Sea. Trapped in the pack ice on 19 January 1915, crushed and abandoned on 27 October, sank on 21 November 1915; all 28 men survived after the boat journeys to Elephant Island and South Georgia.",
 shipNote: "Placed on the track for the selected date: at a logged position on its own date, otherwise in proportion between the two nearest dated positions (an estimate). Hidden where the sources give no positions.",
 sources: {
  south: {
   title: "Ernest Shackleton, South (1919), Project Gutenberg #5199: noon positions, chapters I–IV, IX",
   url: "https://www.gutenberg.org/ebooks/5199"
  },
  wp047: {
   title: "Antarctic Treaty paper ATCM44 WP047 (UK and South Africa, 2022): wreck found 5 March 2022 at 3,008 m, 68°44′21″S 52°19′47″W",
   url: "https://documents.ats.aq/ATCM44/wp/ATCM44_wp047_e.docx"
  },
  bsNav2019: {
   title: "Bergman & Stuart (2019), \"Navigation on Shackleton's voyage to Antarctica\", Records of the Canterbury Museum 33 (Worsley's log, Aug 1914 – Jan 1915)",
   url: "https://cms.canterburymuseum.com/assets/Navigation-on-Shackletons-voyage-to-Antarctica.pdf"
  },
  bsIce2018: {
   title: "Bergman & Stuart (2018), \"Navigation of the Shackleton Expedition on the Weddell Sea pack ice\", Records of the Canterbury Museum 32 (log transcripts; 7–13 April 1916 positions)",
   url: "https://cms.canterburymuseum.com/assets/Navigation-of-the-Shackleton-Expedition-on-the-Weddell-Sea-pack-ice.pdf"
  },
  bsCaird2018: {
   title: "Bergman, Huxtable, Morris & Stuart (2018), \"Navigation of the James Caird on the Shackleton Expedition\", Records of the Canterbury Museum 32 (full James Caird log)",
   url: "https://cms.canterburymuseum.com/assets/Navigation-of-the-James-Caird-on-the-Shackleton-Expedition.pdf"
  },
  bsLocation2018: {
   title: "Bergman & Stuart (2018), \"On the Location of Shackleton's Vessel Endurance\", Journal of Navigation 72(2)",
   url: "https://doi.org/10.1017/S0373463318000619"
  },
  jamesLong: {
   title: "South, Appendix I (R. W. James): longitudes had no chronometer check until June 1915, when an error of about a degree was found",
   url: "https://www.gutenberg.org/ebooks/5199"
  },
  wikiPlymouth: {
   title: "Wikipedia, \"Plymouth Sound\"",
   url: "https://en.wikipedia.org/wiki/Plymouth_Sound"
  },
  wikiBuenosAires: {
   title: "Wikipedia, \"Port of Buenos Aires\"",
   url: "https://en.wikipedia.org/wiki/Port_of_Buenos_Aires"
  },
  wikiGrytviken: {
   title: "Wikipedia, \"Grytviken\"",
   url: "https://en.wikipedia.org/wiki/Grytviken"
  },
  wikiCapeValentine: {
   title: "Wikipedia, \"Cape Valentine\" (USGS GNIS position)",
   url: "https://en.wikipedia.org/wiki/Cape_Valentine"
  },
  wikiPointWild: {
   title: "Wikipedia, \"Point Wild\" (Antarctic Treaty Historic Site 53)",
   url: "https://en.wikipedia.org/wiki/Point_Wild"
  },
  wikiKingHaakon: {
   title: "Wikipedia, \"King Haakon Bay\"",
   url: "https://en.wikipedia.org/wiki/King_Haakon_Bay"
  },
  wikiStromness: {
   title: "Wikipedia, \"Stromness, South Georgia\"",
   url: "https://en.wikipedia.org/wiki/Stromness,_South_Georgia"
  }
 },
 track: [
  {
   ref: "plymouth",
   leg: "sailed",
   who: "Endurance"
  },
  {
   ref: "scilly",
   leg: "sailed"
  },
  {
   ref: "buenosaires",
   leg: "gap",
   line: false
  },
  {
   ref: "grytviken",
   leg: "gap"
  },
  {
   ref: "cooper",
   leg: "sailed"
  },
  {
   ref: "d1209",
   leg: "sailed"
  },
  {
   ref: "d1210",
   leg: "sailed"
  },
  {
   ref: "pack",
   leg: "sailed"
  },
  {
   ref: "d1212",
   leg: "sailed"
  },
  {
   ref: "d1215",
   leg: "sailed"
  },
  {
   ref: "d1217",
   leg: "sailed"
  },
  {
   ref: "d1220",
   leg: "sailed"
  },
  {
   ref: "d1224",
   leg: "sailed"
  },
  {
   ref: "d1226",
   leg: "sailed"
  },
  {
   ref: "d1231",
   leg: "sailed"
  },
  {
   ref: "d0102",
   leg: "sailed"
  },
  {
   ref: "d0103",
   leg: "sailed"
  },
  {
   ref: "d0105",
   leg: "sailed"
  },
  {
   ref: "d0108",
   leg: "sailed"
  },
  {
   ref: "d0110",
   leg: "sailed"
  },
  {
   ref: "d0111",
   leg: "sailed"
  },
  {
   ref: "d0114",
   leg: "sailed"
  },
  {
   ref: "d0116",
   leg: "sailed"
  },
  {
   ref: "beset",
   leg: "sailed"
  },
  {
   ref: "d0207",
   leg: "drift",
   who: "Endurance (beset, drifting with the pack)"
  },
  {
   ref: "d0222",
   leg: "drift"
  },
  {
   ref: "d0314",
   leg: "drift"
  },
  {
   ref: "d0319",
   leg: "drift"
  },
  {
   ref: "d0502",
   leg: "drift"
  },
  {
   ref: "d0704",
   leg: "drift"
  },
  {
   ref: "d0801",
   leg: "drift"
  },
  {
   ref: "d0808",
   leg: "drift"
  },
  {
   ref: "d1003",
   leg: "drift"
  },
  {
   ref: "d1010",
   leg: "drift"
  },
  {
   ref: "d1018",
   leg: "drift"
  },
  {
   ref: "d1024",
   leg: "drift"
  },
  {
   ref: "abandon",
   leg: "drift"
  },
  {
   ref: "sinking",
   leg: "drift",
   who: "The ship's company, camped on the drifting ice"
  },
  {
   ref: "d0407",
   leg: "gap"
  },
  {
   ref: "d0408",
   leg: "drift"
  },
  {
   ref: "launch",
   leg: "drift"
  },
  {
   ref: "d0412",
   leg: "boat",
   who: "The three boats"
  },
  {
   ref: "d0413",
   leg: "boat"
  },
  {
   ref: "capevalentine",
   leg: "boat"
  },
  {
   ref: "pointwild",
   leg: "boat",
   who: "The 28 men, on Elephant Island"
  },
  {
   ref: "c0425",
   leg: "boat",
   who: "James Caird (6 men)"
  },
  {
   ref: "c0426",
   leg: "boat"
  },
  {
   ref: "c0428",
   leg: "boat"
  },
  {
   ref: "c0429",
   leg: "boat"
  },
  {
   ref: "c0430",
   leg: "boat"
  },
  {
   ref: "c0501",
   leg: "boat"
  },
  {
   ref: "c0502",
   leg: "boat"
  },
  {
   ref: "c0503",
   leg: "boat"
  },
  {
   ref: "c0504",
   leg: "boat"
  },
  {
   ref: "c0505",
   leg: "boat"
  },
  {
   ref: "c0506",
   leg: "boat"
  },
  {
   ref: "c0507",
   leg: "boat"
  },
  {
   ref: "kinghaakon",
   leg: "boat"
  },
  {
   ref: "stromness",
   leg: "foot",
   who: "Shackleton, Worsley and Crean (on foot)"
  }
 ],
 points: [
  {
   id: "plymouth",
   kind: "port",
   name: "Plymouth",
   lat: 50.35,
   lon: -4.14,
   date: "1914-08-08",
   when: "Sailed 8 August 1914",
   certainty: "approximate",
   note: "Plymouth Sound (general position). \"Left Plymouth Noon Aug: 8th\" (Worsley's log).",
   src: [
    "south",
    "bsNav2019",
    "wikiPlymouth"
   ]
  },
  {
   id: "scilly",
   kind: "position",
   name: "Off the Isles of Scilly",
   lat: 48.46667,
   lon: -6.93333,
   date: "1914-08-10",
   when: "10:35 a.m., 10 August 1914",
   certainty: "recorded",
   note: "Worsley's log: 48°28′N 6°56′W.",
   src: [
    "bsNav2019"
   ]
  },
  {
   id: "buenosaires",
   kind: "port",
   name: "Buenos Aires",
   lat: -34.6,
   lon: -58.37,
   date: "1914-10-26",
   when: "Sailed for South Georgia 26 October 1914",
   certainty: "approximate",
   note: "General port position. No source found gives the ship's positions between the Isles of Scilly and Buenos Aires, or on to South Georgia. The leg from the Isles of Scilly isn't drawn at all (a straight line would cross Brazil); the leg on to South Georgia is a faint dashed line, not a route.",
   src: [
    "south",
    "wikiBuenosAires"
   ]
  },
  {
   id: "grytviken",
   kind: "port",
   name: "Grytviken, South Georgia",
   lat: -54.2814,
   lon: -36.5081,
   date: "1914-11-05",
   until: "1914-12-05",
   when: "Arrived 5 November 1914; sailed 5 December 1914",
   certainty: "approximate",
   note: "The whaling station (modern position). \"The Endurance reached South Georgia on November 5, 1914\" (South, Appendix).",
   src: [
    "south",
    "wikiGrytviken"
   ]
  },
  {
   id: "cooper",
   kind: "waypoint",
   name: "Off Cooper Island",
   lat: -54.76667,
   lon: -35.53333,
   when: "5 December 1914",
   certainty: "approximate",
   note: "Worsley's log works out its course from Cooper Island, at the south-east end of South Georgia. South's first noon latitude after leaving was 57°26′S on 7 December (no longitude given).",
   src: [
    "bsNav2019"
   ]
  },
  {
   id: "d1209",
   kind: "position",
   name: "Edge of the pack ice",
   lat: -58.45,
   lon: -22.13333,
   date: "1914-12-09",
   when: "4:30 p.m., 9 December 1914",
   certainty: "recorded",
   note: "\"edge of pack-ice in lat. 58° 27´ S., long. 22° 08´ W.\"",
   src: [
    "south"
   ]
  },
  {
   id: "d1210",
   kind: "position",
   name: "Noon position",
   lat: -58.46667,
   lon: -20.46667,
   date: "1914-12-10",
   when: "Noon, 10 December 1914",
   certainty: "recorded",
   note: "South, chapter I.",
   src: [
    "south"
   ]
  },
  {
   id: "pack",
   kind: "ice",
   name: "Entered the pack ice",
   lat: -59.76667,
   lon: -18.36667,
   date: "1914-12-11",
   when: "8 a.m., 11 December 1914",
   certainty: "recorded",
   note: "\"we entered the pack in lat. 59° 46´ S., long. 18° 22´ W.\"",
   src: [
    "south"
   ]
  },
  {
   id: "d1212",
   kind: "position",
   name: "Noon position",
   lat: -60.43333,
   lon: -17.96667,
   date: "1914-12-12",
   when: "Noon, 12 December 1914",
   certainty: "recorded",
   note: "South, chapter I.",
   src: [
    "south"
   ]
  },
  {
   id: "d1215",
   kind: "position",
   name: "Hove to in a gale",
   lat: -61.51667,
   lon: -18.2,
   date: "1914-12-15",
   when: "Noon, about 15 December 1914 (date inferred from the narrative)",
   certainty: "recorded",
   note: "Position from South, chapter I; the book doesn't state the date of this noon position explicitly.",
   src: [
    "south"
   ]
  },
  {
   id: "d1217",
   kind: "position",
   name: "Noon position",
   lat: -62.21667,
   lon: -18.88333,
   date: "1914-12-17",
   when: "Noon, 17 December 1914",
   certainty: "recorded",
   note: "South, chapter I.",
   src: [
    "south"
   ]
  },
  {
   id: "d1220",
   kind: "position",
   name: "Moored to a floe",
   lat: -62.7,
   lon: -17.9,
   date: "1914-12-20",
   when: "Noon, about 20 December 1914 (date inferred from the narrative)",
   certainty: "recorded",
   note: "Position from South, chapter I; date inferred.",
   src: [
    "south"
   ]
  },
  {
   id: "d1224",
   kind: "position",
   name: "Christmas Eve",
   lat: -64.53333,
   lon: -17.28333,
   date: "1914-12-24",
   when: "Noon, 24 December 1914",
   certainty: "recorded",
   note: "South, chapter I.",
   src: [
    "south"
   ]
  },
  {
   id: "d1226",
   kind: "position",
   name: "Noon position",
   lat: -65.71667,
   lon: -17.6,
   date: "1914-12-26",
   when: "Noon, 26 December 1914",
   certainty: "recorded",
   note: "South, chapter I.",
   src: [
    "south"
   ]
  },
  {
   id: "d1231",
   kind: "position",
   name: "New Year's Eve",
   lat: -66.78333,
   lon: -15.86667,
   date: "1914-12-31",
   when: "Noon, 31 December 1914",
   certainty: "recorded",
   note: "South, chapter I.",
   src: [
    "south"
   ]
  },
  {
   id: "d0102",
   kind: "position",
   name: "Noon position",
   lat: -69.81667,
   lon: -15.7,
   date: "1915-01-02",
   when: "Noon, 2 January 1915",
   certainty: "recorded",
   note: "South, chapter II.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0103",
   kind: "position",
   name: "Fast to a floe beside a berg",
   lat: -69.98333,
   lon: -17.51667,
   date: "1915-01-03",
   when: "3 January 1915",
   certainty: "recorded",
   note: "South, chapter II.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0105",
   kind: "position",
   name: "Noon position",
   lat: -70.46667,
   lon: -20.26667,
   date: "1915-01-05",
   when: "Noon, about 5 January 1915 (date inferred from the narrative)",
   certainty: "recorded",
   note: "Position from South, chapter II; date inferred.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0108",
   kind: "position",
   name: "Noon position",
   lat: -70,
   lon: -19.15,
   date: "1915-01-08",
   when: "Noon, 8 January 1915",
   certainty: "recorded",
   note: "South, chapter II.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0110",
   kind: "position",
   name: "Off Coats Land",
   lat: -72.03333,
   lon: -16.11667,
   date: "1915-01-10",
   when: "Noon, 10 January 1915",
   certainty: "recorded",
   note: "South, chapter II.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0111",
   kind: "position",
   name: "Along the ice barrier",
   lat: -73.21667,
   lon: -20.71667,
   date: "1915-01-11",
   when: "Noon, 11 January 1915",
   certainty: "recorded",
   note: "South, chapter II.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0114",
   kind: "position",
   name: "Noon position",
   lat: -74.15,
   lon: -27.26667,
   date: "1915-01-14",
   when: "Noon, 14 January 1915",
   certainty: "recorded",
   note: "South, chapter II.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0116",
   kind: "position",
   name: "Off a great glacier",
   lat: -76.45,
   lon: -28.85,
   date: "1915-01-16",
   when: "Noon, about 16 January 1915 (date inferred from the narrative)",
   certainty: "recorded",
   note: "Position from South, chapter II; date inferred.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "beset",
   kind: "beset",
   name: "Beset: trapped in the ice",
   lat: -76.56667,
   lon: -31.5,
   date: "1915-01-19",
   when: "Morning, 19 January 1915",
   certainty: "recorded",
   note: "\"Our position on the morning of the 19th was lat. 76° 34´ S., long. 31° 30´ W.\" (chapter II). The same book's whaling appendix says \"about\" 37°30′W, which doesn't fit the track and looks like an error. From here the ship drifted with the pack for nine months.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0207",
   kind: "position",
   name: "Drifting in the pack",
   lat: -76.95,
   lon: -35.11667,
   date: "1915-02-07",
   when: "7 February 1915",
   certainty: "recorded",
   note: "South, chapter II.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0222",
   kind: "position",
   name: "Farthest south of the drift",
   lat: -77,
   lon: -35,
   date: "1915-02-22",
   when: "22 February 1915",
   certainty: "approximate",
   note: "\"touching the 77th parallel of latitude in long. 35° W.\" (chapter II): round figures.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0314",
   kind: "position",
   name: "Drifting in the pack",
   lat: -76.9,
   lon: -36.16667,
   date: "1915-03-14",
   when: "Noon, 14 March 1915",
   certainty: "recorded",
   note: "South, chapter III.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0319",
   kind: "position",
   name: "Drifting in the pack",
   lat: -76.98333,
   lon: -37.78333,
   date: "1915-03-19",
   when: "19 March 1915",
   certainty: "recorded",
   note: "Given in South's appendix on whaling (Clark), not the main narrative.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0502",
   kind: "position",
   name: "Drifting in the pack",
   lat: -75.38333,
   lon: -42.23333,
   date: "1915-05-02",
   when: "Sunday 2 May 1915",
   certainty: "recorded",
   note: "South, chapter III.",
   src: [
    "south",
    "jamesLong"
   ]
  },
  {
   id: "d0704",
   kind: "position",
   name: "Drifting in the pack",
   lat: -74.15,
   lon: -48.95,
   date: "1915-07-04",
   when: "4 July 1915",
   certainty: "recorded",
   note: "Worsley's log, as transcribed by Bergman & Stuart (2018).",
   src: [
    "bsIce2018"
   ]
  },
  {
   id: "d0801",
   kind: "position",
   name: "The floe breaks up",
   lat: -72.43333,
   lon: -48.16667,
   date: "1915-08-01",
   when: "1 August 1915",
   certainty: "recorded",
   note: "South, chapter III.",
   src: [
    "south"
   ]
  },
  {
   id: "d0808",
   kind: "position",
   name: "Drifting in the pack",
   lat: -71.38333,
   lon: -49.21667,
   date: "1915-08-08",
   when: "Noon, 8 August 1915",
   certainty: "recorded",
   note: "South, chapter III.",
   src: [
    "south"
   ]
  },
  {
   id: "stainedberg",
   kind: "ice",
   name: "Stained Berg (about 7 miles west of the ship)",
   lat: -69.5,
   lon: -51,
   when: "About 24 September 1915",
   certainty: "approximate",
   note: "\"which lay in about lat. 69° 30´ S., long. 51° W.\" (chapter III). A landmark iceberg, not the ship's position.",
   src: [
    "south"
   ]
  },
  {
   id: "d1003",
   kind: "position",
   name: "Drifting in the pack",
   lat: -69.23333,
   lon: -51.13333,
   date: "1915-10-03",
   when: "Sunday 3 October 1915",
   certainty: "recorded",
   note: "South, chapter IV.",
   src: [
    "south"
   ]
  },
  {
   id: "d1010",
   kind: "position",
   name: "Drifting in the pack",
   lat: -69.35,
   lon: -50.56667,
   date: "1915-10-10",
   when: "Sunday 10 October 1915",
   certainty: "recorded",
   note: "South, chapter IV.",
   src: [
    "south"
   ]
  },
  {
   id: "d1018",
   kind: "position",
   name: "Heeled over by the pressure",
   lat: -69.31667,
   lon: -50.66667,
   date: "1915-10-18",
   when: "18 October 1915",
   certainty: "recorded",
   note: "South, chapter IV.",
   src: [
    "south"
   ]
  },
  {
   id: "d1024",
   kind: "position",
   name: "\"The beginning of the end\"",
   lat: -69.18333,
   lon: -51.08333,
   date: "1915-10-24",
   when: "24 October 1915",
   certainty: "recorded",
   note: "South, chapter IV: the ice began crushing the hull.",
   src: [
    "south"
   ]
  },
  {
   id: "abandon",
   kind: "abandon",
   name: "Abandoned ship",
   lat: -69.08333,
   lon: -51.5,
   date: "1915-10-27",
   when: "27 October 1915",
   certainty: "recorded",
   note: "\"Wednesday, October 27. The position was lat. 69° 5´ S., long. 51° 30´ W.\" (chapter IV). Worsley's log: 69°5′ 51°32′. The 28 men camped on the ice beside the wreck (Ocean Camp, about a mile and a half away).",
   src: [
    "south",
    "bsIce2018"
   ]
  },
  {
   id: "sinking",
   kind: "lost",
   name: "Endurance sank (Worsley's logged position)",
   lat: -68.65833,
   lon: -52.44167,
   date: "1915-11-21",
   when: "Evening, 21 November 1915",
   certainty: "recorded",
   note: "Worsley's log: 68°39′30″S 52°26′30″W. Dead reckoning: there was no sight that day. Bergman & Stuart (2018) found a slip in the next day's working and predicted the wreck south of this. South gives no position, only: \"She went down bows first, her stern raised in the air.\"",
   src: [
    "bsIce2018",
    "bsLocation2018",
    "wp047",
    "south"
   ]
  },
  {
   id: "wreck",
   kind: "wreck",
   name: "Wreck of the Endurance",
   lat: -68.73917,
   lon: -52.32972,
   when: "On the seabed since 21 November 1915; found 5 March 2022",
   certainty: "recorded",
   note: "Found by the Endurance22 expedition at a depth of 3,008 m: 68°44′21″S 52°19′47″W (Antarctic Treaty paper ATCM44 WP047). That's 5.4 nautical miles (10 km) south-east of Worsley's logged position. Protected as a Historic Site and Monument under the Antarctic Treaty.",
   src: [
    "wp047",
    "bsLocation2018"
   ]
  },
  {
   id: "d0407",
   kind: "camp",
   name: "Patience Camp, last day on the floe",
   lat: -62.13333,
   lon: -54.36667,
   date: "1916-04-07",
   when: "Noon, 7 April 1916",
   certainty: "recorded",
   note: "Worsley's noon position (Bergman & Stuart 2018, appendix A). No free source gives positions for Ocean Camp or Patience Camp between the sinking and April, so that part of the drift is a faint dashed line, not a track.",
   src: [
    "bsIce2018"
   ]
  },
  {
   id: "d0408",
   kind: "camp",
   name: "Patience Camp",
   lat: -62.1,
   lon: -53.8,
   date: "1916-04-08",
   when: "Noon, 8 April 1916",
   certainty: "recorded",
   note: "Dead reckoning (Worsley's log).",
   src: [
    "bsIce2018"
   ]
  },
  {
   id: "launch",
   kind: "boats",
   name: "Boats launched",
   lat: -61.93333,
   lon: -53.93333,
   date: "1916-04-09",
   when: "1:30 p.m., 9 April 1916",
   certainty: "recorded",
   note: "The floe split under the camp and the three boats (James Caird, Dudley Docker, Stancomb Wills) were launched. Noon position fixed from a bearing on Clarence Island.",
   src: [
    "bsIce2018",
    "south"
   ]
  },
  {
   id: "d0410",
   kind: "position",
   name: "Boats: dead-reckoning position (wrong)",
   lat: -61.76667,
   lon: -54.95,
   when: "Noon, 10 April 1916",
   certainty: "recorded",
   note: "Logged by dead reckoning; the sights on 12 April showed the boats had actually been set south-east. Shown off the track for that reason.",
   src: [
    "bsIce2018"
   ]
  },
  {
   id: "d0411",
   kind: "position",
   name: "Boats: dead-reckoning position (wrong)",
   lat: -61.76667,
   lon: -56,
   when: "Noon, 11 April 1916",
   certainty: "recorded",
   note: "Logged by dead reckoning; shown off the track (see 10 April).",
   src: [
    "bsIce2018"
   ]
  },
  {
   id: "d0412",
   kind: "position",
   name: "Boats: observed position",
   lat: -62.25,
   lon: -53.11667,
   date: "1916-04-12",
   when: "Noon, 12 April 1916",
   certainty: "recorded",
   note: "From time sights. It showed the boats had been carried south-east, not west as reckoned.",
   src: [
    "bsIce2018"
   ]
  },
  {
   id: "d0413",
   kind: "position",
   name: "Boats",
   lat: -61.71667,
   lon: -54.6,
   date: "1916-04-13",
   when: "8 p.m., 13 April 1916",
   certainty: "recorded",
   note: "Dead reckoning (Worsley's log).",
   src: [
    "bsIce2018"
   ]
  },
  {
   id: "capevalentine",
   kind: "landing",
   name: "Landed at Cape Valentine, Elephant Island",
   lat: -61.1,
   lon: -54.65,
   date: "1916-04-15",
   when: "15 April 1916",
   certainty: "approximate",
   note: "The first landing ever made on Elephant Island. Gazetteer position of the cape; neither South nor the log gives coordinates.",
   src: [
    "south",
    "wikiCapeValentine"
   ]
  },
  {
   id: "pointwild",
   kind: "landing",
   name: "Point Wild, Elephant Island",
   lat: -61.0981,
   lon: -54.8609,
   date: "1916-04-17",
   until: "1916-04-24",
   when: "Moved here 17 April 1916; the James Caird sailed 24 April; 22 men rescued 30 August 1916",
   certainty: "approximate",
   note: "Modern surveyed position of the Point Wild monument (Antarctic Treaty Historic Site 53). Worsley assumed 61°4′S 54°50′W. Twenty-two men lived here under two upturned boats until the Chilean tug Yelcho rescued them on 30 August 1916.",
   src: [
    "south",
    "bsCaird2018",
    "wikiPointWild"
   ]
  },
  {
   id: "c0425",
   kind: "position",
   name: "James Caird",
   lat: -60,
   lon: -54.83333,
   date: "1916-04-25",
   when: "Noon, 25 April 1916",
   certainty: "recorded",
   note: "Dead reckoning: \"64 miles north of Cape Wild\". Six men: Shackleton, Worsley, Crean, McNish, McCarthy, Vincent.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0426",
   kind: "position",
   name: "James Caird",
   lat: -59.76667,
   lon: -50.8,
   date: "1916-04-26",
   when: "Noon, 26 April 1916",
   certainty: "recorded",
   note: "Observed position (time and noon sights). The log gives the same noon position for 27 April.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0428",
   kind: "position",
   name: "James Caird",
   lat: -59.86667,
   lon: -50,
   date: "1916-04-28",
   when: "Noon, 28 April 1916",
   certainty: "recorded",
   note: "Dead reckoning.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0429",
   kind: "position",
   name: "James Caird",
   lat: -58.63333,
   lon: -50,
   date: "1916-04-29",
   when: "Noon, 29 April 1916",
   certainty: "recorded",
   note: "Observed position (dead reckoning had been 58°42′S 48°40′W).",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0430",
   kind: "position",
   name: "James Caird",
   lat: -57.56667,
   lon: -48.6,
   date: "1916-04-30",
   when: "Noon, 30 April 1916",
   certainty: "recorded",
   note: "Dead reckoning.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0501",
   kind: "position",
   name: "James Caird",
   lat: -57.18333,
   lon: -48.01667,
   date: "1916-05-01",
   when: "Noon, 1 May 1916",
   certainty: "recorded",
   note: "Dead reckoning.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0502",
   kind: "position",
   name: "James Caird",
   lat: -56.7,
   lon: -46.96667,
   date: "1916-05-02",
   when: "Noon, 2 May 1916",
   certainty: "recorded",
   note: "Dead reckoning.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0503",
   kind: "position",
   name: "James Caird",
   lat: -56.21667,
   lon: -45.63333,
   date: "1916-05-03",
   when: "Noon, 3 May 1916",
   certainty: "recorded",
   note: "Observed by time sight (dead reckoning had been 55°53′S 44°53′W).",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0504",
   kind: "position",
   name: "James Caird",
   lat: -55.51667,
   lon: -44.71667,
   date: "1916-05-04",
   when: "Noon, 4 May 1916",
   certainty: "recorded",
   note: "Observed by time sight.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0505",
   kind: "position",
   name: "James Caird",
   lat: -54.5,
   lon: -42.6,
   date: "1916-05-05",
   when: "Noon, 5 May 1916",
   certainty: "recorded",
   note: "Dead reckoning.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0506",
   kind: "position",
   name: "James Caird",
   lat: -54.43333,
   lon: -40.73333,
   date: "1916-05-06",
   when: "About 1 p.m., 6 May 1916",
   certainty: "recorded",
   note: "Dead reckoning.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "c0507",
   kind: "position",
   name: "James Caird",
   lat: -54.63333,
   lon: -39.6,
   date: "1916-05-07",
   when: "Noon, 7 May 1916",
   certainty: "recorded",
   note: "Observed (time and noon sights). Land was sighted soon after noon the next day; the log's 8 May reckoning falls on South Georgia itself, so it isn't plotted.",
   src: [
    "bsCaird2018"
   ]
  },
  {
   id: "kinghaakon",
   kind: "landing",
   name: "Landed at Cave Cove, King Haakon Bay",
   lat: -54.15,
   lon: -37.317,
   date: "1916-05-10",
   until: "1916-05-19",
   when: "Landed night of 10 May 1916; left Peggotty Camp before dawn, 19 May",
   certainty: "approximate",
   note: "Gazetteer position of King Haakon Bay. South gives the observed latitude at Cave Cove on 13 May as 54°10′47″S, but no longitude.",
   src: [
    "south",
    "bsCaird2018",
    "wikiKingHaakon"
   ]
  },
  {
   id: "stromness",
   kind: "port",
   name: "Stromness whaling station",
   lat: -54.16,
   lon: -36.7117,
   date: "1916-05-20",
   when: "Reached the afternoon of 20 May 1916",
   certainty: "approximate",
   note: "Shackleton, Worsley and Crean crossed the unmapped mountains of South Georgia in about 36 hours. Gazetteer position of the station.",
   src: [
    "south",
    "wikiStromness"
   ]
  }
 ]
},
];
