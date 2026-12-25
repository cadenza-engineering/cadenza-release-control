import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Run beside control gate/ after adoption. The evidence-only invocation points
// at generated bundles explicitly; no application source modules are imported.
const gateDir = process.env.CALENDAR_PACKAGED_GATE_DIR
  ? resolve(process.env.CALENDAR_PACKAGED_GATE_DIR)
  : fileURLToPath(new URL('./gate/', import.meta.url));
const core = await import(pathToFileURL(resolve(gateDir, 'core.mjs')).href);
const approval = await import(pathToFileURL(resolve(gateDir, 'github-approval.mjs')).href);
const runtimeModule = await import(pathToFileURL(resolve(gateDir, 'control-runtime.mjs')).href);
const prebuilt = await import(pathToFileURL(resolve(gateDir, 'vercel-prebuilt.mjs')).href);
const { parseBundle, digest, assertReleaseTechnicalChecks } = core;
const { createGithubReleaseRunReader } = approval;
const { createControlReleaseRuntime } = runtimeModule;
const now = Date.parse('2026-10-26T13:00:00.000Z');
const h = value => value.repeat(64);

// Shapes retained from source core/schema-forward/GitHub-run-reader fixtures.
// Opaque synthetic hashes represent bindings; this does not classify SQL or
// prove a real transition, database, environment or production release.
function setup(change = () => {}) {
  const policy = { enabled: true, deploymentCredentialsAttached: true,
    governanceModel: 'AUTOMATED_OWNER_POLICY', allowSchemaForward: true,
    repository: 'example/app', controlRepository: 'example/control', gateSha: 'f'.repeat(40),
    ownerId: 1, operatorId: 2, engineeringId: 3, environmentId: 4,
    approvalEnvironment: 'owner-release', workflowPath: '.github/workflows/owner-release.yml',
    attesterWorkflow: '.github/workflows/prebuilt-builder.yml', projectId: 'prj_test', teamId: 'team_test',
    productionHost: 'cadenza.example', environment: 'production', policyVersion: 'automated-v1',
    workflowSha256: h('2'), requiredChecks: ['CI'] };
  // Exact canonical property order is part of the packaged parser contract.
  const bundle = { version: 2, mode: 'AUTOMATED_SCHEMA_FORWARD', repository: policy.repository,
    releaseSha: 'a'.repeat(40), projectId: policy.projectId, teamId: policy.teamId,
    environment: 'production', baselineSha: 'b'.repeat(40), baselineDeploymentId: 'dpl_baseline',
    ledgerSha256: h('c'), manifestSha256: h('d'), ciRunId: 10, policyVersion: policy.policyVersion,
    issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + 60000).toISOString(),
    nonce: h('e'), artifactSha256: h('7'), schemaTransitionSha256: h('1') };
  const rawBundle = JSON.stringify(bundle);
  const inputs = { runId: 8, rawBundle, expectedBundleSha256: digest(rawBundle) };
  const run = { id: 8, run_attempt: 1, repository: { full_name: policy.controlRepository },
    head_repository: { full_name: policy.controlRepository }, head_sha: policy.gateSha,
    head_branch: 'main', path: policy.workflowPath, event: 'workflow_dispatch', status: 'in_progress',
    conclusion: null, actor: { id: 2, type: 'Bot' }, triggering_actor: { id: 2, type: 'Bot' },
    created_at: new Date(now).toISOString(), display_title: `Release ${bundle.releaseSha} / ${inputs.expectedBundleSha256}` };
  const environment = { id: 4, name: 'owner-release', can_admins_bypass: false,
    deployment_branch_policy: { protected_branches: true, custom_branch_policies: false }, protection_rules: [] };
  const state = { policy, bundle, inputs, run, environment, reads: [] };
  change(state);
  state.readJson = async path => {
    state.reads.push(path);
    if (path === `/repos/${policy.controlRepository}/actions/runs/8`) return run;
    if (path === `/repos/${policy.controlRepository}/environments/owner-release`) return environment;
    assert.fail(`Unexpected provider path in pure packaged fixture: ${path}`);
  };
  state.reader = () => createGithubReleaseRunReader({ policy, readJson: state.readJson, now: () => now })(inputs);
  return state;
}

