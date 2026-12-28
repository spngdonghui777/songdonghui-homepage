import fs from 'node:fs/promises';
import path from 'node:path';
const origin='https://songdonghui.prosperouschurn128.chatgpt.site';
const source=process.cwd();
const root=path.join(source,'dist');
await fs.mkdir(root,{recursive:true});
await fs.copyFile(path.join(source,'index.html'),path.join(root,'index.html'));
await fs.cp(path.join(source,'assets'),path.join(root,'assets'),{recursive:true});
await fs.mkdir(path.join(root,'data','archive'),{recursive:true});
async function read(edition){
  const response=await fetch(origin+'/api/hub'+(edition?'?edition='+encodeURIComponent(edition):''),{signal:AbortSignal.timeout(45000),redirect:'error'});
  if(!response.ok)throw new Error('Public feed returned '+response.status);
  const data=await response.json();
  data.navigation=data.navigation.filter(n=>n.name!=='中国邮政'&&!n.url.startsWith('https://my.ems.com.cn/'));
  if(!edition){
    const seed=JSON.parse(await fs.readFile(path.join(source,'agent-practice.json'),'utf8'));
    const live=data.edition.agentPractice;
    if(!live)data.edition.agentPractice=seed;
    else {
      for(const region of ['domestic','overseas']){
        const current=Array.isArray(live[region])?live[region]:[];
        const products=new Set(current.filter(s=>s.video).map(s=>s.product));
        const ids=new Set(current.map(s=>s.id));
        const added=seed[region].filter(s=>!ids.has(s.id)&&!products.has(s.product));
        live[region]=[...current.filter(s=>s.video),...added,...current.filter(s=>!s.video)];
      }
      live.checkedAt=new Date(Math.max(Date.parse(live.checkedAt),Date.parse(seed.checkedAt))).toISOString();
    }
  }
  if(!/^[a-zA-Z0-9_-]{1,70}$/.test(data.edition?.id||'')||!['beauty','ai','commerce'].every(id=>data.edition.briefings.some(b=>b.id===id&&Array.isArray(b.stories))))throw new Error('Invalid briefing data');
  return data;
}
const latest=await read();
const publishedAt=new Date().toISOString();
latest.publishedAt=publishedAt;
const archived=[];
for(const item of latest.archive){
  if(!/^[a-zA-Z0-9_-]{1,70}$/.test(item.id))throw new Error('Invalid archive identifier');
  const data=item.id===latest.edition.id?latest:await read(item.id);
  await fs.writeFile(path.join(root,'data','archive',item.id+'.json'),JSON.stringify(data));
  archived.push(item.id);
}
await fs.writeFile(path.join(root,'data','latest.json'),JSON.stringify(latest));
await fs.writeFile(path.join(root,'data','publication.json'),JSON.stringify({editionId:latest.edition.id,publishedAt,sourceUpdatedAt:latest.edition.updatedAt,archiveCount:archived.length}));
console.log(JSON.stringify({editionId:latest.edition.id,archiveCount:archived.length,sections:latest.edition.briefings.map(b=>({id:b.id,count:b.stories.length}))}));
