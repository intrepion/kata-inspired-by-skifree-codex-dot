import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInstrumenter} from 'istanbul-lib-instrument';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const scope=JSON.parse(fs.readFileSync(new URL('./scope.json',import.meta.url),'utf8')).scope;
export default {
  root,
  plugins:[{
    name:'rime-run-authored-browser-coverage',
    enforce:'pre',
    transform(code,id){
      const name=path.relative(root,id.split('?')[0]).split(path.sep).join('/');
      if(!Object.hasOwn(scope,name))return;
      if(code!==fs.readFileSync(path.join(root,name),'utf8'))throw new Error('Unexpected source transform for '+name);
      const instrumenter=createInstrumenter({
        esModules:scope[name]==='module',
        parserPlugins:['typescript'],
        compact:false,
        coverageGlobalScope:'globalThis',
        coverageGlobalScopeFunc:false,
      });
      return {code:instrumenter.instrumentSync(code,name),map:null};
    },
  }],
};