test('four actual packaged bundles import with the reviewed public APIs', () => {
  for (const value of [parseBundle, digest, assertReleaseTechnicalChecks, createGithubReleaseRunReader, createControlReleaseRuntime, prebuilt.createVercelPrebuiltDeployer]) {
    assert.equal(typeof value, 'function');
  }
});
test('packaged core accepts exact canonical enabled schema-forward mode', () => {
  const f = setup(); assert.deepEqual(parseBundle(f.inputs.rawBundle, f.policy, now), f.bundle);
});
test('packaged core refuses schema-forward without the control opt-in', () => {
  const f = setup(); delete f.policy.allowSchemaForward;
  assert.throws(() => parseBundle(f.inputs.rawBundle, f.policy, now), /Unsupported authorization mode/);
});
test('packaged core refuses missing or malformed transition digest', () => {
  const f = setup(); const missing = { ...f.bundle }; delete missing.schemaTransitionSha256;
  assert.throws(() => parseBundle(JSON.stringify(missing), f.policy, now), /Unexpected bundle fields/);
  assert.throws(() => parseBundle(JSON.stringify({ ...f.bundle, schemaTransitionSha256: 'invalid' }), f.policy, now), /transition digest/);
});
test('packaged technical evidence must bind the exact schema transition', () => {
  const f = setup(); const evidence = { observedAt: now, ...f.bundle,
    mainSha: f.bundle.releaseSha, ciConclusion: 'success', ciEvent: 'push', ciBranch: 'main',
    workflowSha256: f.policy.workflowSha256, checks: [{ name: 'CI', conclusion: 'success' }],
    pendingMigrations: 0, failedMigrations: 0, schemaMatches: true, runtimePermissionsValid: true,
    health: 'healthy', recoveryEvidenceValid: true };
  assert.doesNotThrow(() => assertReleaseTechnicalChecks(f.bundle, evidence, f.policy, now));
  assert.throws(() => assertReleaseTechnicalChecks(f.bundle, { ...evidence, schemaTransitionSha256: h('3') }, f.policy, now), /schema transition/);
});
test('standalone packaged GitHub reader accepts exact schema-forward bundle and protected automated run', async () => {
  const f = setup(); const answer = await f.reader();
  assert.equal(answer.authorizationKind, 'AUTOMATED_OWNER_POLICY');
  assert.equal(answer.humanReleaseReview, false); assert.equal(answer.bundleSha256, f.inputs.expectedBundleSha256);
  assert.equal(answer.releaseSha, f.bundle.releaseSha); assert.equal(answer.consumptionKey, 'example/control:8:1');
  assert.deepEqual(f.reads, ['/repos/example/control/actions/runs/8', '/repos/example/control/environments/owner-release', '/repos/example/control/actions/runs/8']);
});
test('standalone packaged reader refuses disabled mode before provider reads', async () => {
  const f = setup(s => { s.policy.allowSchemaForward = false; });
  await assert.rejects(f.reader(), /Unsupported authorization mode/); assert.deepEqual(f.reads, []);
});
test('standalone packaged reader refuses changed transition bytes under original bundle hash', async () => {
  const f = setup(s => { s.inputs.rawBundle = JSON.stringify({ ...s.bundle, schemaTransitionSha256: h('3') }); });
  await assert.rejects(f.reader(), /Modified bundle/); assert.deepEqual(f.reads, []);
});
for (const [name, change, message] of [
  ['wrong displayed binding', s => { s.run.display_title = 'Release different request'; }, /display.*bound/],
  ['different protected gate source', s => { s.run.head_sha = '9'.repeat(40); }, /Wrong control source/],
  ['replayed control run', s => { s.run.run_attempt = 2; }, /Rerun\/replay/],
  ['environment bypass', s => { s.environment.can_admins_bypass = true; }, /Environment bypass/],
]) test(`standalone packaged reader refuses ${name}`, async () => {
  const f = setup(change); await assert.rejects(f.reader(), message);
});
function assembled(f, productionPolicy) {
  const calls = [];
  const forbidden = name => async () => { calls.push(name); assert.fail(`Unexpected operational access: ${name}`); };
  const execute = createControlReleaseRuntime({ policy: f.policy, productionPolicy,
    readControlJson: f.readJson, readSourceJson: forbidden('source'),
    readProductionConnection: forbidden('production connection'), readVercelObserverToken: forbidden('observer token'),
    ledgerQuery: forbidden('replay ledger'), outputRoot: '/tmp/unused-schema-forward-fixture',
    manifestPath: '/tmp/unused-schema-forward-manifest', attestationPath: '/tmp/unused-schema-forward-attestation',
    runAttestationVerifier: forbidden('attestation'), runPrebuiltCli: forbidden('deployment'), fetchImpl: forbidden('network'), now: () => now });
  return { execute: () => execute(f.inputs), calls };
}
const schemaProof = { classification: 'EXACT_REVIEWED_BASELINE', schemaSha256: h('1'),
  confidentialSchemaSha256: h('2'), catalogDdlSha256: h('3'), classifierSha256: h('4'), counts: { tables: 1 } };
