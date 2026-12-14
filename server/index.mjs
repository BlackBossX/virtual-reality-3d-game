import http from 'node:http';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {WebSocketServer} from 'ws';
import {RoomService} from './rooms.mjs';

export function createGameServer({root=path.resolve('dist'),allowedOrigins=[],iceServers}={}) {
  const clients=new Map();
  const ice=iceServers??[{urls:'stun:stun.l.google.com:19302'}];
  if(!iceServers&&process.env.TURN_URL){
    ice.push({urls:process.env.TURN_URL.split(','),username:process.env.TURN_USERNAME,credential:process.env.TURN_CREDENTIAL});
  }
  const send=(id,data)=>{const socket=clients.get(id);if(socket?.readyState===1&&socket.bufferedAmount<256000)socket.send(JSON.stringify(data));};
  const rooms=new RoomService({send});
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.mp4':'video/mp4','.ttf':'font/ttf','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true}));return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    try {
      const relative=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);
      // Static root never exposes server code, Git history, or environment files.
      if(relative.split('/').some(part=>part.startsWith('.')))throw new Error('Hidden file');
      const filename=path.resolve(root,'.'+relative);
      if(!filename.startsWith(root+path.sep))throw new Error('Path');
      const info=await stat(filename);if(!info.isFile())throw new Error('File');
      const rangeHeader=req.headers.range;
      const rangeMatch=typeof rangeHeader==='string'?/^bytes=(\d*)-(\d*)$/.exec(rangeHeader):null;
      let start=0,end=info.size-1,statusCode=200;
      if(rangeMatch){
        if(rangeMatch[1]===''&&rangeMatch[2]===''){res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;}
        if(rangeMatch[1]===''){
          const suffix=Number(rangeMatch[2]);
          if(!Number.isSafeInteger(suffix)||suffix<=0){res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;}
          start=Math.max(info.size-suffix,0);
        }else{
          start=Number(rangeMatch[1]);
          end=rangeMatch[2]===''?info.size-1:Number(rangeMatch[2]);
        }
        if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=info.size||end<start){
          res.writeHead(416,{'Content-Range':`bytes */${info.size}`});res.end();return;
        }
        end=Math.min(end,info.size-1);
        statusCode=206;
      }
      const headers={
        'Content-Type':mime[path.extname(filename).toLowerCase()]||'application/octet-stream',
        'Content-Length':end-start+1,
        'Accept-Ranges':'bytes',
        'Cache-Control':path.extname(filename)==='.glb'?'public, max-age=3600':'no-cache',
      };
      if(statusCode===206)headers['Content-Range']=`bytes ${start}-${end}/${info.size}`;
      res.writeHead(statusCode,headers);
      if(req.method==='HEAD')res.end();else createReadStream(filename,{start,end}).on('error',()=>res.destroy()).pipe(res);
    }catch{res.writeHead(404);res.end('Not found');}
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    const origin=req.headers.origin;
    let sameOrigin=false;
    try{sameOrigin=new URL(origin).host===req.headers.host;}catch{}
    const permitted=origin&&(sameOrigin||allowedOrigins.includes(origin));
    if(req.url!=='/room-websocket'||!permitted||clients.size>=400){socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  wss.on('connection',socket=>{
    const session=rooms.connect();clients.set(session.id,socket);socket.alive=true;
    socket.on('pong',()=>socket.alive=true);
    send(session.id,{type:'hello',id:session.id,iceServers:ice});
    let count=0,windowStart=Date.now(),poseAt=0;
    socket.on('message',buffer=>{
      if(Date.now()-windowStart>1000){count=0;windowStart=Date.now();}
      if(++count>90){socket.close(1008,'Too many messages');return;}
      try{
        const message=JSON.parse(buffer.toString());
        if(!message||typeof message!=='object'||typeof message.type!=='string')return;
        if(message.type==='pose'){if(Date.now()-poseAt<40)return;poseAt=Date.now();}
        rooms.handle(session,message);
      }catch{send(session.id,{type:'error',error:'Invalid message.'});}
    });
    socket.on('close',()=>{clients.delete(session.id);rooms.disconnect(session);});
    socket.on('error',()=>socket.close());
  });
  const heartbeat=setInterval(()=>{for(const socket of clients.values()){if(!socket.alive)socket.terminate();else{socket.alive=false;socket.ping();}}},25000);
  heartbeat.unref();
  return {server,rooms,async close(){clearInterval(heartbeat);for(const socket of clients.values())socket.terminate();rooms.close();await new Promise(resolve=>wss.close(resolve));await new Promise(resolve=>server.close(resolve));}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dev=process.argv.includes('--dev');
  const allowedOrigins=(process.env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
  const game=createGameServer({root:path.resolve(dev?'.':'dist'),allowedOrigins});
  const port=Number(process.env.PORT||5173);
  game.server.listen(port,'0.0.0.0',()=>console.log(`Campus + multiplayer server: http://localhost:${port}`));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await game.close();process.exit(0);});
}
