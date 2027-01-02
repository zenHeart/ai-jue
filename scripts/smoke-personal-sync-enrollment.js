const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const root = fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'jue-enrollment-smoke-')));
try {
  const setup = path.join(root, 'setup-home'), home = path.join(root, 'cli-home'), project = path.join(root, 'source'), remote = path.join(root, 'assets.git');
  const cli = path.resolve(__dirname, '../packages/ai-jue/dist/cli.js');
  const dist = path.dirname(cli);
  const name = 'jue-enrollment-fixture-external';
  for (const dir of [setup, home, project]) fs.mkdirSync(dir, {recursive:true});
  const gitConfig = path.join(setup, 'empty.gitconfig');
  fs.writeFileSync(gitConfig, '');
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec,
    HOME: setup, USERPROFILE: setup, GIT_CONFIG_GLOBAL: gitConfig, GIT_CONFIG_NOSYSTEM:'1',
    GIT_CONFIG_COUNT:'2', GIT_CONFIG_KEY_0:'core.autocrlf', GIT_CONFIG_VALUE_0:'false',
    GIT_CONFIG_KEY_1:'commit.gpgSign', GIT_CONFIG_VALUE_1:'false',
    GIT_AUTHOR_NAME:'Fixture', GIT_COMMITTER_NAME:'Fixture', GIT_AUTHOR_EMAIL:'fixture@example.invalid', GIT_COMMITTER_EMAIL:'fixture@example.invalid', npm_config_offline:'true' };
  function exec(cmd,args,cwd=project,extra={}) {
    // Only the fixed fixture npm invocations need the Windows command shim.
    const npmShim = process.platform === 'win32' && cmd === 'npm';
    const r=spawnSync(npmShim ? 'npm.cmd' : cmd,args,{cwd,env:{...env,...extra},encoding:'utf8',timeout:30000,shell:npmShim});
    if(r.error) throw r.error;
    return r;
  }
  function ok(cmd,args,cwd) {const r=exec(cmd,args,cwd); assert.equal(r.status,0,r.stderr); return r.stdout.trim();}
  function put(file,body){const f=path.join(project,file);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,body);}
  const coreVersion=require('../packages/ai-jue-core/package.json').version;
  put('vendor/external/package.json',JSON.stringify({name,version:'1.0.0',main:'index.cjs',peerDependencies:{'ai-jue-core':'^'+coreVersion}}));
  put('vendor/external/index.cjs', `
const path = require("node:path");
const {directoryPerItem} = require(${JSON.stringify(require.resolve("ai-jue-core"))});
const id = "external-fixture", roots = {user:".external-fixture/skills",project:"skills"};
const mapping = scope => directoryPerItem({dirPath: root => path.join(root,roots[scope]),mainFileName:"SKILL.md",bundleKeys:["references","scripts","assets","files"]});
module.exports.default = {adapters:[{
  id, capabilities:{skills:"supported",rules:"unsupported",commands:"unsupported",agents:"unsupported",hooks:"unsupported",mcp:"unsupported"},
  supportedScopes:["user","project"],
  metadata:{artifacts:[{id:"project"}],defaultArtifact:"project",skillRoots:roots},
  read:async ({artifactRoot,scope}) => ({skills:mapping(scope).read(artifactRoot) ?? {}}),
  write:async (canonical,{artifactRoot,scope}) => mapping(scope).write(artifactRoot,canonical.skills ?? {},id,scope),
  confirm:async()=>({target:id,status:"unconfirmed"})
}]};
`);
  put('vendor/core/package.json',JSON.stringify({name:'ai-jue-core',version:coreVersion}));
  put('package.json',JSON.stringify({name:'enrollment-assets',version:'1.0.0',private:true,dependencies:{[name]:'file:./vendor/external','ai-jue-core':'file:./vendor/core'}}));
  put('jue.config.js','module.exports={extensions:['+JSON.stringify(name)+'],targets:{"external-fixture":{artifact:"project"}}};');
  const doc = body => '---\ndescription: External fixture\nname: review\n---\n\n'+body;
  put('.agents/skills/review/SKILL.md',doc('external version one'));
  put('.gitignore','node_modules/\n');
  ok('npm',['install','--package-lock-only','--ignore-scripts','--offline','--no-audit','--no-fund']);
  ok('npm',['ci','--ignore-scripts','--offline','--no-audit','--no-fund']);
  ok('git',['init','-b','main']);ok('git',['add','.']);ok('git',['-c','commit.gpgSign=false','commit','-m','fixture contract']);ok('git',['clone','--bare',project,remote]);
  const head=ok('git',['rev-parse','HEAD']); console.log('COMMITTED_FIXTURE='+head);
  const {loadAdapterCatalog}=require(path.join(dist,'adapter-discovery.js'));
  const {lockedPackages}=require(path.join(dist,'frozen.js'));
  const catalog=loadAdapterCatalog([name],project,{checkPackage:lockedPackages(project)});
  assert.equal(catalog.resolve(name),name);
  assert.equal(catalog.resolveAdapter(name).id,'external-fixture');
  console.log('LOCKED_CATALOG='+catalog.resolve(name));
  const unrelated = path.join(root, 'unrelated');
  fs.mkdirSync(unrelated);
  const state=path.join(home,'.ai-jue/sync/device.json');
  function invoke(args) {return exec(process.execPath,[cli,...args],unrelated,{HOME:home,USERPROFILE:home});}
  function reject(adapter, approval, message) {
    const args=['init','--sync-repo',remote,'--adapter',adapter];
    if (approval !== undefined) args.push('--trust-revision',approval);
    const result=invoke(args);
    assert.equal(result.status,1,result.stdout+result.stderr);
    assert.match(result.stdout+result.stderr,message);
    assert.ok(!fs.existsSync(state),'rejection must not bind device state');
  }
  reject(name,undefined,/Unknown selected Adapter|Cannot find module/);
  reject(name,'0'.repeat(40),/Remote revision changed/);
  reject('not-declared',head,/Reviewed Adapter enrollment failed/);
  const r=invoke(['init','--sync-repo',remote,'--adapter',name,'--trust-revision',head]);
  console.log('CLI_EXIT='+r.status);
  console.log((r.stdout+r.stderr).slice(0,1500));
  console.log('STATE_EXISTS='+fs.existsSync(state));
  assert.equal(r.status,0,'normal CLI should accept the declared, locked external Adapter');
  assert.ok(fs.existsSync(state),'successful bind must persist device state');

  const status=invoke(['inspect','--sync']);
  assert.equal(status.status,0,status.stderr);
  const binding=JSON.parse(status.stdout);
  assert.deepEqual(binding.targets,[name]);
  assert.deepEqual(binding.managed,[]);
  assert.equal(binding.automatic,false);
  assert.equal(binding.native,'unconfirmed');
  assert.equal(binding.version,undefined);
  assert.ok(!fs.existsSync(path.join(home,'.external-fixture')));
  const receive=invoke(['apply','--sync']);
  assert.equal(receive.status,1,receive.stdout+receive.stderr);
  assert.match(receive.stdout+receive.stderr,/Review repository contents and executable changes/);
  assert.ok(!fs.existsSync(path.join(home,'.external-fixture')));
  const skill=path.join(home,'.external-fixture/skills/review/SKILL.md');
  const neighbor=path.join(home,'.external-fixture/skills/private/SKILL.md');
  fs.mkdirSync(path.dirname(neighbor),{recursive:true}); fs.writeFileSync(neighbor,'unmanaged');
  function cliOk(args) {
    const res=invoke(args); assert.equal(res.status,0,res.stdout+res.stderr); return res.stdout;
  }
  cliOk(['apply','--sync','--trust-revision',head,'--dry-run']);
  assert.ok(!fs.existsSync(skill));
  cliOk(['apply','--sync','--trust-revision',head]);
  assert.equal(fs.readFileSync(skill,'utf8'),doc('external version one'));
  assert.deepEqual(JSON.parse(cliOk(['apply','--sync'])).files,[]);
  assert.equal(fs.readFileSync(neighbor,'utf8'),'unmanaged');
  console.log('EXTERNAL_RECEIVE_GREEN');
  const key=name+'/review';
  fs.writeFileSync(skill,doc('external version two'));
  const comparison=JSON.parse(cliOk(['apply','--sync','--compare',key]));
  assert.equal(comparison.version,head);
  assert.ok(comparison.pairs.some(p=>p.file==='SKILL.md'));
  console.log('EXTERNAL_COMPARE_GREEN');
  cliOk(['apply','--sync','--publish',key]);
  const published=ok('git',['--git-dir',remote,'rev-parse','main']);
  assert.notEqual(published,head);
  assert.equal(ok('git',['--git-dir',remote,'show',published+':.agents/skills/review/SKILL.md']),doc('external version two').replace('---\n\n','---\n').trim());
  console.log('EXTERNAL_PUBLISH_GREEN');
  cliOk(['apply','--sync']);
  cliOk(['apply','--sync','--restore',key,'--revision',head]);
  cliOk(['apply','--sync']);
  assert.equal(fs.readFileSync(skill,'utf8'),doc('external version one'));
  assert.equal(fs.readFileSync(neighbor,'utf8'),'unmanaged');
  console.log('EXTERNAL_RESTORE_GREEN');
  console.log('Enrollment smoke: unapproved/stale/undeclared rejected; authenticated binding; no target writes or scheduler; receive requires independent approval.');
} finally { fs.rmSync(root,{recursive:true,force:true}); }
