'use strict';
(async()=>{
 const A=await window.AtelierReady,$=s=>document.querySelector(s);
 let token='',images=[],editing=false;
 const status=$('#admin-status');
 // On GitHub Pages the same panel saves to the repository instead of the shop's own server.
 const online=A.preview?createGitHubAdmin({repository:A.config.deployment.repository,branch:A.config.deployment.branch,rules:SettingsRules,fetch:(...args)=>fetch(...args),processImage:processPhoto}):null;
 if(online){
  const published=new Map(A.products.flatMap(p=>p.images).concat(A.config.content.aboutImage||[]).map(i=>[i.original,i]));
  const withSizes=image=>{if(!image?.src)return image;const preview=online.preview(image.src),live=published.get(image.src);return {...image,sizes:preview?[{src:preview,width:800}]:live?.sizes||[{src:`https://raw.githubusercontent.com/${A.config.deployment.repository}/${A.config.deployment.branch}/public/${image.src}`,width:800}]};};
  A.refreshProducts=async()=>A.products=online.products().map(p=>({...p,images:p.images.map(withSizes)}));
  A.request=(route,options)=>online.call(route.replace('/api/admin',''),options);
  A.dress=result=>{if(result.images)result.images=result.images.map(withSizes);if(result.values)result.values['content.aboutImage']=withSizes(result.values['content.aboutImage']);return result;};
  document.querySelector('[data-tab=records]').hidden=true;
 }
 const saved=online?'The live shop updates in about two minutes.':'Refresh a store page to see your changes.';
 async function call(route,options={}){const result=await A.request('/api/admin'+route,{...options,headers:{...options.headers,Authorization:'Bearer '+token}});return A.dress?A.dress(result):result;}
 function report(message){status.textContent=message;}
 function renderOptions(selected=''){
  const select=$('#admin-product');select.replaceChildren(new Option('Choose a saree',''));
  A.products.forEach(p=>select.append(new Option(p.name,p.id)));select.value=selected;renderCatalogue();
 }
 function edit(id){$('#admin-product').value=id;$('#admin-product').dispatchEvent(new Event('change'));$('#admin-editor').scrollIntoView();$('#edit-name').focus({preventScroll:true});}
 function renderCatalogue(){
  const query=$('#admin-search').value.trim().toLocaleLowerCase(),list=A.products.filter(p=>`${p.name} ${p.id} ${p.category} ${p.description}`.toLocaleLowerCase().includes(query));
  $('#admin-count').textContent=`${list.length} of ${A.products.length} sarees · ${A.products.filter(p=>p.stock<1).length} out of stock`;
  $('#admin-catalogue').replaceChildren(...list.map(p=>{
   const card=document.createElement('article'),photos=document.createElement('div'),title=document.createElement('h3'),facts=document.createElement('p'),description=document.createElement('p'),button=document.createElement('button');
   card.className='admin-card';photos.className='admin-card-photos';
   p.images.forEach(image=>{const img=document.createElement('img');img.loading='lazy';A.setImage(img,image,'100px');img.title=image.label;photos.append(img);});
   title.textContent=p.name;facts.className='admin-card-facts';facts.textContent=`${p.category} · ${A.money(p.price)} · ${p.stock>0?p.stock+' in stock':'Out of stock'}`;
   description.className='small';description.textContent=[p.description,p.details?.fabric&&'Fabric: '+p.details.fabric,p.details?.length&&'Length: '+p.details.length,p.details?.blouse&&'Blouse: '+p.details.blouse,p.details?.care&&'Care: '+p.details.care].filter(Boolean).join(' · ');
   button.type='button';button.className='button secondary';button.textContent='Edit photos & details';button.setAttribute('aria-label','Edit '+p.name);button.addEventListener('click',()=>edit(p.id));
   card.append(photos,title,facts,description,button);return card;
  }));
 }
 $('#admin-search').addEventListener('input',renderCatalogue);
 let categories=A.config.categories;
 function renderCategoryOptions(){$('#edit-category').replaceChildren(...categories.map(c=>new Option(c.name,c.name)));}
 renderCategoryOptions();
 const detailKeys=['fabric','length','blouse','care'];
 function showTab(name){document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===name)));document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==name);}
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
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
   const replace=document.createElement('label'),file=document.createElement('input');replace.className='text-button replace-photo';replace.textContent='Replace';file.type='file';file.accept='image/png,image/jpeg,image/webp';file.setAttribute('aria-label',`Replace image ${index+1}`);replace.append(file);
   file.addEventListener('change',async()=>{
    const chosen=file.files[0];if(!chosen)return;if(chosen.size>3*1024*1024){report('Each photograph must be smaller than 3 MB.');file.value='';return;}
    file.disabled=true;report('Uploading photograph…');
    try{const result=await call('/uploads',{method:'POST',body:JSON.stringify({files:[{data:await readFile(chosen)}]})}),at=images.indexOf(photo);if(at>=0){images[at]={...result.images[0],label:photo.label,alt:photo.alt};renderGallery();report('Photograph replaced. Save the product to use it.');}}catch(e){report(e.message);file.disabled=false;file.value='';}
   });
   box.append(img,note,label,alt,main,up,down,replace,remove);grid.append(box);
  });
 }
 function newProduct(){
  editing=false;$('#delete-product').hidden=true;$('#product-form').reset();$('#edit-id').disabled=false;$('#editor-title').textContent='Add a product';$('#admin-product').value='';images=[];
  const first=categories[0];$('#edit-category').value=first.name;$('#edit-stock').value=10;renderGallery();suggestId();
 }
 function suggestId(){if(editing)return;const category=categories.find(c=>c.name===$('#edit-category').value);let n=1;while(A.products.some(p=>p.id===`${category.slug}-${n}`))n++;$('#edit-id').value=`${category.slug}-${n}`;$('#edit-name').value=`${category.name} ${n}`;}
 $('#edit-category').addEventListener('change',suggestId);$('#new-product').addEventListener('click',()=>{newProduct();$('#edit-name').focus();});
 $('#admin-product').addEventListener('change',()=>{
  const p=A.products.find(p=>p.id===$('#admin-product').value);if(!p){newProduct();return;}
  editing=true;$('#editor-title').textContent='Edit '+p.name;$('#edit-id').value=p.id;$('#edit-id').disabled=true;$('#edit-name').value=p.name;$('#edit-category').value=p.category;$('#edit-price').value=p.price;$('#edit-stock').value=p.stock;$('#edit-description').value=p.description;detailKeys.forEach(k=>$('#edit-'+k).value=p.details?.[k]||'');$('#delete-product').hidden=false;$('#upload-images').value='';images=p.images.map(i=>({...i}));renderGallery();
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
  try{await call('/products/'+encodeURIComponent(id),{method:'PUT',body:JSON.stringify({name:$('#edit-name').value,category:$('#edit-category').value,price:Number($('#edit-price').value),stock:Number($('#edit-stock').value),description:$('#edit-description').value,details:Object.fromEntries(detailKeys.map(k=>[k,$('#edit-'+k).value])),images})});await A.refreshProducts();renderOptions(id);await loadSettings(true);editing=true;$('#delete-product').hidden=false;$('#edit-id').disabled=true;$('#editor-title').textContent='Edit '+$('#edit-name').value;report('Product saved. '+saved);}catch(error){report(error.message);}finally{button.disabled=false;}
 });
 $('#delete-product').addEventListener('click',async()=>{
  const id=$('#edit-id').value,button=$('#delete-product');
  if(!editing||!confirm(`Delete ${$('#edit-name').value} from the shop? This cannot be undone. To hide it from sale instead, set its stock to 0.`))return;
  button.disabled=true;
  try{await call('/products/'+encodeURIComponent(id),{method:'DELETE'});await A.refreshProducts();renderOptions();await loadSettings(true);newProduct();report('Saree deleted.'+(online?' '+saved:''));}catch(e){report(e.message);}finally{button.disabled=false;}
 });
 // The store details form is built from the list the server sends, so both always agree.
 let readers={};
 function field(def,value){
  const box=document.createElement('div'),label=document.createElement('label'),id='set-'+def.key.replace('.','-');box.className='field';label.htmlFor=id;label.textContent=def.label;
  let input;
  if(def.type==='products'){
   const set=document.createElement('fieldset'),legend=document.createElement('legend');set.className='choice-list';legend.textContent=`${def.label} (up to ${def.max})`;set.append(legend);
   const order=[...value.map(id=>A.products.find(p=>p.id===id)).filter(Boolean),...A.products.filter(p=>!value.includes(p.id))];
   for(const p of order){const line=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.value=p.id;check.checked=value.includes(p.id);line.className='check-label';line.append(check,p.name);set.append(line);}
   readers[def.key]=()=>[...set.querySelectorAll('input:checked')].map(i=>i.value);box.append(set);return box;
  }
  if(def.type==='image'){
   let current=value;const img=document.createElement('img'),alt=document.createElement('input');img.className='settings-photo';
   const show=()=>{if(current?.src){A.setImage(img,current,'200px');alt.value=current.alt||'';}};show();
   input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';
   alt.maxLength=200;alt.setAttribute('aria-label',def.label+' description');alt.placeholder='Describe the photograph';
   input.addEventListener('change',async()=>{
    const file=input.files[0];if(!file)return;if(file.size>3*1024*1024){report('Each photograph must be smaller than 3 MB.');input.value='';return;}
    input.disabled=true;report('Uploading photograph…');
    try{const result=await call('/uploads',{method:'POST',body:JSON.stringify({files:[{data:await readFile(file)}]})});current=result.images[0];show();report('Photograph uploaded. Save store details to use it.');}catch(e){report(e.message);}finally{input.disabled=false;input.value='';}
   });
   readers[def.key]=()=>current?.src?{src:current.src,alt:alt.value}:undefined;input.id=id;box.append(label,img,input,alt);return box;
  }
  if(def.type==='product'){input=document.createElement('select');A.products.forEach(p=>input.append(new Option(p.name,p.id)));input.value=value;}
  else if(def.long){input=document.createElement('textarea');input.rows=3;input.value=value??'';}
  else{input=document.createElement('input');input.type=def.type==='boolean'?'checkbox':def.type||'text';if(def.type==='boolean')input.checked=value!==false;else input.value=value??'';}
  if(def.max&&def.type!=='product'&&def.type!=='color')input.maxLength=def.max;
  input.required=!!def.required;input.id=id;readers[def.key]=()=>def.type==='boolean'?input.checked:input.value;
  if(def.type==='boolean'){label.className='check-label';label.prepend(input);box.append(label);}else box.append(label,input);
  return box;
 }
 function categoryRow(category={}){
  const row=document.createElement('div'),name=document.createElement('input'),description=document.createElement('input'),remove=document.createElement('button');
  row.className='category-row';row.dataset.slug=category.slug||'';name.value=category.name||'';name.maxLength=50;name.required=true;name.placeholder='Collection name';name.setAttribute('aria-label','Collection name');
  description.value=category.description||'';description.maxLength=120;description.placeholder='Short description';description.setAttribute('aria-label','Collection description');
  remove.type='button';remove.className='text-button';remove.textContent='Remove';remove.addEventListener('click',()=>row.remove());row.append(name,description,remove);$('#category-rows').append(row);return name;
 }
 $('#add-category').addEventListener('click',()=>categoryRow().focus());
 let settingsDirty=false;$('#settings-form').addEventListener('input',()=>settingsDirty=true);$('#settings-form').addEventListener('click',e=>{if(e.target.closest('.category-row button'))settingsDirty=true;});
 async function loadSettings(keepEdits=false){
  if(keepEdits&&settingsDirty)return;
  const data=await call('/settings');readers={};categories=data.categories;renderCategoryOptions();
  $('#settings-groups').replaceChildren(...data.groups.map(group=>{const section=document.createElement('section'),heading=document.createElement('h2');heading.textContent=group.title;section.append(heading);if(group.note){const note=document.createElement('p');note.className='small';note.textContent=group.note;section.append(note);}section.append(...group.fields.map(def=>field(def,data.values[def.key]??(def.type==='products'?[]:undefined))));return section;}));
  $('#category-rows').replaceChildren();categories.forEach(categoryRow);settingsDirty=false;
 }
 $('#settings-form').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;report('Saving store details…');
  try{
   const values=Object.fromEntries(Object.entries(readers).map(([key,read])=>[key,read()]));
   await call('/settings',{method:'PUT',body:JSON.stringify({values,categories:[...document.querySelectorAll('.category-row')].map(row=>({slug:row.dataset.slug,name:row.children[0].value,description:row.children[1].value}))})});
   await A.refreshProducts();await loadSettings();renderOptions();newProduct();report('Store details saved. '+saved);
  }catch(error){report(error.message);}finally{button.disabled=false;$('#admin-status').scrollIntoView({block:'center'});}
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
  try{const data=await A.request('/api/admin/login',{method:'POST',body:JSON.stringify({password:$('#password').value})});token=data.token;$('#password').value='';await A.refreshProducts();await loadSettings();renderOptions();newProduct();await records();showTab('products');$('#login-form').hidden=true;$('#admin-panel').hidden=false;$('#logout').hidden=false;report('Signed in. All your sarees are listed below.');}catch(e){report(e.message);}finally{button.disabled=false;}
 });
 window.readyForm($('#login-form'));window.readyForm($('#product-form'));window.readyForm($('#settings-form'));
 $('#logout').addEventListener('click',async()=>{try{await call('/logout',{method:'POST'});}catch{}token='';images=[];$('#admin-gallery').replaceChildren();$('#admin-catalogue').replaceChildren();$('#admin-search').value='';$('#settings-groups').replaceChildren();settingsDirty=false;$('#admin-orders').replaceChildren();$('#admin-enquiries').replaceChildren();$('#admin-panel').hidden=true;$('#logout').hidden=true;$('#login-form').hidden=false;report('Signed out.');});
})().catch(error=>{const status=document.querySelector('#admin-status');if(status)status.textContent=error.message;});
