// Local development server for GlobeProject.
//
//   npm start              -> http://localhost:5173
//   PORT=8080 npm start    -> pick another port (PowerShell: $env:PORT=8080; npm start)
//
// Why this exists: src/js/app.js is an ES module (three.js only ships as modules), and browsers
// refuse to load modules from file://, so opening index.html straight from disk shows a blank
// globe. This serves the repo folder over http instead.
// Node built-ins only: no `npm install`, nothing downloaded. Only listens on this computer.
//
// /api/<name> runs api/<name>.js, the same function Vercel runs, through a small shim for the parts
// of Vercel's req/res these functions use (req.query, req.body, res.status().json()). So Flights works
// locally (it calls adsb.fi, keyless). /api/chat also runs, but needs GROQ_API_KEY set in this shell
// to answer; without it you get the same error the site shows when the key is missing.
"use strict";
const http=require("http"),fs=require("fs"),path=require("path");

const ROOT=__dirname;
const PORT=Number(process.env.PORT)||5173;
const HOST="127.0.0.1";
const TYPES={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",".json":"application/json",".md":"text/plain; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",
  ".jpeg":"image/jpeg",".svg":"image/svg+xml",".ico":"image/x-icon",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};

function runApi(name,req,res){
  const u=new URL(req.url,"http://x");req.query=Object.fromEntries(u.searchParams);
  res.status=c=>{res.statusCode=c;return res};
  res.json=o=>{if(!res.headersSent)res.setHeader("Content-Type","application/json");res.end(JSON.stringify(o));return res};
  let raw="";req.on("data",c=>{raw+=c;if(raw.length>1e6)req.destroy()});
  req.on("end",async()=>{
    try{req.body=raw?JSON.parse(raw):undefined}catch{req.body=raw}
    try{await require(path.join(ROOT,"api",name+".js"))(req,res)}
    catch(e){console.error("api/"+name+":",e);if(!res.headersSent)res.status(500).json({error:"Local function error."})}
  });
}

const server=http.createServer((req,res)=>{
  let urlPath;
  try{urlPath=decodeURIComponent(new URL(req.url,"http://x").pathname)}catch{res.writeHead(400);return res.end("Bad request")}
  const api=/^\/api\/([a-z]+)$/.exec(urlPath);
  if(api&&fs.existsSync(path.join(ROOT,"api",api[1]+".js")))return runApi(api[1],req,res);
  if(urlPath.endsWith("/"))urlPath+="index.html";
  const file=path.join(ROOT,urlPath);
  // never serve anything outside the repo folder (e.g. /../../secret)
  if(file!==ROOT&&!file.startsWith(ROOT+path.sep)){res.writeHead(403);return res.end("Forbidden")}
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404,{"Content-Type":"text/plain"});return res.end("404 Not Found: "+urlPath)}
    // no-store: every refresh picks up your latest edits, no stale cached files
    res.writeHead(200,{"Content-Type":TYPES[path.extname(file).toLowerCase()]||"application/octet-stream","Cache-Control":"no-store"});
    res.end(data);
  });
});

server.on("error",e=>{
  if(e.code==="EADDRINUSE")console.error(`\nPort ${PORT} is already in use (another copy of this server, or another app).\nStop that one, or run on another port: PORT=8080 npm start  (PowerShell: $env:PORT=8080; npm start)\n`);
  else console.error(e);
  process.exit(1);
});
server.listen(PORT,HOST,()=>{
  console.log(`\nGlobeProject running at  http://localhost:${PORT}\n(serving ${ROOT})\nEdit files, then refresh the browser. Press Ctrl+C to stop.\n`);
});
