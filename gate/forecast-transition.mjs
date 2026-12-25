// One additive release. Keep private DDL, catalog and recovery records out of source.
import { createHash } from 'node:crypto';
const hash = value => createHash('sha256').update(value).digest('hex');
const requireMatch = condition => {
  if (!condition) throw Error('Forecast transition differs from review');
};
// No production enrollment until exact protected evidence is reviewed.
const deployment = null;
const pin = {
  "files": [
    {
      "nameHash": "0aeaeb10c4ab9430d6d31684f526c1e444ba76caba4cba3a9c1f531ff5ffd324",
      "sha256": "40d38ba69ed2bbd8a47e2815022a7fd9c27a2381c2c685be2a4938d4822eac80",
      "count": 249,
      "ordered": "b19671ac8451077489ad9a7de8d826fc35418b229bd74ab3048cfdba32c7bf6b"
    },
    {
      "nameHash": "5e771325e01b6c2f99bb9be85011bce1b55e955202d83eaf7d1a7fe1872da943",
      "sha256": "050336397c9955a366dc7e1810ad4047edad4101dc244936ae185cad9b97e46f",
      "count": 86,
      "ordered": "662ec3a320bf1c81f409f6222e664a981dc0f79a74d3301c186d79b414d60269",
      "body": true
    },
    {
      "nameHash": "e7f6afd322be1081ebff9d77a48e3f7810cafbb956fc34384d7fdadb3ab41db5",
      "sha256": "79d4d1e232a2c40dd03a97c005eecd88fbabe1cccea15777c6b109c8981ac609",
      "count": 7,
      "ordered": "b0ebdf0cbf214b4c95fcb96d18fb09c615b4b40241b93f8ca50f011b01ed45fe"
    },
    {
      "nameHash": "859c984f981d5277e89801a7da803ef7a5e2e2ec9cf24d61a22a204efad320c4",
      "sha256": "46ceea548007dc7d916275701f9cc3a8f23ab102dee0b8200a29dcb2c33ec513",
      "count": 1,
      "ordered": "6fdd3990bebc322c0733bf70f50c64cb62b6b26a3fad83e0714af7cd1a66acb9"
    },
    {
      "nameHash": "d58aa454b07e0e12d7718de9b2b292840163987e9dcc735c4ffa17faa5f44e82",
      "sha256": "5536846922af1e56e43dc704d689bdf8ad7dde7f3c0bd0e68276eaf4ba994070",
      "count": 1,
      "ordered": "948fa3be1dbbc2aea33838a264fcfd2dc17bc7ccce650f66b3ef220b4f835b87"
    },
    {
      "nameHash": "fcf7314dca033b3427c8475a8a80a4da8f47496bc4556f55ef37ae0fbe623bd1",
      "sha256": "629312c96f6364c1f3de4cd7aec5481d64b50eaa1d2bcb5fbddd213228084ed9",
      "count": 2,
      "ordered": "5f0671057f7a006cdc9cb448c3c4622ce974247121f1301d5523a1a2df8e7c2c"
    },
    {
      "nameHash": "1f60f48182eb7035588a1e7fca1a848f6d1414972a21e0a937eaa6f19b397419",
      "sha256": "9f7bc2c3b2128f94a637a4a897ad893d4c731ed38362f5bb7f8b154be2bfe933",
      "count": 6,
      "ordered": "d769caeee7987150c210f9a7a291d05746236ae1662defa9b96adfb690db8b1b"
    },
    {
      "nameHash": "88442645dabefe87b6a1f094712bebf99dc493df8db3225bd3648d4bc79a30ee",
      "sha256": "efba91df348c87888fbee4642857fd9f79b435ae97dd8017de1247ca1a6cb864",
      "count": 2,
      "ordered": "34e56473dc6aa7a1a04946876bfb39796bd745ecaa651fef7f3cb21a47a7264c",
      "body": true
    },
    {
      "nameHash": "a849f8103de1f43cf40fb966ce71cf2fc7d4e492ee11e6e535cbc00b1ec2bb61",
      "sha256": "086d84a16a71cd1e8e3a723a24d1493a28c9ca292311bbcff817cf2d8bea274b",
      "count": 24,
      "ordered": "22b7e206bb6c92ea0b80d9bc39f87f6bf51908e501ceafd790372ce64b366bbf"
    },
    {
      "nameHash": "d01e8f05868fa8424628eb43c3aaaed204f6f8e096ca556ad3105f2edd55a377",
      "sha256": "b4611f466b908f5520d27082ae4cc7fb2e0716ea7722cf72466ae88f8df1b25f",
      "count": 11,
      "ordered": "d87cb6039c9e4ebbc3c8800c1c9a685cfb02f16945fcdca5cdc4fdd25cba2df6",
      "body": true
    },
    {
      "nameHash": "f7963364d3da390aed392483d5cbbf9e2f264afd26e0fcea4e560c00e1338cd6",
      "sha256": "2b5ff7e34ece2a3ec77dae55a292f9ba3b71a839671ab59e30e800c77982e648",
      "count": 47,
      "ordered": "d5a0e507e2509626a52054dfd8c7d82b7899c305d24fe0f6b6b1d91b33625aac",
      "body": true
    },
    {
      "nameHash": "8d5d05315af008ee9ac34baca4eef46c97e3267beb2ffb0b24db8ddb0e4495d1",
      "sha256": "63eeef0a79d65dbca1059f435e593f1239ef8006858f423b23dadbdeb0eea244",
      "count": 181,
      "ordered": "895a5026372760ab7e7074d1bcf5537dac9542547da9ca6bd5d38d514af04622"
    },
    {
      "nameHash": "593c576cbd2956cc2af88130a7084977ef72099909b8ff7981936d6d6f4227e4",
      "sha256": "cb9be68d01d8024639a5fc355752642fea4958f81db1fdda1662287adb4868bf",
      "count": 7,
      "ordered": "2ea16add21b8fd52a408662a35cb49be8c20aba6d4cce4636e44eeacf33ed3cf"
    },
    {
      "nameHash": "b0ca7f17363900ef0c5aa006ffcb45c1a259a4e10d675a1e9f86b89006a335ea",
      "sha256": "5f204f64cd4e6eaa71ff1e928dcc137fa78c1cb0ef84e0b3ec38477a1f188db5",
      "count": 2,
      "ordered": "04bd713060bb4d61b5018dbe5896f1d37dd9484485568c07c550606502d455f1"
    },
    {
      "nameHash": "0a92672fa47d9443931008e2e3d2e839f3b82f43c611dd76cf148c03dd5b16ea",
      "sha256": "be255aadced75ada3ecd7e7dbeb0cd88a6e4e38e6fc14cc6117b01068567332b",
      "count": 7,
      "ordered": "93f73e8050d3e90e1e91e854b7ed42ffd4cbaf474b8871e7bad3a8ea314d4e6d"
    },
    {
      "nameHash": "f6416b186410f07689409b84ecfc6b857f34dca5c0e3fe3fe3a8b8e9b3bb0e52",
      "sha256": "8be954854eb159a50e232fee3f09f56c38249bd065a8de6f16e20684238de683",
      "count": 10,
      "ordered": "d6f1e95eead71f89bec0c401e65a9833343f5504a916e56da245b0c7c450e326"
    },
    {
      "nameHash": "6b8fa888ff7c78d4d106b6091fd4563d17af6e30afb245f0d46aa1b9708d0e12",
      "sha256": "b41eb4e4ee063073b0fd3fc6f7d851941fd1664665c15d74757c4374e7a149b5",
      "count": 1,
      "ordered": "868d560562dd8f9eea82a664a844331060006c88d7b37089f43b717eb6cd62ac"
    },
    {
      "nameHash": "4827d02af72ad91e0a9675ad327740bccc98f796c68ab1283b9fe62a08a59f65",
      "sha256": "d57e5fb73979bab4450d06c75d3aef4c3d928bf8dafed6bcc2cc50f066058268",
      "count": 21,
      "ordered": "a71f6f5e77151b7795d47f396eb357c897724fb0a44d208e3a368e2a71b1d9f1"
    },
    {
      "nameHash": "7de9e9c436cb4ead4a1bea740dd0dd421ae6851d9045b0f159e68ef453a9bd86",
      "sha256": "4a51dc7c932817c8e500d856aad7e43ebcba0a25bd06dd247d230ba838ac0f0f",
      "count": 14,
      "ordered": "9f19d8865b4302f467d22f3d234e5c915ca84b6eca0307ec044f6918baf6767e"
    },
    {
      "nameHash": "8ec5c728174154894a1f11d0a5e367bc6d3fecd75644fada4c74d3ececc5e690",
      "sha256": "664a98659d0da6f73136cb0ddf278f3ca2885052f9f31103874d5d03419698f2",
      "count": 23,
      "ordered": "c510a611ba28d01e5ac0b2486687efc093302b2609af43d4e78662f10b3bf2fa"
    },
    {
      "nameHash": "06e34a379c994bbed1d8526772c37176202616d6fdc1fe27f63b80bafa546a37",
      "sha256": "57bb0fe9ee973bd0b973fa5081f0dd1790c3f80e82227aba7e23c24ad8eafbee",
      "count": 8,
      "ordered": "0b648c82efbeb6104fa20fb2a52d7989118ef074c24d468c32ab30b7daa297ae"
    },
    {
      "nameHash": "8340ae3bad7cd17681480f4ee47acccb5dfb79223bb7db1cda8d4836b18a6cfb",
      "sha256": "b5be6a1ff294d56a812ee916c66dd1113e6f68ac161fad09e41121d7a6e95355",
      "count": 26,
      "ordered": "067547f8c484ecde2228821190b773d646734d39e9c0f7273a25a07d1b03b2ac"
    },
    {
      "nameHash": "368ecd9de1c725e15b957c18e6bf6dcbbb8c6caaa4ca65bbe6a53c837c057c82",
      "sha256": "95e760486e9f3249582333201a0e370afa5367d2af99fc13ebf000de851c587a",
      "count": 9,
      "ordered": "37111f8b7d7cefa3ac3b5e519b0647f8baaa023b0bfa69b428136faf51a01d4b",
      "body": true
    },
    {
      "nameHash": "697c0970fe69fb6b65b3564aed5ae6a787ee841125abdb19af12de6b17f9d158",
      "sha256": "3aaa632290ac6ab47d6324690ed15ffca26bf607539b28b8f2672a6965c2e8fe",
      "count": 6,
      "ordered": "78e39291dc4e1e9c9c1236bbbf14a121dae0eb88594bea2afc9e623b814ca4b5"
    },
    {
      "nameHash": "c78e24638b494c9c44e9f37dfcfa28e29983fdca238b4182c27f88f8ae3258ee",
      "sha256": "6f4476a6e5bbf8fe0c6c22658be97bb257161da6645d382131f62536e2ffc985",
      "count": 4,
      "ordered": "78a72d9d5b094c6636f361e80ce3442ac798115d0c10b10e7236ac1f46dc3bf2"
    },
    {
      "nameHash": "45d500fcdfd98e20d0471db58c2186730404e4e152f477cf18c23277fac80990",
      "sha256": "4370ae34645bfec97ce42984c7378258a8a1fdbe0aa930856d3f0bdc4a61f5d0",
      "count": 5,
      "ordered": "202fd6ee179675ad465cb2106f73f4b31a2e9f45de17bf229203e21d5faf2e92"
    },
    {
      "nameHash": "ea8507bc5171e7c2cf0db40eef10991c8e259f6901868084a5f3deed69162e1c",
      "sha256": "92306a652544b28c8daf2116d5e0459b28abac524efd6ec11889edfe59d3a984",
      "count": 4,
      "ordered": "21549fe6aaaaa26eedea7e8dcf26a544007129d94088fab3deb10b9943be557e"
    },
    {
      "nameHash": "dc0f85bf346d7d0ccf8bc3be34d4c8f0bf58afc9984bd14e1d5971c306fb7d5d",
      "sha256": "bebc734a9b499618d674ee265c07840695ecbb0ff6258d9650f38ce171c8ad73",
      "count": 1,
      "ordered": "1e514a313faa40cc6e87cbb3330c39c8649e0e5a1a7d9cfebbf3f029af72e2fd"
    },
    {
      "nameHash": "5b0ea83d323845d6184e8b3065c7a2e67a3e034aca26e44792555f602432497d",
      "sha256": "371acebbb06278b00ffd5f7c37b30432200779cda7c48c79272a2b3beee2eb62",
      "count": 6,
      "ordered": "a916a1114beed8a81e2e5d845a1284cd8be6d5083770b8a55b23459ee0891a67"
    }
  ],
  "tree": "ac1b323301d175a8acc6c9527b0bdeeb754c9887c4e4d5fe5713a26bb9f47b8c",
  "prior": "2bcbfdf6eb01fba712b04239b96d609ec99005d7884da7edee0c22a03d06acbd",
  "manifest": "61a0e7a4a39b51381b1c57a31e30b2260d044474fd202d6a2cd4c2ebb94ec83c"
};

