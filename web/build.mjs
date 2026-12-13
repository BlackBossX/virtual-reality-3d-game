import {cp, mkdir, readFile, writeFile, rm, readdir} from 'node:fs/promises';
let theatreVideoFile = null;
try {
  const files = await readdir('Assets/Vedio', {withFileTypes: true});
  const mp4Files = files
    .filter(file => file.isFile() && /\.mp4$/i.test(file.name))
    .map(file => file.name);
  const sourceVideo = '4K Relaxing Nature Sounds - Short Video Clips of Nature.mp4';
  theatreVideoFile = mp4Files.includes(sourceVideo)
    ? sourceVideo
    : mp4Files.filter(name => !/^theatre(?:-h264)?\.mp4$/i.test(name)).sort((a, b) => a.localeCompare(b))[0] ?? null;
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
await rm('dist',{recursive:true,force:true});
await mkdir('dist/vendor',{recursive:true});
await cp('web','dist/web',{recursive:true});
await mkdir('dist/Assets/models',{recursive:true});await mkdir('dist/Assets/textures',{recursive:true});
await mkdir('dist/Assets/songs',{recursive:true});
await cp('Assets/models/christmas-tree.glb','dist/Assets/models/christmas-tree.glb');
await cp('Assets/songs/Mahmut Orhan - Game Of.mp3','dist/Assets/songs/Mahmut Orhan - Game Of.mp3');
if (theatreVideoFile) {
  await mkdir('dist/Assets/Vedio',{recursive:true});
  await cp(`Assets/Vedio/${theatreVideoFile}`,'dist/Assets/Vedio/theatre.mp4');
}
for(const name of ['building-signs.json'])await cp(`Assets/models/${name}`,`dist/Assets/models/${name}`);
await cp('Assets/textures/building-signs.jpg','dist/Assets/textures/building-signs.jpg');
await cp('characters','dist/characters',{recursive:true});
await cp('node_modules/three/build','dist/vendor/build',{recursive:true});
await cp('node_modules/three/examples/jsm','dist/vendor/addons',{recursive:true});
await mkdir('dist/kelaniya_3d_map/mobile_campus',{recursive:true});
await cp('kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb','dist/kelaniya_3d_map/mobile_campus/kelaniya_science_mobile.glb');
const theatreVideoUrl = theatreVideoFile ? './Assets/Vedio/theatre.mp4' : '';
const html = (await readFile('index.html','utf8'))
  .replaceAll('./node_modules/three/build/','./vendor/build/')
  .replaceAll('./node_modules/three/examples/jsm/','./vendor/addons/')
  .replace(/data-theatre-video-url="[^"]*"/,`data-theatre-video-url="${theatreVideoUrl}"`);
await writeFile('dist/index.html',html);
const multiplayerServerUrl=(process.env.MULTIPLAYER_SERVER_URL||'').trim();
if(multiplayerServerUrl){const url=new URL(multiplayerServerUrl);if(!['https:','wss:','http:','ws:'].includes(url.protocol))throw new Error('Invalid MULTIPLAYER_SERVER_URL');}
await writeFile('dist/web/runtime-config.json',JSON.stringify({multiplayerServerUrl}));
console.log('Static game built in dist/');
console.log(multiplayerServerUrl?'Multiplayer server endpoint configured.':'No external multiplayer endpoint: using same-origin Node server. On Vercel, set MULTIPLAYER_SERVER_URL and rebuild.');
