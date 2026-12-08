const observerImport = "import { sampleStart, sampleEnd } from '/__diagnostic/packet-component-observer.mjs';\n";
function replaceOnce(source, before, after) {
  if (source.split(before).length !== 2) throw Error(`Expected one instrumentation anchor: ${before}`);
  return source.replace(before, after);
}

export function instrumentPacketComponents(game, packets) {
  if (/\bresetLogicalRound\b/.test(game) || /\bresetLogicalRound\b/.test(packets)) {
    throw Error('Original full-copy component observer refuses resetLogicalRound: add separate reset/copy categories before attributing optimized logical-round costs');
  }
  const importMatch = game.match(/import \{[^}]+\} from '\.\/fire-packets\.mjs';/g);
  if (importMatch?.length !== 1) throw Error('Expected one fire-packets import');
  let importLine = importMatch[0];
  for (const name of ['unpackLogicalRound', 'survivorRouteKey', 'packLogicalSurvivors']) {
    importLine = replaceOnce(importLine, name, `${name} as diagnosticOriginal_${name}`);
  }
  game = game.replace(importMatch[0], importLine);
  for (const name of ['collidePlayerBullets', 'resolveProjectileContacts']) {
    game = replaceOnce(game, `function ${name}(`, `function diagnosticOriginal_${name}(`);
  }
  game = replaceOnce(game, 'const logical={},survivors=new Map();', 'const logical={},survivors=diagnosticSurvivorMap();');
  const group = `      const key=survivorRouteKey(logical);
      let group=survivors.get(key);
      if(!group){group={state:{...logical},criticals:[]};survivors.set(key,group);}
      group.criticals.push(Number(logical.critical));`;
  game = replaceOnce(game, group, `      const diagnosticGroupStarted=sampleStart('group');
      try {
        const key=survivorRouteKey(logical);
        let group=survivors.get(key);
        if(!group){group={state:diagnosticSurvivorCopy(logical),criticals:[]};survivors.set(key,group);}
        group.criticals.push(Number(logical.critical));
      } finally { sampleEnd('group',diagnosticGroupStarted); }`);
  const wrappers = [
    ['collidePlayerBullets', '', '', 'collision'],
    ['resolveProjectileContacts', 'bullet,hits,bossTime,physicalPacket=bullet', 'bullet,hits,bossTime,physicalPacket', 'contacts'],
    ['unpackLogicalRound', 'packet,index,result', 'packet,index,result', 'unpack'],
    ['survivorRouteKey', 'bullet', 'bullet', 'key'],
    ['packLogicalSurvivors', 'target,source,criticals', 'target,source,criticals', 'pack'],
  ].map(([name, args, forwarded, category]) => `
function ${name}(${args}) {
  const diagnosticStarted=sampleStart('${category}');
  try{return diagnosticOriginal_${name}(${forwarded});}
  finally{sampleEnd('${category}',diagnosticStarted);}
}`).join('\n');
  game = observerImport + game + wrappers + `
function diagnosticSurvivorMap(){
  const started=sampleStart('map');try{return new Map();}finally{sampleEnd('map',started);}
}
function diagnosticSurvivorCopy(logical){
  const started=sampleStart('survivorCopy');try{return {...logical};}finally{sampleEnd('survivorCopy',started);}
}
`;
  packets = observerImport + replaceOnce(packets, 'Object.assign(result,packet);',
    "const diagnosticAssignStarted=sampleStart('assign');try{Object.assign(result,packet);}finally{sampleEnd('assign',diagnosticAssignStarted);}");
  return { game, packets };
}
