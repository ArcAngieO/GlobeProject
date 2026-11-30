// Downloads NOAA NCEI's Global Significant Hazards databases (earthquakes, volcanic eruptions,
// tsunamis) and writes them, in the project's shared event format, to src/data/events.js.
//
//   node scripts/fetch-ncei.js
//
// Run it again whenever you want fresher data (NCEI adds events as they happen; history rarely changes).
// Node 18+ built-ins only (global fetch): nothing to install. Takes about a minute.
//
// Source: NCEI Hazard Service API, https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/
// (U.S. government data, public domain). Each event links back to its NCEI detail page.
"use strict";
const fs=require("fs"),path=require("path");

const API="https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1";
const PAGE_URL="https://www.ngdc.noaa.gov/hazel/view/hazards";
const OUT=path.join(__dirname,"..","src","data","events.js");

async function fetchAll(endpoint){
  const items=[];
  for(let page=1;;page++){
    let j,tries=0;
    for(;;){
      try{const r=await fetch(`${API}/${endpoint}?page=${page}`);if(!r.ok)throw new Error(`HTTP ${r.status}`);j=await r.json();break}
      catch(e){if(++tries>=4)throw new Error(`${endpoint} page ${page}: ${e.message}`);await new Promise(r=>setTimeout(r,2000*tries))}
    }
    items.push(...j.items);
    process.stdout.write(`\r  ${endpoint}: page ${page}/${j.totalPages} (${items.length}/${j.totalItems})   `);
    if(page>=j.totalPages)break;
  }
  process.stdout.write("\n");
  return items;
}

