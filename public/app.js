'use strict';
window.AtelierReady = (async () => {
 const $=s=>document.querySelector(s);
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const configResponse=await fetch('store.config.json',{cache:'no-store'});
 if(!configResponse.ok)throw new Error('Could not load store.config.json. Start the website using the included launcher.');
 const config=await configResponse.json();
 const apiBase=(config.deployment?.apiBaseUrl||'').replace(/\/$/,'');
 const assetBase=config.deployment?.assetBaseUrl||apiBase||new URL('.',location.href).href;
 function photo(src){return new URL(src,assetBase.endsWith('/')?assetBase:assetBase+'/').href;}
 const preview=config.deployment?.mode==='static';
 async function request(route,options={}){
  if(preview){
   // GitHub Pages has no backend: serve the exported catalogue and refuse everything that would send customer details.
   if(route==='/api/customer/me')return {customer:null,csrf:null};
   if(route!=='/api/products')throw new Error('This is a trial preview. Nothing was sent or saved.');
   const response=await fetch('catalogue.json');if(!response.ok)throw new Error('The preview catalogue could not be loaded.');
   return response.json();
  }
  const response=await fetch(apiBase+route,{credentials:'include',...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});
  let data;try{data=await response.json();}catch{throw new Error('The server returned an unreadable response. Check the backend address.');}
  if(!response.ok)throw Object.assign(new Error(data.message||'The request could not be completed.'),{status:response.status});
  return data;
 }
 const formatter=new Intl.NumberFormat(config.commerce.locale,{style:'currency',currency:config.commerce.currency,maximumFractionDigits:0});
 const money=n=>formatter.format(n);
 const theme=config.theme||{};
 Object.entries(theme).forEach(([key,value])=>{if(/^#[0-9a-f]{6}$/i.test(value))document.documentElement.style.setProperty('--'+key,value);});
 document.querySelectorAll('[data-bind]').forEach(el=>{
  const value=el.dataset.bind.split('.').reduce((v,key)=>v?.[key],config);
  if(typeof value==='string')el.textContent=value;
 });
 document.querySelector('meta[name="description"]').content=config.brand.description;
 if(config.brand.favicon)document.querySelector('link[rel="icon"]').href=photo(config.brand.favicon);
 // WhatsApp needs the country code. A plain ten-digit number is treated as Indian.
 let whatsappNumber=(config.contact.whatsapp||'').replace(/\D/g,'').replace(/^0+/,'');
 if(whatsappNumber.length===10)whatsappNumber='91'+whatsappNumber;
 function setWhatsApp(node,message){node.hidden=!whatsappNumber||!message;if(!node.hidden)node.href=`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;}
 function orderMessage(bag){
  if(!bag.length)return '';
  let total=0;const lines=bag.map((item,i)=>{const p=products.find(p=>p.id===item.id);total+=p.price*item.quantity;return `${i+1}. ${p.name} (${p.id}) × ${item.quantity} — ${money(p.price*item.quantity)}`;});
  return `Hello ${config.brand.name}, I would like to order:\n\n${lines.join('\n')}\n\nItems subtotal: ${money(total)}\n\nPlease confirm availability, delivery and payment.`;
 }
 if(preview)document.querySelector('.announcement').textContent=whatsappNumber?'Trial preview · Order with us on WhatsApp':'Trial preview · Orders and enquiries are switched off';
 const page=document.body.dataset.page;
 const pageNames={home:'Home',products:'Shop Sarees',product:'Saree Details',cart:'Your Bag',checkout:'Order Request',about:'Our Story',contact:'Contact',admin:'Owner Panel',account:'My Account'};
 document.title=`${pageNames[page]||'Store'} | ${config.brand.name}`;
 const nav=$('#main-nav');
 const current=location.pathname.split('/').pop()||'index.html';
 for(const item of config.navigation){
  if(!/^[a-z0-9-]+\.html$/i.test(item.href))continue;
  const link=document.createElement('a');link.href=item.href;link.textContent=item.label;
  if(item.href===current||(page==='product'&&item.href==='products.html')||(page==='checkout'&&item.href==='cart.html'))link.setAttribute('aria-current','page');
  if(item.href==='cart.html'){const badge=document.createElement('span');badge.className='bag-count';badge.dataset.bagCount='';badge.textContent='0';link.append(badge);}
  nav.append(link);
 }
 $('#copyright').textContent=`© ${new Date().getFullYear()} ${config.brand.name}`;
 const result=['contact','about','account'].includes(page)?{products:[]}:await request('/api/products');
 if(!Array.isArray(result.products))throw new Error('The product catalogue is invalid.');
 let products=result.products;
 function normalizeId(id){return config.categories.some(c=>c.slug===id)?id+'-1':id;}
 function readBag(){
  try{
   const raw=JSON.parse(localStorage.getItem('saree-cart')||'[]');
   if(!Array.isArray(raw))throw new Error('Invalid saved bag');
   const merged=new Map();
   raw.forEach(item=>{if(!item||typeof item.id!=='string'||!Number.isSafeInteger(item.quantity)||item.quantity<1)return;const id=normalizeId(item.id),p=products.find(p=>p.id===id);if(p&&p.stock>0)merged.set(id,Math.min(p.stock,99,(merged.get(id)||0)+item.quantity));});
   return [...merged].map(([id,quantity])=>({id,quantity}));
  }catch{ $('#app-status').textContent='Your saved bag could not be read. Adding a new item will start a fresh bag.';return []; }
 }
 function storedCount(){
  // Pages without the catalogue cannot check stock, so count the saved bag as it is.
  try{const raw=JSON.parse(localStorage.getItem('saree-cart')||'[]');return Array.isArray(raw)?raw.reduce((s,i)=>s+(Number.isSafeInteger(i?.quantity)&&i.quantity>0?i.quantity:0),0):0;}catch{return 0;}
 }
 function updateCount(){const total=products.length?readBag().reduce((s,i)=>s+i.quantity,0):storedCount();document.querySelectorAll('[data-bag-count]').forEach(el=>el.textContent=total);}
 function writeBag(bag){localStorage.setItem('saree-cart',JSON.stringify(bag));updateCount();}
 let toastTimer;
 function toast(message){const node=$('#toast');node.textContent=message;node.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.hidden=true,3500);}
 function imageAttrs(image,sizes='(max-width: 700px) 45vw, (max-width: 1000px) 30vw, 300px'){
  const variants=image.sizes||[];
  const fallback=variants.find(s=>s.width>=480)||variants.at(-1);
  return 'src="'+esc(photo(fallback?.src||image.src))+'"'+(variants.length?' srcset="'+variants.map(s=>esc(photo(s.src))+' '+s.width+'w').join(', ')+'" sizes="'+esc(sizes)+'"':'')+' decoding="async"';
 }
 function setImage(node,image,sizes){
  const variants=image.sizes||[];
  node.sizes=sizes||'(max-width: 700px) 90vw, 540px';
  if(variants.length)node.srcset=variants.map(s=>photo(s.src)+' '+s.width+'w').join(', ');else node.removeAttribute('srcset');
  node.src=photo((variants.find(s=>s.width>=800)||variants.at(-1))?.src||image.src);node.alt=image.alt;
  node.width=image.width||1024;node.height=image.height||1536;
 }
 function card(p){
  const link=`product.html?id=${encodeURIComponent(p.id)}`;
  const node=document.createElement('article');node.className='product-card';
  node.innerHTML=`<a class="product-image-link" href="${link}" aria-label="View ${esc(p.name)}"><img ${imageAttrs(p.images[0])} alt="${esc(p.images[0].alt)}" width="1024" height="1536" loading="lazy">${p.images[1]?`<img class="alternate-image" ${imageAttrs(p.images[1])} alt="" width="1024" height="1536" loading="lazy">`:''}</a><div class="product-info"><p class="eyebrow">${esc(p.category)}</p><h3><a href="${link}">${esc(p.name)}</a></h3><div class="product-info-bottom"><p class="product-price">${esc(money(p.price))}</p><a class="product-view" href="${link}">Discover this piece ↗</a></div></div>`;
  return node;
 }
 function fillGrid(node,items){node.replaceChildren(...items.map(card));}
 updateCount();window.addEventListener('storage',event=>{if(event.key==='saree-cart'||event.key===null){updateCount();if(page==='cart')renderBag();}});
 if(page==='about'&&config.content.aboutImage?.src)setImage($('#about-image'),config.content.aboutImage,'(max-width:700px) 90vw, 480px');
 if(page==='home'){
  $('#hero-footnote').textContent=config.categories.map(c=>c.name).join(' · ');
  const hero=products.find(p=>p.id===config.homepage.heroProductId)||products[0];
  if(hero){setImage($('#hero-image'),hero.images[0],'(max-width: 700px) 90vw, 480px');$('#hero-link').href='product.html?id='+encodeURIComponent(hero.id);if(!config.homepage.heroCaption)$('.hero-caption').textContent=hero.name;}
  $('#category-section').hidden=config.homepage.showCategories===false;
  $('#featured-section').hidden=config.homepage.showFeatured===false;
  const categories=$('#category-grid');
  config.categories.forEach(category=>{
   const p=products.find(p=>p.category===category.name);if(!p)return;
   const a=document.createElement('a');a.className='category-card';a.href='products.html?category='+encodeURIComponent(category.name);
   a.innerHTML=`<img ${imageAttrs(p.images[0])} alt="${esc(category.name)} collection" width="1024" height="1536" loading="lazy"><h3>${esc(category.name)}</h3><p>${esc(category.description)}</p>`;categories.append(a);
  });
  const featured=config.homepage.featuredIds.map(id=>products.find(p=>p.id===id)).filter(Boolean);
  fillGrid($('#featured-grid'),featured.length?featured:products.slice(0,6));
 }
 if(page==='products'){
  const category=$('#category-filter'),search=$('#search'),sort=$('#sort');
  config.categories.forEach(c=>{const o=document.createElement('option');o.value=c.name;o.textContent=c.name;category.append(o);});
  const requested=new URLSearchParams(location.search).get('category');if(config.categories.some(c=>c.name===requested))category.value=requested;
  function render(){
   const query=search.value.trim().toLocaleLowerCase();
   let list=products.filter(p=>(category.value==='all'||p.category===category.value)&&`${p.name} ${p.category} ${p.description}`.toLocaleLowerCase().includes(query));
   if(sort.value==='price-low')list.sort((a,b)=>a.price-b.price);if(sort.value==='price-high')list.sort((a,b)=>b.price-a.price);if(sort.value==='name')list.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
   fillGrid($('#product-grid'),list);$('#product-count').textContent=`${list.length} ${list.length===1?'saree':'sarees'}`;$('#no-products').hidden=!!list.length;
  }
  $('#filters').addEventListener('submit',e=>e.preventDefault());$('#filters').addEventListener('input',render);$('#filters').addEventListener('change',render);$('#filters').addEventListener('reset',()=>setTimeout(render,0));render();
 }
 if(page==='product'){
  const id=normalizeId(new URLSearchParams(location.search).get('id'));
  const p=products.find(p=>p.id===id);
  if(!p){$('#product-error').textContent='This saree could not be found. Please return to the collection.';$('#product-error').hidden=false;}
  else{
   document.title=`${p.name} | ${config.brand.name}`;
   $('#product-name').textContent=p.name;$('#product-category').textContent=p.category;$('#product-description').textContent=p.description;$('#product-about').textContent=p.description;$('#product-price').textContent=money(p.price);$('#product-stock').textContent=p.stock>0?`${p.stock} available`:'Currently unavailable';
   setWhatsApp($('#whatsapp-product'),`Hello ${config.brand.name}, I would like to know more about ${p.name} (${p.id}), ${money(p.price)}.`);
   $('#enquiry-link').href='contact.html?product='+encodeURIComponent(p.name);$('#product-quantity').max=Math.min(p.stock,99);$('#add-to-bag').disabled=p.stock<1;
   const specs=[['Fabric','fabric'],['Length','length'],['Blouse piece','blouse'],['Care','care']].filter(([,key])=>p.details?.[key]);
   $('#product-specs').replaceChildren(...(specs.length?specs.map(([label,key])=>{const line=document.createElement('p'),name=document.createElement('strong');name.textContent=label+': ';line.className='multiline';line.append(name,p.details[key]);return line;}):[Object.assign(document.createElement('p'),{className:'multiline',textContent:config.content.careText||''})]));
   let index=0;const thumbs=$('#gallery-thumbnails');
   function show(i){index=(i+p.images.length)%p.images.length;const image=p.images[index];setImage($('#product-image'),image,'(max-width: 700px) 90vw, 440px');$('#photo-counter').textContent=`${image.label} · ${index+1} / ${p.images.length}`;thumbs.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(index===j)));}
   p.images.forEach((image,i)=>{const b=document.createElement('button');b.type='button';b.className='thumbnail';b.setAttribute('aria-label','Show '+image.label);b.innerHTML=`<img ${imageAttrs(image,'96px')} alt="" width="1024" height="1536" loading="lazy"><span>${esc(image.label)}</span>`;b.addEventListener('click',()=>show(i));thumbs.append(b);});
   thumbs.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));thumbs.children[index].focus();}});
   $('#previous-photo').addEventListener('click',()=>show(index-1));$('#next-photo').addEventListener('click',()=>show(index+1));
   const dialog=$('#image-dialog');$('#zoom-open').addEventListener('click',()=>{$('#zoom-image').src=photo(p.images[index].src);$('#zoom-image').alt=p.images[index].alt;dialog.showModal();});$('#zoom-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
   $('#add-to-bag').addEventListener('click',()=>{
    const amount=Number($('#product-quantity').value),bag=readBag(),existing=bag.find(i=>i.id===p.id),quantity=(existing?.quantity||0)+amount;
    if(!Number.isInteger(amount)||amount<1||quantity>Math.min(p.stock,99)){$('#bag-status').textContent='Please choose a valid quantity within available stock.';return;}
    if(existing)existing.quantity=quantity;else bag.push({id:p.id,quantity});
    try{writeBag(bag);$('#bag-status').textContent=`${p.name} added to your bag.`;toast('A lovely choice. Added to your bag.');}catch{$('#bag-status').textContent='Browser storage is unavailable. Your bag could not be saved.';}
   });
   show(0);$('#product-detail').hidden=false;
   const related=products.filter(item=>item.category===p.category&&item.id!==p.id).slice(0,3);fillGrid($('#related-grid'),related);$('#related-section').hidden=!related.length;
  }
 }
 function renderBag(){
  const bag=readBag(),container=$('#bag-items');container.replaceChildren();let total=0;
  bag.forEach(item=>{
   const p=products.find(p=>p.id===item.id);total+=p.price*item.quantity;
   const row=document.createElement('article');row.className='bag-item';
   row.innerHTML=`<a href="product.html?id=${encodeURIComponent(p.id)}"><img ${imageAttrs(p.images[0])} alt="${esc(p.name)}" width="1024" height="1536"></a><div><p class="eyebrow">${esc(p.category)}</p><h2><a href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a></h2><p>${esc(money(p.price))} each · ${esc(money(p.price*item.quantity))}</p><div class="quantity-controls"><button type="button" data-change="-1" aria-label="Decrease ${esc(p.name)} quantity">−</button><span>Qty: ${item.quantity}</span><button type="button" data-change="1" aria-label="Increase ${esc(p.name)} quantity">+</button><button class="remove-button" type="button">Remove</button></div></div>`;
   row.querySelectorAll('[data-change]').forEach(b=>b.addEventListener('click',()=>{
    const next=readBag(),line=next.find(l=>l.id===p.id);if(!line)return;line.quantity+=Number(b.dataset.change);
    if(line.quantity>Math.min(p.stock,99)){toast('You have reached available stock.');return;}
    try{writeBag(next.filter(i=>i.quantity>0));renderBag();}catch{toast('Your bag changes could not be saved.');}
   }));
   row.querySelector('.remove-button').addEventListener('click',()=>{try{writeBag(readBag().filter(i=>i.id!==p.id));renderBag();}catch{toast('Your bag changes could not be saved.');}});container.append(row);
  });
  $('#bag-status').textContent=bag.length?'Your bag is saved in this browser. Quantities are checked against the current catalogue.':'Your bag is waiting for something lovely. Explore the collection to add a saree.';
  setWhatsApp($('#whatsapp-order'),orderMessage(bag));$('#request-order').hidden=preview&&!!whatsappNumber;
  $('#bag-summary').hidden=!bag.length;$('#bag-total').textContent=money(total);updateCount();
 }
 if(page==='cart'){renderBag();$('#empty-bag').addEventListener('click',()=>{try{writeBag([]);renderBag();}catch{toast('Your bag could not be cleared.');}});}
 if(page==='contact'){
  const container=$('#contact-details'),c=config.contact;
  if(c.email){const a=document.createElement('a');a.href='mailto:'+c.email;a.textContent=c.email;container.append(a);}
  if(c.phone){const a=document.createElement('a');a.href='tel:'+c.phone.replace(/[^+\d]/g,'');a.textContent=c.phone;container.append(a);}
  if(c.whatsapp){const a=document.createElement('a');a.href='https://wa.me/'+whatsappNumber;a.textContent='Chat on WhatsApp ↗';a.rel='noopener';a.target='_blank';container.append(a);}
  [c.address,c.hours].filter(Boolean).forEach(value=>{const span=document.createElement('span');span.textContent=value;container.append(span);});
  const product=new URLSearchParams(location.search).get('product');if(product)$('#message').value=`I would like to know more about ${product.slice(0,100)}.\n`;
  $('#contact-form').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button'),status=$('#form-status');button.disabled=true;status.textContent='Sending your enquiry…';try{const data=await request('/api/enquiries',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});status.textContent=data.message;form.reset();}catch(error){status.textContent=error.message;}finally{button.disabled=false;}});
 }
 const api={config,preview,setWhatsApp,orderMessage,hasWhatsApp:!!whatsappNumber,products,money,request,photo,imageAttrs,setImage,esc,readBag,writeBag,toast,async refreshProducts(){products=(await request('/api/products')).products;api.products=products;return products;}};
 if(page==='contact'){if(preview)$('#form-status').textContent=whatsappNumber?'Trial preview: this form is switched off. Please message us on WhatsApp.':'Trial preview: enquiries are switched off.';else window.readyForm($('#contact-form'));}
 window.Atelier=api;return api;
})().catch(error=>{const node=document.querySelector('#app-status');if(node)node.textContent=error.message||'Could not load the store. Check that the backend is running.';throw error;});
