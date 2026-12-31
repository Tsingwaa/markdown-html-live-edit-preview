import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
const code = buildSync({entryPoints:['src/client.js'],bundle:true,platform:'browser',target:'es2022',write:false,define:{__TEST__:'false'}}).outputFiles[0].text;
function setup() {
  const messages = [];
  const dom = new JSDOM('<nav id="tools"></nav><aside id="toc" hidden></aside><main></main><script data-secret="token">'+code+'</script>', {runScripts:'dangerously',beforeParse(w) { w.acquireVsCodeApi = () => ({getState:()=>({}),setState(){},postMessage(message){messages.push(message)}}); }});
  const {window:w}=dom, d=w.document;
  const send=(data={})=>w.dispatchEvent(new w.MessageEvent('message',{data:{type:'document',secret:'token',mode:'preview',version:1,source:'',ranges:[],output:'<h1 id="one">One</h1><h2 id="two">Two</h2>',headings:[{level:1,id:'one',text:'One'},{level:2,id:'two',text:'Two'}],...data}}));
  return {w,d,send,messages,close:()=>w.close()};
}
test('outline reports its expanded state and current heading',()=>{
  const {d,send,close}=setup(); send();
  const button=d.querySelector('.btn-outline');
  assert.equal(button.getAttribute('aria-expanded'),'false');
  button.click(); assert.equal(button.getAttribute('aria-expanded'),'true');
  assert.equal(d.querySelector('.toc-active').getAttribute('aria-current'),'location');
  d.querySelector('.toc-close').click(); assert.equal(button.getAttribute('aria-expanded'),'false'); close();
});

test('outline filter matches case-insensitively and survives document refresh',()=>{
  const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
  const search=d.querySelector('.toc-search'); search.focus(); search.value=' TWO ';
  search.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert.deepEqual([...d.querySelectorAll('.toc-list li')].map(x=>x.hidden),[true,false]);
  assert.equal(d.querySelector('.toc-count').textContent,'1/2');
  send(); assert.equal(d.querySelector('.toc-search').value,' TWO ');
  assert.equal(d.activeElement,d.querySelector('.toc-search'));
  d.querySelector('.toc-search').value='missing'; d.querySelector('.toc-search').dispatchEvent(new w.Event('input'));
  assert.equal(d.querySelector('.toc-empty').hidden,false); close();
});

test('closing an outline containing focus returns focus to its trigger',()=>{
 const {d,send,close}=setup(); send(); const trigger=d.querySelector('.btn-outline'); trigger.click();
 d.querySelector('.toc-search').focus(); d.querySelector('.toc-close').click();
 assert.equal(d.activeElement,trigger); close();
});

test('outline search supports clearing and moving to the first match',()=>{
 const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 const search=d.querySelector('.toc-search'); search.focus(); search.value='two'; search.dispatchEvent(new w.Event('input'));
 search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));
 assert.equal(d.activeElement.textContent,'Two'); search.focus();
 search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 assert.equal(search.value,''); assert.equal(d.querySelector('#toc').hidden,false); close();
});

test('copy feedback reflects clipboard success and failure',async()=>{
 const {w,d,send,close}=setup(); let value;
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{value=text;}}});
 send({output:'<div class="code-wrap"><pre><code>hello</code></pre><button class="copy-code">Copy</button></div>'});
 const button=d.querySelector('.copy-code'); button.click(); await new Promise(r=>setTimeout(r,0));
 assert.equal(value,'hello'); assert.equal(button.textContent,'Copied');
 w.navigator.clipboard.writeText=async()=>{throw Error('denied')}; button.click(); await new Promise(r=>setTimeout(r,0));
 assert.equal(button.textContent,'Copy failed'); assert.equal(button.getAttribute('aria-live'),'polite'); close();
});

test('arrow keys navigate only visible outline headings',()=>{
 const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 const links=d.querySelectorAll('.toc-link'); links[0].focus();
 links[0].dispatchEvent(new w.KeyboardEvent('keydown',{key:'End',bubbles:true})); assert.equal(d.activeElement,links[1]);
 links[1].dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true})); assert.equal(d.activeElement,links[0]); close();
});

