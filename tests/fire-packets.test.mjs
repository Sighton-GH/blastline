import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceFireClock,initializePacket,packetHitDamage,rollPacketShocks,packetArcDamage,rerollRicochetPacket,unpackLogicalRound,MAX_PACKET_VOLLEYS } from '../src/fire-packets.mjs';
import { groupedHitDamage } from '../src/projectiles.mjs';

test('independent cadence clock preserves adjacent normal rates and accounts every due event',()=>{
  for(const [rate,expected] of [[5.2,52],[5.6,56],[6,60],[6.4,64]]){
    let remaining=0,due=0;
    for(let i=0;i<600;i++){const next=advanceFireClock(remaining,1/60,1/rate);remaining=next.remaining;due+=next.due;}
    assert.equal(due,expected);
  }
  let remaining=0,due=0;
  for(let i=0;i<600;i++){const next=advanceFireClock(remaining,1/60,1/(i<300?5.2:10.4));remaining=next.remaining;due+=next.due;}
  assert.ok(due>=77&&due<=79,'a later Rate change does not reinterpret all old time at the new rate');
});

test('mixed critical rounds resolve ordered shields and caps; aggregate context-free effects are rejected',()=>{
  const rolls=[.9,.1,.9,.1];let calls=0;
  const packet=initializePacket({},4,2,4,.5,()=>rolls[calls++]);
  assert.equal(calls,4);assert.equal(packet.power,48);assert.equal(packet.sourceCount,8);assert.equal(packet.criticalCount,2);
  assert.deepEqual(Array.from(packet._criticalRolls),[0,1,0,1]);
  const enemy={type:'grunt',shield:3,hitCap:6},damages=[];
  let absorbed=0,procs=0,arcDamage=0;
  const procRolls=[.05,.9,.05,.9];calls=0;
  for(let i=0;i<4;i++){
    const bullet=unpackLogicalRound(packet,i);bullet.shock=1;
    const hit=packetHitDamage(enemy,bullet);enemy.shield-=hit.absorbed;absorbed+=hit.absorbed;damages.push(hit.damage);
    if(rollPacketShocks(bullet,()=>procRolls[calls++])){procs++;arcDamage+=packetArcDamage(bullet,{hitCap:1},.5);}
  }
  assert.equal(absorbed,3);assert.deepEqual(damages,[5,12,8,12]);assert.equal(damages.reduce((a,b)=>a+b),37);
  assert.equal(procs,2);assert.equal(calls,4);assert.equal(arcDamage,3.5);
  assert.throws(()=>packetHitDamage(enemy,packet),/individual logical/);
  assert.throws(()=>rollPacketShocks(packet,()=>0),/individual logical/);
  assert.throws(()=>packetArcDamage(packet,enemy),/individual logical/);
  assert.throws(()=>rerollRicochetPacket(packet,()=>0),/individual logical/);
});

test('one-round packets retain ordinary arithmetic and ricochets reroll each logical round',()=>{
  for(const critical of [false,true]){
    const bullet=initializePacket({},1,3,5,.25,()=>critical?0:.9);
    assert.equal(bullet.power,critical?30:15);
    assert.deepEqual(packetHitDamage({type:'bulwark',shield:9},bullet),groupedHitDamage({type:'bulwark',shield:9},bullet.power,3));
  }
  const packet=initializePacket({},4,2,4,.5,()=>.9);
  const rolls=[.1,.1,.9,.9];let calls=0,criticalCount=0,power=0;
  for(let i=0;i<4;i++){
    const bullet=unpackLogicalRound(packet,i);rerollRicochetPacket(bullet,()=>rolls[calls++]);
    criticalCount+=bullet.criticalCount;power+=bullet.power;
  }
  assert.equal(calls,4);assert.equal(criticalCount,2);assert.ok(Math.abs(power-28.8)<1e-12);
});

test('maximum packet storage is bounded and reused by normal pooled rounds',()=>{
  const bullet=initializePacket({},MAX_PACKET_VOLLEYS,2,1,.5,()=>.1);
  const criticals=bullet._criticalRolls;
  initializePacket(bullet,1,1,3,0,()=>.9);
  assert.equal(bullet.sourceCount,1);assert.equal(bullet.logicalMultiplicity,1);assert.equal(bullet.power,3);assert.equal(bullet.critical,false);
  assert.equal(bullet._criticalRolls,criticals);
  assert.equal(criticals.length,MAX_PACKET_VOLLEYS);
});
