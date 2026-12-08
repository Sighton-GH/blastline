import test from 'node:test';
import assert from 'node:assert/strict';
import { matchFallbackPoint } from '../tools/fallback-point-match.mjs';

test('an actual single aperture retains1e-6 geometry across explicit native translation models', () => {
  for (const dpr of [1,1.5,2]) for (const lean of [-.06,0,.06]) {
    const point=[-33.7,-74.2], x=189.3495951397644,y=800.9474517728638;
    const a=Math.cos(lean)*dpr,b=Math.sin(lean)*dpr;
    const expected={x:x+(a*point[0]-b*point[1])/dpr,y:y+(b*point[0]+a*point[1])/dpr};
    for(const translation of [[x*dpr,y*dpr],[Math.fround(x)*dpr,Math.fround(y)*dpr],[Math.fround(x*dpr),Math.fround(y*dpr)]]){
      const matrix=[a,b,-b,a,...translation],result=matchFallbackPoint(point,matrix,dpr,expected,lean);
      assert.equal(result.match,true);
      assert.ok(result.precisionError<=1e-6);
      const shifted=matrix.slice();shifted[4]+=.01*dpr;
      assert.equal(matchFallbackPoint(point,shifted,dpr,expected,lean).match,false);
      assert.equal(matchFallbackPoint(point,matrix,dpr,expected,lean+.01).match,false);
      const scaled=matrix.slice();scaled[0]*=1.0001;
      assert.equal(matchFallbackPoint(point,scaled,dpr,expected,lean).match,false);
    }
  }
});

test('single-point observer rejects nonfinite input and mixed translation representations', () => {
  const point=[-33.7,-74.2],dpr=1.5,lean=.06,x=189.3495951397644,y=800.9474517728638;
  const a=Math.cos(lean)*dpr,b=Math.sin(lean)*dpr;
  const expected={x:x+(a*point[0]-b*point[1])/dpr,y:y+(b*point[0]+a*point[1])/dpr};
  const mixed=[a,b,-b,a,Math.fround(x)*dpr,Math.fround(y*dpr)];
  assert.equal(matchFallbackPoint(point,mixed,dpr,expected,lean).match,false);
  assert.equal(matchFallbackPoint([NaN,0],mixed,dpr,expected,lean).match,false);
  assert.equal(matchFallbackPoint(point,mixed,0,expected,lean).match,false);
});
