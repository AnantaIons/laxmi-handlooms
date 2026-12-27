// Exports a static trial copy of the shop to ../dist for GitHub Pages.
// Uses only public files and the seed catalogue: never .env, backend/data or owner uploads.
const fs=require('node:fs/promises'),path=require('node:path');
const {variants}=require('./images');
const root=path.join(__dirname,'../public'),out=path.join(__dirname,'../dist');
const pages=['index.html','products.html','product.html','cart.html','checkout.html','contact.html','about.html','404.html'];
const assets=['app.js','checkout.js','form-guard.js','style.css'];
function replace(html,name,from,to){if(!html.includes(from))throw new Error(`${name}: expected text not found: ${from}`);return html.replaceAll(from,to);}
async function build(){
 await fs.rm(out,{recursive:true,force:true});await fs.mkdir(path.join(out,'images/optimized'),{recursive:true});
 const products=JSON.parse(await fs.readFile(path.join(root,'products.seed.json'),'utf8')),files=new Set();
 for(const product of products)for(const image of product.images){
  Object.assign(image,await variants(image.src));image.src=image.sizes.at(-1).src;
  image.sizes.forEach(size=>files.add(size.src));
 }
 const config=JSON.parse(await fs.readFile(path.join(root,'store.config.json'),'utf8'));
 const about=config.content.aboutImage;Object.assign(about,await variants(about.src));about.src=about.sizes.at(-1).src;about.sizes.forEach(size=>files.add(size.src));
 config.deployment={mode:'static',apiBaseUrl:'',assetBaseUrl:''};
 config.navigation=config.navigation.filter(item=>item.href!=='account.html');
 config.brand.announcement='Trial preview · Orders and enquiries are switched off';
 config.contact.hours='';
 if(config.brand.favicon)assets.push(config.brand.favicon);
 for(const name of pages){
  let html=await fs.readFile(path.join(root,name),'utf8');
  if(name==='404.html')html=html.replace(/(href)="\//g,'$1="./');
  else{
   html=replace(html,name,'<a href="admin.html">Store owner</a>','');
   html=replace(html,name,'<meta name="description"','<meta name="robots" content="noindex"><meta name="description"');
  }
  if(name==='contact.html')html=replace(html,name,'Enquiries are saved for the store owner to review.','This is a trial preview. Enquiries are not sent.');
  html=html.replace(/ method="post" action="\/api\/form-unavailable"/g,'');
  for(const match of html.matchAll(/images\/[^" ]+/g))files.add(match[0]);
  await fs.writeFile(path.join(out,name),html);
 }
 for(const file of [...new Set(assets),...files]){await fs.mkdir(path.dirname(path.join(out,file)),{recursive:true});await fs.copyFile(path.join(root,file),path.join(out,file));}
 await fs.writeFile(path.join(out,'store.config.json'),JSON.stringify(config));
 await fs.writeFile(path.join(out,'catalogue.json'),JSON.stringify({products}));
 await fs.writeFile(path.join(out,'.nojekyll'),'');
 return {out,products:products.length,images:files.size};
}
module.exports={build};
if(require.main===module)build().then(result=>console.log(result)).catch(error=>{console.error(error);process.exitCode=1;});
