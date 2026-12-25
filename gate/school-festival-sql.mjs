// One ordered transition only. Keep application SQL and customer records out of this module.
import { touchesForecast, checkForecast, reviewForecast, verifyForecastTransition, verifyForecastInventory } from './forecast-transition.mjs';
import { touchesArtist, checkArtist, reviewArtist, verifyArtistTransition, verifyArtistInventory } from './artist-transition.mjs';
import {createHash} from 'node:crypto';
const hash = value => createHash('sha256').update(value).digest('hex');
const must = (test, reason) => { if (!test) throw Error('Transition review: ' + reason); };
const shape = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(key=>Object.hasOwn(obj,key));
const sum = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s) && !/^0+$/.test(s);
const list = input => {
  must(/^"[A-Za-z_]\w*"(?:, ?"[A-Za-z_]\w*")*$/.test(input), 'column list');
  return input.split(/, */).map(v=>v.slice(1,-1));
};
// No expressions with quoted delimiters are accepted. Each complete normalized
// statement and the original bytes (including line comments) are pinned separately.
function clauses(body) {
  const out=[];
  let depth=0, start=0;
  for (let i=0; i<body.length; i++) {
    if (body[i]==='(') depth++;
    if (body[i]===')') must(--depth>=0, 'unbalanced clause');
    if (!depth && body[i]===',') {out.push(body.slice(start,i).trim()); start=i+1;}
  }
  must(!depth, 'unbalanced clause');
  return [...out,body.slice(start).trim()];
}
function batchState() {
  return {tables:new Map(), names:new Set(), enumName:null, pk:0, indexes:0, unique:0,
    checkCount:0, oldIndexes:0, oldColumns:0, added:0, restrict:0, externalRestrict:0, keys:0};
}
function inspect(statement, state, position) {
  const noLiterals = statement.replace(/"[A-Za-z_]\w*"|'[A-Za-z_]+'/g,'_');
  must(!/[^A-Za-z0-9_ (),=<>]/.test(noLiterals), 'unreviewed syntax');
  const enumStmt = /^CREATE TYPE "(\w+)" AS ENUM \('[A-Z]+', '[A-Z]+', '[A-Z]+', '[A-Z]+'\)$/.exec(statement);
  if (enumStmt) {
    must(!position && !state.enumName,'enum position');
    state.enumName=enumStmt[1];return;
  }
  const table=/^CREATE TABLE "(\w+)" \((.*)\)$/.exec(statement);
  const alter=/^ALTER TABLE "(\w+)" (.+)$/.exec(statement);
  const index=/^CREATE (UNIQUE )?INDEX "(\w+)" ON "(\w+)" ?\((.+)\)$/.exec(statement);
  const name=table?.[1] ?? alter?.[1] ?? index?.[3];
  must(name && state.enumName, 'unsupported statement or order');
  const existing=priorRelations.includes(hash(name));
  if(table){
    must(!existing && !state.tables.has(name), 'unexpected table');
    state.tables.set(name,new Set());
  }
  const fields=state.tables.get(name);
  must(existing || fields, 'unknown target');
  const known = items => must(existing || items.every(x=>fields.has(x)), 'unknown column');
  const unique = id => {must(!state.names.has(id),'duplicate object');state.names.add(id);};
  if(index){
    unique(index[2]);known(list(index[4]));
    if(existing) {
      must(oldIndexTargets.includes(hash(name)), 'unreviewed existing index target');
      state.oldIndexes++;
    }
    state.indexes++;if(index[1])state.unique++;
    return;
  }
  if (existing) must(hash(name)===alterable, 'unreviewed existing target');
  let primary=0;
  for(let clause of clauses(table ? table[2] : alter[2])) {
    if(alter){
      must(/^ADD (COLUMN |CONSTRAINT )/.test(clause), 'only additions');
      clause=clause.replace(/^ADD (?:COLUMN )?/,'');
    }
    const column=/^"(\w+)" (TEXT|INTEGER|BIGINT|BOOLEAN|DATE|TIMESTAMP\(3\)|"\w+")( NOT NULL)?( DEFAULT (?:0|1|false|true|CURRENT_TIMESTAMP|'[A-Za-z_]+'))?(?: (CHECK \(.+\)))?$/.exec(clause);
    if(column){
      if(column[2].startsWith('"'))must(column[2].slice(1,-1)===state.enumName,'unexpected enum');
      if(existing){
        must(/^"\w+" TEXT$/.test(clause),'existing columns must be nullable plain text');
        state.oldColumns++;
      }else{
        must(!fields.has(column[1]),'duplicate column');
        fields.add(column[1]);
      }
      if(alter)state.added++;
      if(!column[5])continue;
      clause=column[5];
    }
    const constraint=/^CONSTRAINT "(\w+)" (.+)$/.exec(clause);
    if(constraint){unique(constraint[1]);clause=constraint[2];}
    const pk=/^PRIMARY KEY \((.+)\)$/.exec(clause);
    if(pk){
      must(table && !primary++,'primary key position');
      known(list(pk[1]));state.pk++;continue;
    }
    const fk=/^FOREIGN KEY \(([^)]+)\) REFERENCES "(\w+)"\(([^)]+)\) ON DELETE (CASCADE|RESTRICT|SET NULL) ON UPDATE (CASCADE|RESTRICT)$/.exec(clause);
    if(fk){
      const from=list(fk[1]), to=list(fk[3]);
      known(from);must(from.length===to.length,'foreign key cardinality');
      const target=state.tables.get(fk[2]);
      if(target) must(to.every(x=>target.has(x)),'foreign key target column');
      else {
        must(priorRelations.includes(hash(fk[2])),'unknown parent');
        if(fk[4]==='RESTRICT')state.externalRestrict++;
      }
      if(existing) must(target && fk[4]==='RESTRICT' && fk[5]==='RESTRICT','existing foreign key action');
      state.keys++;if(fk[4]==='RESTRICT')state.restrict++;
      continue;
    }
    must(/^CHECK \(.+\)$/.test(clause),'unknown clause');
    const expression=clause.slice(7,-1).replace(/"[A-Za-z_]\w*"|'[A-Za-z_]+'/g,'0');
    must(!expression.replace(/\b(?:AND|OR|NOT|IS|NULL|BETWEEN|IN|status)\b/g,'').replace(/[0-9 (),=<>]/g,''),'unknown expression');
    state.checkCount++;
  }
  if(table)must(primary===1,'missing primary key');
}

