// Store settings: defaults come from public/store.config.json; owner changes are saved in the private data directory.
const fs=require('node:fs/promises'),path=require('node:path');
const store=require('./store');
const {variants}=require('./images');
const rules=require('../public/settings-rules');
const publicDir=path.join(__dirname,'../public');
const imageExists=src=>fs.access(path.join(publicDir,src)).then(()=>true,()=>false);
async function read(){return rules.apply(JSON.parse(await fs.readFile(path.join(publicDir,'store.config.json'),'utf8')),await store.read('settings',null));}
async function publicConfig(){
 const config=await read(),image=config.content.aboutImage;
 if(image?.src)try{Object.assign(image,await variants(image.src));}catch(error){console.error('Photograph unavailable:',image.src,error.message);}
 return config;
}
module.exports={groups:rules.groups,fields:rules.fields,get:rules.get,validateCategories:rules.validateCategories,validate:(values,products)=>rules.validate(values,products,imageExists),validateProduct:(id,body,categories)=>rules.validateProduct(id,body,categories,imageExists),read,publicConfig};
