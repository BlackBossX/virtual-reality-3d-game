import * as THREE from 'three';
import {characters,loadCharacter,createCharacter} from './characters.js';

export function createLobby({onPlay,onOptions}){
  const scene=new THREE.Scene();scene.background=new THREE.Color('#075967');scene.fog=new THREE.Fog('#075967',12,32);
  const camera=new THREE.PerspectiveCamera(35,1,.1,80);
  scene.add(new THREE.HemisphereLight(0xe0ffff,0x30635a,2.8));
  const sun=new THREE.DirectionalLight(0xffe2b4,3.6);sun.position.set(-3,7,5);scene.add(sun);
  const rim=new THREE.DirectionalLight(0x77dddf,2);rim.position.set(4,3,-3);scene.add(rim);
  const stage=new THREE.Group();scene.add(stage);
  const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.9,flatShading:true});
  function mesh(geometry,color,parent=stage){const object=new THREE.Mesh(geometry,mat(color));parent.add(object);return object;}
  const base=mesh(new THREE.CylinderGeometry(1.25,1.05,.32,9),'#254c4b');base.position.y=-.25;
  const lip=mesh(new THREE.CylinderGeometry(1.28,1.28,.12,9),'#91b8a4');lip.position.y=-.07;
  const moss=mesh(new THREE.CylinderGeometry(1.12,1.2,.08,9),'#407c69');moss.position.y=.01;
  // Low-poly landscape uses the same three-dimensional language as the supplied characters.
  const landscape=new THREE.Group();scene.add(landscape);
  for(let i=0;i<9;i++){
    const hill=mesh(new THREE.IcosahedronGeometry(2.4,0),i%2?'#08717a':'#0b6870',landscape);
    hill.position.set((i-4)*3,-2.9,-5-(i%3)*2);hill.scale.set(1.5,1.2+(i%3)*.4,1);hill.rotation.z=i*.7;
  }
  function palm(x,z,scale){
    const palm=new THREE.Group();landscape.add(palm);palm.position.set(x,-.3,z);palm.scale.setScalar(scale);
    const trunk=mesh(new THREE.CylinderGeometry(.08,.13,2.4,5),'#3c7771',palm);trunk.position.y=1;
    for(let k=0;k<7;k++){
      const leaf=mesh(new THREE.ConeGeometry(.35,1.6,3),'#278b83',palm);
      leaf.position.set(Math.cos(k*.9)*.55,2.3,Math.sin(k*.9)*.55);leaf.rotation.set(Math.sin(k*.9)*1.1,0,-Math.cos(k*.9)*1.1);
    }
  }
  palm(-4.8,-5,1.2);palm(5,-5,1.5);palm(4,1,.65);
  const positions=[];for(let i=0;i<65;i++)positions.push(Math.sin(i*73)*17,1+((i*17)%71)/10,-4-((i*13)%17));
  const particles=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(positions,3)),new THREE.PointsMaterial({color:0x87d0c5,size:.035,transparent:true,opacity:.55}));scene.add(particles);
  let selected=0,preview=null,request=0,busy=false,visible=true,rotation=0,elapsed=0;
  try{const saved=localStorage.getItem('campus-character');const found=characters.findIndex(c=>c.id===saved);if(found>=0)selected=found;}catch{}
  const choices=document.getElementById('character-choices'),play=document.getElementById('play'),message=document.getElementById('lobby-status');
  characters.forEach((character,index)=>{
    const button=document.createElement('button');button.type='button';button.className='character-choice';button.style.setProperty('--character-color',character.color);button.setAttribute('aria-pressed','false');
    const number=document.createElement('span');number.className='choice-number';number.textContent=String(index+1);
    const label=document.createElement('span');label.textContent=character.name;button.append(number,label);button.onclick=()=>select(index);choices.append(button);
  });
  async function select(index){
    if(busy)return;selected=(index+characters.length)%characters.length;const token=++request;
    [...choices.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
    const character=characters[selected];document.getElementById('character-name').textContent=character.name;document.getElementById('character-description').textContent=character.description;
    play.disabled=true;play.textContent='Getting ready…';message.textContent=`Loading ${character.name}…`;
    if(preview){stage.remove(preview.root);preview.dispose();preview=null;}
    try{const gltf=await loadCharacter(selected);if(token!==request)return;preview=createCharacter(gltf);stage.add(preview.root);rotation=0;preview.root.rotation.y=-.28;
      play.disabled=!document.getElementById('lobby-info').hidden;play.textContent='Let’s explore';message.textContent='Choose your character. Make yourself at home.';
      try{localStorage.setItem('campus-character',character.id);}catch{}
    }catch{if(token!==request)return;message.textContent='This character could not load. Choose another, or retry.';play.disabled=false;play.textContent='Retry character';}
  }
  play.onclick=async()=>{
    if(busy)return;if(!preview){select(selected);return;}
    busy=true;play.disabled=true;play.textContent='Opening campus…';message.textContent='Packing your bags…';
    try{await onPlay(selected,text=>message.textContent=text);visible=false;document.body.classList.remove('in-lobby');document.getElementById('lobby').hidden=true;}
    catch{message.textContent='Campus could not load. Check your connection and try again.';}
    finally{busy=false;play.disabled=false;play.textContent='Let’s explore';}
  };
  document.getElementById('lobby-options').onclick=onOptions;
  document.getElementById('previous-character').onclick=()=>select(selected-1);
  document.getElementById('next-character').onclick=()=>select(selected+1);
  document.getElementById('turn-character').onclick=()=>{rotation+=Math.PI/2;};
  window.addEventListener('keydown',event=>{
    if(!visible||busy||!document.getElementById('team-setup').hidden||!document.getElementById('party').hidden)return;
    if(event.target.matches('input,textarea,select'))return;
    if(!document.getElementById('lobby-info').hidden){
      if(event.code==='Escape')document.getElementById('close-lobby-info').click();
      if(event.code==='Tab'){event.preventDefault();document.getElementById('close-lobby-info').focus();}
      return;
    }
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.code==='ArrowLeft'||event.code==='ArrowRight'){event.preventDefault();select(selected+(event.code==='ArrowLeft'?-1:1));}
    if(/^Digit[1-4]$/.test(event.code))select(Number(event.code.at(-1))-1);
    if(event.code==='Enter'&&event.target===document.body){event.preventDefault();play.click();}
  });
  select(selected);
  return {get selected(){return selected;},get visible(){return visible;},hide(){visible=false;document.body.classList.remove('in-lobby');document.getElementById('lobby').hidden=true;},show(){visible=true;message.textContent='Choose your character. Make yourself at home.';document.body.classList.add('in-lobby');document.getElementById('lobby').hidden=false;},
    resize(w,h){camera.aspect=w/h;camera.position.set(0,2.5,w<650?8:7.7);camera.lookAt(0,1,0);camera.updateProjectionMatrix();stage.position.set(w<650?0:1.25,w<650?.6:.72,0);stage.scale.setScalar(w<650?.88:1);},
    render(renderer,dt){elapsed+=dt;preview?.mixer.update(dt);if(preview)preview.root.rotation.y=THREE.MathUtils.damp(preview.root.rotation.y,rotation-.28,5,dt);particles.rotation.y=Math.sin(elapsed*.08)*.05;renderer.setScissorTest(false);renderer.setViewport(0,0,innerWidth,innerHeight);renderer.render(scene,camera);},
    progress(text){message.textContent=text;}};
}