export function includesReviewedMigration(migrations) {
  return touchesForecast(migrations) || touchesArtist(migrations) || migrations.some(m=>files.some(f=>f.nameHash===hash(m.name)||f.digest===m.sha256));
}
export function checkInventory(migrations, widenings) {
  if (Array.isArray(migrations) && touchesForecast(migrations)) return checkForecast(migrations, widenings);
  if (Array.isArray(migrations) && touchesArtist(migrations)) return checkArtist(migrations, widenings);
  must(Array.isArray(widenings) && widenings.length===0,'widenings');
  must(Array.isArray(migrations) && migrations.length===files.length,'inventory size');
  for(let i=0;i<files.length;i++){
    const row=migrations[i];
    must(row && typeof row.name==='string' && hash(row.name)===files[i].nameHash && row.sha256===files[i].digest,'inventory mismatch');
  }
}
export function reviewSql(migrations, widenings) {
  if (touchesForecast(migrations)) return reviewForecast(migrations, widenings);
  if (touchesArtist(migrations)) return reviewArtist(migrations, widenings);
  checkInventory(migrations,widenings);
  const state=batchState(), rows=[];
  let position=0;
  for(let i=0;i<files.length;i++){
    const {name,sha256,sql}=migrations[i];
    must(typeof sql==='string' && sql.length>0 && sql.length<65536 && !/[^\x20-\x7e\n]/.test(sql),'invalid SQL encoding');
    const body=sql.replace(/^--[^\n]*/gm,'').trim();
    must(body.endsWith(';') && !/--|\/|\$|\\/.test(body),'unexpected delimiter');
    const stmts=body.slice(0,-1).split(';').map(s=>s.trim().replace(/\s+/g,' '));
    must(stmts.length===files[i].lines.length,'statement count');
    for(let j=0;j<stmts.length;j++){
      inspect(stmts[j],state,position++);
      must(hash(stmts[j])===files[i].lines[j], 'statement digest');
    }
    must(hash(sql)===files[i].digest,'file digest');
    rows.push({name,sha256,statements:stmts.length});
  }
  must(position===281 && state.tables.size===55 && state.pk===55 &&
    state.indexes===128 && state.unique===73 && state.oldIndexes===5 &&
    state.oldColumns===6 && state.added===16 && state.keys===83 &&
    state.restrict===26 && state.externalRestrict===2 && state.checkCount===35, 'structural totals');
  return rows;
}
const priorRelations = [
  "e7ad522ea327e5ba95534ef8355038ef7f7b86328c7cf9175886f60464c40d28",
  "bfa546f5c2c65f8ba3463c65ec76a052d6ec2fc3ad103b401fbf360a98c9a9d2",
  "fc7f1aa2054c228313acd0df0d8735759638a510b425f1d1f0057fb1793963f8",
  "d764d42592fc968709b4c6c25c6e6b77919295dfce2c57ead02bedac5ddb3218",
  "843f3432776ec186fa25e5c4222612c6c51b1aaa73c337c2894a789b660914cd",
  "08be085af32a9da9661147d3eeafa76a1777d674b28878164b4f897b9dae0015",
  "9215c03e0ff23b7af1a485c33bdc18393817058e0037a6df684b6633d7be3d53",
  "6c1be6b51e6bd373db3eda34808d5733caa840c8c2a31125fbe6412bfe5cb80b",
  "fd05e8354bf2330dc5310a558379457e1c56a2311784d6c83e83931100fd2bf1"
];
const oldIndexTargets = [
  "08be085af32a9da9661147d3eeafa76a1777d674b28878164b4f897b9dae0015",
  "bfa546f5c2c65f8ba3463c65ec76a052d6ec2fc3ad103b401fbf360a98c9a9d2",
  "fc7f1aa2054c228313acd0df0d8735759638a510b425f1d1f0057fb1793963f8"
];
const alterable = "08be085af32a9da9661147d3eeafa76a1777d674b28878164b4f897b9dae0015";

// The trusted observer policy is loaded by readObserverPolicy only after its
// exact productionPolicySha256 has been verified. Never accept recovery
// receipts from the application, request, artifact, or workflow inputs.
const proofNames=['restoreSha256','rollbackBuildSha256','accountCleanupSha256',
  'preservedDataSha256','writerIsolationSha256','paymentsDisabledSha256'];
const bindings=['releaseSha','baselineSha','baselineDeploymentId','projectId',
  'teamId','environment','schemaTransitionSha256','manifestSha256'];
