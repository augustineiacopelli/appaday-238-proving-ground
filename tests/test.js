/* Checks for the Proving Ground engine: node CoreCheck.js [--calibrate] */
const H=require('../scripts/core.js');const A=require('assert');let n=0;const ok=(name,f)=>{f();n++;console.log('ok',name)};
const near=(a,b,e=1e-6)=>A(Math.abs(a-b)<=e,a+' vs '+b);
const S=(sym,en,ex,m)=>{const r=H.cleanStrategy(Object.assign({symbols:sym,entry:{rules:en},exit:{rules:ex}},m));A(r.ok,r.errors.join());return r.strategy};
const day=i=>new Date(Date.parse('2020-01-01')+i*864e5).toISOString().slice(0,10);
const mk=(o,c)=>H.cleanBars(c.map((x,i)=>({d:day(i),o:o[i],c:x})));
ok('hand-worked trade: decide at close, fill at next open, costs both ways',()=>{
  const d=H.align({X:mk([100,100,90,95,100,120],[100,90,92,104,110,121])},['X']);
  const s=S(['X'],[{kind:'change',days:1,op:'below',pct:-10}],[{kind:'gain',pct:10}]);
  const r=H.simulate(s,d,{from:1,to:5,cash:1000,costPct:0.1});
  // day1 close 90 is -10%: buy day2 open 90*1.001=90.09. day3 close 104 is +15.4%: sell day4 open 100*0.999=99.9
  A.equal(r.trades.length,1);A.equal(r.trades[0].buy,day(2));A.equal(r.trades[0].sell,day(4));
  near(r.trades[0].inPrice,90.09);near(r.trades[0].outPrice,99.9);near(r.equity.at(-1),1000*99.9/90.09,1e-6);
  near(r.equity[0],1000);near(r.equity[1],1000/90.09*92,1e-6)});
ok('no peeking: changing the future never changes the past',()=>{
  const P=H.samplePrices(),s=S(['SAMPLEA','SAMPLEC'],[{kind:'rsi',days:14,op:'below',level:45},{kind:'offHigh',days:60,op:'above',pct:3}],[{kind:'trail',pct:6},{kind:'held',days:30}]);
  const d=H.align(P,s.symbols),a=H.simulate(s,d,{from:250,to:1500});
  const P2=JSON.parse(JSON.stringify(P));for(const k in P2)for(let i=1501;i<P2[k].c.length;i++){P2[k].c[i]*=3;P2[k].o[i]*=.2}
  const b=H.simulate(s,H.align(P2,s.symbols),{from:250,to:2000});
  A.deepEqual(b.equity.slice(0,a.equity.length),a.equity)});
ok('buy and hold equals the price change less one cost',()=>{const d=H.align(H.samplePrices(),['SAMPLEA']),r=H.hold(['SAMPLEA'],d,{from:10,to:900,costPct:.05});near(r.equity.at(-1),10000*d.s.SAMPLEA.c[900]/(d.s.SAMPLEA.o[11]*1.0005),1e-4)});
ok('money is conserved: equity equals start plus trades plus open gain',()=>{const P=H.samplePrices(),s=S(['SAMPLEA','SAMPLEB','SAMPLEC'],[{kind:'change',days:5,op:'below',pct:-3}],[{kind:'change',days:5,op:'above',pct:3}]),d=H.align(P,s.symbols),r=H.simulate(s,d,{from:250,to:2599});
  const g=r.trades.reduce((a,t)=>a+t.money,0)+r.open.reduce((a,o)=>a+o.shares*(d.s[o.symbol].c[2599]-o.price),0);near(r.equity.at(-1),10000+g,1e-4);A(r.trades.length>50)});
