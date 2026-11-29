// Local development server for GlobeProject.
//
//   npm start              -> http://localhost:5173
//   PORT=8080 npm start    -> pick another port (PowerShell: $env:PORT=8080; npm start)
//
// Why this exists: src/js/app.js is an ES module (three.js only ships as modules), and browsers
// refuse to load modules from file://, so opening index.html straight from disk shows a blank
// globe. This serves the repo folder over http instead.
// Node built-ins only: no `npm install`, nothing downloaded. Only listens on this computer.
"use strict";
const http=require("http"),fs=require("fs"),path=require("path");

const ROOT=__dirname;
const PORT=Number(process.env.PORT)||5173;
const HOST="127.0.0.1";
const TYPES={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",".json":"application/json",".md":"text/plain; charset=utf-8",".png":"image/png",".jpg":"image/jpeg",
  ".jpeg":"image/jpeg",".svg":"image/svg+xml",".ico":"image/x-icon",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};

const server=http.createServer((req,res)=>{
  let urlPath;
  try{urlPath=decodeURIComponent(new URL(req.url,"http://x").pathname)}catch{res.writeHead(400);return res.end("Bad request")}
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
