'use strict';
// Owner panel for GitHub Pages, where there is no server. Each save is one commit to the repository; GitHub then republishes the shop.
// The access key stays in this page's memory only: it is never stored, logged, or sent anywhere except api.github.com.
globalThis.createGitHubAdmin=({repository,branch='main',rules,fetch,processImage})=>{
 const PRODUCTS='public/products.seed.json',CONFIG='public/store.config.json';
 const fail=(message,status=400)=>Object.assign(new Error(message),{status});
 const json=value=>JSON.stringify(value,null,2)+'\n';
 const uploads=new Map();let key='',state=null;
 async function api(path,{method='GET',body,raw}={}){
  let response;
  try{response=await fetch(`https://api.github.com/repos/${repository}${path}`,{method,cache:'no-store',headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});}
  catch{throw fail('GitHub could not be reached. Check your internet connection.',503);}
  if(response.ok)return raw?response.text():response.json();
  if(response.status===401)throw fail('GitHub did not accept this key. It may be mistyped or expired.',401);
  if(response.status===403||response.status===404)throw fail('This key cannot change the shop. It needs "Contents: Read and write" for '+repository+'.',403);
  throw fail('GitHub could not complete this request ('+response.status+'). Please try again.',response.status);
 }
 async function load(){
  const head=(await api('/git/ref/heads/'+branch)).object.sha;
  const [products,config]=await Promise.all([PRODUCTS,CONFIG].map(async file=>JSON.parse(await api(`/contents/${file}?ref=${head}`,{raw:true}))));
  return state={head,products,config};
 }
 function exists(src){return uploads.has(src)||state.config.content.aboutImage?.src===src||state.products.some(p=>p.images.some(i=>i.src===src));}
 // change() edits a freshly loaded copy, so a save from another device is kept rather than overwritten.
 async function commit(message,change){
  for(let attempt=1;;attempt++){
   const current=await load(),before={products:json(current.products),config:json(current.config)};
   await change(current);
   const files=[];
   if(json(current.products)!==before.products)files.push({path:PRODUCTS,content:json(current.products)});
   if(json(current.config)!==before.config)files.push({path:CONFIG,content:json(current.config)});
   if(!files.length)return false;
   const text=files.map(f=>f.content).join(''),photos=[...uploads].filter(([src,photo])=>!photo.saved&&text.includes(src));
   for(const [src,photo] of photos){photo.sha??=(await api('/git/blobs',{method:'POST',body:{content:photo.data,encoding:'base64'}})).sha;files.push({path:'public/'+src,sha:photo.sha});}
   const base=await api('/git/commits/'+current.head);
   const tree=await api('/git/trees',{method:'POST',body:{base_tree:base.tree.sha,tree:files.map(f=>({mode:'100644',type:'blob',...f}))}});
   const created=await api('/git/commits',{method:'POST',body:{message,tree:tree.sha,parents:[current.head]}});
   try{await api('/git/refs/heads/'+branch,{method:'PATCH',body:{sha:created.sha,force:false}});}
   catch(error){if((error.status===422||error.status===409)&&attempt<3)continue;throw error;}
   photos.forEach(([,photo])=>photo.saved=true);current.head=created.sha;return true;
  }
 }
 const routes={
  async login({password}){
   key=String(password||'').trim();if(!key)throw fail('Enter your GitHub access key.');
   try{const repo=await api('');if(!repo.permissions?.push)throw fail('This key cannot change the shop. It needs "Contents: Read and write" for '+repository+'.',403);await load();}
   catch(error){key='';throw error;}
   return {token:'github'};
  },
  logout(){key='';state=null;for(const photo of uploads.values())if(photo.preview)URL.revokeObjectURL?.(photo.preview);uploads.clear();return {ok:true};},
  settings(){return {groups:rules.groups,values:Object.fromEntries(rules.fields.map(f=>[f.key,rules.get(state.config,f.key)])),categories:state.config.categories};},
  async saveSettings(body){
   await commit('Update store details from the owner panel',async current=>{
    const values=await rules.validate(body.values,current.products,exists),{categories,renames}=rules.validateCategories(body.categories,current.config.categories,current.products);
    current.products.forEach(p=>{if(renames.has(p.category))p.category=renames.get(p.category);});rules.apply(current.config,{values,categories});
   });return {ok:true};
  },
  async saveProduct(id,body){
   let product;
   await commit('Update '+id+' from the owner panel',async current=>{product=await rules.validateProduct(id,body,current.config.categories,exists);const i=current.products.findIndex(p=>p.id===id);if(i<0)current.products.push(product);else current.products[i]=product;});
   return {ok:true,product};
  },
  async deleteProduct(id){await commit('Delete '+id+' from the owner panel',current=>{const i=current.products.findIndex(p=>p.id===id);if(i<0)throw fail('Product not found.',404);current.products.splice(i,1);});return {ok:true};},
  async upload({files}){
   if(!Array.isArray(files)||files.length<1||files.length>6)throw fail('Choose between one and six images.');
   const images=[];
   for(const file of files){const photo=await processImage(file.data),src=`images/uploads/${crypto.randomUUID()}.${photo.extension}`;uploads.set(src,photo);images.push({src,alt:'Product photograph',label:'View '+(images.length+1)});}
   return {images};
  }
 };
 return {
  preview:src=>uploads.get(src)?.preview,
  products:()=>state.products.map(p=>({...p,images:p.images.map(i=>({...i}))})),
  async call(route,options={}){
   const method=options.method||'GET',body=options.body?JSON.parse(options.body):{};
   if(route==='/login')return routes.login(body);
   if(route==='/logout')return routes.logout();
   if(!key)throw fail('Please sign in to the owner panel.',401);
   if(route==='/records')return {orders:[],enquiries:[]};
   if(route==='/uploads')return routes.upload(body);
   if(route==='/settings')return method==='PUT'?routes.saveSettings(body):routes.settings();
   const id=decodeURIComponent(route.match(/^\/products\/([^/]+)$/)?.[1]||'');
   if(id&&method==='PUT')return routes.saveProduct(id,body);if(id&&method==='DELETE')return routes.deleteProduct(id);
   throw fail('Unknown request.',404);
  }
 };
};
// Shrinks large photographs and strips embedded details such as location before upload.
globalThis.processPhoto=async data=>{
 let bitmap;try{bitmap=await createImageBitmap(await (await fetch('data:application/octet-stream;base64,'+data)).blob(),{imageOrientation:'from-image'});}catch{throw new Error('This photograph is damaged or not supported. Use PNG, JPEG or WebP.');}
 const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
 canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
 const make=type=>new Promise(resolve=>canvas.toBlob(resolve,type,.88));let blob=await make('image/webp');if(blob?.type!=='image/webp')blob=await make('image/jpeg');
 const url=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});
 return {data:url.split(',')[1],extension:blob.type==='image/webp'?'webp':'jpg',preview:URL.createObjectURL(blob)};
};
