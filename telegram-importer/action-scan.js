import 'dotenv/config';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const env = process.env;
const required = ['TG_API_ID','TG_API_HASH','TG_SESSION','ADMIN_API_URL','ADMIN_PASSWORD','GITHUB_TOKEN'];
for (const k of required) if (!env[k]) throw new Error('Missing GitHub Actions secret/variable: ' + k);
const channels = String(env.TELEGRAM_CHANNELS || '').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
if (!channels.length) throw new Error('Set repository variable TELEGRAM_CHANNELS (comma-separated public channel/group usernames or links).');
const maxBytes = (Number(env.MAX_FILE_MB)||500)*1024*1024;
const windowSize = Math.min(500, Math.max(20, Number(env.MESSAGE_WINDOW)||150));
const supported = /\.(ipa|deb|zip|rar|7z|tipa|mobileconfig|dylib|apk|js|ts|tsx|jsx|html|css|py|php|json|sql|java|kt|swift|go|rs|cpp|h|md|txt|env|yml|yaml|toml|xml|sh)$/i;
const codeExt = /\.(zip|rar|7z|js|ts|tsx|jsx|html|css|py|php|json|sql|java|kt|swift|go|rs|cpp|h|md|txt|env|yml|yaml|toml|xml|sh)$/i;
const safe = s => String(s||'telegram-file').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,170);
async function api(path, options={}) {
  const base=env.ADMIN_API_URL.replace(/\/$/,'');
  const r=await fetch(base+path,options);
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.error||'Worker API HTTP '+r.status);
  return d;
}
async function github(path, options={}) {
  const r=await fetch('https://api.github.com'+path,{...options,headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(options.headers||{})}});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error('GitHub API '+r.status+': '+(d.message||'unknown'));
  return d;
}
async function getRelease(){
  const path='/repos/'+(env.GITHUB_OWNER||'sweep207')+'/'+(env.GITHUB_REPO||'khoipa')+'/releases?per_page=100';
  const list=await github(path);
  let rel=list.find(x=>x.tag_name===(env.GITHUB_RELEASE_TAG||'telegram-imports'));
  if(!rel) rel=await github('/repos/'+(env.GITHUB_OWNER||'sweep207')+'/'+(env.GITHUB_REPO||'khoipa')+'/releases',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tag_name:env.GITHUB_RELEASE_TAG||'telegram-imports',name:'Telegram Imports',body:'Files collected from authorized Telegram sources.'})});
  return rel;
}
async function upload(release,name,bytes){
  const asset=safe(name);
  const found=(release.assets||[]).find(a=>a.name===asset);
  if(found) return found.browser_download_url;
  const url=release.upload_url.split('{')[0]+'?name='+encodeURIComponent(asset);
  const r=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,'content-type':'application/octet-stream',accept:'application/vnd.github+json'},body:bytes});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error('GitHub Release upload '+r.status+': '+(d.message||'unknown'));
  release.assets ||= []; release.assets.push(d);
  return d.browser_download_url;
}
function extractLinks(text){
  return [...new Set((String(text||'').match(/https?:\/\/[^\s<>()]+/gi)||[]).map(x=>x.replace(/[),.\]}]+$/,'')))];
}
function titleFrom(name,caption){
  const clean=String(name||'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
  return (clean||String(caption||'').split('\n')[0]||'Telegram resource').slice(0,180);
}
async function main(){
  const client=new TelegramClient(new StringSession(env.TG_SESSION),Number(env.TG_API_ID),env.TG_API_HASH,{connectionRetries:5});
  let imported=0, skipped=0, errors=[];
  try {
    await client.connect();
    if(!await client.checkAuthorization()) throw new Error('TG_SESSION is not authorized. Re-create it with npm run auth and update the GitHub secret.');
    const login=await api('/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:env.ADMIN_PASSWORD})});
    const token=login.token;
    const existing=await api('/api/admin/apps',{headers:{authorization:'Bearer '+token}});
    const known=new Set((existing.apps||[]).map(a=>a.id));
    const release=await getRelease();
    for(const source of channels){
      try{
        const entity=await client.getEntity(source);
        const sourceName=entity.title||entity.username||source;
        let count=0;
        for await(const message of client.iterMessages(entity,{limit:windowSize})){
          count++;
          const caption=String(message.message||'').trim();
          const links=extractLinks(caption);
          const doc=message.media?.document;
          const attrs=doc?.attributes||[];
          const fileAttr=attrs.find(a=>a.className==='DocumentAttributeFilename');
          const filename=safe(fileAttr?.fileName||'');
          const isSupported=!!doc && supported.test(filename);
          if(!isSupported && !links.length) continue;
          const id='tg-'+String(entity.id)+'-'+message.id;
          if(known.has(id)){skipped++;continue;}
          let url=links[0]||'';
          let finalName=filename||'';
          let size=Number(doc?.size||0);
          if(isSupported && size<=maxBytes){
            try{
              const bytes=await client.downloadMedia(message.media);
              if(bytes?.length){
                const assetName=safe('tg-'+String(entity.id)+'-'+message.id+'-'+filename);
                url=await upload(release,assetName,bytes);
                size=bytes.length;
              }
            }catch(e){errors.push(sourceName+' / '+message.id+' file: '+e.message);}
          } else if(isSupported && size>maxBytes) {
            errors.push(sourceName+' / '+filename+': over MAX_FILE_MB; kept source links only');
          }
          if(!url) url='https://t.me/'+(entity.username||'');
          if(!url) { skipped++; continue; }
          const category=isSupported && /\.(ipa|deb|tipa|mobileconfig|dylib|apk)$/i.test(filename) ? 'IPA Apps' : 'Source Code';
          const title=titleFrom(filename,caption);
          const details=[caption, links.length?'Links: '+links.join('\n'):'', 'Telegram source: '+sourceName, 'Message: https://t.me/'+(entity.username||'')+'/'+message.id].filter(Boolean).join('\n\n').slice(0,4000);
          await api('/api/admin/apps',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({id,name:title,category,version:'',description:details,url,filename:finalName,size_bytes:size,source_name:'Telegram · '+sourceName,published:true})});
          known.add(id); imported++;
        }
        console.log('Scanned '+count+' recent messages from '+sourceName);
      }catch(e){errors.push(source+': '+e.message);}
    }
    console.log(JSON.stringify({imported,skipped,errors},null,2));
    if(errors.length && imported===0) process.exitCode=1;
  } finally { await client.disconnect().catch(()=>{}); }
}
main().catch(e=>{console.error(e);process.exit(1);});