const protectedLedgerPin = { ledgerSha256: h('c'), successfulCount: 213, rolledBackCount: 4 };
test('packaged runtime refuses unenrolled policy before credential/provider callbacks', () => {
  assert.throws(() => createControlReleaseRuntime({ policy: { enabled: false } }), /enrollment disabled/);
  assert.throws(() => createControlReleaseRuntime({ policy: { enabled: true, deploymentCredentialsAttached: false } }), /enrollment disabled/);
});
test('packaged runtime requires observer transition even after exact protected run verification', async () => {
  const f = setup(); const runtime = assembled(f, { schemaProof, ledgerPin: protectedLedgerPin });
  await assert.rejects(runtime.execute(), /Schema-forward mode is not enabled by the control and observer policies/);
  assert.equal(f.reads.length, 3); assert.deepEqual(runtime.calls, []);
});
test('packaged runtime validates pinned transition structure before any operational access', async () => {
  const f = setup(); const runtime = assembled(f, { schemaProof, ledgerPin: protectedLedgerPin, schemaTransition: {} });
  await assert.rejects(runtime.execute(), /schemaTransition keys differ/);
  assert.equal(f.reads.length, 3); assert.deepEqual(runtime.calls, []);
});

function reviewedTransition() {
  return { version: 1, classification: 'ADDITIVE_BASELINE_COMPATIBLE',
    from: { schemaSha256: h('1'), confidentialSchemaSha256: h('2') },
    to: { classification: 'EXACT_REVIEWED_BASELINE', schemaSha256: h('3'), confidentialSchemaSha256: h('2'),
      catalogDdlSha256: h('5'), classifierSha256: h('6'), counts: { tables: 1 } },
    migrations: [{ name: '20261020210000_sub_request_calendar_dates', sha256: h('8') }],
    widenings: [], ledger: { ledgerSha256: h('c'), successfulCount: 213, rolledBackCount: 4 },
    runtimeManifest: {}, classifierEvidenceSha256: h('9') };
}

test('packaged runtime binds a valid reviewed transition to the exact bundle before operational reads', async () => {
  const f = setup();
  const transition = reviewedTransition();
  const runtime = assembled(f, { schemaProof, ledgerPin: protectedLedgerPin, schemaTransition: transition });
  // The bundle's synthetic h('1') is not this transition's canonical digest.
  await assert.rejects(runtime.execute(), /Bundle is not bound to the reviewed schema transition/);
  assert.equal(f.reads.length, 3); assert.deepEqual(runtime.calls, []);
});

// Exercise the standalone deployer's embedded parser without touching an
// artifact, temporary directory, upload CLI or provider. The trusted-provenance
// sentinel is strictly after parseBundle and consumed-bundle binding checks.
for (const enabled of [true, false]) test(`packaged standalone prebuilt mode opt-in=${enabled} gates provenance`, async () => {
  const f = setup(); f.policy.allowSchemaForward = enabled;
  let provenanceCalls = 0;
  const stop = Error('Pure trusted-provenance sentinel; no artifact or upload');
  const deployer = prebuilt.createVercelPrebuiltDeployer({ policy: f.policy,
    outputRoot: '/unused-packaged-artifact-fixture', now: () => now,
    verifyProvenance: async bundle => { provenanceCalls++; assert.deepEqual(bundle, f.bundle); throw stop; },
    baseline: async () => assert.fail('No baseline/provider read intended'),
    runCli: async () => assert.fail('No upload intended') });
  const run = () => deployer.deploy({ bundle: f.bundle,
    approval: { bundleSha256: f.inputs.expectedBundleSha256, releaseSha: f.bundle.releaseSha },
    beforePromotion: async () => assert.fail('No promotion intended') });
  if (enabled) await assert.rejects(run(), error => error === stop);
  else await assert.rejects(run(), /Unsupported authorization mode/);
  assert.equal(provenanceCalls, enabled ? 1 : 0);
});

