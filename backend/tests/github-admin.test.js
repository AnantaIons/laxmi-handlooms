const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const rules=require('../../public/settings-rules');
require('../../public/github-admin');
const reply=(status,body)=>({ok:status<300,status,json:async()=>body,text:async()=>body});
// A tiny in-memory GitHub: enough of the Git API to commit files.
async function fakeGitHub(){
 const products=await fs.readFile(path.join(__dirname,'fixtures/products.json'),'utf8'),config=JSON.stringify(JSON.parse(await fs.readFile(path.join(__dirname,'../../public/store.config.json'),'utf8')));
 const git={n:0,head:'c0',commits:{c0:{files:{'public/products.seed.json':products,'public/store.config.json':config}}},trees:{},blobs:{},race:null,log:[]};
 git.files=()=>git.commits[git.head].files;
 git.fetch=async(url,{method,headers,body})=>{
  const route=url.replace('https://api.github.com/repos/owner/shop',''),data=body&&JSON.parse(body);git.log.push(method+' '+route);
  assert.ok(url.startsWith('https://api.github.com/repos/owner/shop'));
  if(headers.Authorization!=='Bearer good-key')return reply(headers.Authorization==='Bearer read-only'&&route===''?200:401,{permissions:{push:false}});
  if(route==='')return reply(200,{permissions:{push:true}});
  if(route==='/git/ref/heads/main')return reply(200,{object:{sha:git.head}});
  const file=route.match(/^\/contents\/(.+)\?ref=(.+)$/);if(file)return reply(200,git.commits[file[2]].files[file[1]]);
  if(route==='/git/blobs'){const sha='b'+ ++git.n;git.blobs[sha]=data.content;return reply(201,{sha});}
  if(route.startsWith('/git/commits/'))return reply(200,{tree:{sha:'t-'+route.split('/').pop()}});
  if(route==='/git/trees'){const sha='t'+ ++git.n,files={...git.commits[data.base_tree.slice(2)].files};for(const f of data.tree)files[f.path]=f.content??git.blobs[f.sha];git.trees[sha]=files;return reply(201,{sha});}
  if(route==='/git/commits'){const sha='c'+ ++git.n;git.commits[sha]={files:git.trees[data.tree],parent:data.parents[0]};return reply(201,{sha});}
  if(route==='/git/refs/heads/main'){assert.equal(data.force,false);if(git.race){git.race();git.race=null;}if(git.commits[data.sha].parent!==git.head)return reply(422,{});git.head=data.sha;return reply(200,{});}
  return reply(404,{});
 };
 return git;
}
test('online owner panel saves to GitHub',async t=>{
 const git=await fakeGitHub(),panel=createGitHubAdmin({repository:'owner/shop',rules,fetch:git.fetch,processImage:async data=>({data,extension:'webp',preview:'blob:x'})});
 const call=(route,method='GET',body)=>panel.call(route,{method,...(body?{body:JSON.stringify(body)}:{})}),saved=()=>JSON.parse(git.files()['public/products.seed.json']);
 await t.test('refuses missing, wrong and read-only keys',async()=>{
  await assert.rejects(call('/settings'),/sign in/);await assert.rejects(call('/login','POST',{password:'nope'}),/did not accept/);await assert.rejects(call('/login','POST',{password:'read-only'}),/Read and write/);
  await assert.rejects(call('/settings'),/sign in/);await call('/login','POST',{password:' good-key '});assert.equal(panel.products().length,25);
 });
 await t.test('saves a new saree and its photograph in one commit',async()=>{
  const {images}=await call('/uploads','POST',{files:[{data:'UEhPVE8='}]});
  const body={name:'Linen 6',category:'Linen',price:2100,stock:3,description:'New',details:{fabric:'Linen'},images:[{...images[0],sizes:[{src:'blob:x'}]}]};
  await assert.rejects(call('/products/linen-6','PUT',{...body,price:-1}),/whole-rupee/);await assert.rejects(call('/products/linen-6','PUT',{...body,images:[{src:'images/uploads/none.webp'}]}),/missing/);
  const before=git.head;await call('/products/linen-6','PUT',body);assert.equal(git.commits[git.head].parent,before);
  const product=saved().find(p=>p.id==='linen-6');assert.deepEqual(product.images,[{src:images[0].src,alt:'Product photograph',label:'View 1'}]);assert.equal(git.files()['public/'+images[0].src],'UEhPVE8=');
 });
 await t.test('keeps a change made on another device at the same moment',async()=>{
  const p=saved().find(p=>p.id==='linen-1');
  git.race=()=>{const files={...git.files()},list=JSON.parse(files['public/products.seed.json']);list.find(x=>x.id==='cotton-1').price=999;files['public/products.seed.json']=JSON.stringify(list);git.commits.other={files,parent:git.head};git.head='other';};
  await call('/products/linen-1','PUT',{...p,price:1234});assert.equal(saved().find(x=>x.id==='linen-1').price,1234);assert.equal(saved().find(x=>x.id==='cotton-1').price,999);
 });
 await t.test('saves store details, renames a collection and deletes a saree',async()=>{
  const {values,categories}=await call('/settings');
  await call('/settings','PUT',{values:{...values,'contact.whatsapp':'+91 99999 00000'},categories:categories.map(c=>c.name==='Cotton'?{...c,name:'Pure Cotton'}:c)});
  assert.equal(JSON.parse(git.files()['public/store.config.json']).contact.whatsapp,'+91 99999 00000');assert.equal(saved().find(p=>p.id==='cotton-1').category,'Pure Cotton');
  await call('/products/cotton-2','DELETE');assert.equal(saved().some(p=>p.id==='cotton-2'),false);await assert.rejects(call('/products/cotton-2','DELETE'),/not found/);
  await call('/logout','POST');await assert.rejects(call('/settings'),/sign in/);
 });
});
