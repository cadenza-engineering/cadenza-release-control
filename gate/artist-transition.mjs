// One additive release. Keep private DDL, catalog and recovery records out of source.
import { createHash } from 'node:crypto';
const hash = value => createHash('sha256').update(value).digest('hex');
const requireMatch = condition => {
  if (!condition) throw Error('Artist transition differs from review');
};
const pin =
{
  "nameHash": "875b96b5bd011b36cad07efc733d347a11f46be2c1c826be4d048ed7cb95d1f8",
  "sha256": "ac0a878754bba32f90fe43984c7230eee1af56debcadafe6e9970e82c1baae1c",
  "lines": [
    "da1f89ba742269d8535daab0129e0d6095d74e68072068320d96069936372672",
    "ff7ecbd95d8d784689177fe971df1abc14bf2ca203539959921c79d64dd4f1a7",
    "6de53a9350e4882f06e29316c66b740d318ec43cc9f33c17dd6ba4f8b1d1236e",
    "bb8b6faeccbc847625b482c45dbd60dbc0da616960a4ef788f21817c79ef30f4",
    "39c79fb74e7bdc0e7ffc9cdc3236293ab33be030aa33a74904a6bec493151310",
    "332109a25eb905ad2a899200864853f397404daf0ba2a125c951401207508aa3",
    "91568c56d0c5aa3f324baa26d2a5cdcdf56660aee61d2479069b10566ab8d355",
    "97182788a1a460807fe1b209a8ccbf1f2219f0293072150d9b6cf2196323b62e"
  ],
  "release": "5cad5b6bfc12e4b3f6a6d054a3b4b87df7dc5f68e303e92722ff8691dabea094",
  "baseline": "0cd112bfa89027f4f0ccd8ab6ba11c8e1dc5fe9cac9b13e5d6fd7d85b49e5900",
  "tree": "7e69c00b7ca22e0fd782797bbcfa280f156fb3e3cc09c0f0be7d5887b1d3f65b",
  "prior": "0911576c54ad1b67c95b3afd722173e3a965433bd4e51f95ff7f6d5cd41c6b60",
  "manifest": "2bcbfdf6eb01fba712b04239b96d609ec99005d7884da7edee0c22a03d06acbd",
  "transition": "7480a7d98232a9f2e37c1b6f68ea55f8439099e8e00b9671b23038cfd91b4433",
  "runtime": "fc885497d19312e18f56a7ee44be291e0785742f8e4dff48500f991d485f04b5",
  "ledger": "2bbcf1fef072cfe02118616d7061b599007207f4bbd596a8c2d114f9a58f3692"
};

export function touchesArtist(migrations) {
  return migrations.some(m => hash(m.name) === pin.nameHash || m.sha256 === pin.sha256);
}

export function checkArtist(migrations, widenings) {
  requireMatch(Array.isArray(widenings) && !widenings.length && migrations.length === 1);
  const [entry] = migrations;
  requireMatch(hash(entry.name) === pin.nameHash && entry.sha256 === pin.sha256);
}

export function reviewArtist(migrations, widenings) {
  checkArtist(migrations, widenings);
  const [{name, sha256, sql}] = migrations;
  requireMatch(typeof sql === 'string' && hash(sql) === pin.sha256);
  // Three new tables with primary keys, three indexes, then two foreign keys
  // between the new tables. Both the original bytes and statement order are bound.
  const body = sql.replace(/^--[^\n]*/gm, '').trim();
  requireMatch(body.endsWith(';'));
  const statements = body.slice(0, -1).split(';').map(s => s.trim().replace(/\s+/g, ' '));
  requireMatch(statements.length === 8 && statements.every((s, i) => hash(s) === pin.lines[i]));
  return [{name, sha256, statements: statements.length}];
}

export function verifyArtistTransition(t, bundle, runtimeDigest) {
  checkArtist(t.migrations, t.widenings);
  // The observer re-computes the canonical transition digest before this check.
  // It covers both models, classifier, catalog, SQL inventory, ledger and privileges.
  requireMatch(hash(bundle.releaseSha) === pin.release && hash(bundle.baselineSha) === pin.baseline &&
    bundle.schemaTransitionSha256 === pin.transition && bundle.manifestSha256 === pin.manifest &&
    runtimeDigest === pin.runtime && t.ledger.successfulCount === 231 && t.ledger.rolledBackCount === 4 &&
    t.ledger.ledgerSha256 === pin.ledger && bundle.ledgerSha256 === pin.ledger);
}

export function verifyArtistInventory(previous, candidate, bundle) {
  const fingerprint = rows => hash(JSON.stringify(rows.map(e => [e.name, e.sha256])));
  requireMatch(hash(bundle.releaseSha) === pin.release && hash(bundle.baselineSha) === pin.baseline &&
    hash(candidate.treeSha) === pin.tree && previous.entries.length === 230 && candidate.entries.length === 231 &&
    fingerprint(previous.entries) === pin.prior && fingerprint(candidate.entries) === pin.manifest &&
    bundle.manifestSha256 === pin.manifest);
}
