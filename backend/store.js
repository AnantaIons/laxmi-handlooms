const fs = require('node:fs/promises');
const path = require('node:path');
const directory = path.resolve(process.env.DATA_DIR || path.join(__dirname,'data'));
let queue = Promise.resolve();
async function read(name, fallback) {
  try { return JSON.parse(await fs.readFile(path.join(directory,name+'.json'),'utf8')); }
  catch(e) { if(e.code==='ENOENT') return fallback; throw e; }
}
function update(name,fallback,mutate) {
  const job=queue.then(async()=>{
    const data=await mutate(await read(name,fallback));
    await fs.mkdir(directory,{recursive:true});
    const target=path.join(directory,name+'.json');
    await fs.writeFile(target+'.tmp',JSON.stringify(data,null,2));
    await fs.rename(target+'.tmp',target);
    return data;
  });
  queue=job.catch(()=>{});
  return job;
}
module.exports={read,update,directory};
