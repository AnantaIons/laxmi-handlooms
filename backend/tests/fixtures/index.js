// A fixed catalogue for tests. The owner may change the real one at any time.
const fs=require('node:fs/promises'),path=require('node:path');
const categories=['Chanderi','Linen','Cotton','Maheshwari','Banarasi'].map(name=>({name,slug:name.toLowerCase(),description:name}));
module.exports=async directory=>{await fs.copyFile(path.join(__dirname,'products.json'),path.join(directory,'products.json'));await fs.writeFile(path.join(directory,'settings.json'),JSON.stringify({values:{},categories}));};
