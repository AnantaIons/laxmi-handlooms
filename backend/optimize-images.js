const fs=require('node:fs/promises'),path=require('node:path');
const {variants}=require('./images');
(async()=>{
 const root=path.join(__dirname,'../public');
 const products=JSON.parse(await fs.readFile(path.join(root,'products.seed.json'),'utf8'));
 const mapping=new Map();let original=0,optimized=0;
 for(const p of products)for(const image of p.images){
  const result=await variants(image.src);mapping.set(image.src,result);
  original+=(await fs.stat(path.join(root,image.src))).size;
  optimized+=(await fs.stat(path.join(root,result.sizes.find(v=>v.width>=480).src))).size;
 }
 for(const name of ['index.html','about.html']){
  let html=await fs.readFile(path.join(root,name),'utf8');
  html=html.replace(/src="(images\/[^"]+\.png)"/g,(match,src)=>{
   const image=mapping.get(src);if(!image)return match;
   return `src="${image.sizes.find(v=>v.width>=800).src}" srcset="${image.sizes.map(v=>v.src+' '+v.width+'w').join(', ')}" sizes="(max-width:700px) 90vw, 480px"`;
  });
  await fs.writeFile(path.join(root,name),html);
 }
 console.log(JSON.stringify({photos:mapping.size,originalMB:(original/1e6).toFixed(2),cardVariantsMB:(optimized/1e6).toFixed(2)},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