test('packaged runtime refuses a missing protected ledger pin before provider callbacks', () => {
  const f = setup();
  assert.throws(() => assembled(f, { schemaProof }), /Exact protected production ledger pin required/);
  assert.deepEqual(f.reads, []);
});
test('packaged runtime refuses malformed or extra protected ledger pin fields before callbacks', () => {
  for (const ledgerPin of [{ ...protectedLedgerPin, successfulCount: '213' },
    { ...protectedLedgerPin, ledgerSha256: 'invalid' }, { ...protectedLedgerPin, extra: true }]) {
    const f = setup();
    assert.throws(() => assembled(f, { schemaProof, ledgerPin }), /Exact protected production ledger pin required/);
    assert.deepEqual(f.reads, []);
  }
});
test('packaged schema-forward runtime refuses a transition ledger differing from protected policy', async () => {
  const f = setup(); const transition = reviewedTransition();
  transition.ledger.ledgerSha256 = h('d');
  const runtime = assembled(f, { schemaProof, ledgerPin: protectedLedgerPin, schemaTransition: transition });
  await assert.rejects(runtime.execute(), /Schema-forward ledger differs from protected production ledger pin/);
  assert.equal(f.reads.length, 3); assert.deepEqual(runtime.calls, []);
});

// Synthetic policy-contract tests only. No private schema or migration contents.
const scopedReview = await import(pathToFileURL(resolve(gateDir, 'school-festival-sql.mjs')).href);
function recoveryFixture() {
  const { bundle } = setup();
  const { releaseSha, baselineSha, baselineDeploymentId, projectId, teamId,
    environment, schemaTransitionSha256, manifestSha256 } = bundle;
  const record = {
    version: 1, releaseSha, baselineSha, baselineDeploymentId, projectId, teamId,
    environment, schemaTransitionSha256, manifestSha256,
    verifiedAt: new Date(now - 60000).toISOString(),
    expiresAt: new Date(now + 120000).toISOString(),
    proofs: { restoreSha256:h('1'), rollbackBuildSha256:h('2'), accountCleanupSha256:h('3'),
      preservedDataSha256:h('4'), writerIsolationSha256:h('5'), paymentsDisabledSha256:h('6') },
  };
  return {record, bundle};
}
test('scoped evidence shape binds each independent record to one request target', () => {
  const {record, bundle} = recoveryFixture();
  assert.doesNotThrow(()=>scopedReview.requireRecovery(record,bundle,now));
  for (const key of Object.keys(record)) {
    const partial = {...record}; delete partial[key];
    assert.throws(()=>scopedReview.requireRecovery(partial,bundle,now));
  }
  for (const key of Object.keys(record.proofs)) {
    const partial = structuredClone(record); delete partial.proofs[key];
    assert.throws(()=>scopedReview.requireRecovery(partial,bundle,now));
  }
});
for (const [label, change] of [
  ['release', r=>{r.releaseSha='c'.repeat(40)}],
  ['baseline', r=>{r.baselineDeploymentId='dpl_other'}],
  ['team', r=>{r.teamId='team_other'}],
  ['project', r=>{r.projectId='prj_other'}],
  ['transition', r=>{r.schemaTransitionSha256=h('b')}],
  ['manifest', r=>{r.manifestSha256=h('b')}],
  ['blank proof', r=>{r.proofs.restoreSha256=h('0')}],
  ['reused proof', r=>{r.proofs.restoreSha256=r.proofs.accountCleanupSha256}],
  ['unsupported field', r=>{r.approved=true}],
  ['invalid timestamp', r=>{r.verifiedAt='invalid'}],
  ['later verification', r=>{r.verifiedAt=new Date(now+1).toISOString()}],
  ['unbounded window', r=>{r.expiresAt=new Date(now+86400000).toISOString()}],
  ['premature expiry', r=>{r.expiresAt=new Date(now+1).toISOString()}],
]) test('scoped evidence rejects changed '+label,()=>{
  const {record, bundle}=recoveryFixture();
  change(record);assert.throws(()=>scopedReview.requireRecovery(record,bundle,now));
});
test('scoped SQL refuses unrelated files, incomplete and expanded batches',()=>{
  const fake = {name:'fixture',sha256:h('1'),sql:'CREATE TABLE "Fixture" ("id" TEXT);'};
  assert.equal(scopedReview.includesReviewedMigration([fake]),false);
  for(const size of [0,1,14,15,16])
    assert.throws(()=>scopedReview.reviewSql(Array(size).fill(fake),[]));
});

