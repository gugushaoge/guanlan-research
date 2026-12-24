// Read one UTF-8 JSON object from stdin. Do not open a server or load user code.
import {runQuant} from '../prototype/desk-quant.js';
const fail=message=>{process.stderr.write(message+'\n');process.exitCode=1;};
try {
  let size=0;
  const parts=[];
  for await(const chunk of process.stdin){
    size+=chunk.length;
    if(size>256*1024)throw Error('SIZE');
    parts.push(chunk);
  }
  const document=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));
  process.stdout.write(JSON.stringify(runQuant(document))+'\n');
}catch(e){fail(['SIZE','PARAM','IDENTITY','INPUT'].includes(e.message)?e.message:'INVALID');}