const timestamp = text => {
  const t=Date.parse(text);
  must(typeof text==='string' && Number.isFinite(t) && new Date(t).toISOString()===text,'timestamp');
  return t;
};
export function requireRecovery(record, bundle, now) {
  must(shape(record,['version','verifiedAt','expiresAt','proofs',...bindings]) && record.version===1,'protected recovery evidence required');
  for(const key of bindings)must(typeof record[key]==='string' && record[key].length && record[key]===bundle[key],'recovery binding');
  must(bundle.version===2 && bundle.mode==='AUTOMATED_SCHEMA_FORWARD' && bundle.environment==='production' &&
    /^[a-f0-9]{40}$/.test(bundle.releaseSha) && /^[a-f0-9]{40}$/.test(bundle.baselineSha) &&
    sum(bundle.schemaTransitionSha256) && sum(bundle.manifestSha256),'release scope');
  must(shape(record.proofs,proofNames),'proof inventory');
  const values=proofNames.map(k=>record.proofs[k]);
  must(values.every(sum) && new Set(values).size===proofNames.length,'distinct evidence required');
  const verified=timestamp(record.verifiedAt), until=timestamp(record.expiresAt);
  const issued=timestamp(bundle.issuedAt), expires=timestamp(bundle.expiresAt);
  must(verified<=issued && issued<=now && now<expires && expires<=until &&
    until-verified<=86400000 && expires-issued<=900000,'recovery evidence expired or out of scope');
}
export function requireExactTransition(transition, bundle, runtimeDigest) {
  if (touchesForecast(transition.migrations)) return verifyForecastTransition(transition, bundle, runtimeDigest);
  if (touchesArtist(transition.migrations)) return verifyArtistTransition(transition, bundle, runtimeDigest);
  checkInventory(transition.migrations,transition.widenings);
  must(hash(bundle.baselineSha)===pin.baseline &&
    bundle.manifestSha256===pin.manifest && transition.classifierEvidenceSha256===pin.evidence,
    'unexpected release inventory');
  must(transition.from.schemaSha256===pin.from && transition.to.schemaSha256===pin.to &&
    transition.from.confidentialSchemaSha256===pin.confidential &&
    transition.to.confidentialSchemaSha256===pin.confidential, 'unexpected model');
  const counts=transition.to.counts;
  must(shape(counts,['tables','indexes','functions','foreignKeys','enums','constraints']) &&
    Object.values(counts).every(n=>Number.isSafeInteger(n)&&n>0) &&
    counts.tables>=55 && counts.indexes>=128 && counts.foreignKeys>=83 &&
    counts.constraints>=90 && sum(transition.to.catalogDdlSha256) &&
    sum(transition.to.classifierSha256),'target catalog incomplete');
  must(transition.ledger.successfulCount===229 && transition.ledger.rolledBackCount===4 &&
    sum(transition.ledger.ledgerSha256) && transition.ledger.ledgerSha256===bundle.ledgerSha256 &&
    runtimeDigest===pin.runtime,'unexpected ledger or permissions');
}
export function requireExactInventory(previous,candidate,bundle) {
  if (touchesForecast(candidate.entries)) return verifyForecastInventory(previous, candidate, bundle);
  if (touchesArtist(candidate.entries)) return verifyArtistInventory(previous, candidate, bundle);
  const fingerprint=rows=>hash(JSON.stringify(rows.map(e=>[e.name,e.sha256])));
  must(candidate.treeSha && hash(candidate.treeSha)===pin.tree &&
    candidate.entries.length===229 && previous.entries.length===214 &&
    fingerprint(previous.entries)===pin.prior &&
    fingerprint(candidate.entries)===pin.manifest && bundle.manifestSha256===pin.manifest,
    'source or migration tree changed');
}
const pin = {
  "baseline": "d56f1f2a587804ebcf2133bad7bd3a7f050026fa1c3c235bb06efcc4c56d2025",
  "tree": "d970053004257bca2f84f2d5a82c84343aa1738dc78a851f15dd1af284504668",
  "prior": "4a000e96db5ec96505d0e15d3d80396c32473bdea649285af42d0da142473357",
  "manifest": "23bd5339d6acc05048b145ac7964a91d33959c6db608bb962fc17879c6280085",
  "evidence": "61b77d2b0aacfeac69b55742df2d2fcdc283d75ffaf959d0373d99d8aa6523a7",
  "confidential": "2e1cb323e463d8d33cbef6bce820d74e19cb98cdffaf9578ce18f5e1c8bc3518",
  "to": "098b6874ef3ebb7de5f973a2e917c5378eaede83cdf21d056fd4fa57bab63a82",
  "runtime": "81dab57661733cafc47844ae99ee2378bf32e6c594699f975b72774a50e3c55c",
  "from": "3272a8c2424faf58be5261992f559cb3579f6210809e6a970d0ff0e446fcaaba"
};
const files = [
  {
    "nameHash": "ec587663df912253c3afea6d420e44051ac65b957fd709aec28475390f9d7641",
    "digest": "c0cecf44ed4634b9d375da48badb861bb307a2c6f2720278fbe1c352cc2b1548",
    "lines": [
      "83cd71ef81771e03b6219deb6b3341e89b3b4ab2e93f4ee33437148b374ead17",
      "b3b4c6d36a49a1c68a848a3f9bfad4f18cecbc2e171e2714d2a85dcacda388bd",
      "a486529b983a8e0926d47effed815015a4e9815b9fd18cb62400df72d3b49e52",
      "f298e67eb8e768ee4a49ae980d143f711bb94b02a84df25979c893721f09ce2e",
      "786662e9ef2bc09355bb4e629fc8b4462f07a8e481f68a9589af23fd024d67f7",
      "7278bf1b0efa8b9389f557d716158b44fbcaabf160b3beea21d4003d38ef7acb",
      "99bb1f0b8efcda2ec73d7d05df7f833d687c42d22f37bb86c75bf11a207d68bc",
      "007e1367a446e8edf9ceee7db38b28bb2d49ac66758c1430b34ce222f18ccbc4",
      "fb7ed858fa78edb84a4aabbde88759714bb6010b51212c81d66cb48b2bd13d9f",
      "53d72265f2019f83e9032afd8a847f97e1ab96b5565a8f0cfdc26f4cc2a5fbfc",
      "8747901072762ad5206f339b1ba2d90e83ad13ce73c67378f4cbb0b0b3071e34",
      "6a1fc60f0a876a886c4cf3e1cec2e8f8817be7ddd7bf1afae90804033be50c1b",
      "24dcdd6cb224a077926d6e07892de45e6de2137edf156799e54cfb849e7b708a",
      "b8a05cf904396138d3723b28b4ac7433a4a96e22c6fd0a9b6c9b1343b3c96895",
      "dbae9968a59926f7db62296affb4cf4594f903940dbce56a98261a2ffd0842e8",
      "babfc57cf452c4db07c8d88352a0dda8b1a3bb76f59bd5d7698fff9c7524d8a0",
      "23ccd35b807c8472eb968989d71e4557e111d1e63b355d6936d2cfdca9f7de8e"
    ]
  },
  {
    "nameHash": "03d9dbdbfcc75148350823a8fcc5b4d74da155173c8a53c5a288f6157058c43a",
    "digest": "b9f422bdbf4b8138de058a670456036590b9953b3352c8a131495b1cc02f31dc",
    "lines": [
      "4153b0a505b4ad2205bb62fd48229f64f7f314e70279a4a77a5b6281a2115730",
      "e71b98ef17fb8a49ce6740db27e4f70dd1799af69680f9dd1507495a57ed6771"
    ]
  },
  {
    "nameHash": "10c2fcc55cdf3915cf5db8104aab94da0f4c04f5e6c1b781321a47de3ca28267",
    "digest": "e3bc2836e143175594efda78947b346c5e0a3d9ee194e08ff5ec4e8a71375ca5",
    "lines": [
      "676066bf104b1e97a1f1df9fc4861b90be9a13a5eff4c351cddf54180037cb73",
      "171dd39c17d36d6fe9492764b467ebc2b53dc87b56948649c783d5480ee2f0f7",
      "7edccb2ead7d73b5e1f3006bb708b3fba3fb51ef859bc59787f310917b3f1b43",
      "334432f064d7a0a3914771293ccb449d987777e8c12af6b623d58cd162c6961b",
      "1dc5026422e8b61d001f790deff6d0abf009c54ed9ae46813d12f8d00f773d63",
      "2687d907341816931d891060dd6677cb232abf4fe5927a2dc6ec56b356313908",
      "96afc3e13554cebfdc279728d85e99489f26e67843fa392a1951e13b51634437",
      "9b34d2dc11456ea4df43354c6dfea59c6bc61e55b908a2db669a021bf79d2b0d",
      "48487aebc059ba9b3ec8742bfe58ed805a04beea61c0e89943befe553c1a12d8",
      "153c5e5764dccfe3c38df2093c1c341b2a06258c354f48c4af7354620af610d5",
      "112a743ba3479bfc70cedd23353013db160f9ce836f86bf15e249ee1a5684100",
      "4a28703734062af3712fc9334623a153151cf000d26d7efce136284cebe3ab62",
      "7b9a42503b3ee961a16a13a3bbe738af89a46b23dec9da2637aa1f7bbd8890e3",
      "99013c7df26ffe84b626987f3509c65bbbb2b1ed33e24e0f0b97e9f5111c9aac",
      "9ec32d400999d694fae06cb51c6cfb32dbfeccaaf150fd454f58da664db9b1f9",
      "6d49a0b657c47631458091ebc795962ad07b8b0e0d8cbf6b6af9ce6d211afa1f",
      "daf1a5f6c84608414bdc6acdf56a0df59924aff784cbc0e7ca72b86f4b8a9c9b",
      "3d36e7ce66d1706351ef998f9d1007c1ba933fdb7ad1a8f53178d3d9a7497384",
      "07fb5b407b2af12e8bcbfa0f77a12d4c8546da0105e85ced208f0411519d79a0",
      "18ec2a113a25d233deb86bf175d4dc0f0c6cf2058eaa95df1a50d33b6aeefc7f",
      "254e1d25961611cb9cec0fbd7853e57e8ef1e8c0b907ac28cced7b15f6fafb21",
      "2e5bd0b1deafafa8cd934153c7d759fb9840632a3a694271e05c385b33a47600"
    ]
  },
  {
    "nameHash": "4b5c633dcb955b8763593f8313682efef1df86a924627b9ea5ece221499b06b5",
    "digest": "06645101b4027e32bb1273527f019bdf75367ed3eb60fe9efb50c847b8c0c778",
    "lines": [
      "a8e60867ba6ce17c8c1fc0ef92dedda9bd5ae25be4d37c273ce8d9f2906ea177",
      "72fb9fe866ead4a8b48654b3db8aa08f16efe07c1c151a230a4c9db297eaedee",
      "63579c18b8c73f284b028489e8690ab411180c7ac18ee1a50f1587e97a6179fc",
      "d437570b38f7b3b98e227673342ee8ac676c84f51229f0b7b42d7207b21c544c",
      "9aaf3f1d769bf906af34c5816cd80e6a8342cc26af1cff11290d8260b10eb61b",
      "98406bc1d19db8330ec5618f818d70783de95098b1aa1d6e9748e817b67a3043",
      "98d408969da315d5920c3ae8c5e34852205be3149a46f2bc39e608b9ac4bdaa3"
    ]
  },
  {
    "nameHash": "a08d1784571f2d64e88b2d762a7baa358111b4e90c2940b90f181e0634204eb0",
    "digest": "fc064ca3e2f94454fcfe0f0856fbb8573a04267dd6893845e93388efdeaddeea",
    "lines": [
      "4f580a0f51b7fb5923d80b382aee4c40915aa7d9e4b71370fdffb5abbfaace6f"
    ]
  },
  {
    "nameHash": "f55b8decadf82f0f4fdce2250e6559411e60be2e5be6ab66d93d04b30d67db14",
    "digest": "2cfdead8c2f5b89d67de241bee528a0a6d8b4226e4070709e9ad851acaf87362",
    "lines": [
      "0ff21562e2c8fc11f668c6fc319c05d03e1e199c8aa887c2d5ce1530f1cd53f1",
      "bfc400201de3ee44a8384ab2252350c85926fcd355b557a112a7a87a8f376dd4"
    ]
  },
  {
    "nameHash": "7de0510c983bb4c432585857f51087c4f36213496b6ce1e7ea95b6358d0783fe",
    "digest": "3f54e3d612c518ed3a9446c9e32e11c638bbe43cac3aac7df5a488fa07536753",
    "lines": [
      "001aa81b33f13be9cfcd0e4f33b583378f778367fc6ecf3ce3599429286e0356",
      "e4ff91b240396ac4575350fc2f3fb58c76141541909ceb19dc84009b36abddb0"
    ]
  },
  {
    "nameHash": "f4c1fbe929fbf8d5368e5c0c1f05eef0f95665b36c4af42305b8e0711f1a898f",
    "digest": "31b40d7232e487595b2e218b9dd7cc19a17ab1d27f339cb4c682a00770fdcdc1",
    "lines": [
      "0183d17cb9d5267305357aff9aeb38bf1574b743fc38dce381f746ce21ffaa5e",
      "9f6015cbacdd1991b7c2f9d5d839b576ab6215f42666ae4278120a00cd0b2953",
      "748e4551d96392f1506e48238e09d184399adca5d35341b1d1896e61abf1d2ba",
      "d1b5e6c30cab326658bed07a41c1b39993671a3b0c778b55ddfd889ad322ee4f",
      "10bc2392dc38cd973644c4faca74ecc8917b55e3cfa81f9d559bad60589a47a7",
      "8b65514192df5a08eb7fa4d3d2e18f55492283bca8fbbd0f64371a5d3468fa46",
      "bafe74bf20990172fa15a92c39bd19ca15650297a2fafabf633d76d24612888f",
      "7d93dff0e6bbfc9850f1d435b119c70e5c3922ed2038821c8fee13b3a862ebbb",
      "dcba4444da1489e909c6f602a036e59d85cb6ba62bea77b9cb6ce6f3130929d5",
      "9c91a72173d540d34a78775ca8c7113a22972120fff611f255d3f583477cf1d2",
      "80603d64d3c33d9e70f0bf92a1f026aa002b1fa5669e527f3bdaeabb2f3567e9",
      "535fc20f57ada2577fcb9b313e0f9fc7004544a9e6e57e72deb3a0e9e78c7ec0",
      "59a20bed10f187a1b5f9640834112832ffd5c02a18d330ed488b859f2cc8921c",
      "ca152c7ccd1c80ac5ae2d83d21621d10f9902ae64bd0e15a2b4cf1f8fa8482e0",
      "a1d2a66a2f754474125284da15cd1990787f59827952b002b820ce905687bf35",
      "791f5da6ed7072b074ea2da1e7284e28a7264521349471328d8d44c7036556ce",
      "40b58b45e303616b36ba7989f2f3903ad234d6a76ce6c7b99b18d87dc095a785",
      "f5555fe6637f43be2d17ef949f34656a4a9472ed2f3d2ea7cc3ac78c8d469c24",
      "e3cc80f0e9fd1b07496e4ad6c38160da2625d523ea7be4012c3c497a2a8c44a3",
      "49b7f5cf6088c7f7b2e83b6cc1cb6b17b792d57fe52a6bdf365d99f3ed260fdc",
      "1ad2116283065ae611167819c817fd38eb0b6e8e1b1f0394cd13ad9f7704e47e",
      "40102292b5d0d88ee74aa0858124cab8cb2f9837b3ead7c95fa300e559d4b1a9",
      "4db36694fcc9a5dbf393916b2d9b25c96b61afdb1d191feeee636208985d4ba6"
    ]
  },
  {
    "nameHash": "2cc2c8ec170b2668f253c5e41d2cf27968c4b6fe2b1d17818d7e0868e61bda86",
    "digest": "4e5f2268529ea1237442d3887f3c50462b82c9d9fa5c38cad962372ba143f684",
    "lines": [
      "46c8e2215ef96dc5f40e673c0734369c29f8c292c73334b517bfe167c7707316",
      "1acf2e14e4c144ab8fab40715c272e6ddc0657742c24c2a12138f5bad48d6efc",
      "de8ee687406715ef53eb810cfc4bac51607e7e4bab21c25a17c1904846c8ca49",
      "1e317fe0a91ddc729eae5aa52e1913da37f39b511123db8146ac3e2b2b38ceec",
      "bd5f51149740eff80a4a2c9eefb7f4de97420441e98d45590bcb514183c8349a",
      "127b26d61403b12db4a6f6d93dcf5230a16f45cfd6d0dd8bfbf173a837b84b4c",
      "280d1634ba8434680c80e29632f4049e536cd9ebd2a15456500da25414ce3c5a",
      "5407d15168f94d40ef41b6ce886f7ed80d186c3d3b814591805b4cd65990f4cf",
      "4f0ecc763e1fd4987eb74da9981d5c5db230b5ee8fdc201ecee40f71f9b42984",
      "0c47d773adbc48d04efadd5cfd762668abd2d057f365fee33e0a9b5d4c8bcb02",
      "5d3ecdf8fd3405c64aa5e8ed02db01b9277a4ad6a1246a59e299fcbcc3a0ebe2",
      "99b6cdd17e7e677e9da0ec2a34bac4c6df972e0f0771d0a8a3646bebfad577d5",
      "d22f4b21525b9604b8206e4d57b924a111d453f96d1b9a3cfbd9cb38df14fcea",
      "daa9f1ce01046fb5c840d7aeed9d47517161c9ff42085bf8a247610d0dc1e289",
      "591abf66f429b8b20f1b6e5534bd1c939a905324d16a01e544ed3575d4db51fb",
      "4b87b9040cb395a0f79c8d076fabb5789c5afca5cf9fd6cb7e7f6fa31f5fb72c",
      "28439f67355cc5c061a2f90cf53a0cb65f4b97afb09e00b179e6cb896b667714",
      "a702929d1ae0393f04d132a060f2545a82e0348f3f80d0502345761b5730a6c0"
    ]
  },
  {
    "nameHash": "94ae0135885eb5f0f735e72c994fa56ccd57ed8dcc025c18bf275bad00d5a591",
    "digest": "db1f681fbfdda11a00ed4d28f7c5c81afcfe17acf1a121aefff4a555a82ccc57",
    "lines": [
      "2309650a5f988a7d83b68a2c62ac2d54bd0143f5211df5849437f9890a7f1011"
    ]
  },
  {
    "nameHash": "73ad56cdda04d9f0189e82099a03ee66d1fee2293d8a820abd8e2d374301f830",
    "digest": "7fb9e14f703ab38f5431b46d3b1e2afe79f0baa46bf4812e5c4085fc5957068f",
    "lines": [
      "a7849f228d051cc3b1b6ef8bafd9c810913691b40663fd68d3b7d373a8910c61",
      "2f604d2caa8ec7ce1c0118d3879e947954c637256df4e40cfaddc29fd3acdef8",
      "abfff56e2fe7a5bafd2cdc205f671c0480ab7e28737d53ab602fb59b4863606d",
      "47533f8b35111048e7716bd50a1f0c44923da5675902db8a9f6e6b3d571c61d6",
      "e9182fe37ad26a5a07f30dbaf59fd79ddc7771b2b132fe75d8bf845041ffa282",
      "d9b40b8dc4c665326e363b9b72a710f6d02af0f52c11f7a8842eb9261daad236",
      "f16406c074fa52f95b08f5b5aa5617d86996b14fbc9942bd5b33ea01cf346047",
      "cc29f475868eda39ce121490d91f70091243e557513951f038fa6e6a94e9a6d8",
      "ae54eb3c62eedb138936db3a2e958ce94058cbbdac9293a01af7e42d50c76b1e",
      "03a2dc52c8364ee89019e0326e393da4710ed234368aba0aa8fbc42b3050b0fb",
      "0786326e16b1d0644d4d4e89ba0183a546aef7dec07b1f9d63137a91282811a3",
      "e469d1c6f7d622cb674811f05a5f07ba960d90b27972517de43b59a238fe9d82",
      "77ebea543ce08d9e5e76f3c693a8829dee7e8b8bc2d5395a88e09a145842a023",
      "29219b5d86cd11ffac8af06a6c6b894f25c7864958c297c5c2d957039605a821",
      "42b145d08975e8172cf9377e7cdf98663752c6718f13b0240f48044e5176a1a5",
      "63df66309373153c36a8d4a10cca7a93248143b6a3a191fd007f776987fe848d",
      "9062a280d037be01fb1fc6ebd167e4be29201de78ad6d986129e61f573e24cb4",
      "6035e1740d40f6b9ddf6c7a2493537bf81d165f911ce2865a5b0347687b45510",
      "22d6ad843459ea1dfd82e7ac7c7443c9ccebfdc34473264e928fec6ae4a9daf9",
      "ac76666142a82f58a74629670bd5d47c054be0d10ecb51ebbf31d1a5185e9f9e",
      "7c0b222f38b6e9b7f2ab92e431e3df7105f0c45554e8214f803068fa88378507",
      "f023f9038d01d6a222b1254c83f27f469a5f57d5d2e62dac77151c4b6c29ebda",
      "d385c885f8921b004463828a28f80d09f6cd83095df3ac87d4595a555d9e987d",
      "b3cd25997c3f4c388aca5475264cb1f147ed541b8c2e6dd25d26359ddb32fa49",
      "601e5161faa32003e5cee444ae6f8b33dd4d9c672e78a3bc5c89a8204f022b63",
      "17d7e1c7d3574914e6f1b9e9aaa51ea34afd8f3a86c2046b782c6cafdc31ac10",
      "cfb5d197412365f3d94bbf460c8b869ae3f04762813dac035fc9b8ef55277862",
      "b57bd266acd7c52749e7cfc57c80475d4096d3a88103f60a25cabacce5de493e",
      "f4c4e70c65c82f72800d1c526418baa3a2118956109a02cc04ac247ec6d07c58",
      "aff95f34f28c339b36eeb506f737c14b4565e586d956f392f346cfe1d7faf4ed",
      "7e37570fc57e7c5ab673d673fbfa25b6183a38273ecf32da4035d6044af71eb9",
      "d3fd39ba373c6802d6491a7efb20064586b5ef81b57815279e975ce2a3925cea",
      "1975faf7f7b5e6eb74945de7a0450a959a01faca7aff43765a610ba0340da4de",
      "e648884439ee2addb33f29e209adeec45885c5e89e67c14a1635d65205a66d0f",
      "d455137f6919a4ffd69bca43f5b64d34ee2d350d40135cd1192c066c75cd277e",
      "cb04ca7770cbb0ff8782a419b70e00a4c3a0514576a1dbfec8553e763fefc2a5",
      "74c4116b314a7f2e8b4f61af5ab71efefd681c01487b40eaed50ec80733c7f51",
      "e54e750a08705963bde912c8798d04e17f77854e2d29d4c47f6238d7ee0d0a66",
      "fb1a37128cee30fc806ec140c614617785d58e753a1d877885b4ed3d27d66833",
      "767bde080ea6d9e282c056aa5d3000f782d03246d27e6b69da11295e35ccfe02",
      "f42ac74bfcafa95bdd294c6207206f886404d117cb00adb751fc4c6e1aaf0732",
      "186b3376041ac7ce7f4bfe03606aa4ac95e53d17153a80f913562fa17b59126d",
      "ecf0005d89bacc6ccc8823ac51120b791c7c81b2b1ce672b69a65803ed76a6bf",
      "92c456537b76bbea86b0380bfeaac6a1c19d6646093d2f46bd81ffd7399be468",
      "b4378a19f05c53e4469b621c037961b071aec5a8fcfd3e6d505681034dd3db7d",
      "6b2223d535aad8622b0bcac2d8258b263a298b26626b1bdc77106b9c37e0d429",
      "a1e74d3b7c68b6cdd4dfa7535ed0f33605c77b601a921f69cea200c7c23b4080",
      "3993dd5b26ae69a1b540b68344be2778c476c9ea3f481a4ae43fe7330e3c37b1",
      "8c4adb886f3f513f0f097205c8b8b6d815559bae9557e07f3cba77ae62ce022f",
      "20f09ad49e4bad07bee0043babad640137eefca04b56c38ccb0b4fe3c54751e4",
      "39005ebd3f34960fdfbb9c0eec2a0c29224cef1c7a1c072326db7edf00fc48e6",
      "e8c9d1f6de87ed6e62b5e3d84912815cc38ff5d1fd3b0836e93f96be25d38f6c",
      "7b4ebaa3306134ffaca2abcad590febd0f770266d70dabe57bb544472b1d50cf",
      "e722e4459efc80ae5f2f2f0e884a71d95f809a6eb0f3394c72cea80e9323f660",
      "01b3bda9bef11ffc56b889a34a1338477c3cabff569b4681021629b90f5b9548",
      "76504d1651631c1c46af31996d9d5862bb5e02ae767c08f59dce9b05b8016aee",
      "e5ba7ccc7db717ac3adda17b45a48b65ccf6e683dd7c0344782c780ffdbd4361",
      "72804cadbb2198b8d2536a43ede1a90f82383d97fe4438fcece44ad91e121143",
      "fae6d0b1b2fe1db50909d04e4e1f19f6085b951a6b81bec90c7c97d1c4e682e6",
      "80e7dc2858923597bb1692ab392473b50517f5a03989e56a54370aba2416efcd",
      "e0e052c517a637bc1937db18a54df67be394c5581bbb419a6b875e590de25a7c",
      "899cdce64496aa0f8d69c3f0f7e099beeaf86f7a882d55ab9d07f0d86b1a99cd",
      "d8fbeebca3f2cfaf70b87f80468d83035600c8d4f947d1cbff3ab6c7b3412263",
      "6d5cdfe58416edfa9cf817e1d39f38fd5e6c47e6604951cea7a15cb4e1d8d230",
      "463a681e945a08d58ff429384077c04e99d156dcbdf93fd1bf4cd7cc25f30a94",
      "ad8ad2b319b2a7db2bf67b505935b53455ae978423761e4aed7de61f42e1f01d",
      "70f047b573ac194c93af993410d2f11914b2d0fe0f4398f24643795e2bdb5083",
      "312f48a9dc18a323836d6f8369f56df26f627d37546a4201d3cbf6c18f9a2839",
      "617f0f8a2fde959afefaee325da43a2e4790d63a9337f9c76d2718ba30e238a0",
      "a3252cf2a0b5a8211463309b2b3f7b635b39482ccf71a83de486511d1a8cc2bf",
      "2995ceeedcfcc05b96b1e0592830d83894a33a26e0980a74221fc2379c5aa576",
      "cd9bb942bd3b56f24fe4b9d7f81bbc201c6e867c47b83ccfde73896c7c2a6bed",
      "118ee5ace694c4c8f5964fd240c5171461394a04400b45d192bcc00378d50efc",
      "e21a76e2c40ccab3a1c5465fce8b6af408fef0899a313a9787d6365824e47409",
      "d661572475e4f7301c7d8a44957092c12f5df3b3d214c4bb657a7bf1cf9b6fe7",
      "0b177dcd5f9582056f6d73072fa735c5eda5542f7755d1ed09f65d12db0fc6d2",
      "a2e4de378ce1127023f9d76c5d9c1ca1d66dc85d71dac45f712c0f6dadcdf8fe",
      "41691df41a4bef3bce7fe919059b0ef554cd3352471d2037c0a2ee3a7a0d18e6",
      "ddbc904dddb8fb9bb7a454edaefa363f84d8074c4e1df53127197f3f96852e08",
      "cc07c5f3597e1a71676685d27eae4f92a8f00e3e92bcb8a843bd78181b521516",
      "07658a1a364d7bac1ab7daf9e1663fed487dd909560d72c5aea03cd009d7e416",
      "a9cdd4e523c55a8d25aadfcf36d38efdea5aacf0ef70a74aa69ccc01d4c0d5bd",
      "04b65656f0bfe809f0b2f63ce1e3341c3b8d8801680c7f61053dbb73bc517315",
      "3d19bcae9653a1785a73cc1587e0cfc3886ba9a4a35d71131159d5b7e336a655",
      "6baa957bf14d8f0c28ac136b616ca89d98599b5728ea5ae15290d00c8e160961",
      "ff4b925c344338ac1f8d9d2b709d50f3300393e4a9aad9a0382685d3e5a59ecf",
      "88852cb360f9b1f4e89c16e4e795709fbe54163699ef8d56f9bc340f7d5f39f0",
      "e03daee708dfa374dbcb6d741b2102146acb42c6c636c00e55ecc4899840e8c4",
      "8693580f66e90d2840246c12e4cb51694f8a60d037022a1685cfab49095cce78",
      "309e1ce9c82144d39f0f0aac5022c8ec36da59a275fa2b02536a8625390abcfe",
      "fafea3d3c5eb5ae4b6b4bc8ddea411f7b4dab96295c7239012220b2c06c6a2a4",
      "b16faf4279927ebd50626fb3850d24616234e53ad1b85833fdc9f1dbaa2f0d66",
      "82294c115f09dea54960d7efdfcd59ee89bc29f0fb18e787312f3fa018dfe6cb",
      "c022eec2ca09d5c10f784aab548ff106c8e7e387b95d0149b6ef673b336f7355",
      "23b850b3fb912e48fee6cab5d10a79f35e1c8962fcf7abb559f1a4b302b11e1d",
      "b980e44f429bff251197e32b42469741451753e0ebef16388c10563e6504d98d",
      "611277de89c8efde8552f55affc0f0cab2907647228dbb4e565a4eb7765c5969",
      "eea8ea6673486b265815011e32c5336cb7a6b7cad9d51f5ccef556f410f27272",
      "75a20cd3ccb275dc7ead2a526d1ed53e68b4e8f9d3ec1daa5387a3133300fd5e",
      "4597dad10772b9601c8b37b641399a96511cd2a594799d44194c22182fe28499",
      "5381185be3222c5cacc964811812e0f3f22626b665095916b9b720f87f8ac0bc",
      "ba8093c3bc13345737be8649d37c49e505c06de84c8f5c1fb31c41a342ce19d6",
      "49e3f3793e567b77adf4f296af142aaef4d24380fd4f3d99feeed3359591e7a0",
      "d29ffd44e4d52651ce47e340bfaa0463924b10a2fd0c6b23e4a2ad8df9c7cece",
      "30701423a107e8df8496716171acdebadf7589da65e514fc7037701d0c8a4355",
      "a4a53245076faf5a9161efb9b81d9ea1a0074186a49aec55cabade4fbf3dc0eb",
      "dd68cf1a7f55857d7d2cf5e845fbdc5fe6293eb46f1ddd01dc8df61297b81239",
      "594858da05bd2f0630f1fcaa7874e206a8a61e08a1f702b677409af3ede2101d",
      "af08692e5029d9fae5fa7c8532edc003bf93468b836744fb93f47eff739eeead",
      "dd93fc75c1f4aa3f60dd3e5ec5f4a6394b2f94a575775bd58d6f12a2b043fba7",
      "576587fbf6785146c650daba8e013022ec826775a048fe5da2f982053742bf6e",
      "c4d74e70a6c2e48e6807bbfc01609e684567364399bc33495947b37e25fd37ff",
      "ba8c69ce68099fc846c83464b2b58f593ff5b73214e6538ae296b9ad2ac16758",
      "4eed7b7636380031e67fb66ecb67ee08f24236fbcf7c8aa3ebc3686019b5e78b",
      "cb5600b1efc41476f90cec61c5558e162a03e0faab9e9ecfa058d76eb3811e25",
      "ab9c10488fd6523b697f95729de3e09a1b4a194f7abac1c8fa20811bfb275eb4",
      "3fd732827c5a6c4325bec72c83bf76e7c653b5fe914ad57ac9eaad734d294cdd",
      "bb531d435857cf758690a39c73fe10532c54d4bd7a52a348bfafcb1b71a4ebac",
      "cf1e0ef28850d6722cc22285ac8477fddf10aeb576b4afb30841fd18cc7e929f",
      "eabc4ac863b25962f8471e57407d71eeddd641061856b9e735ad0053f6882199",
      "ebf9360c7bfa1879277f572cfc85a5de15404e6efab03820ff6c5464b2ca3456",
      "2949185f6654d7ae3719255928610e27e5c230f1561dc10f5a862f93f1736e4e",
      "cbf2caaf5ead2daa155298a75d87e5ada5251575748302ba888e14af4038ac46",
      "8900dc65d098b9b6a2385280e82f3fe632390a1729edfb90e368a189565eee98",
      "57a53b2bde1038c64c907a8145653f51a4654ffd625fab84bbb9b45eb08d6848",
      "60e4cccb09909273e55c4606141bcbf94fc746b74386ea119e73d9b0cc55af97",
      "3a86e7107f1e90284c531dec2a54e87200436d9f19eea5f4989590e81dad5774",
      "8873bfb9d0d3761fa91a32b5d60907d4b1c285d19e44a3fbf9a6271215b6268d"
    ]
  },
  {
    "nameHash": "2549f6ecad7a650da5d6466c9b51fe1fe6b75e11f7549fc942cbbb37394a0587",
    "digest": "6d16a2c0c4c1c530b18723d9e113cfa6f72a8114d8e41e1b50a4854bfb51b088",
    "lines": [
      "b5b31da6a47a3367bdeaa761d5a7e4dd1a47ad91f07895219f9bcfd82a798393",
      "9938db47b9c2b521a11d923296cde1f162872b3c3cdac30dd49ec2cdb092fee1",
      "bd252ffa230e3d857d492b5edb163702d78f0980cea752f41b11c5f8b865a9af",
      "a9b2dfeb7958df32351e3e6e34b4c6e480556b492444dfa42c97a3a9251ff39a",
      "8b3c6b3ab98532402905859e45b584350fbf0fdb546e9e8aaeb8258d860efde3",
      "2a6ff5d2c05937e7e3751179d7ed91a70e5f9fb50cb851ef9e883cc3a0b66454"
    ]
  },
  {
    "nameHash": "e7aba9fbeca69235ccb6fbdac03551570cc159a53187c675df0a1fe6b86ebf85",
    "digest": "93029244d934a406dfd57d05a4f6bbeed513ab66564e583803ee98edfff1f381",
    "lines": [
      "d7043c54242d52b13c0057d780fa416930b134877d4807cf9ab523a78a318f16",
      "4569158906ad51145e724782c7e666df1699bf02f98baffa3b97182446e260ef",
      "68f7ebc0b048bd3f5cbaa3e01d052e1de993e9166f6607bc7c614049eb53faff",
      "00ad0e059dc09c1ca2ac236a8c0769e0b0f8119c82ccb22eb5c48fc65782f065",
      "dae2a9a6656dff052dcb426a2250944e1eece3520f9feaf70c80f02f0d17a4c3",
      "156dbf93aa149539a68141c5fff7fb6c90a329063e9a2881aeaac4954ee1df2e",
      "4ac1354731c80277156af28b22e9d54efd669d8e9ed7e97ba6f262f54bc78939",
      "8846dd8e1867ea752907185354a1d79398ff0dd6df6b5528bf1664e6da4d6a36",
      "dbb6579260702373a282a02b13a32b479897ed573530869ebfa84d8cf74a3041",
      "7e9f5eeacc9f387af1c5a6b3f462688a1f04e8d03228d874d82f0fccb4340b47",
      "37b74be815ffc7f1b767a28b7a2d8b53743704fb8859d6186791d8b31ac89c87"
    ]
  },
  {
    "nameHash": "94c8c5b4ac25e77dbd45d3fbf113ced74fc74699f0ec310356a1005efed6479c",
    "digest": "f91b73debec7b0df2e8693a1d8aa12679a85d315d62eb44ab8c0f3a6552d6e45",
    "lines": [
      "4203a45d23e5da62357b415e0cbb9897113d861285a8a38a985eea68f9e2419e",
      "855b9abdbb7578316d1c157071837391bb2955f222a073a18c08a9df359cf2f2",
      "5d37041aac9c66f1fc07e19c40bd20b161567541c92d375cc6fbf386152d64fd",
      "36e11149652fb3768ec0aabc639bbfb22af77bb07b29df26b3232833e3c58d6a",
      "99fae7fc0992ab33d93860842c8e26d123dcee0abe583c5e4109a9916c97683a",
      "c806e1623303e5a00efa3a0239664e75995d75a4f93defa313f67b7dec6d89cf",
      "49338400fe8f5891d17552f0e95902a15fd6c83f83b6f6711d5d5a2c1cbf8c9f",
      "014dbed1ee9fced36e189d84343d4227b778c4cb61afcee046aa0760d1eaae0a",
      "c53aa928abce9fbb76f2904e52f918c9987434ec7db1611a692d97a1de750a44",
      "e597dafefca712518cd4edc2829c1055caf3b795f0483b63b714a2e4110a08d6",
      "5bb348836d8322e9389f66a87c6ed83d745bb40b647a78e2a6733e428aa3f447",
      "30146f239572091d8b34b482a5b54d8537db778233ee50cb4e1bc24fa741490d",
      "d509cbb97f1b75d59865f811ec7ac83c29883e421ce9e07a367a8b24e464e33e",
      "a2c051969036ef5a6516b76420fdaae83ed7fd3386ccf4699566182787c7c1de",
      "e744c0e74c4837d6d76a27d42a45091a718317b92edc5c516e73c473923e3d30",
      "5ffb2bba9bda6dc7a8c329fb26ec0d020e5db00695a463c417ecfe2eae85900f",
      "5cdcdc43a7f4065a5a324d026e8de204438863109edc0a7d40b709b7f728276b",
      "3dab2c3df4db9b5b513ca48597c76d08f0cb1ff9c99c300d98e2cb2d4e38757d",
      "1e88a6f0a5e3aedea1a4578629d45050aa6c3b61f3bd90e02f1c2bbbaacb8b16",
      "9e38a27647689880e94dee426f1735f7677dc632d7af57df0af11ed7b3a74816"
    ]
  },
  {
    "nameHash": "68701272a170501f492713a4b9426a8190e36ac0b433b78792835d04d018ad00",
    "digest": "458d0c8bf4e3b4cb7ca3fb74ba4e0a7aed322a3cc94d579ccac6a9fc195e43dc",
    "lines": [
      "3a1404d75f33481776da91d7b1c476d462f063166e9a83bf27227126df941e4d",
      "f39e808c2b517703565acf1589d01f47b833272397a6936be3ad6306fe5e7619",
      "cf6a5a508bc207f5b77e383a3e57c41288052710fecc35dff9b0ff9d2a5b5aab",
      "3aaaadc44e1152e5a519ae31b4d35e7aa712a67e5c111f4bb9434ccaad588140",
      "29b05eaf176c226f583b61a70905de7fe26dafbd53a1bedc999c53ed6ab8939a",
      "33b48e82ca1db3263c7ed00cc045b7f17940c9b032c66b32e89b8db39c32c40f",
      "495ebdc96f16d12e9cd26338c9c7bc3076446bcb114ed6ba476570ede73e3c71",
      "cdaea0fe12255dc7107f6e613a7b514509358e82ed6b85e544535a3ef989d11c",
      "c4f39faaa13330c378e6b497825c7e1115de6e00794948bb12290072cab14649",
      "5fe508f4713c5f7dc596d0afebdaef5309ca6d4bb8dff7982d897d83d9817f76",
      "f08a7b7ec448f453770acdb19dea3e585cae4738db6f82a3c0338d9e092823e6",
      "2f65c0b84f40c206a2f14434c98ed84df66f8364bc95a473544dbed3eaf64b65",
      "7c4e21f3b7fe35934dbfad1f64cc15001c35f1b70217867caaad7c01a06963f7",
      "6f51232a78c03a499bd37ba2b3795cb6012216f42f20d6f8143d5569823443b4",
      "c560bd2bcd25701b26a68b064ac1f33b6aded83ab0c2be7945966cb8be5e4c86",
      "4b27ef0b37eca77d9b9723560536f9887c5ee7b9d7d394719f68fb4c7c0f07f7",
      "d3ee04372e249068a52d67b022ce86a70cc00c8e925381e8c967753deaff4b28",
      "cda5f4637cc7eb7a7e21f3cd1439b0d03fceeae663a09d076fbb38954296633b",
      "43ec9dac659a57d50df234639f4d94301378ccc7bfb78fe46057bac26a536c22",
      "d6902ea359967c21d2d780ab729a9cc6adf6611e43c888e6be1bb254f9794a81",
      "fd06cc5959e05505b0d52271e9aca7c84aa21e45b34372a063f3236eda53c1e9"
    ]
  }
];
