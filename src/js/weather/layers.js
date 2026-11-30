// Weather layers shown on weather.html.
// GFS layers: `fields` are [GRIB variable, level] pairs exactly as written in NOAA's .idx files;
// `value` turns the raw field(s) at one grid point into the displayed unit; `range` is the colour
// scale's span in that unit, and `scale` ("sqrt") stretches the low end for skewed fields.
// NASA layers are images from GIBS (Global Imagery Browse Services), shown instead of a GFS field.

const WIND_RAMP=[[0,"#1d2b53"],[.12,"#2a5aa8"],[.25,"#1f9fb4"],[.4,"#3fbf6f"],[.55,"#d8d33a"],[.7,"#ee8a2a"],[.85,"#d8362c"],[1,"#c41f8f"]];
const TEMP_RAMP=[[0,"#f5f5ff"],[.12,"#b18bd9"],[.25,"#4a3aa8"],[.38,"#2a78c8"],[.5,"#3fbcd0"],[.58,"#6bd08a"],[.66,"#e6dd57"],[.76,"#f0a338"],[.88,"#d8452b"],[1,"#7a0f2a"]];
const WET_RAMP=[[0,"#12161f"],[.1,"#1b3d5c"],[.3,"#1f78a8"],[.5,"#2fb6c8"],[.7,"#7ddc9b"],[.85,"#e7e86a"],[1,"#ffffff"]];
const PRECIP_RAMP=[[0,"#0f1622"],[.08,"#1b4f8a"],[.25,"#2a9fd6"],[.45,"#38c96b"],[.6,"#e8e03a"],[.75,"#f08a24"],[.9,"#d6232a"],[1,"#c71fc3"]];
const CLOUD_RAMP=[[0,"#0b1a2c"],[.5,"#55687f"],[1,"#f2f4f7"]];
const CAPE_RAMP=[[0,"#0f1622"],[.1,"#2b3f7a"],[.3,"#3f8fd0"],[.5,"#5fd06b"],[.7,"#f0d23a"],[.85,"#f06a24"],[1,"#d61f6b"]];
const PRES_RAMP=[[0,"#5a1f8f"],[.2,"#3a5fc8"],[.4,"#3fb0d0"],[.5,"#e8e8e8"],[.6,"#e8c83a"],[.8,"#e8702a"],[1,"#a81f2a"]];
const SNOW_RAMP=[[0,"#1a2433"],[.2,"#4a6a8f"],[.5,"#a6c8ea"],[1,"#ffffff"]];

const ms2kmh=3.6, K2C=-273.15;
const windLayer=(id,label,lev,max,note)=>({id,group:"Wind",label,note,fields:[["UGRD",lev],["VGRD",lev]],wind:[["UGRD",lev],["VGRD",lev]],
  value:(u,v)=>Math.hypot(u,v)*ms2kmh,unit:"km/h",range:[0,max],ramp:WIND_RAMP,digits:0});

export const LAYERS=[
  windLayer("wind","Surface wind","10 m above ground",100,"10 m above the ground"),
  windLayer("wind850","Wind · 850 hPa","850 mb",150,"About 1.5 km up"),
  windLayer("wind500","Wind · 500 hPa","500 mb",250,"About 5.5 km up"),
  windLayer("wind250","Jet stream · 250 hPa","250 mb",350,"About 10 km up, where the jet streams are"),
  {id:"gust",group:"Wind",label:"Wind gusts",fields:[["GUST","surface"]],value:g=>g*ms2kmh,unit:"km/h",range:[0,150],ramp:WIND_RAMP,digits:0},
  {id:"temp",group:"Temperature",label:"Air temperature",note:"2 m above the ground",fields:[["TMP","2 m above ground"]],value:t=>t+K2C,unit:"°C",range:[-45,45],ramp:TEMP_RAMP,digits:1},
  {id:"tsfc",group:"Temperature",label:"Surface temperature",note:"Skin temperature of land, ice and sea (roughly sea-surface temperature over oceans)",fields:[["TMP","surface"]],value:t=>t+K2C,unit:"°C",range:[-45,45],ramp:TEMP_RAMP,digits:1},
  {id:"rh",group:"Moisture",label:"Relative humidity",note:"2 m above the ground",fields:[["RH","2 m above ground"]],value:x=>x,unit:"%",range:[0,100],ramp:WET_RAMP,digits:0},
  {id:"precip",group:"Moisture",label:"Precipitation rate",fields:[["PRATE","surface"]],value:x=>x*3600,unit:"mm/h",range:[0,20],scale:"sqrt",ramp:PRECIP_RAMP,digits:1},
  {id:"pwat",group:"Moisture",label:"Precipitable water",note:"Total water vapour in the air column above",fields:[["PWAT","entire atmosphere (considered as a single layer)"]],value:x=>x,unit:"mm",range:[0,70],ramp:WET_RAMP,digits:0},
  {id:"clouds",group:"Moisture",label:"Cloud cover",note:"Whole atmosphere",fields:[["TCDC","entire atmosphere"]],value:x=>x,unit:"%",range:[0,100],ramp:CLOUD_RAMP,digits:0},
  {id:"snow",group:"Moisture",label:"Snow depth",fields:[["SNOD","surface"]],value:x=>x*100,unit:"cm",range:[0,200],scale:"sqrt",ramp:SNOW_RAMP,digits:0},
  {id:"mslp",group:"Pressure & storms",label:"Sea-level pressure",fields:[["PRMSL","mean sea level"]],value:x=>x/100,unit:"hPa",range:[960,1050],ramp:PRES_RAMP,digits:0},
  {id:"cape",group:"Pressure & storms",label:"Storm energy (CAPE)",note:"Convective available potential energy: fuel for thunderstorms",fields:[["CAPE","surface"]],value:x=>x,unit:"J/kg",range:[0,4000],scale:"sqrt",ramp:CAPE_RAMP,digits:0},
  {id:"truecolor",group:"Satellite (NASA)",label:"True colour",note:"NASA MODIS Terra daily mosaic: what the planet looked like from orbit that day",
   gibs:{layer:"MODIS_Terra_CorrectedReflectance_TrueColor",format:"image/jpeg",daily:true}},
  {id:"imerg",group:"Satellite (NASA)",label:"Observed precipitation",note:"NASA IMERG: rain and snow measured by satellites, latest available",
   gibs:{layer:"IMERG_Precipitation_Rate",format:"image/png",daily:false}},
];
export const byId=id=>LAYERS.find(l=>l.id===id);
