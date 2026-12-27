const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
test('boutique API and asset integration',async t=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'saree-test-'));
 await require('./fixtures')(temp);process.env.DATA_DIR=temp;process.env.ADMIN_PASSWORD=crypto.randomBytes(24).toString('hex');
 const app=require('../server');const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;let token,uploadedPath,uploadedSizes=[];
 async function request(route,method='GET',body,auth=false){const r=await fetch(base+route,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(auth?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json()};}
 try{
  await t.test('25 products, five categories, three distinct views each, all assets served',async()=>{
   const {status,data}=await request('/api/products');assert.equal(status,200);assert.equal(data.products.length,25);
   const counts={};const photos=new Set();
   for(const p of data.products){counts[p.category]=(counts[p.category]||0)+1;assert.equal(p.images.length,3);for(const image of p.images){photos.add(image.src);assert.equal((await fetch(base+'/'+image.src,{method:'HEAD'})).status,200);}}
   assert.equal(photos.size,75);assert.deepEqual(Object.values(counts),[5,5,5,5,5]);
   assert.equal((await request('/api/products/chanderi-5')).data.product.name,'Chanderi 5');assert.equal((await request('/api/products/chanderi')).data.product.id,'chanderi-1');assert.equal((await request('/api/products/missing')).status,404);
  });
  await t.test('all pages, configuration and scripts are served',async()=>{
   for(const page of ['index.html','products.html','product.html','cart.html','checkout.html','contact.html','about.html','admin.html','app.js','admin.js','style.css','store.config.json'])assert.equal((await fetch(base+'/'+page)).status,200,page);
   assert.equal((await fetch(base+'/../backend/data/orders.json')).status,404);
  });
  await t.test('enquiries validate and persist outside the public directory',async()=>{
   assert.equal((await request('/api/enquiries','POST',{name:' ',email:'bad',message:'test'})).status,400);
   const result=await request('/api/enquiries','POST',{name:'Test Customer',email:'test@example.com',message:'Please explain Chanderi 2.'});assert.equal(result.status,201);
   const rows=JSON.parse(await fs.readFile(path.join(temp,'enquiries.json')));assert.equal(rows.length,1);assert.equal(rows[0].id,result.data.id);
  });
  await t.test('order requests recalculate price and reject invalid stock',async()=>{
   const body={name:'Test Customer',email:'test@example.com',phone:'9999999999',address:'Test address, Jaipur 302001',items:[{id:'chanderi-2',quantity:2,price:1}],subtotal:1};
   const result=await request('/api/order-requests','POST',body);assert.equal(result.status,201);assert.equal(result.data.subtotal,2799*2);
   assert.equal((await request('/api/order-requests','POST',{...body,items:[{id:'chanderi-2',quantity:11}]})).status,400);
   const rows=JSON.parse(await fs.readFile(path.join(temp,'orders.json')));assert.equal(rows[0].paymentStatus,'not_collected');
  });
  await t.test('owner authentication protects uploads, edits and customer records',async()=>{
   assert.equal((await request('/api/admin/records')).status,401);
   assert.equal((await request('/api/admin/login','POST',{password:'incorrect'})).status,401);
   const login=await request('/api/admin/login','POST',{password:process.env.ADMIN_PASSWORD});assert.equal(login.status,200);token=login.data.token;
   const records=await request('/api/admin/records','GET',null,true);assert.equal(records.data.orders.length,1);assert.equal(records.data.enquiries.length,1);
   assert.equal((await request('/api/admin/uploads','POST',{files:[{data:Buffer.from('<svg/>').toString('base64')}]},true)).status,400);
   const png=(await require('sharp')({create:{width:2,height:3,channels:3,background:'#885566'}}).png().toBuffer()).toString('base64');
   const damaged=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]).toString('base64');
   assert.equal((await request('/api/admin/uploads','POST',{files:[{data:damaged}]},true)).status,400);
   const upload=await request('/api/admin/uploads','POST',{files:[{data:png}]},true);assert.equal(upload.status,201);
   const uploaded=upload.data.images[0];const optimized=path.join(__dirname,'../../public/images/optimized'),key=path.basename(uploaded.sizes[0].src).split('-')[0];uploadedSizes=(await fs.readdir(optimized)).filter(f=>f.startsWith(key)).map(f=>path.join(optimized,f));uploadedPath=path.join(__dirname,'../../public',uploaded.src);assert.equal((await fetch(base+'/'+uploaded.src,{method:'HEAD'})).status,200);
   try{
    const added=await request('/api/admin/products/chanderi-6','PUT',{name:'Chanderi 6',category:'Chanderi',price:3999,stock:2,description:'Test owner upload',images:[uploaded]},true);assert.equal(added.status,200);
    assert.equal((await request('/api/products/chanderi-6')).data.product.images[0].src,uploaded.src);
   }finally{/* Keep the referenced photo until the API checks finish. */}
   const product=(await request('/api/products/chanderi-2')).data.product;
   const updated=await request('/api/admin/products/chanderi-2','PUT',{...product,price:3200,stock:4},true);assert.equal(updated.status,200);assert.equal((await request('/api/products/chanderi-2')).data.product.price,3200);
   assert.equal((await request('/api/admin/products/chanderi-2','PUT',{...product,images:[{src:'images/../secret.png',alt:'Test',label:'Front'}]},true)).status,400);
   const detailed=await request('/api/admin/products/chanderi-2','PUT',{...product,details:{fabric:'Silk cotton',length:' ',other:'x'}},true);assert.deepEqual(detailed.data.product.details,{fabric:'Silk cotton'});
   assert.equal((await request('/api/admin/products/chanderi-6','DELETE')).status,401);
   assert.equal((await request('/api/admin/products/chanderi-6','DELETE',null,true)).status,200);assert.equal((await request('/api/products/chanderi-6')).status,404);assert.equal((await request('/api/admin/products/chanderi-6','DELETE',null,true)).status,404);
   assert.equal((await request('/api/admin/settings')).status,401);
   const {values,categories}=(await request('/api/admin/settings','GET',null,true)).data,save=(v,c=categories)=>request('/api/admin/settings','PUT',{values:v,categories:c},true);
   assert.ok(Object.values(values).every(v=>v!==undefined),'every setting has a default');
   assert.equal((await save({'theme.accent':'red'})).status,400);assert.equal((await save({'contact.whatsapp':'call me'})).status,400);
   assert.equal((await save({'content.aboutImage':{src:'images/../secret.png'}})).status,400);
   assert.equal((await save({},categories.slice(1))).status,409);
   const changed=categories.map(c=>c.slug==='linen'?{...c,name:'Pure Linen'}:c).concat({name:'Kota Doria',description:'New'});
   assert.equal((await save({...values,'brand.name':'New Name','contact.whatsapp':'+91 99999 99999','homepage.featuredIds':['linen-1','gone']},changed)).status,200);
   const config=(await request('/store.config.json')).data;assert.equal(config.brand.name,'New Name');assert.deepEqual(config.homepage.featuredIds,['linen-1']);assert.equal(config.categories.at(-1).slug,'kota-doria');assert.ok(config.content.aboutImage.sizes.length);assert.equal(config.commerce.currency,'INR');
   assert.equal((await request('/api/products/linen-1')).data.product.category,'Pure Linen');
   assert.equal((await request('/api/admin/settings','PUT',{values:{},categories:changed})).status,401);
   await request('/api/admin/logout','POST',null,true);assert.equal((await request('/api/admin/records','GET',null,true)).status,401);
  });
  await t.test('a missing photograph does not take the catalogue offline',async()=>{
   const file=path.join(temp,'products.json'),saved=await fs.readFile(file,'utf8'),rows=JSON.parse(saved);
   assert.equal(rows.every(p=>p.images.every(i=>!i.sizes)),true,'saved products must not contain generated image sizes');
   rows[0].images[0].src='images/does-not-exist.png';await fs.writeFile(file,JSON.stringify(rows));
   const result=await request('/api/products');assert.equal(result.status,200);assert.equal(result.data.products.length,rows.length);
   await fs.writeFile(file,saved);
  });
  await t.test('photo names survive a changed file date and page photos exist',async()=>{
   const {variants}=require('../images'),src='images/chanderi-1/front.png',file=path.join(__dirname,'../../public',src);
   const stat=await fs.stat(file),before=await variants(src);
   try{await fs.utimes(file,new Date(),new Date(stat.mtimeMs-86400000));assert.deepEqual(await variants(src),before);}finally{await fs.utimes(file,stat.atime,stat.mtime);}
   for(const page of ['index.html','about.html','products.html','product.html','contact.html'])assert.doesNotMatch(await (await fetch(base+'/'+page)).text(),/images\//,page+' must not hard-code photographs');
   assert.ok(before.sizes.length);
  });
  await t.test('unknown pages show the shop 404 page',async()=>{const r=await fetch(base+'/nope.html');assert.equal(r.status,404);assert.match(await r.text(),/slipped away/);});
 }finally{await new Promise(resolve=>server.close(resolve));for(const file of [uploadedPath,...uploadedSizes].filter(Boolean))await fs.rm(file,{force:true});await fs.rm(temp,{recursive:true,force:true});}
});