test('size controls have descriptive accessible names',()=>{
 const {d,send,close}=setup(); send();
 assert.deepEqual([...d.querySelectorAll('.btn-size')].map(x=>x.getAttribute('aria-label')),['Decrease preview text size','Increase preview text size']); close();
});

test('outline filter exposes its results and count to assistive technology',()=>{
 const {d,send,close}=setup(); send();
 assert.equal(d.querySelector('.toc-search').getAttribute('aria-controls'),d.querySelector('.toc-list').id);
 assert.equal(d.querySelector('.toc-count').getAttribute('aria-live'),'polite'); close();
});

test('outline search matches equivalent Unicode forms',()=>{
 const {w,d,send,close}=setup(); send({headings:[{level:1,id:'x',text:'Café Ａ'}]});
 const search=d.querySelector('.toc-search'); search.value='cafe\u0301 a'; search.dispatchEvent(new w.Event('input'));
 assert.equal(d.querySelector('.toc-list li').hidden,false); close();
});

test('refresh retains focus on the same outline heading',()=>{
 const {d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 d.querySelectorAll('.toc-link')[1].focus(); send();
 assert.equal(d.activeElement.dataset.tocId,'two'); close();
});

test('refresh preserves the selection in the outline filter',()=>{
 const {d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 const search=d.querySelector('.toc-search'); search.value='one'; search.focus(); search.setSelectionRange(1,2); send();
 assert.equal(d.activeElement.selectionStart,1); assert.equal(d.activeElement.selectionEnd,2); close();
});

test('outline search does not intercept IME composition keys',()=>{
 const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 const search=d.querySelector('.toc-search'); search.focus(); search.value='one';
 search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,isComposing:true}));
 assert.equal(search.value,'one'); assert.equal(d.querySelector('#toc').hidden,false); close();
});

test('focus falls back to search when the focused heading disappears',()=>{
 const {d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 d.querySelectorAll('.toc-link')[1].focus(); send({headings:[{level:1,id:'one',text:'One'}]});
 assert.equal(d.activeElement,d.querySelector('.toc-search')); close();
});

test('enter in the filter jumps to the first matching heading',()=>{
 const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 let jumped=false; d.querySelector('#two').scrollIntoView=()=>{jumped=true};
 const search=d.querySelector('.toc-search'); search.value='two'; search.dispatchEvent(new w.Event('input'));
 search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
 assert.equal(jumped,true); assert.equal(d.querySelector('.toc-active').textContent,'Two'); close();
});

test('copy announces pending work and ignores an older result',async()=>{
 const {w,d,send,close}=setup(); let settle; let calls=0;
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:()=>++calls===1?new Promise(r=>settle=r):Promise.reject(Error('denied'))}});
 send({output:'<div class="code-wrap"><code>x</code><button class="copy-code">Copy</button></div>'});
 const button=d.querySelector('.copy-code'); button.click(); await Promise.resolve();
 assert.equal(button.textContent,'Copying…'); assert.equal(button.getAttribute('aria-busy'),'true');
 button.click(); await new Promise(r=>setTimeout(r,0)); assert.equal(button.textContent,'Copy failed');
 settle(); await new Promise(r=>setTimeout(r,0)); assert.equal(button.textContent,'Copy failed'); assert.equal(button.hasAttribute('aria-busy'),false); close();
});

test('outline scroll spy does not move the list while it contains keyboard focus',()=>{
 const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click(); const toc=d.querySelector('#toc');
 Object.defineProperty(toc,'clientHeight',{value:100}); Object.defineProperty(d.querySelector('.toc-link'),'offsetTop',{value:500});
 toc.scrollTop=0; d.querySelector('.toc-search').focus();
 w.requestAnimationFrame=cb=>{cb(); return 1}; w.dispatchEvent(new w.Event('scroll'));
 assert.equal(toc.scrollTop,0); close();
});

