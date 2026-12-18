const v=require('vscode')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
async function waitFor(predicate){
 for(let i=0;i<100;i++){
 if(predicate(v.window.tabGroups.activeTabGroup.activeTab?.input))return
 await new Promise(r=>setTimeout(r,100))
 }
 const t=v.window.tabGroups.activeTabGroup.activeTab?.input;throw Error('Editor timeout '+JSON.stringify([t?.viewType,t?.uri?.fsPath,t instanceof v.TabInputText,t instanceof v.TabInputCustom]))
}
exports.run=async()=>{
 const ext=v.extensions.getExtension('Tsingwaa.mdhtmleditor')
 await ext.activate()
 const dir=fs.mkdtempSync(path.join(__dirname,'../.vscode-test/fixture-'))
 for(const name of ['test.md','test.HTML','test.qMd']){
 console.log("Opening",name);const file=path.join(dir,name)
 fs.writeFileSync(file,'Hello')
 const uri=v.Uri.file(file)
 await v.commands.executeCommand('vscode.open',uri)
 await waitFor(t=>t instanceof v.TabInputCustom&&t.viewType.endsWith('mdhtmleditor.preview')&&t.uri.fsPath===file)
 await v.commands.executeCommand('mdhtmleditor.toggle')
 await waitFor(t=>t instanceof v.TabInputText&&t.uri.fsPath===file)
 await new Promise(r=>setTimeout(r,400))
 assert.equal(v.window.activeTextEditor?.document.uri.fsPath,file)
 await v.commands.executeCommand('mdhtmleditor.toggle')
 await waitFor(t=>t instanceof v.TabInputCustom&&t.uri.fsPath===file)
 await v.commands.executeCommand('workbench.action.closeActiveEditor')
 }
}
