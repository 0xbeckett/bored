import * as http from "node:http";
const s = http.createServer((_q,r)=>r.end("ok"));
s.listen(7799,"127.0.0.1",()=>{ console.log("listening 7799"); });
setTimeout(()=>{ console.log("still up"); process.exit(0); }, 1500);