// "JORDAN:  BAB-A-DARAA,AL-KARAK" -> "Jordan: Bab-A-Daraa, Al-Karak"
const title=s=>!s?"":s.replace(/\s+/g," ").replace(/\s*,\s*/g,", ").trim().toLowerCase().replace(/(^|[\s\-(/'.])([a-z])/g,(m,a,b)=>a+b.toUpperCase())
  .replace(/\b(Usa|Uk|Ussr)\b/g,m=>m.toUpperCase()); // keep acronyms upper-case
const num=x=>x==null||x===""?undefined:+x;
const first=(...xs)=>xs.find(x=>x!=null&&x!=="");
const r3=x=>Math.round(x*1000)/1000;
const clamp01=x=>Math.max(0,Math.min(1,x));

// impact. NCEI "Total" fields add up everything linked to an event: for an earthquake or eruption that
// means the tsunamis/landslides it caused (what we want), but for a tsunami it also includes the deaths
// from the earthquake that caused it (2010 Haiti: tsunami "total" 316,000, tsunami itself ~7). So
// earthquakes/eruptions use totals, tsunamis use their own figures.
function impact(e,useTotal=true){
  const p=(own,total)=>num(useTotal?first(e[total],e[own]):first(e[own]));
  return {
    deaths:p("deaths","deathsTotal"), injuries:p("injuries","injuriesTotal"), missing:p("missing","missingTotal"),
    dmg:p("damageMillionsDollars","damageMillionsDollarsTotal"), houses:p("housesDestroyed","housesDestroyedTotal"),
    dOrd:p("deathsAmountOrder","deathsAmountOrderTotal"), gOrd:p("damageAmountOrder","damageAmountOrderTotal"),
  };
}
// 0..1, used for marker size and "most significant" ranking: physical size plus human impact
const impactScore=i=>0.16*(i.dOrd||0)+0.07*(i.gOrd||0);

const TS_CAUSE={0:"Unknown cause",1:"Earthquake",2:"Questionable earthquake",3:"Earthquake and landslide",4:"Volcano and earthquake",
  5:"Volcano, earthquake and landslide",6:"Volcano",7:"Volcano and landslide",8:"Landslide",9:"Meteorological",10:"Explosion",11:"Astronomical tide"};

function base(t,e,place,country){
  const ev={id:t+e.id,t,y:e.year};
  if(e.month)ev.m=e.month; if(e.day)ev.d=e.day;
  ev.lat=r3(e.latitude);ev.lon=r3(e.longitude);ev.place=place;if(country)ev.country=title(country);
  return ev;
}
function strip(o){for(const k in o)if(o[k]===undefined||Number.isNaN(o[k]))delete o[k];return o}

(async()=>{
  console.log("Fetching NOAA NCEI significant hazards…");
  const [eqs,vols,tsus]=[await fetchAll("earthquakes"),await fetchAll("volcanoes"),await fetchAll("tsunamis/events")];
  const out=[],skipped={noLocation:0,doubtfulTsunami:0};

  for(const e of eqs){
    if(e.latitude==null||e.longitude==null){skipped.noLocation++;continue}
    const ev=base("eq",e,title(e.locationName),e.country),mag=num(first(e.eqMagnitude,e.eqMagMw,e.eqMagMs,e.eqMagMb,e.eqMagMl,e.eqMagUnk));
    Object.assign(ev,{name:(mag?`M${mag.toFixed(1)} earthquake`:"Earthquake")+(ev.place?` · ${ev.place}`:""),mag,depth:num(e.eqDepth),
      mmi:num(e.intensity),tsu:e.tsunamiEventId?"ts"+e.tsunamiEventId:undefined,...impact(e)});
    ev.sig=r3(clamp01((mag?clamp01((mag-5)/4)*0.6:0.15)+impactScore(ev)));
    out.push(strip(ev));
  }
  for(const e of vols){
    if(e.latitude==null||e.longitude==null){skipped.noLocation++;continue}
    const ev=base("vo",e,`${e.name}${e.location?`, ${e.location}`:""}`,e.country),vei=num(e.vei);
    Object.assign(ev,{name:`${e.name} eruption`+(vei!=null?` (VEI ${vei})`:""),volcano:e.name,vei,elev:num(e.elevation),kind:e.morphology||undefined,
      eq:e.earthquakeEventId?"eq"+e.earthquakeEventId:undefined,tsu:e.tsunamiEventId?"ts"+e.tsunamiEventId:undefined,...impact(e)});
    ev.sig=r3(clamp01((vei!=null?vei/7:0.2)*0.6+impactScore(ev)));
    out.push(strip(ev));
  }
  for(const e of tsus){
    if(e.latitude==null||e.longitude==null){skipped.noLocation++;continue}
    // eventValidity: 4 definite, 3 probable, 2 questionable, 1 very doubtful, 0 / -1 erroneous; keep probable and definite only
    if(!(e.eventValidity>=3)){skipped.doubtfulTsunami++;continue}
    const ev=base("ts",e,title(e.locationName),e.country),wh=num(e.maxWaterHeight);
    Object.assign(ev,{name:"Tsunami"+(ev.place?` · ${ev.place}`:""),cause:TS_CAUSE[e.causeCode]||undefined,wh,mag:num(e.eqMagnitude),
      runups:num(e.numRunups),eq:e.earthquakeEventId?"eq"+e.earthquakeEventId:undefined,vo:e.volcanoEventId?"vo"+e.volcanoEventId:undefined,...impact(e,false)});
    ev.sig=r3(clamp01((wh?clamp01(Math.log10(wh+1)/1.7):0.15)*0.6+impactScore(ev)));
    out.push(strip(ev));
  }
  out.sort((a,b)=>a.y-b.y||(a.m||0)-(b.m||0)||(a.d||0)-(b.d||0));

  const counts=out.reduce((c,e)=>(c[e.t]=(c[e.t]||0)+1,c),{});
  const yr=y=>y<0?`${-y} BCE`:`${y}`;
  const header=`// GENERATED by scripts/fetch-ncei.js on ${new Date().toISOString().slice(0,10)}. Don't edit by hand: re-run the script.
// NOAA NCEI Global Significant Hazards (public domain): ${counts.eq} earthquakes, ${counts.vo} volcanic eruptions,
// ${counts.ts} tsunamis (probable/definite only), ${yr(out[0].y)} to ${yr(out[out.length-1].y)}.
// Shared event format: id, t (eq|vo|ts), y/m/d, lat, lon, place, country, name, sig (0..1 significance) + type-specific fields.
// Detail page for an event: ${PAGE_URL}/{earthquake|volcano|tsunami}/event-more-info/{numeric id}
`;
  fs.writeFileSync(OUT,header+"const EVENTS=[\n"+out.map(e=>JSON.stringify(e)).join(",\n")+"\n];\n");
  console.log(`Wrote ${out.length} events to ${path.relative(process.cwd(),OUT)} (${(fs.statSync(OUT).size/1024).toFixed(0)} KB)`,counts,"skipped:",skipped);
})().catch(e=>{console.error("\nFailed:",e.message);process.exit(1)});
