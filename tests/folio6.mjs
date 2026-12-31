import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const script=readFileSync('Nexus/core/templates/app.html','utf8').split('<script>\n(()=>{\n const q=document.querySelector(\'#find6\')')[1].split('</script>')[0]
const input=()=>({value:'',addEventListener(k,fn){this[k]=fn}})
const elements={'#find6':input(),'#show6':input(),'#count6':{}}
const cards=['Telegram','Сайт','Telegram CRM'].map((textContent,i)=>({dataset:{state:i?'yes':'no'},querySelector(){return {textContent}}}))
vm.runInNewContext("(()=>{const q=document.querySelector('#find6')"+script,{document:{documentElement:{lang:"ru"},addEventListener(){},querySelector:k=>elements[k],querySelectorAll:()=>cards}})
const q=elements['#find6'],state=elements['#show6']
for(const [query,filter,n] of [['telegram','',2],['telegram','yes',1],['САЙТ','no',0],['','',3]]){
 q.value=query;q.input();state.value=filter;state.change()
 assert.equal(cards.filter(c=>!c.hidden).length,n)
}
console.log('Portfolio filters OK')
