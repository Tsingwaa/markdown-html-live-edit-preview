import * as v from 'vscode'
import {randomBytes} from 'node:crypto'
import {dirname} from 'node:path'
import {canRedirect,relative,replace,target} from './core.mjs'
import {markdown} from './markdown.mjs'
import {html} from './html.mjs'
const view='mdhtmleditor.preview'
const config=()=>v.workspace.getConfiguration('mdhtmleditor')
const active=()=>v.window.tabGroups.activeTabGroup.activeTab
async function reopen(uri,type){
 const tab=active()
 if(tab?.input?.uri?.toString()!==uri.toString())return
 try{await v.commands.executeCommand('reopenActiveEditorWith',type)}
 catch{if(active()===tab)await v.commands.executeCommand('vscode.openWith',uri,type,{viewColumn:v.ViewColumn.Active,preview:false})}
}
export function activate(ctx){
 const manual=new Set()
 const key=(uri,group)=>group.viewColumn+'|'+uri.toString()
 function redirect(editor){
 if(!editor)return
 const {document:d}=editor,tab=active()
 if(canRedirect({uri:d.uri,enabled:config().get('autoPreview'),dirty:d.isDirty,active:editor===v.window.activeTextEditor&&tab?.isActive&&tab.group.isActive&&tab.group.viewColumn===editor.viewColumn,text:tab?.input instanceof v.TabInputText&&tab.input.uri.toString()===d.uri.toString(),manual:tab&&manual.has(key(d.uri,tab.group))}))return reopen(d.uri,view)
 }
 ctx.subscriptions.push(v.window.registerCustomEditorProvider(view,{resolveCustomTextEditor:(d,p)=>resolve(d,p,ctx.extensionUri)},{webviewOptions:{retainContextWhenHidden:true},supportsMultipleEditorsPerDocument:true}),
 v.commands.registerCommand('mdhtmleditor.toggle',async()=>{
 const tab=active(),input=tab?.input
 if(!target(input?.uri))return
 const id=key(input.uri,tab.group)
 if(input instanceof v.TabInputCustom&&[view,'mainThreadCustomEditors.'+view].includes(input.viewType)){manual.add(id);await reopen(input.uri,'default')}
 else if(input instanceof v.TabInputText){manual.delete(id);await reopen(input.uri,view)}
 }),
 v.window.onDidChangeActiveTextEditor(editor=>setTimeout(()=>redirect(editor),100)),
 v.window.tabGroups.onDidChangeTabs(({closed})=>{for(const t of closed)if(t.input instanceof v.TabInputText)manual.delete(key(t.input.uri,t.group))}))
 redirect(v.window.activeTextEditor)
}
function resolve(d,p,root){
 const w=p.webview
 if(!target(d.uri)){w.html='<p>Use the text editor for virtual documents.</p>';return}
 const dist=v.Uri.joinPath(root,'dist'),dir=v.Uri.file(dirname(d.uri.fsPath))
 const asset=f=>w.asWebviewUri(v.Uri.joinPath(dist,f)).toString()
 const nonce=randomBytes(24).toString('hex'),secret=randomBytes(24).toString('hex')
 w.options={enableScripts:true,localResourceRoots:[dist,dir]}
 const isHtml=/\.html?$/i.test(d.uri.path)
 let mode=isHtml?'preview':'edit',snapshot,busy=false,disposed=false
 const allowed=()=>isHtml&&v.workspace.isTrusted&&config().get('allowScripts')===true
 const send=data=>!disposed&&w.postMessage({...data,secret})
 function render(source,ranges,links){
 const add=(a,b)=>ranges.push([a,b])-1
 const image=url=>{
 const path=relative(url)
 if(path&&/\.(png|jpe?g|gif|webp|svg|avif)$/i.test(path))return w.asWebviewUri(v.Uri.joinPath(dir,path)).toString()
 }
 const link=url=>links.push(relative(url))-1
 const output=isHtml?html(source,add,image,link,mode,nonce):markdown(source,add,image,link)
 return output||'<p data-edit="'+add(0,source.length)+'">Edit source…</p>'
 }
 function refresh(ack=false){
 if(disposed||busy)return
 const source=d.getText(),version=d.version,ranges=[],links=[]
 if(mode==='run'&&!allowed())mode='preview'
 const output=render(source,ranges,links)
 snapshot={source,version,ranges,links}
 send({type:'document',source,version,ranges,output,mode,isHtml,allowed:allowed(),ack})
 }
 async function receive(m){
 if(!m||m.secret!==secret||disposed||busy)return
 if(m.type==='ready')return refresh()
 if(!snapshot||!p.active)return
 if(m.type==='reload')return refresh(true)
 if(m.type==='mode'&&isHtml&&(['edit','preview'].includes(m.mode)||m.mode==='run'&&allowed())){
 mode=m.mode;return refresh()
 }
 const {version,source,ranges,links}=snapshot
 if(m.version!==version||version!==d.version||d.isClosed)return refresh()
 if(m.type==='link'&&Number.isSafeInteger(m.id)&&links[m.id]){
 const uri=v.Uri.joinPath(dir,links[m.id])
 return v.window.showTextDocument(await v.workspace.openTextDocument(uri))
 }
 if(mode!=='edit')return
 const edit=replace(source,version,ranges,m,d.eol===v.EndOfLine.CRLF?'\r\n':'\n')
 if(!edit)return
 if(m.type==='draft')return send({type:'draft',seq:m.seq,output:render(edit.text,[],[])})
 if(m.type!=='commit')return
 const change=new v.WorkspaceEdit()
 change.replace(d.uri,new v.Range(d.positionAt(edit.start),d.positionAt(edit.end)),edit.text)
 busy=true
 let ok=false
 try{
 ok=source.slice(edit.start,edit.end)===edit.text||await v.workspace.applyEdit(change)
 if(ok&&m.save)await d.save()
 }finally{busy=false;refresh(ok)}
 }
 const listeners=[w.onDidReceiveMessage(m=>receive(m).catch(e=>v.window.showErrorMessage(e.message))),v.workspace.onDidChangeTextDocument(e=>{if(e.document===d&&e.contentChanges.length)refresh()}),v.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('mdhtmleditor.allowScripts'))refresh()})]
 p.onDidDispose(()=>{disposed=true;listeners.forEach(l=>l.dispose())})
 w.html=`<!doctype html><html><head>
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${w.cspSource} 'unsafe-inline'; img-src ${w.cspSource}; font-src ${w.cspSource}; frame-src 'self'; base-uri 'none'; form-action 'none'">
 <link rel="stylesheet" href="${asset('katex.min.css')}"><link rel="stylesheet" href="${asset('editor.css')}"></head>
 <body><nav id="tools"></nav><main></main><script nonce="${nonce}" data-secret="${secret}" src="${asset('client.js')}"></script></body></html>`
}
