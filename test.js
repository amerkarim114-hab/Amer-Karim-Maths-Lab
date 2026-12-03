const M = require('./mathcore.js'); const assert = require('assert');
const close=(a,b,e=1e-6)=>assert(Math.abs(a-b)<e,a+' vs '+b);
// binomial: (x+1/x)^8 : middle r=4 coef 70, independent term
let t=M.termWithExponent(1,1,1,-1,8,0); assert.equal(t.coef,70n);
// (2x - 1/x^2)^9 coef of x^0: p=1,q=-2: 9-3r=0 -> r=3 ; C(9,3)*2^6*(-1)^3 = 84*64*-1
t=M.termWithExponent(2,1,-1,-2,9,0); assert.equal(t.coef,-5376n);
assert.equal(M.fmtPoly(1,1,1,0,3),'x^3 + 3x^2 + 3x + 1');
assert.equal(M.fmtPoly(1,1,-1,0,2),'x^2 - 2x + 1');
assert.equal(M.binomial(3,1,-2,1,4).sumCoef,1n);
assert.equal(M.termWithExponent(1,1,1,-1,8,3),null); // parity
// derivative vs numeric
const fs=['x^3-3x+2','sin(x)*x^2','(x^2+1)/(x-3)','sqrt(x)+ln(x)','exp(2x)*cos(x)','2x^(x)','tan(x)','abs(x-1)'];
fs.forEach(s=>{const a=M.parse(s),d=M.derive(a);[1.7,2.3,4.1].forEach(x=>{const h=1e-6;const num=(M.evalAst(a,x+h)-M.evalAst(a,x-h))/(2*h);close(M.evalAst(d,x),num,1e-3*Math.max(1,Math.abs(num)))});});
assert.equal(M.toStr(M.derive(M.parse('x^3-3x+2'))),'3·x^2 - 3');
const cp=M.critical(M.parse('x^3-3x+2'),-3,3); assert.equal(cp.length,2); assert.equal(cp[0].kind,'max'); close(cp[0].x,-1); close(cp[1].y,0);
assert.throws(()=>M.parse('y+1')); assert.throws(()=>M.parse('(x+1'));
// related rates: 5m ladder, base 3 sliding 0.5 m/s -> y=4, dy=-0.375
close(M.relatedRates('ladder',{L:5,x:3,dx:0.5}).value,-0.375);
close(M.relatedRates('circle',{r:5,dr:2}).value,62.8319,1e-3);
close(M.relatedRates('sphere',{r:10,dr:0.1}).value,125.6637,1e-3);
close(M.relatedRates('cars',{x:3,y:4,dx:60,dy:80}).value,100);
// vectors
close(M.angleBetween([1,0,0],[0,1,0]),90); assert.deepEqual(M.cross([1,0,0],[0,1,0]),[0,0,1]);
const pl=M.plane3([0,0,0],[1,0,0],[0,1,0]); close(M.distPointPlane([2,3,5],pl),5);
close(M.angleLinePlane([0,0,1],[0,0,1]),90); close(M.angleLinePlane([1,0,1],[0,0,1]),45);
assert.equal(M.sqrtForm(50),'5√2'); assert.equal(M.sqrtForm(16),'4');
// optimization
close(M.bestBox(30).x,5); close(M.bestBox(30).V,2000);
close(M.bestCan(1000).r,5.4193,1e-3); 
const best=M.bestCan(1000); for(const r of [4,5,6,7]) assert(M.canArea(1000,r)>=best.A-1e-9);
console.log('ALL TESTS PASSED');
// grid-aligned root regression
const cp2=M.critical(M.parse('x^3 - 3x + 2'),-3,7); assert.equal(cp2.length,2);
const cp3=M.critical(M.parse('x^2'),-1,1); assert.equal(cp3.length,1);
console.log('REGRESSION OK');