export function touchesForecast(migrations) {
  return migrations.some(m => pin.files.some(p => hash(m.name) === p.nameHash || m.sha256 === p.sha256));
}

export function checkForecast(migrations, widenings) {
  requireMatch(Array.isArray(widenings) && !widenings.length && migrations.length === pin.files.length);
  for (const [i, p] of pin.files.entries()) {
    const entry = migrations[i];
    requireMatch(entry && hash(entry.name) === p.nameHash && entry.sha256 === p.sha256);
  }
}

export function reviewForecast(migrations, widenings) {
  checkForecast(migrations, widenings);
  for (const [i, p] of pin.files.entries()) {
    const {sql} = migrations[i];
    requireMatch(typeof sql === 'string' && hash(sql) === p.sha256);
  }
  // Two byte-pinned files have one dollar-quoted trigger function each.
  return migrations.map(({name, sha256, sql}, i) => {
    const body = sql.replace(/^--[^\n]*/gm, '').trim();
    const chunks = body.split('$$');
    requireMatch(chunks.length === (pin.files[i].body ? 3 : 1) && body.endsWith(';'));
    const text = pin.files[i].body ? chunks[0] + '$$BODY$$' + chunks[2] : body;
    const statements = text.slice(0, -1).split(';')
      .map(s => s.replace('$$BODY$$', () => '$$' + chunks[1] + '$$').trim().replace(/\s+/g, ' '));
    const p = pin.files[i];
    requireMatch(statements.length === p.count && hash(JSON.stringify(statements)) === p.ordered);
    return {name, sha256, statements: statements.length};
  });
}

