// Rules for everything the owner can edit. Shared by backend/settings.js and the online panel (github-admin.js).
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SettingsRules=factory();})(globalThis,()=>{
'use strict';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const f=(key,label,max,options={})=>({key,label,max,...options});
const groups=[
 {title:'Store identity',fields:[f('brand.name','Store name',80,{required:true}),f('brand.tagline','Tagline (page footer)',120),f('brand.announcement','Announcement strip',160),f('brand.description','Description for search engines',300),f('commerce.demoNotice','Footer notice',200)]},
 {title:'Contact details',note:'Blank entries are hidden from customers.',fields:[f('contact.email','Email',254,{type:'email'}),f('contact.phone','Phone',30,{type:'tel'}),f('contact.whatsapp','WhatsApp number for orders (with country code, for example +91)',30,{type:'tel'}),f('contact.address','Address',400,{long:true}),f('contact.hours','Opening hours',200)]},
 {title:'Home page',fields:[f('homepage.eyebrow','Small heading',60),f('homepage.title','Main heading',120,{required:true,long:true}),f('homepage.description','Introduction',400,{long:true}),f('homepage.heroProductId','Large photograph',80,{type:'product'}),f('homepage.heroCaption','Large photograph caption (blank shows the saree name)',120),f('homepage.showCategories','Show the collections section',0,{type:'boolean'}),f('homepage.categoriesTitle','Collections heading',120),f('homepage.showFeatured','Show the featured sarees section',0,{type:'boolean'}),f('homepage.featuredTitle','Featured sarees heading',120),f('homepage.featuredIds','Featured sarees',12,{type:'products'}),f('content.storyTitle','Story strip heading',160,{long:true}),f('content.storyText','Story strip text',400,{long:true})]},
 {title:'Shop page',fields:[f('content.shopTitle','Heading',120),f('content.shopText','Introduction',400,{long:true})]},
 {title:'Our Story page',fields:[f('content.aboutTitle','Heading',120),f('content.aboutText','Introduction',2000,{long:true}),f('content.aboutHeading','Second heading',120),f('content.aboutBody','Second text',2000,{long:true}),f('content.aboutImage','Photograph',0,{type:'image'})]},
 {title:'Contact page and footer',fields:[f('content.contactTitle','Contact heading',120),f('content.contactText','Contact text',600,{long:true}),f('content.footerText','Footer text',200)]},
 {title:'Text on every saree page',fields:[f('content.careText','Care text when a saree has no details of its own',1000,{long:true}),f('content.deliveryText','Delivery and returns',1500,{long:true})]},
 {title:'Colours',fields:[['background','Page background'],['surface','Panels'],['accent','Main colour'],['text','Text'],['muted','Quiet text'],['border','Lines']].map(([k,l])=>f('theme.'+k,l,7,{type:'color'}))}
];
const fields=groups.flatMap(group=>group.fields);
const get=(object,key)=>key.split('.').reduce((value,part)=>value?.[part],object);
function set(object,key,value){const parts=key.split('.'),last=parts.pop();let node=object;for(const part of parts)node=node[part]??={};node[last]=value;}
function apply(config,saved){
 for(const field of fields)if(saved?.values?.[field.key]!==undefined)set(config,field.key,saved.values[field.key]);
 if(Array.isArray(saved?.categories))config.categories=saved.categories;
 return config;
}
// exists(src) resolves to false when the photograph is not available.
async function checkImage(image,fallbackAlt,exists){
 const src=image?.src,alt=String(image?.alt||fallbackAlt||'Photograph').trim().slice(0,200);
 if(typeof src!=='string'||src.length>250||!/^images\/[a-zA-Z0-9_/-]+\.(png|jpg|jpeg|webp)$/.test(src)||src.includes('..'))throw fail('Invalid image path.');
 if(!await exists(src))throw fail('An image file is missing. Upload it again.');
 return {src,alt};
}
function text(value,label,max,min=1){if(typeof value!=='string'||value.trim().length<min||value.trim().length>max)throw fail(`Please enter a valid ${label}.`);return value.trim();}
async function validateProduct(productId,b,categories,exists){
 const id=text(productId,'product ID',80),category=text(b.category,'category',50);
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))throw fail('Use lowercase letters, numbers and hyphens for product IDs.');
 if(!categories.some(c=>c.name===category))throw fail('Choose a valid category.');
 if(!Number.isSafeInteger(b.price)||b.price<1||b.price>1000000||!Number.isInteger(b.stock)||b.stock<0||b.stock>10000)throw fail('Enter a whole-rupee price and valid stock quantity.');
 if(!Array.isArray(b.images)||b.images.length<1||b.images.length>12)throw fail('A product needs between one and twelve photographs.');
 const images=[];for(const image of b.images){const {src,alt}=await checkImage(image,b.name,exists);images.push({src,alt,label:text(image.label||'View','image label',40)});}
 const details={};for(const [key,label,max] of [['fabric','fabric',200],['length','length',100],['blouse','blouse piece',200],['care','care instructions',1000]]){const value=text(b.details?.[key]??'',label,max,0);if(value)details[key]=value;}
 return {id,name:text(b.name,'product name',100),category,price:b.price,stock:b.stock,description:text(b.description,'description',2000),details,images};
}
async function validate(values,products,exists){
 if(!values||typeof values!=='object')throw fail('Settings are missing.');
 const result={};
 for(const field of fields){
  const value=values[field.key];if(value===undefined)continue;
  const bad=()=>fail(`Please check "${field.label}".`);
  if(field.type==='boolean'){if(typeof value!=='boolean')throw bad();result[field.key]=value;continue;}
  if(field.type==='image'){result[field.key]=await checkImage(value,'Our story',exists);continue;}
  if(field.type==='products'){if(!Array.isArray(value)||value.length>field.max)throw fail(`Choose up to ${field.max} featured sarees.`);result[field.key]=[...new Set(value)].filter(id=>products.some(p=>p.id===id));continue;}
  if(typeof value!=='string')throw bad();
  const text=value.replace(/\r\n/g,'\n').trim();
  if(text.length>field.max||(field.required&&!text))throw bad();
  if(field.type==='color'&&!/^#[0-9a-f]{6}$/i.test(text))throw bad();
  if(field.type==='email'&&text&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))throw bad();
  if(field.type==='tel'&&text&&(!/^[+\d\s()-]+$/.test(text)||text.replace(/\D/g,'').length<7))throw bad();
  if(field.type==='product'&&text&&!products.some(p=>p.id===text))throw bad();
  result[field.key]=text;
 }
 return result;
}
// Existing collections are recognised by slug, so they can be renamed without losing their sarees.
function validateCategories(list,current,products){
 if(!Array.isArray(list)||!list.length||list.length>20)throw fail('Keep between one and twenty collections.');
 const names=new Set(),slugs=new Set(current.map(c=>c.slug)),used=new Set(),renames=new Map();
 const categories=list.map(item=>{
  const name=typeof item?.name==='string'?item.name.trim():'',description=typeof item?.description==='string'?item.description.trim():'';
  if(!name||name.length>50||description.length>120)throw fail('Each collection needs a name of up to 50 characters and a short description.');
  if(names.has(name.toLowerCase()))throw fail(`The collection "${name}" is listed twice.`);names.add(name.toLowerCase());
  const old=current.find(c=>c.slug===item.slug);let slug;
  if(old){if(used.has(old.slug))throw fail('A collection is listed twice.');slug=old.slug;if(old.name!==name)renames.set(old.name,name);}
  else{const base=name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'collection';slug=base;for(let n=2;slugs.has(slug);n++)slug=`${base}-${n}`;slugs.add(slug);}
  used.add(slug);return {name,slug,description};
 });
 for(const old of current)if(!used.has(old.slug)&&products.some(p=>p.category===old.name))throw fail(`"${old.name}" still has sarees. Move or delete them before removing the collection.`,409);
 return {categories,renames};
}
return {groups,fields,get,set,apply,checkImage,validateProduct,validate,validateCategories};
});