test('artist inventory is indivisible and cannot fall back to generic classification', () => {
  const entry = {name:'synthetic',
    sha256:'ac0a878754bba32f90fe43984c7230eee1af56debcadafe6e9970e82c1baae1c'};
  assert.equal(scopedReview.includesReviewedMigration([entry]), true);
  for (const changed of [entry, {...entry, name:'other'}]) {
    assert.equal(scopedReview.includesReviewedMigration([changed]), true);
    assert.throws(() => scopedReview.checkInventory([changed], []));
  }
  assert.throws(() => scopedReview.checkInventory([entry,entry], []));
  assert.throws(() => scopedReview.checkInventory([entry], [{}]));
  assert.throws(() => scopedReview.reviewSql([{...entry,sql:'SELECT 1;'}], []));
  assert.throws(() => scopedReview.requireExactTransition({migrations:[entry],widenings:[]}, setup().bundle, h('1')));
  assert.throws(() => scopedReview.requireExactInventory({entries:[]}, {entries:[entry]}, setup().bundle));
});

test('forecast migration requires all 29 reviewed files in order and bound evidence', () => {
  const rows = [
    {
      "name": "20261219230000_cadenza_network",
      "sha256": "40d38ba69ed2bbd8a47e2815022a7fd9c27a2381c2c685be2a4938d4822eac80"
    },
    {
      "name": "20261220120000_forecast_rounds",
      "sha256": "050336397c9955a366dc7e1810ad4047edad4101dc244936ae185cad9b97e46f"
    },
    {
      "name": "20261220183000_forum_reviews_and_library",
      "sha256": "79d4d1e232a2c40dd03a97c005eecd88fbabe1cccea15777c6b109c8981ac609"
    },
    {
      "name": "20261220203000_forum_outcome_evidence",
      "sha256": "46ceea548007dc7d916275701f9cc3a8f23ab102dee0b8200a29dcb2c33ec513"
    },
    {
      "name": "20261220230000_forecast_email_time_zone",
      "sha256": "5536846922af1e56e43dc704d689bdf8ad7dde7f3c0bd0e68276eaf4ba994070"
    },
    {
      "name": "20261220233000_forecast_audience_vote",
      "sha256": "629312c96f6364c1f3de4cd7aec5481d64b50eaa1d2bcb5fbddd213228084ed9"
    },
    {
      "name": "20261221011500_audition_booking_link",
      "sha256": "9f7bc2c3b2128f94a637a4a897ad893d4c731ed38362f5bb7f8b154be2bfe933"
    },
    {
      "name": "20261221020500_release_withdrawn_audition_booking",
      "sha256": "efba91df348c87888fbee4642857fd9f79b435ae97dd8017de1247ca1a6cb864"
    },
    {
      "name": "20261222090000_cadenza_network_additions",
      "sha256": "086d84a16a71cd1e8e3a723a24d1493a28c9ca292311bbcff817cf2d8bea274b"
    },
    {
      "name": "20261222150000_forecasts_completion",
      "sha256": "b4611f466b908f5520d27082ae4cc7fb2e0716ea7722cf72466ae88f8df1b25f"
    },
    {
      "name": "20261222180000_forecasts_plan",
      "sha256": "2b5ff7e34ece2a3ec77dae55a292f9ba3b71a839671ab59e30e800c77982e648"
    },
    {
      "name": "20261223100000_cadenza_network_completion",
      "sha256": "63eeef0a79d65dbca1059f435e593f1239ef8006858f423b23dadbdeb0eea244"
    },
    {
      "name": "20261223110000_cadenza_network_schools",
      "sha256": "cb9be68d01d8024639a5fc355752642fea4958f81db1fdda1662287adb4868bf"
    },
    {
      "name": "20261223130000_cadenza_network_notices",
      "sha256": "5f204f64cd4e6eaa71ff1e928dcc137fa78c1cb0ef84e0b3ec38477a1f188db5"
    },
    {
      "name": "20261223140000_cadenza_network_circles",
      "sha256": "be255aadced75ada3ecd7e7dbeb0cd88a6e4e38e6fc14cc6117b01068567332b"
    },
    {
      "name": "20261223150000_cadenza_network_credits",
      "sha256": "8be954854eb159a50e232fee3f09f56c38249bd065a8de6f16e20684238de683"
    },
    {
      "name": "20261223160000_audition_slot_venue_timezone",
      "sha256": "b41eb4e4ee063073b0fd3fc6f7d851941fd1664665c15d74757c4374e7a149b5"
    },
    {
      "name": "20261223170000_cadenza_network_reach",
      "sha256": "d57e5fb73979bab4450d06c75d3aef4c3d928bf8dafed6bcc2cc50f066058268"
    },
    {
      "name": "20261223180000_cadenza_network_streams",
      "sha256": "4a51dc7c932817c8e500d856aad7e43ebcba0a25bd06dd247d230ba838ac0f0f"
    },
    {
      "name": "20261223190000_cadenza_network_market",
      "sha256": "664a98659d0da6f73136cb0ddf278f3ca2885052f9f31103874d5d03419698f2"
    },
    {
      "name": "20261223200000_cadenza_network_school_access",
      "sha256": "57bb0fe9ee973bd0b973fa5081f0dd1790c3f80e82227aba7e23c24ad8eafbee"
    },
    {
      "name": "20261223210000_cadenza_network_video_calls",
      "sha256": "b5be6a1ff294d56a812ee916c66dd1113e6f68ac161fad09e41121d7a6e95355"
    },
    {
      "name": "20261223220000_forecasts_count_question",
      "sha256": "95e760486e9f3249582333201a0e370afa5367d2af99fc13ebf000de851c587a"
    },
    {
      "name": "20261223221000_forecasts_comparison",
      "sha256": "3aaa632290ac6ab47d6324690ed15ffca26bf607539b28b8f2672a6965c2e8fe"
    },
    {
      "name": "20261223230000_cadenza_network_memorial",
      "sha256": "6f4476a6e5bbf8fe0c6c22658be97bb257161da6645d382131f62536e2ffc985"
    },
    {
      "name": "20261223240000_cadenza_network_tickets",
      "sha256": "4370ae34645bfec97ce42984c7378258a8a1fdbe0aa930856d3f0bdc4a61f5d0"
    },
    {
      "name": "20261223250000_cadenza_network_booking_reason",
      "sha256": "92306a652544b28c8daf2116d5e0459b28abac524efd6ec11889edfe59d3a984"
    },
    {
      "name": "20261223260000_interview_slot_venue_timezone",
      "sha256": "bebc734a9b499618d674ee265c07840695ecbb0ff6258d9650f38ce171c8ad73"
    },
    {
      "name": "20261223270000_festival_ensemble_payees",
      "sha256": "371acebbb06278b00ffd5f7c37b30432200779cda7c48c79272a2b3beee2eb62"
    }
  ];
  scopedReview.checkInventory(rows, []);
  for (const [i, entry] of rows.entries()) {
    for (const changed of [{...entry, name:'other'}, {...entry, sha256:h('0')}]) {
      assert.equal(scopedReview.includesReviewedMigration([changed]), true);
      assert.throws(() => scopedReview.checkInventory(rows.map((v,j)=>i===j?changed:v), []), /Forecast transition/);
    }
    assert.throws(() => scopedReview.checkInventory(rows.filter((v,j)=>i!==j), []), /Forecast transition/);
  }
  for (const bad of [[...rows].reverse(), [...rows, rows[0]], [rows[1]]]) {
    assert.throws(() => scopedReview.checkInventory(bad, []), /Forecast transition/);
  }
  assert.throws(() => scopedReview.checkInventory(rows, [{}]), /Forecast transition/);
  assert.throws(() => scopedReview.reviewSql(rows.map(v=>({...v,sql:'SELECT 1;'})), []), /Forecast transition/);
  assert.throws(() => scopedReview.requireExactTransition({migrations:rows, widenings:[]}, setup().bundle, h('1')), /Forecast transition/);
  assert.throws(() => scopedReview.requireExactInventory({entries:[]}, {entries:rows}, setup().bundle), /Forecast transition/);
});