export function verifyForecastTransition(t, bundle, runtimeDigest) {
  checkForecast(t.migrations, t.widenings);
  // The observer re-computes the canonical transition digest before this check.
  // It covers both models, classifier, catalog, SQL inventory, ledger and privileges.
  requireMatch(deployment !== null && hash(bundle.releaseSha) === deployment.release && hash(bundle.baselineSha) === deployment.baseline &&
    bundle.schemaTransitionSha256 === deployment.transition && bundle.manifestSha256 === pin.manifest &&
    runtimeDigest === deployment.runtime && t.ledger.successfulCount === 260 && t.ledger.rolledBackCount === 4 &&
    t.ledger.ledgerSha256 === deployment.ledger && bundle.ledgerSha256 === deployment.ledger);
}

export function verifyForecastInventory(previous, candidate, bundle) {
  const fingerprint = rows => hash(JSON.stringify(rows.map(e => [e.name, e.sha256])));
  requireMatch(deployment !== null && hash(bundle.releaseSha) === deployment.release && hash(bundle.baselineSha) === deployment.baseline &&
    hash(candidate.treeSha) === pin.tree && previous.entries.length === 231 && candidate.entries.length === 260 &&
    fingerprint(previous.entries) === pin.prior && fingerprint(candidate.entries) === pin.manifest &&
    bundle.manifestSha256 === pin.manifest);
}
