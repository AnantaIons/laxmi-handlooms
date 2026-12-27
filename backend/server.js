const fsSync=require('node:fs');
if(typeof process.loadEnvFile==='function' && fsSync.existsSync(require('node:path').join(__dirname,'.env')))process.loadEnvFile(require('node:path').join(__dirname,'.env'));
const express=require('express');
const path=require('node:path');
const fs=require('node:fs/promises');
const crypto=require('node:crypto');
const store=require('./store');
const customers=require('./customers');
const {variants}=require('./images');
const settings=require('./settings');
const sharp=require('sharp');
const app=express();
const publicDir=path.join(__dirname,'../public');
const sessions=new Map(), attempts=new Map();
const wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
app.disable('x-powered-by');
// Trust only explicitly named proxy addresses/subnets, never arbitrary forwarded headers.
const trustedProxy=(process.env.TRUST_PROXY||'').trim();
if(trustedProxy && trustedProxy!=='false'){
 if(/^(true|\d+)$/i.test(trustedProxy))throw new Error('TRUST_PROXY must contain trusted proxy IPs, CIDRs, or loopback, not true or a hop count.');
 app.set('trust proxy',trustedProxy.split(',').map(s=>s.trim()));
}
app.use((req,res,next)=>{
 res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','same-origin');res.set('X-Frame-Options','DENY');
 if(req.path.startsWith('/api/'))res.set('Cache-Control','no-store');
 if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.headers.origin){
  try{const allowed=process.env.SITE_ORIGIN||`${req.protocol}://${req.get('host')}`;
   if(new URL(req.headers.origin).origin!==new URL(allowed).origin)return res.status(403).json({message:'Request origin is not allowed.'});
  }catch{return res.status(403).json({message:'Invalid request origin.'});}
 }
 const allowedOrigin=process.env.SITE_ORIGIN;
 if(allowedOrigin&&req.headers.origin===allowedOrigin){res.set('Access-Control-Allow-Origin',allowedOrigin);res.set('Vary','Origin');res.set('Access-Control-Allow-Credentials','true');res.set('Access-Control-Allow-Headers','Content-Type, Authorization, X-CSRF-Token');res.set('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');}
 if(req.method==='OPTIONS')return res.sendStatus(204);
 next();
});
app.use('/api/admin/uploads',admin,express.json({limit:'26mb'}));
app.use('/api/admin/settings',admin,express.json({limit:'256kb'}));
app.use(express.json({limit:'32kb'}));
function text(value,label,max,min=1){if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw fail(`Please enter a valid ${label}.`);return value.trim();}
function email(value){const s=text(value,'email address',254);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))throw fail('Please enter a valid email address.');return s;}
function throttle(req,bucket,limit,minutes){const key=bucket+':'+req.ip,now=Date.now(),entry=attempts.get(key);if(!entry||entry.until<now){attempts.set(key,{count:1,until:now+minutes*60000});return;}if(++entry.count>limit)throw fail('Too many attempts. Please try again later.',429);}
setInterval(()=>{const now=Date.now();for(const[k,v]of attempts)if(v.until<now)attempts.delete(k);for(const[k,v]of sessions)if(v<now)sessions.delete(k);},60000).unref();
async function catalogueRecords(){return await store.read('products',null)||JSON.parse(await fs.readFile(path.join(publicDir,'products.seed.json'),'utf8'));}
async function products(){
 const catalogue=await catalogueRecords();
 const result=[];
 for(const product of catalogue){const images=[];for(const image of product.images){
  // One missing or damaged photograph must not take the whole shop offline.
  try{images.push({...image,...await variants(image.src)});}catch(error){console.error('Photograph unavailable:',image.src,error.message);images.push({...image});}
 }result.push({...product,images});}
 return result;
}
function normalizeId(id){return ['chanderi','linen','cotton','maheshwari','banarasi'].includes(id)?id+'-1':id;}
app.get('/api/health',(req,res)=>res.json({ok:true,message:'Laxmi Handlooms and Sarees backend is running'}));
app.get('/api/products',wrap(async(req,res)=>res.json({products:await products()})));
app.get('/api/products/:id',wrap(async(req,res)=>{const product=(await products()).find(p=>p.id===normalizeId(req.params.id));if(!product)throw fail('Product not found.',404);res.json({product});}));
app.use('/api/customer',customers.router(throttle));
app.post('/api/form-unavailable',(req,res)=>res.status(503).type('text').send('This form is not ready. Return to the website, reload, and try again. Your information has not been saved.'));
app.post('/api/enquiries',wrap(async(req,res)=>{
 throttle(req,'enquiry',15,15);const b=req.body||{};
 const enquiry={id:crypto.randomUUID(),name:text(b.name,'name',100),email:email(b.email),message:text(b.message,'message',2000),createdAt:new Date().toISOString()};
 await store.update('enquiries',[],list=>[...list,enquiry]);
 res.status(201).json({ok:true,id:enquiry.id,message:'Your enquiry has been saved. Thank you for getting in touch.'});
}));
app.post('/api/order-requests',wrap(async(req,res)=>{
 throttle(req,'order',10,15);const b=req.body||{};
 const account=await customers.identity(req);customers.checkCsrf(req,account);
 if(!Array.isArray(b.items)||!b.items.length||b.items.length>100)throw fail('Your bag is empty or invalid.');
 const catalogue=await products(),merged=new Map();
 for(const line of b.items){if(!line||typeof line.id!=='string'||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>99)throw fail('Invalid item quantity.');const id=normalizeId(line.id);const product=catalogue.find(p=>p.id===id);if(line.expectedUnitPrice!==undefined&&product&&line.expectedUnitPrice!==product.price)throw fail('A price has changed. Review your updated selection before submitting again.',409);merged.set(id,(merged.get(id)||0)+line.quantity);}
 const lines=[...merged].map(([id,quantity])=>{const p=catalogue.find(p=>p.id===id);if(!p||quantity>p.stock)throw fail('An item is unavailable or exceeds available stock. Please update your bag.');return{id,name:p.name,quantity,unitPrice:p.price,subtotal:p.price*quantity};});
 const order={id:'SA-'+crypto.randomBytes(5).toString('hex').toUpperCase(),status:'requested',paymentStatus:'not_collected',customerId:account?.customer.id||null,name:text(b.name,'name',100),email:account?account.customer.email:email(b.email),phone:text(b.phone,'phone number',30,7),address:text(b.address,'delivery address',1000,10),items:lines,subtotal:lines.reduce((s,l)=>s+l.subtotal,0),createdAt:new Date().toISOString()};
 await store.update('orders',[],list=>[...list,order]);
 res.status(201).json({ok:true,id:order.id,subtotal:order.subtotal,message:'Order request saved. No payment has been taken. The store must confirm stock, shipping, taxes, and payment arrangements.'});
}));
function admin(req,res,next){const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(!sessions.has(token)||sessions.get(token)<Date.now())return res.status(401).json({message:'Please sign in to the owner panel.'});next();}
app.post('/api/admin/login',wrap(async(req,res)=>{
 throttle(req,'login',10,15);const expected=process.env.ADMIN_PASSWORD;
 if(!expected||expected.length<12)throw fail('Owner access is not configured. Set ADMIN_PASSWORD to at least 12 characters, then restart the server.',503);
 const hash=s=>crypto.createHash('sha256').update(s).digest();
 if(!crypto.timingSafeEqual(hash(expected),hash(String(req.body?.password||''))))throw fail('Incorrect password.',401);
 const token=crypto.randomBytes(32).toString('hex');sessions.set(token,Date.now()+7200000);res.json({token});
}));
app.post('/api/admin/logout',admin,(req,res)=>{sessions.delete((req.headers.authorization||'').replace(/^Bearer /,''));res.json({ok:true});});
app.get('/api/admin/records',admin,wrap(async(req,res)=>res.json({orders:await store.read('orders',[]),enquiries:await store.read('enquiries',[])})));
app.post('/api/admin/uploads',admin,wrap(async(req,res)=>{
 const files=req.body?.files;if(!Array.isArray(files)||files.length<1||files.length>6)throw fail('Choose between one and six images.');
 const decoded=[];for(const file of files){
  if(!file||typeof file.data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(file.data))throw fail('Invalid image data.');
  const bytes=Buffer.from(file.data,'base64');if(bytes.length>3*1024*1024||bytes.length<12)throw fail('Each photograph must be smaller than 3 MB.');
  let ext;if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='png';else if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)ext='jpg';else if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')ext='webp';else throw fail('Only PNG, JPEG, and WebP photographs are supported.');
  let optimized;try{optimized=await sharp(bytes,{limitInputPixels:40000000}).rotate().webp({quality:85}).toBuffer();}catch{throw fail('This photograph is damaged or too large to process. Choose another image.');}
  decoded.push({bytes:optimized,name:crypto.randomUUID()+'.webp'});
 }
 await fs.mkdir(path.join(publicDir,'images/uploads'),{recursive:true});const images=[];
 for(const f of decoded){await fs.writeFile(path.join(publicDir,'images/uploads',f.name),f.bytes);const src='images/uploads/'+f.name;images.push({src,alt:'Product photograph',label:'View '+(images.length+1),...await variants(src)});}res.status(201).json({images});
}));
app.put('/api/admin/products/:id',admin,wrap(async(req,res)=>{
 const b=req.body||{},id=text(req.params.id,'product ID',80),category=text(b.category,'category',50);
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))throw fail('Use lowercase letters, numbers and hyphens for product IDs.');
 const config=await settings.read();
 if(!config.categories.some(c=>c.name===category))throw fail('Choose a valid category.');
 if(!Number.isSafeInteger(b.price)||b.price<1||b.price>1000000||!Number.isInteger(b.stock)||b.stock<0||b.stock>10000)throw fail('Enter a whole-rupee price and valid stock quantity.');
 if(!Array.isArray(b.images)||b.images.length<1||b.images.length>12)throw fail('A product needs between one and twelve photographs.');
 const images=[];for(const image of b.images){const {src,alt}=await settings.checkImage(image,b.name);images.push({src,alt,label:text(image.label||'View','image label',40)});}
 const details={};for(const [key,label,max] of [['fabric','fabric',200],['length','length',100],['blouse','blouse piece',200],['care','care instructions',1000]]){const value=text(b.details?.[key]??'',label,max,0);if(value)details[key]=value;}
 const product={id,name:text(b.name,'product name',100),category,price:b.price,stock:b.stock,description:text(b.description,'description',2000),details,images};
 const seed=await catalogueRecords();await store.update('products',seed,list=>{const i=list.findIndex(p=>p.id===id);if(i<0)list.push(product);else list[i]=product;return list;});res.json({ok:true,product});
}));
app.delete('/api/admin/products/:id',admin,wrap(async(req,res)=>{
 const seed=await catalogueRecords();
 await store.update('products',seed,list=>{if(!list.some(p=>p.id===req.params.id))throw fail('Product not found.',404);return list.filter(p=>p.id!==req.params.id);});
 res.json({ok:true});
}));
app.get('/api/admin/settings',admin,wrap(async(req,res)=>{
 const config=await settings.publicConfig();
 res.json({groups:settings.groups,values:Object.fromEntries(settings.fields.map(field=>[field.key,settings.get(config,field.key)])),categories:config.categories});
}));
app.put('/api/admin/settings',admin,wrap(async(req,res)=>{
 const catalogue=await catalogueRecords(),values=await settings.validate(req.body?.values,catalogue);
 const current=(await settings.read()).categories,{categories,renames}=settings.validateCategories(req.body.categories,current,catalogue);
 if(renames.size)await store.update('products',catalogue,list=>list.map(p=>renames.has(p.category)?{...p,category:renames.get(p.category)}:p));
 await store.update('settings',{values:{}},saved=>({values:{...saved.values,...values},categories}));
 res.json({ok:true});
}));
app.get('/store.config.json',wrap(async(req,res)=>res.set('Cache-Control','no-cache').json(await settings.publicConfig())));
app.use('/images/optimized',express.static(path.join(publicDir,'images/optimized'),{immutable:true,maxAge:'1y'}));
app.use(express.static(publicDir,{index:'index.html',dotfiles:'deny'}));
app.use('/api',(req,res)=>res.status(404).json({message:'API endpoint not found.'}));
app.use((req,res)=>res.status(404).sendFile(path.join(publicDir,'404.html')));
app.use((error,req,res,next)=>{const status=error.status||500;if(status>=500)console.error('Request failed:',error.message);res.status(status).json({message:status===500?'The server could not complete this request. Please try again.':error.type==='entity.parse.failed'?'Invalid JSON request.':error.message});});
module.exports=app;
if(require.main===module){const port=Number(process.env.PORT)||3000;const server=app.listen(port,()=>console.log(`Laxmi Handlooms and Sarees: http://localhost:${port}\nOwner panel: http://localhost:${port}/admin.html`));server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port is already in use. Stop the old server or choose another PORT.':e.message);process.exitCode=1;});}
