// NOAA GFS (Global Forecast System) straight from NOAA's public AWS Open Data bucket.
// The bucket allows cross-origin reads, so the browser downloads only the fields it needs:
// fetch a run's small .idx text file (one line per field, with its byte offset), then
// HTTP Range-request just those bytes and decode them with grib2.js. No server, no API key, $0.
//
// Bucket layout: gfs.YYYYMMDD/HH/atmos/gfs.tHHz.pgrb2.{0p50|0p25}.fFFF
//   0p50 = 0.5° grid (720x361), every 3 h out to 384 h (16 days)
//   0p25 = 0.25° grid (1440x721), hourly to 120 h then every 3 h to 384 h
// A run appears about 3.5–5 hours after its nominal time (00/06/12/18 UTC), hour by hour.
import {decodeGrib2} from "./grib2.js";

export const BUCKET="https://noaa-gfs-bdp-pds.s3.amazonaws.com";
const pad=(n,w)=>String(n).padStart(w,"0");
const ymd=d=>`${d.getUTCFullYear()}${pad(d.getUTCMonth()+1,2)}${pad(d.getUTCDate(),2)}`;

// The bucket's archive starts at the 2021-01-01 00Z run. Runs before 2021-03-22 12Z sit one folder up
// (gfs.YYYYMMDD/HH/ with no atmos/), checked against the bucket on 2026-12-06.
export const ARCHIVE_START=Date.UTC(2021,0,1);
const ATMOS_FOLDER_FROM=Date.UTC(2021,2,22,12);
export function fileUrl(run,res,fh){
  const hh=pad(run.getUTCHours(),2),dir=run.getTime()<ATMOS_FOLDER_FROM?"":"atmos/";
  return `${BUCKET}/gfs.${ymd(run)}/${hh}/${dir}gfs.t${hh}z.pgrb2.${res}.f${pad(fh,3)}`;
}
/** forecast hours that exist for a resolution */
export function forecastHours(res){
  const out=[];
  if(res==="0p25"){for(let h=0;h<=120;h++)out.push(h);for(let h=123;h<=384;h+=3)out.push(h)}
  else for(let h=0;h<=384;h+=3)out.push(h);
  return out;
}

const idxCache=new Map();
async function getIdx(url){
  if(idxCache.has(url))return idxCache.get(url);
  const p=fetch(url+".idx").then(r=>{if(!r.ok)throw new Error(`${r.status} for ${url}.idx`);return r.text()}).then(t=>
    t.trim().split("\n").map(line=>{const [n,off,,v,lev,fc]=line.split(":");return {n:+n,off:+off,v,lev,fc}}));
  idxCache.set(url,p);p.catch(()=>idxCache.delete(url));
  return p;
}

/**
 * The newest run that has already published the forecast hour covering "now" (runs upload hour by
 * hour, so checking only the analysis could pick a run that can't show the present yet).
 */
export async function findLatestRun(res="0p50",now=new Date()){
  // runs take ~3.5 h to start appearing, so don't bother asking for younger ones (each miss is a 404 in the console)
  let t=Math.floor((now.getTime()-126e5)/216e5)*216e5; // round down to a 6-hour cycle
  for(let i=0;i<6;i++,t-=216e5){
    const run=new Date(t),fh=Math.min(384,Math.ceil((now-run)/108e5)*3);
    try{await getIdx(fileUrl(run,res,fh));return run}catch{/* not published yet: try the previous cycle */}
  }
  throw new Error("No recent GFS run found on the NOAA bucket");
}

const fieldCache=new Map();
/**
 * Fetch and decode one field, e.g. getField(run,"0p50",6,"TMP","2 m above ground").
 * Takes the first matching line in the .idx (GFS lists the instantaneous value before averages).
 * Resolves to {values: Float32Array (north->south rows, lon 0..360 east), ni, nj, la1, lo1, di, dj}.
 */
export function getField(run,res,fh,v,lev){
  const url=fileUrl(run,res,fh),key=`${url}|${v}|${lev}`;
  if(fieldCache.has(key))return fieldCache.get(key);
  const p=(async()=>{
    const idx=await getIdx(url);
    const i=idx.findIndex(e=>e.v===v&&e.lev===lev);
    if(i<0)throw new Error(`${v} at "${lev}" isn't in ${url}`);
    const start=idx[i].off,end=i+1<idx.length?idx[i+1].off-1:"";
    const r=await fetch(url,{headers:{Range:`bytes=${start}-${end}`}});
    if(!r.ok)throw new Error(`${r.status} fetching ${v} ${lev}`);
    return decodeGrib2(await r.arrayBuffer())[0];
  })();
  fieldCache.set(key,p);p.catch(()=>fieldCache.delete(key));
  if(fieldCache.size>80)fieldCache.delete(fieldCache.keys().next().value); // keep memory bounded
  return p;
}

/** Bilinear sample of a decoded field at lon/lat (handles the 360° wrap). NaN where there's no data. */
export function sample(f,lon,lat){
  const x=(((lon-f.lo1)%360)+360)%360/f.di, y=(f.la1-lat)/f.dj;
  const x0=Math.floor(x),y0=Math.max(0,Math.min(f.nj-2,Math.floor(y))),fx=x-x0,fy=Math.max(0,Math.min(1,y-y0));
  const xa=x0%f.ni,xb=(x0+1)%f.ni,v=f.values,ni=f.ni;
  const a=v[y0*ni+xa],b=v[y0*ni+xb],c=v[(y0+1)*ni+xa],d=v[(y0+1)*ni+xb];
  return a*(1-fx)*(1-fy)+b*fx*(1-fy)+c*(1-fx)*fy+d*fx*fy;
}
