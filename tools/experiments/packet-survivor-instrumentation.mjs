import crypto from 'node:crypto';

const observerImport = "import { packetObserver, sampleStart, sampleEnd } from '/__diagnostic/packet-survivor-observer.mjs';\n";
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const EXPECTED_FUNCTIONS = Object.freeze({
  resolveProjectileContacts: '4923d118248e3f7c117363ca63e54989dc57bea802c143c2f703757757b93d3b',
  collidePlayerBullets: '303f98b014e640e8a345063f24b095e9fbed9f444299f7d721fd89b32124a4dc',
});
function replaceOnce(source, before, after) {
  if (source.split(before).length !== 2) throw Error(`Expected one candidate-three anchor: ${before}`);
  return source.replace(before, after);
}
function functionSource(source, name) {
  const match = source.match(new RegExp(`function ${name}\\([^]*?\\n}`));
  if (!match) throw Error(`Missing production function: ${name}`);
  return match[0];
}

// The contact-opportunity classifier is justified by this exact resolver.
// Refuse source drift rather than silently describing a changed behavior.
export function instrumentPacketSurvivorComponents(game, packets) {
  const originalFunctions = Object.fromEntries(['resolveProjectileContacts', 'collidePlayerBullets']
    .map(name => [name, sha(functionSource(game, name))]));
  for (const [name, expected] of Object.entries(EXPECTED_FUNCTIONS)) {
    if (originalFunctions[name] !== expected) throw Error(`Candidate-three observer refuses changed ${name}`);
  }
  const importMatch = game.match(/import \{[^}]+\} from '\.\/fire-packets\.mjs';/g);
  if (importMatch?.length !== 1) throw Error('Expected one fire-packets import');
  let importLine = importMatch[0];
  for (const name of ['canReuseLogicalRound', 'resetLogicalRound', 'unpackLogicalRound',
    'sameSurvivorRoute', 'survivorRouteKey', 'packLogicalSurvivors']) {
    importLine = replaceOnce(importLine, name, `${name} as diagnosticOriginal_${name}`);
  }
  game = game.replace(importMatch[0], importLine);
  for (const name of ['collidePlayerBullets', 'resolveProjectileContacts']) {
    game = replaceOnce(game, `function ${name}(`, `function diagnosticOriginal_${name}(`);
  }
  game = replaceOnce(game, 'const logical=reuseLogicalState?{...bullet}:{};',
    'const logical=reuseLogicalState?diagnosticLogicalCopy(bullet):{};');
  game = replaceOnce(game, 'resolveProjectileContacts(logical,hits,bossTime,bullet)',
    'resolveProjectileContacts(logical,hits,bossTime,bullet,i,count)');
  game = replaceOnce(game, 'bullet.hitIds=(bullet.hitIds||[]).concat(enemy.id);',
    'bullet.hitIds=diagnosticAppendHitHistory(bullet.hitIds,enemy.id);');
  const group = `      let group=firstGroup;
      if(!group)firstGroup=group={state:{...logical},criticals:[]};
      else if(!sameSurvivorRoute(logical,group.state)){
        // Most packets retain one route. Allocate the canonical grouping map
        // only upon a possible divergence; its original keys preserve all
        // string-equivalent edge cases and first-seen A/B/A ordering.
        if(!survivors)survivors=new Map([[survivorRouteKey(firstGroup.state),firstGroup]]);
        const key=survivorRouteKey(logical);
        group=survivors.get(key);
        if(!group){group={state:{...logical},criticals:[]};survivors.set(key,group);}
      }
      group.criticals.push(Number(logical.critical));`;
  game = replaceOnce(game, group, `      const diagnosticGroupStarted=sampleStart('group');
      try {
        let group=firstGroup;
        if(!group)firstGroup=group={state:diagnosticFirstSurvivorCopy(logical),criticals:[]};
        else if(!sameSurvivorRoute(logical,group.state)){
          if(!survivors)survivors=diagnosticCreateMap(survivorRouteKey(firstGroup.state),firstGroup);
          const key=survivorRouteKey(logical);
          group=diagnosticMapGet(survivors,key);
          if(!group){group={state:diagnosticDivergentSurvivorCopy(logical),criticals:[]};diagnosticMapSet(survivors,key,group);}
        }
        group.criticals.push(Number(logical.critical));
      } finally { sampleEnd('group',diagnosticGroupStarted); }`);
  const wrappers = [
    ['collidePlayerBullets', '', '', 'collision'],
    ['canReuseLogicalRound', 'packet', 'packet', 'canReuse'],
    ['resetLogicalRound', 'packet,index,result', 'packet,index,result', 'reset'],
    ['unpackLogicalRound', 'packet,index,result', 'packet,index,result', 'unpack'],
    ['sameSurvivorRoute', 'a,b', 'a,b', 'sameRoute'],
    ['survivorRouteKey', 'bullet', 'bullet', 'key'],
    ['packLogicalSurvivors', 'target,source,criticals', 'target,source,criticals', 'pack'],
  ].map(([name, args, forwarded, category]) => `
function ${name}(${args}) {
  const started=sampleStart('${category}');
  try{return diagnosticOriginal_${name}(${forwarded});}
  finally{sampleEnd('${category}',started);}
}`).join('\n');
  game = observerImport + game + wrappers + `
function resolveProjectileContacts(bullet,hits,bossTime,physicalPacket=bullet,roundIndex=0,roundCount=1) {
  packetObserver.inspectContacts(bullet,hits,bossTime,physicalPacket,run.boss,roundIndex,roundCount);
  const started=sampleStart('contacts');
  try{return diagnosticOriginal_resolveProjectileContacts(bullet,hits,bossTime,physicalPacket);}
  finally{sampleEnd('contacts',started);}
}
function diagnosticLogicalCopy(bullet){
  const started=sampleStart('logicalCopy');try{return {...bullet};}finally{sampleEnd('logicalCopy',started);}
}
function diagnosticFirstSurvivorCopy(logical){
  const started=sampleStart('firstSurvivorCopy');try{return {...logical};}finally{sampleEnd('firstSurvivorCopy',started);}
}
function diagnosticDivergentSurvivorCopy(logical){
  const started=sampleStart('divergentSurvivorCopy');try{return {...logical};}finally{sampleEnd('divergentSurvivorCopy',started);}
}
function diagnosticCreateMap(key,group){
  const started=sampleStart('mapCreate');try{return new Map([[key,group]]);}finally{sampleEnd('mapCreate',started);}
}
function diagnosticMapGet(map,key){
  const started=sampleStart('mapGet');try{return map.get(key);}finally{sampleEnd('mapGet',started);}
}
function diagnosticMapSet(map,key,group){
  const started=sampleStart('mapSet');try{return map.set(key,group);}finally{sampleEnd('mapSet',started);}
}
function diagnosticAppendHitHistory(history,id){
  const started=sampleStart('hitHistoryAppend');try{return (history||[]).concat(id);}finally{sampleEnd('hitHistoryAppend',started);}
}
`;
  packets = replaceOnce(packets, 'function normalizeLogicalRound(', 'function diagnosticOriginal_normalizeLogicalRound(');
  packets = observerImport + replaceOnce(packets, 'Object.assign(result,packet);',
    "const started=sampleStart('assign');try{Object.assign(result,packet);}finally{sampleEnd('assign',started);}") + `
function normalizeLogicalRound(packet,index,result){
  const started=sampleStart('normalize');
  try{return diagnosticOriginal_normalizeLogicalRound(packet,index,result);}
  finally{sampleEnd('normalize',started);}
}
`;
  return { game, packets, originalFunctions };
}
