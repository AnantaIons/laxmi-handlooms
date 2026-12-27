'use strict';
(async()=>{
 const A=await window.AtelierReady,$=s=>document.querySelector(s);
 let token='',images=[],editing=false;
 const status=$('#admin-status');
 async function call(route,options={}){return A.request('/api/admin'+route,{...options,headers:{...options.headers,Authorization:'Bearer '+token}});}
 function report(message){status.textContent=message;}
 function renderOptions(selected=''){
  const select=$('#admin-product');select.replaceChildren(new Option('Choose a saree',''));
  A.products.forEach(p=>select.append(new Option(p.name,p.id)));select.value=selected;
 }
 A.config.categories.forEach(c=>$('#edit-category').append(new Option(c.name,c.name)));
 function renderGallery(){
  const grid=$('#admin-gallery');grid.replaceChildren();
  images.forEach((photo,index)=>{
   const box=document.createElement('div');box.className='admin-photo';
   const img=document.createElement('img');A.setImage(img,photo,'140px');img.alt=photo.alt;
   const label=document.createElement('input');label.value=photo.label;label.maxLength=40;label.setAttribute('aria-label',`Label for image ${index+1}`);label.addEventListener('input',()=>photo.label=label.value);
   const alt=document.createElement('input');alt.value=photo.alt;alt.maxLength=200;alt.setAttribute('aria-label',`Description for image ${index+1}`);alt.addEventListener('input',()=>photo.alt=alt.value);
   const note=document.createElement('p');note.className='small';note.textContent=index===0?'Main photograph':`Photograph ${index+1}`;
   const main=document.createElement('button');main.type='button';main.className='text-button';main.textContent='Make main';main.disabled=index===0;main.addEventListener('click',()=>{images.splice(index,1);images.unshift(photo);renderGallery();});
   const up=document.createElement('button');up.type='button';up.className='plain-button';up.textContent='←';up.setAttribute('aria-label','Move photograph earlier');up.disabled=index===0;up.addEventListener('click',()=>{[images[index-1],images[index]]=[images[index],images[index-1]];renderGallery();});
   const down=document.createElement('button');down.type='button';down.className='plain-button';down.textContent='→';down.setAttribute('aria-label','Move photograph later');down.disabled=index===images.length-1;down.addEventListener('click',()=>{[images[index+1],images[index]]=[images[index],images[index+1]];renderGallery();});
   const remove=document.createElement('button');remove.type='button';remove.className='text-button';remove.textContent='Remove';remove.addEventListener('click',()=>{images.splice(index,1);renderGallery();});
   box.append(img,note,label,alt,main,up,down,remove);grid.append(box);
  });
 }
 function newProduct(){
  editing=false;$('#product-form').reset();$('#edit-id').disabled=false;$('#editor-title').textContent='Add a product';$('#admin-product').value='';images=[];
  const first=A.config.categories[0];$('#edit-category').value=first.name;$('#edit-stock').value=10;renderGallery();suggestId();
 }
 function suggestId(){if(editing)return;const category=A.config.categories.find(c=>c.name===$('#edit-category').value);let n=1;while(A.products.some(p=>p.id===`${category.slug}-${n}`))n++;$('#edit-id').value=`${category.slug}-${n}`;$('#edit-name').value=`${category.name} ${n}`;}
 $('#edit-category').addEventListener('change',suggestId);$('#new-product').addEventListener('click',newProduct);
 $('#admin-product').addEventListener('change',()=>{
  const p=A.products.find(p=>p.id===$('#admin-product').value);if(!p){newProduct();return;}
  editing=true;$('#editor-title').textContent='Edit '+p.name;$('#edit-id').value=p.id;$('#edit-id').disabled=true;$('#edit-name').value=p.name;$('#edit-category').value=p.category;$('#edit-price').value=p.price;$('#edit-stock').value=p.stock;$('#edit-description').value=p.description;$('#upload-images').value='';images=p.images.map(i=>({...i}));renderGallery();
 });
 function readFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Could not read '+file.name));reader.readAsDataURL(file);});}
 $('#upload-button').addEventListener('click',async()=>{
  const files=[...$('#upload-images').files],button=$('#upload-button');
  if(!files.length||files.length>6){report('Choose between one and six photographs.');return;}
  if(images.length+files.length>12){report('A product can have up to twelve photographs.');return;}
  if(files.some(f=>f.size>3*1024*1024)){report('Each photograph must be smaller than 3 MB.');return;}
  button.disabled=true;report('Uploading photographs…');
  try{const payload=[];for(const file of files)payload.push({data:await readFile(file)});const result=await call('/uploads',{method:'POST',body:JSON.stringify({files:payload})});images.push(...result.images.map((image,i)=>({...image,label:images.length+i===0?'Front':'View '+(images.length+i+1),alt:$('#edit-name').value+' photograph'})));renderGallery();$('#upload-images').value='';report('Photographs uploaded. Arrange them, then save the product.');}catch(e){report(e.message);}finally{button.disabled=false;}
 });
 $('#product-form').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.currentTarget.querySelector('button[type="submit"]')||e.submitter;
  if($('#upload-images').files.length){report('Upload your selected photographs before saving.');return;}
  if(!images.length){report('Upload at least one photograph before saving.');return;}
  const id=$('#edit-id').value.trim();
  if(!editing&&A.products.some(p=>p.id===id)){report('That product ID already exists. Choose it in the edit list or use another ID.');return;}
  button.disabled=true;report('Saving product…');
  try{await call('/products/'+encodeURIComponent(id),{method:'PUT',body:JSON.stringify({name:$('#edit-name').value,category:$('#edit-category').value,price:Number($('#edit-price').value),stock:Number($('#edit-stock').value),description:$('#edit-description').value,images})});await A.refreshProducts();renderOptions(id);editing=true;$('#edit-id').disabled=true;$('#editor-title').textContent='Edit '+$('#edit-name').value;report('Product saved. Refresh a store page to see your changes.');}catch(error){report(error.message);}finally{button.disabled=false;}
 });
 function renderRecords(node,records,type){
  node.replaceChildren();if(!records.length){node.textContent='Nothing here yet.';return;}
  [...records].reverse().forEach(record=>{
   const box=document.createElement('article');box.className='record';
   const heading=document.createElement('h3');heading.textContent=type==='order'?record.id:record.name;
   const details=document.createElement('p');details.textContent=`${record.name} · ${record.email}\n${new Date(record.createdAt).toLocaleString()}`;
   const body=document.createElement('p');body.textContent=type==='order'?`${record.phone}\n${record.address}\n\n${record.items.map(i=>`${i.name} × ${i.quantity} — ${A.money(i.subtotal)}`).join('\n')}\n\nItems subtotal: ${A.money(record.subtotal)}\nStatus: requested. Payment not collected.`:record.message;
   box.append(heading,details,body);node.append(box);
  });
 }
 async function records(){const data=await call('/records');renderRecords($('#admin-orders'),data.orders,'order');renderRecords($('#admin-enquiries'),data.enquiries,'enquiry');}
 $('#refresh-records').addEventListener('click',async()=>{try{await records();report('Enquiries and requests refreshed.');}catch(e){report(e.message);}});
 $('#login-form').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;report('Signing in…');
  try{const data=await A.request('/api/admin/login',{method:'POST',body:JSON.stringify({password:$('#password').value})});token=data.token;$('#password').value='';await A.refreshProducts();renderOptions();newProduct();await records();$('#login-form').hidden=true;$('#admin-panel').hidden=false;$('#logout').hidden=false;report('Signed in. Choose a product to manage its photographs and details.');}catch(e){report(e.message);}finally{button.disabled=false;}
 });
 window.readyForm($('#login-form'));window.readyForm($('#product-form'));
 $('#logout').addEventListener('click',async()=>{try{await call('/logout',{method:'POST'});}catch{}token='';images=[];$('#admin-gallery').replaceChildren();$('#admin-orders').replaceChildren();$('#admin-enquiries').replaceChildren();$('#admin-panel').hidden=true;$('#logout').hidden=true;$('#login-form').hidden=false;report('Signed out.');});
})().catch(error=>{const status=document.querySelector('#admin-status');if(status)status.textContent=error.message;});
