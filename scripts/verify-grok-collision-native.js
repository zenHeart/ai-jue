#!/usr/bin/env node
// Version-bound native inventory evidence; no model, login or trust grant.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const [repo,binary,expected] = process.argv.slice(2);
assert.ok(repo && path.isAbsolute(repo) && binary && path.isAbsolute(binary), 'Specify absolute built checkout and native binary paths');
assert.ok(['1.0.115','1.0.116'].includes(expected),'This precedence contract is specific to verified native versions');
const {applyChangesOrThrow} = require(path.join(repo,'node_modules/ai-jue-core'));
const adapter = require(path.join(repo,'packages/ai-jue-adapter-grok')).default.adapters[0];
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'jue-grok-collision-')));
const home=path.join(root,'home'), project=path.join(root,'project'), tmp=path.join(root,'tmp');
for (const p of [home,project,tmp]) fs.mkdirSync(p);
const env={PATH:process.env.PATH, HOME:home, USERPROFILE:home, TMPDIR:tmp, XDG_CONFIG_HOME:path.join(home,'.config'), XDG_DATA_HOME:path.join(home,'.local/share'), XDG_CACHE_HOME:path.join(home,'.cache'), GROK_HOME:path.join(home,'.grok'), GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',NO_COLOR:'1',TERM:'dumb'};
function run(exe,args) {
  const r=spawnSync(exe,args,{cwd:project,env,encoding:'utf8',timeout:20000,maxBuffer:2000000});
  if(r.error) throw r.error;
  assert.equal(r.status,0, 'Native command failed: '+args.join(' ')); return r.stdout;
}
const name='jue-collision-fixture';
const shared=path.join(home,'.agents/skills',name,'SKILL.md');
const local=path.join(home,'.grok/skills',name,'SKILL.md');
const marker='shared synthetic attachment\n';
const privateText='---\nname: '+name+'\ndescription: Private synthetic control\n---\nPrivate body\n';
const context={artifactRoot:home,scope:'user'};
const canonical={skills:{[name]:{name,description:'Shared synthetic fixture',content:'Read references/check.md.',prompt:'Read references/check.md.',references:{'check.md':marker}}}};
function inspect(label) {
  const r=JSON.parse(run(binary,['inspect','--json']));
  assert.equal(r.grokVersion,expected); assert.equal(r.projectTrusted,false,label+' trust');
  assert.equal(r.skills.filter(x=>x.name==='jue-project-control').length,0,label+' project control');
  const hits=r.skills.filter(x=>x.name===name).map(x=>{
    assert.equal(x.source.type,'user');
    assert.ok([shared,local].includes(x.source.path),'Unexpected origin');
    return {source:x.source.path===shared?'shared':'private',invocableAs:x.invocableAs??null,collidesWith:x.collidesWith??null};
  });
  console.log(JSON.stringify({label,version:r.grokVersion,projectTrusted:r.projectTrusted,hits}));
  return hits;
}
(async()=>{try{
  run('git',['init','-q']);
  const control=path.join(project,'.grok/skills/jue-project-control/SKILL.md');
  fs.mkdirSync(path.dirname(control),{recursive:true});
  fs.writeFileSync(control,'---\nname: jue-project-control\ndescription: Synthetic project control\n---\nControl\n');
  assert.equal(inspect('baseline').length,0);
  fs.mkdirSync(path.dirname(local),{recursive:true}); fs.writeFileSync(local,privateText);
  assert.deepEqual(inspect('private-only').map(x=>x.source),['private']);
  const changes=await adapter.write(canonical,context);
  assert.ok(changes.length>0); assert.ok(!fs.existsSync(shared));
  assert.ok(changes.every(x=>x.path.startsWith('.agents/skills/')));
  applyChangesOrThrow(home,changes);
  assert.equal(fs.readFileSync(local,'utf8'),privateText);
  assert.equal(fs.readFileSync(path.join(path.dirname(shared),'references/check.md'),'utf8'),marker);
  const sharedHash=createHash('sha256').update(fs.readFileSync(shared)).digest('hex');
  const both=inspect('same-name');
  assert.deepEqual(both.map(x=>x.source),['private']);
  assert.deepEqual(await adapter.write(canonical,context),[]);
  // Remove only our synthetic private fixture, not a Jue retirement operation.
  fs.unlinkSync(local);
  assert.deepEqual(inspect('private-removed').map(x=>x.source),['shared']);
  assert.equal(createHash('sha256').update(fs.readFileSync(shared)).digest('hex'),sharedHash);
  assert.equal((await adapter.confirm([],context)).status,'unconfirmed');
  console.log('PASS: native inventory collision and fallback, attachment/private preservation; no model consumption or retirement authority verified.');
}finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e.message);process.exitCode=1});
