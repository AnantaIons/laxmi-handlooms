// Copies the owner's saved products and store settings into the public defaults, so the GitHub Pages trial shows them.
// Customer accounts, orders and enquiries are never read.
const fs=require('node:fs/promises'),path=require('node:path');
const store=require('./store'),settings=require('./settings');
const target=name=>path.join(__dirname,'../public',name);
(async()=>{
 const products=await store.read('products',null);
 const config=await settings.read();
 if(products)await fs.writeFile(target('products.seed.json'),JSON.stringify(products,null,2)+'\n');
 await fs.writeFile(target('store.config.json'),JSON.stringify(config,null,2)+'\n');
 console.log(products?`Copied ${products.length} products and the store settings.`:'Copied the store settings. No products have been edited in the admin panel yet.');
})().catch(error=>{console.error(error);process.exitCode=1;});
