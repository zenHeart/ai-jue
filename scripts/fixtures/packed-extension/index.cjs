const fs = require('fs'), path = require('path'), crypto = require('crypto');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const adapter = id => ({id,metadata:{configKey:id,defaultArtifact:'project',artifacts:[{id:'project',aliases:['auto']}]},capabilities:{rules:'unsupported',commands:'unsupported',skills:'unsupported',agents:'unsupported',hooks:'unsupported',mcp:'unsupported'},read:async()=>({}),write:async()=>[],confirm:async()=>({target:id,status:'unconfirmed'})});
const conversion = (id, filename) => {
  const file = c => path.join(c.artifactRoot, filename);
  const read = c => fs.existsSync(file(c)) ? fs.readFileSync(file(c),'utf8') : undefined;
  return {type:'neutral/badge',capabilityVersion:'1.0.0',adapterPackage:'@fixture/packed-extension',adapterVersion:'1.0.0',adapterId:id,scope:'project',artifactKind:'project',read:async c=>read(c),write:async(value,c)=>{
    const before=read(c);
    return before===value?[]:[{target:id,scope:c.scope,path:filename,kind:before===undefined?'create':'update',beforeHash:before===undefined?null:hash(before),afterHash:hash(value),ownership:'full',content:value,risk:'low',requiresApproval:false,atomicState:'planned'}];
  }};
};
module.exports.default = {adapters:[adapter('packed-source'),adapter('packed-destination'),adapter('codex')],capabilities:[{type:'neutral/badge',version:'1.0.0',schema:{parse:x=>{if(typeof x!=='string')throw Error('expected string');return x;}},load:async()=>{throw Error('native conversion should not load DSL');},merge:(_,x)=>x}],conversions:[conversion('packed-source','source.badge'),conversion('packed-destination','destination.badge'),conversion('codex','replacement.badge')]};
