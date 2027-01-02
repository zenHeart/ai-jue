#!/usr/bin/env node
/** Verify the real CLI-to-Adapter path without granting trust or invoking models. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createHash } = require('node:crypto');
const {spawnSync} = require('node:child_process');
const repo = path.resolve(__dirname, '..');
const cli = path.join(repo,'packages/ai-jue/dist/cli.js');
const extension = path.join(repo,'packages/ai-jue-adapter-grok');
const [binary,version] = process.argv.slice(2);
assert.ok(binary && path.isAbsolute(binary) && version && process.argv.length === 4, 'Specify an absolute executable and exact version');
const stage = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jue-grok-cli-native-')));
function snapshot(...roots) {
  const hash = createHash('sha256');
  function visit(root, relative) {
    const file = path.join(root, relative);
    const stat = fs.lstatSync(file);
    hash.update(JSON.stringify([relative, stat.mode]));
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) visit(root, path.join(relative, name));
    } else if (stat.isFile()) hash.update(fs.readFileSync(file));
    else throw new Error('Unexpected fixture entry');
  }
  for (const root of roots) visit(root, '.');
  return hash.digest('hex');
}
try {
for (const scope of ['project','user']) {
 const root=path.join(stage,scope), home=path.join(root,'home'), project=path.join(root,'project'), tmp=path.join(root,'tmp');
 for(const dir of [home,project,tmp])fs.mkdirSync(dir,{recursive:true});
 const target=scope==='user'?home:project, name='jue-cli-fixture', marker='synthetic attachment\n';
 const env={PATH:process.env.PATH,HOME:home,USERPROFILE:home,TMPDIR:tmp,XDG_CONFIG_HOME:path.join(home,'.config'),XDG_DATA_HOME:path.join(home,'.local/share'),XDG_CACHE_HOME:path.join(home,'.cache'),GROK_HOME:path.join(home,'.grok'),GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',AI_JUE_DISABLE_AUTO_INSTALL:'1',AI_JUE_LANG:'en',NO_COLOR:'1',TERM:'dumb'};
 const run=(command,args,code=0)=>{const r=spawnSync(command,args,{cwd:project,env,encoding:'utf8',timeout:20000,maxBuffer:2000000});if(r.error)throw r.error;assert.equal(r.status,code,String(r.stdout)+String(r.stderr));return r.stdout;};
 run('git',['init','-q']);
 const privateFile=path.join(target,'.grok/skills/local/SKILL.md');fs.mkdirSync(path.dirname(privateFile),{recursive:true});fs.writeFileSync(privateFile,'---\nname: local\ndescription: Local control\n---\nOriginal\n');
 fs.writeFileSync(path.join(project,'jue.config.js'),'module.exports='+JSON.stringify({extensions:[extension],skills:{[name]:{name,description:'Synthetic CLI fixture',prompt:'Read references/check.md.',references:{'check.md':marker}}}}));
 const file=path.join(target,'.agents/skills',name,'SKILL.md');
 const apply=(code,...args)=>run(process.execPath,[cli,'apply','--adapter','grok','--scope',scope,'--skill',name,...args],code);
 const before = snapshot(home,project);
 apply(0,'--dry-run');assert.ok(!fs.existsSync(file));assert.equal(snapshot(home,project),before);
 apply(3,'--check');assert.ok(!fs.existsSync(file));assert.equal(snapshot(home,project),before);
 apply(0);assert.equal(fs.readFileSync(path.join(path.dirname(file),'references/check.md'),'utf8'),marker);
 const bytes=fs.readFileSync(file);const applied=snapshot(home,project);apply(0,'--check');assert.equal(snapshot(home,project),applied);apply(0);assert.deepEqual(fs.readFileSync(file),bytes);assert.equal(snapshot(home,project),applied);
 assert.equal(fs.readFileSync(privateFile,'utf8'),'---\nname: local\ndescription: Local control\n---\nOriginal\n');
 // Keep a project-local negative-control skill in both scope fixtures.
 const projectControl=path.join(project,'.grok/skills/project-control/SKILL.md');
 fs.mkdirSync(path.dirname(projectControl),{recursive:true});
 fs.writeFileSync(projectControl,'---\nname: project-control\ndescription: Synthetic project control\n---\nOriginal\n');
 const native=JSON.parse(run(binary,['inspect','--json']));assert.equal(native.grokVersion,version);assert.equal(native.projectTrusted,false);assert.equal(native.skills.filter(s=>s.name==='project-control').length,0);
 const found=native.skills.filter(s=>s.name===name);assert.equal(found.length,scope==='user'?1:0);
 if(scope==='user'){assert.equal(found[0].source.type,'user');assert.equal(found[0].source.path,file);}
 console.log(JSON.stringify({version,scope,previewZeroWrite:true,checkPending:true,apply:true,repeatZeroDrift:true,attachment:true,privatePreserved:true,nativeFound:found.length,projectTrusted:native.projectTrusted}));
}
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
