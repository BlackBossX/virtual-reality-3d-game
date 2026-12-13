import {cp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/vendor',{recursive:true});
await cp('web','dist/web',{recursive:true});
await mkdir('dist/Assets/models',{recursive:true});await mkdir('dist/Assets/textures',{recursive:true});
await cp('Assets/models/christmas-tree.glb','dist/Assets/models/christmas-tree.glb');
for(const name of ['building-signs.json'])await cp(`Assets/models/${name}`,`dist/Assets/models/${name}`);
await cp('Assets/textures/building-signs.jpg','dist/Assets/textures/building-signs.jpg');
await cp('characters','dist/characters',{recursive:true});
await cp('node_modules/three/build','dist/vendor/build',{recursive:true});
await cp('node_modules/three/examples/jsm','dist/vendor/addons',{recursive:true});
await mkdir('dist/kelaniya_3d_map/mobile_campus',{recursive:true});
await cp('kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb','dist/kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb');
await writeFile('dist/index.html',(await readFile('index.html','utf8')).replaceAll('./node_modules/three/build/','./vendor/build/').replaceAll('./node_modules/three/examples/jsm/','./vendor/addons/'));
const multiplayerServerUrl=(process.env.MULTIPLAYER_SERVER_URL||'').trim();
if(multiplayerServerUrl){const url=new URL(multiplayerServerUrl);if(!['https:','wss:','http:','ws:'].includes(url.protocol))throw new Error('Invalid MULTIPLAYER_SERVER_URL');}
await writeFile('dist/web/runtime-config.json',JSON.stringify({multiplayerServerUrl}));
console.log('Static game built in dist/');
console.log(multiplayerServerUrl?'Multiplayer server endpoint configured.':'No external multiplayer endpoint: using same-origin Node server. On Vercel, set MULTIPLAYER_SERVER_URL and rebuild.');