ok('never spends more than it has',()=>{const P=H.samplePrices(),s=S(['SAMPLEA','SAMPLEB'],[{kind:'always'}],[{kind:'held',days:1}]),d=H.align(P,s.symbols),r=H.simulate(s,d,{from:1,to:400,costPct:1});Object.values(r.weights).reduce((a,w)=>a.map((x,i)=>x+w[i])).forEach(x=>A(x<=1+1e-9))});
ok('indicators',()=>{A.deepEqual(H.sma([1,2,3,4],2),[null,1.5,2.5,3.5]);near(H.change([100,110],1)[1],10);near(H.offHigh([10,20,15],3)[2],25);const r=H.rsi([1,2,3,2],2);near(r[2],100);near(r[3],50);A.equal(H.rsi([5,5,5,5],2)[3],50)});
ok('a sell rule that is already true blocks the buy',()=>{const d=H.align(H.samplePrices(),['SAMPLEA']),s=S(['SAMPLEA'],[{kind:'always'}],[{kind:'months',months:[1,2,3,4,5,6,7,8,9,10,11,12]}]);A.equal(H.simulate(s,d,{from:1,to:300}).trades.length,0)});
ok('bad strategies are refused',()=>{for(const b of [null,{}, {symbols:['A'],entry:{rules:[]}},{symbols:['A'],entry:{rules:[{kind:'gain',pct:5}]}},{symbols:['A'],entry:{rules:[{kind:'constructor'}]}},{symbols:['<b>'],entry:{rules:[{kind:'always'}]}},{symbols:['A'],entry:{rules:[{kind:'cross',fast:50,slow:20,op:'above'}]}},{symbols:['A'],entry:{rules:[{kind:'change',days:'5',pct:-5,op:'below'}]}},{symbols:'ABCDEF'.split(''),entry:{rules:[{kind:'always'}]}}])A(!H.cleanStrategy(b).ok,JSON.stringify(b))});
ok('bad price rows are dropped, duplicates too',()=>{const b=H.cleanBars([{d:'2024-01-03',o:1,c:1},{d:'2024-01-02',o:1,c:1},{d:'2024-01-02',o:9,c:9},{d:'x',o:1,c:1},{d:'2024-01-04',o:0,c:1},{d:'2024-01-05',o:1,c:NaN}]);A.deepEqual(b.d,['2024-01-02','2024-01-03']);A.equal(b.dropped,4)});
ok('always-in strategy has no timing edge',()=>{const d=H.align(H.samplePrices(),['SAMPLEA']),r=H.hold(['SAMPLEA'],d,{from:250,to:1800}),l=H.luckStart({symbols:['SAMPLEA'],entry:{match:'all',rules:[{kind:'always'}]},exit:{match:'any',rules:[]}},d,{from:250,to:1800},r,1,0).step(120).result(1);near(l.p,1);near(l.edge,0,1e-6)});
ok('more tries make luck likelier',()=>{const d=H.align(H.samplePrices(),['SAMPLEB']),s=S(['SAMPLEB'],[{kind:'change',days:5,op:'below',pct:-3}],[{kind:'change',days:5,op:'above',pct:3}]),o={from:250,to:1800},r=H.simulate(s,d,o),l=H.luckStart(s,d,o,r,1).step(120);near(l.result(20).pTries,1-Math.pow(1-l.result(1).p,20))});
ok('sample verdicts: a real pattern passes, a random one does not',()=>{const P=H.samplePrices();const v=x=>{const s=S([x],[{kind:'change',days:5,op:'below',pct:-3}],[{kind:'change',days:5,op:'above',pct:3}]),d=H.align(P,[x]),sp=H.split(s,d),r=H.simulate(s,d,sp.practice),z=H.simulate(s,d,sp.sealed);return H.verdict({trades:r.trades.length,luck:H.luck(s,d,sp.practice,r,1),sturdy:H.sturdy(s,d,sp.practice),sealed:H.edge(z,d)})};A.equal(v('SAMPLEB'),'held-up');A.equal(v('SAMPLEA'),'luck');A.equal(v('SAMPLEC'),'luck')});
ok('forward test on closed days equals one that was watched daily',()=>{const P=H.samplePrices(),s=S(['SAMPLEB'],[{kind:'change',days:5,op:'below',pct:-3}],[{kind:'change',days:5,op:'above',pct:3}]),d=H.align(P,['SAMPLEB']),past=H.simulate(s,d,{from:250,to:2400}).equity,lock=d.d[2400];
  const full=H.forward(s,d,lock,{pastEquity:past,seed:1});A.equal(full.days,199);A.equal(full.run.trades.every(t=>t.buy>lock),true);
  for(const cut of [2401,2450,2599]){const P2={SAMPLEB:{d:P.SAMPLEB.d.slice(0,cut+1),o:P.SAMPLEB.o.slice(0,cut+1),c:P.SAMPLEB.c.slice(0,cut+1)}};const f=H.forward(s,H.align(P2,['SAMPLEB']),lock,{pastEquity:past,seed:1});A.deepEqual(f.run.equity,full.run.equity.slice(0,f.run.equity.length))}});
ok('a shuffled market keeps its days and its end points',()=>{const d=H.align(H.samplePrices(),['SAMPLEA','SAMPLEC']),q=H.shuffled(d,1000,H.rng(3));A.equal(q.d.length,1001);for(const k in q.s){near(q.s[k].c[1000],d.s[k].c[1000],1e-6);A.equal(q.s[k].c.length,1001)}A.notEqual(q.s.SAMPLEA.c[500],d.s.SAMPLEA.c[500])});
ok('the sealed line stays put when prices are added',()=>{const d=H.align(H.samplePrices(),['SAMPLEA']),s=S(['SAMPLEA'],[{kind:'always'}],[]),a=H.split(s,d),cut=d.d[a.practice.to],d2={d:d.d.concat(['2027-01-04','2027-01-05']),s:{SAMPLEA:{o:d.s.SAMPLEA.o.concat([1,1]),c:d.s.SAMPLEA.c.concat([1,1])}}},b=H.split(s,d2,.3,cut);A.equal(d2.d[b.practice.to],cut);A.equal(b.sealed.to,d2.d.length-1)});
ok('fan is ordered and repeatable',()=>{const e=H.hold(['SAMPLEA'],H.align(H.samplePrices(),['SAMPLEA']),{from:10,to:1500}).equity,a=H.fan(e,120,7),b=H.fan(e,120,7);A.deepEqual(a,b);a.lo.forEach((x,i)=>A(x<=a.mid[i]&&a.mid[i]<=a.hi[i]))});