test('up from the first outline result returns to search',()=>{
 const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 const first=d.querySelector('.toc-link'); first.focus(); first.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));
 assert.equal(d.activeElement,d.querySelector('.toc-search')); close();
});

test('outline is exposed as a named navigation region',()=>{
 const {d,send,close}=setup(); send(); const toc=d.querySelector('#toc');
 assert.equal(toc.getAttribute('role'),'navigation'); assert.equal(toc.getAttribute('aria-label'),'Document outline'); close();
});

test('copy feedback updates the existing accessible name',async()=>{
 const {w,d,send,close}=setup(); Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async()=>{}}});
 send({output:'<div class="code-wrap"><code>x</code><button class="copy-code" aria-label="Copy code">Copy</button></div>'});
 const button=d.querySelector('.copy-code'); button.click(); assert.equal(button.getAttribute('aria-label'),'Copying code');
 await new Promise(r=>setTimeout(r,0)); assert.equal(button.getAttribute('aria-label'),'Code copied'); close();
});

test('outline keyboard navigation leaves modified shortcuts alone',()=>{
 const {w,d,send,close}=setup(); send(); d.querySelector('.btn-outline').click();
 const first=d.querySelector('.toc-link'); first.focus(); const event=new w.KeyboardEvent('keydown',{key:'End',ctrlKey:true,bubbles:true,cancelable:true});
 first.dispatchEvent(event); assert.equal(event.defaultPrevented,false); assert.equal(d.activeElement,first); close();
});

test('removing all headings moves outline focus to the mode control',()=>{
 const {d,send,close}=setup(); send(); d.querySelector('.btn-outline').click(); d.querySelector('.toc-search').focus();
 send({headings:[],output:'<p>plain text</p>'}); assert.equal(d.activeElement,d.querySelector('.btn-mode'));
 assert.equal(d.querySelector('#toc').hidden,true); close();
});

test('outline Escape closes before an active draft can be committed',()=>{
 const {w,d,send,messages,close}=setup();
 send({mode:'edit',source:'text',ranges:[[0,4]],output:'<p data-edit="0">text</p>'});
 d.querySelector('main p').click(); const draft=d.querySelector('textarea'); assert.ok(draft);
 d.querySelector('.btn-outline').click(); const search=d.querySelector('.toc-search'); search.focus();
 search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 assert.equal(d.querySelector('#toc').hidden,true); assert.equal(d.querySelector('textarea'),draft);
 assert.equal(messages.some(m=>m.type==='commit'),false); close();
});

test('composition and modified Escape do not close outline or commit drafts',()=>{
 const {w,d,send,messages,close}=setup();
 send({mode:'edit',source:'text',ranges:[[0,4]],output:'<p data-edit="0">text</p>'}); d.querySelector('main p').click();
 const draft=d.querySelector('textarea'); d.querySelector('.btn-outline').click(); const search=d.querySelector('.toc-search'); search.focus();
 for (const options of [{keyCode:229},{isComposing:true},{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true}])
   search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,...options}));
 assert.equal(d.querySelector('#toc').hidden,false); assert.equal(messages.some(m=>m.type==='commit'),false);
 draft.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,keyCode:229,bubbles:true}));
 draft.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',keyCode:229,bubbles:true}));
 assert.equal(messages.some(m=>m.type==='commit'),false);
 search.value='One'; search.dispatchEvent(new w.Event('input'));
 search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',keyCode:229,bubbles:true}));
 assert.equal(d.activeElement,search); assert.equal(search.value,'One'); close();
});

test('refresh restores focus to the outline close button',()=>{
 const {d,send,close}=setup(); send(); d.querySelector('.btn-outline').click(); d.querySelector('.toc-close').focus();
 send(); assert.equal(d.activeElement,d.querySelector('.toc-close')); close();
});

test('reduced motion overrides both base transitions',()=>{
 const css=readFileSync('src/editor.css','utf8');
 assert.match(css,/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\}\s*main, button\.toc-link\s*\{\s*transition:\s*none/s);
});
