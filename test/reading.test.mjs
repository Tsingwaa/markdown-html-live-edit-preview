import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { JSDOM } from 'jsdom';
const code = buildSync({entryPoints:['src/client.js'],bundle:true,platform:'browser',target:'es2022',write:false,define:{__TEST__:'false'}}).outputFiles[0].text;
function setup() {
  const dom = new JSDOM('<nav id="tools"></nav><aside id="toc" hidden></aside><main></main><script data-secret="token">'+code+'</script>', {runScripts:'dangerously',beforeParse(w) { w.acquireVsCodeApi = () => ({getState:()=>({}),setState(){},postMessage(){}}); }});
  const {window:w}=dom, d=w.document;
  const send=(data={})=>w.dispatchEvent(new w.MessageEvent('message',{data:{type:'document',secret:'token',mode:'preview',version:1,source:'',ranges:[],output:'<h1 id="one">One</h1><h2 id="two">Two</h2>',headings:[{level:1,id:'one',text:'One'},{level:2,id:'two',text:'Two'}],...data}}));
  return {w,d,send,close:()=>w.close()};
}
test('outline reports its expanded state and current heading',()=>{
  const {d,send,close}=setup(); send();
  const button=d.querySelector('.btn-outline');
  assert.equal(button.getAttribute('aria-expanded'),'false');
  button.click(); assert.equal(button.getAttribute('aria-expanded'),'true');
  assert.equal(d.querySelector('.toc-active').getAttribute('aria-current'),'location');
  d.querySelector('.toc-close').click(); assert.equal(button.getAttribute('aria-expanded'),'false'); close();
});