const D=require('../scripts/data.js'),AI=require('../scripts/ai.js');
const later=[];const okA=(name,f)=>later.push([name,f]);
ok('CSV: columns in any case, both date styles, adjusted close scales the open',()=>{
  const r=D.parseCSV('\ufeffDATE,Open,High,Close,Adj Close\r\n1/3/2024,20,0,40,20\r\n2024-01-02,"$1,000",0,1000,500\nbad,1,1,1,1\n2024-13-40,1,1,1,1\n');
  A(r.ok);A.equal(r.rows,4);A.equal(r.dropped,2);A.deepEqual(r.bars.d,['2024-01-02','2024-01-03']);A.deepEqual(r.bars.o,[500,10]);A.deepEqual(r.bars.c,[500,20]);A.equal(r.jumps.length,1)});
ok('CSV: hostile and empty files',()=>{for(const f of ['','a,b\n1,2','Date,Open,Close\n<img>,x,y\n','Date,Open,Close'])A(!D.parseCSV(f).ok,f);
  A.equal(D.symbolFromName('spy_daily (1).csv'),'SPY');A.equal(D.symbolFromName('SAMPLEA.csv'),'MYFILE');A.equal(D.symbolFromName('<b>.csv'),'B')});
const bar=(d,c)=>({t:d+'T05:00:00Z',o:c,h:c,l:c,c:c,v:1});
const reply=(status,json)=>Promise.resolve({ok:status===200,status,json:()=>Promise.resolve(json)});
const now=new Date('2026-12-30T18:00:00Z'),keys={id:'PKTESTTESTTEST',secret:'s'.repeat(40)};
okA('Alpaca: pages are followed and an unfinished today is dropped',async()=>{const urls=[];
  const got=await D.fetchAlpaca('SPY',keys,null,{now,fetch:(u,o)=>{urls.push(u);A.equal(o.headers['APCA-API-KEY-ID'],keys.id);A(!u.includes(keys.secret));return reply(200,u.includes('page_token')?{bars:{SPY:[bar('2026-12-29',11),bar('2026-12-30',12)]},next_page_token:null}:{bars:{SPY:[bar('2026-12-28',10)]},next_page_token:'t1'})}});
  A.deepEqual(got.bars.d,['2026-12-28','2026-12-29']);A.equal(got.feed,'sip');A.equal(urls.length,2);A(urls.every(u=>u.startsWith('https://data.alpaca.markets/v2/stocks/bars?')));A(urls[0].includes('feed=sip')&&urls[0].includes('adjustment=all'));
  A.equal(D.dropToday([{d:'2026-12-30'}],new Date('2026-12-30T21:30:00Z')).length,1)});
okA('Alpaca: sip refused falls back to iex; other errors are plain',async()=>{
  const g=await D.fetchAlpaca('SPY',keys,'sip',{now,fetch:u=>u.includes('feed=sip')?reply(403):reply(200,{bars:{SPY:[bar('2026-12-28',10)]}})});A.equal(g.feed,'iex');
  const code=async(f)=>{try{await D.fetchAlpaca('XYZ',keys,null,{now,fetch:f,sleep:()=>Promise.resolve()})}catch(e){return e.code}};
  A.equal(await code(()=>reply(401)),'key');A.equal(await code(()=>reply(200,{bars:{}})),'none');A.equal(await code(()=>Promise.reject(new TypeError())),'network');
  let n=0;A.equal(await code(()=>{n++;return reply(429)}),'busy');A.equal(n,3)});
ok('saved state is checked on the way in',()=>{
  const good={id:'a1',source:'sample',strategy:{symbols:['SAMPLEB'],entry:{rules:[{kind:'always'}]},exit:{rules:[]}}};
  const s=D.cleanState({v:1,cash:-5,costPct:'x',feed:'evil',cur:'zz',ideas:[good,good,{id:'<x>'},{id:'b',source:'alpaca',strategy:good.strategy},{id:'c',source:'sample',strategy:null}],history:{'X|sample':{tries:['a','a',3],opened:[null,{key:'k'}]},'__proto__':{},'bad':{}}});
  A.equal(s.ideas.length,1);A.equal(s.cash,10000);A.equal(s.costPct,0.05);A.equal(s.feed,null);A.equal(s.cur,null);A.deepEqual(Object.keys(s.history),['X|sample']);A.deepEqual(s.history['X|sample'].tries,['a']);A.equal(s.history['X|sample'].opened.length,1);
  for(const b of [null,1,'x',{v:2}])A.deepEqual(D.cleanState(b),D.blank())});
ok('tries count distinct rule sets per symbols and source, and a restore cannot lower them',()=>{const s=D.blank(),h=D.historyFor(s,['B','A'],'alpaca');A.equal(D.recordTry(h,'x'),1);A.equal(D.recordTry(h,'x'),1);A.equal(D.recordTry(h,'y'),2);A.equal(D.historyFor(s,['A','B'],'alpaca'),h);
  A.equal(D.mergeHistory(s.history,{})['A,B|alpaca'].tries.length,2);A.equal(D.mergeHistory(s.history,{'A,B|alpaca':{cut:null,tries:['z'],opened:[{key:'z',at:1}]}})['A,B|alpaca'].tries.length,3)});
ok('saved past returns keep the same fan',()=>{const e=H.hold(['SAMPLEA'],H.align(H.samplePrices(),['SAMPLEA']),{from:10,to:900}).equity,a=H.fan(e,60,3),b=H.fan(D.fromRatios(D.toRatios(e)),60,3);a.mid.forEach((x,i)=>near(x,b.mid[i],1e-3))});
const msg=(o,stop)=>({stop_reason:stop||'end_turn',content:[{type:'text',text:typeof o==='string'?o:JSON.stringify(o)}]});
const textOf=d=>d.content[0].text,rule=o=>Object.assign({kind:'always',op:'none',days:0,pct:0,level:0,fast:0,slow:0,months:[]},o);
const good={understood:true,name:'Dip',symbols:['SPY'],entry:{match:'all',rules:[rule({kind:'change',op:'below',days:5,pct:-3})]},exit:{match:'any',rules:[]},assumptions:['a'],leftOut:[]};
ok('Claude: the request carries only the typed words',()=>{const b=AI.body('buy SPY','m');A.equal(b.messages.length,1);A.equal(b.messages[0].content,'Translate this idea:\nbuy SPY');A(!('thinking' in b));A.equal(b.output_config.format.type,'json_schema')});
ok('Claude: good, refused, cut off, nonsense and bad rules',()=>{const r=AI.read(msg(good),textOf,['X']);A(r.ok&&r.named);A.deepEqual(r.strategy.symbols,['SPY']);
  A.deepEqual(AI.read(msg(Object.assign({},good,{symbols:[]})),textOf,['QQQ']).strategy.symbols,['QQQ']);
  for(const m of [msg(good,'max_tokens'),msg(good,'refusal'),msg('{oops'),msg(Object.assign({},good,{understood:false})),msg(Object.assign({},good,{symbols:['<script>']})),msg(Object.assign({},good,{entry:{match:'all',rules:[rule({kind:'change',op:'none',days:5,pct:-3})]}}))])A(!AI.read(m,textOf,['X']).ok)});
(async()=>{for(const [name,f] of later){await f();n++;console.log('ok',name)}
console.log(n+' checks passed');

const arg=process.argv.indexOf('--calibrate');if(arg>0){ // node check.js --calibrate dip|target|gainOnly|trend : on prices with no pattern, a 10% bar should pass about 10% of the time
  const rules={dip:[[{kind:'change',days:5,op:'below',pct:-3}],[{kind:'change',days:5,op:'above',pct:3}]],target:[[{kind:'change',days:5,op:'below',pct:-3}],[{kind:'gain',pct:5},{kind:'loss',pct:5}]],gainOnly:[[{kind:'change',days:5,op:'below',pct:-3}],[{kind:'gain',pct:5}]],trend:[[{kind:'average',days:50,op:'above'}],[{kind:'average',days:50,op:'below'}]]},k=process.argv[arg+1];
  let c=0,N=300,used=0;for(let q=0;q<N;q++){const R=H.rng(q*977+5),z=()=>Math.sqrt(-2*Math.log(1-R()))*Math.cos(2*Math.PI*R());let p=50;const o=[],cl=[];for(let i=0;i<1700;i++){o.push(p*Math.exp(.002*z()));p*=Math.exp(.0003+.012*z());cl.push(p)}
    const d=H.align({X:mk(o,cl)},['X']),s=S(['X'],...rules[k]),opt={from:60,to:1699,costPct:0},r=H.simulate(s,d,opt);if(r.trades.length<10)continue;const l=H.luckStart(s,d,opt,r,q+1).step(250).result(1);if(!l)continue;used++;if(l.p<=.1)c++}
  console.log(k,used,'random markets judged; pass a 10% bar:',(c/used*100).toFixed(1)+'%')}
})();
