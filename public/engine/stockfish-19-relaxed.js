/*!
 * Stockfish.js 19 (c) 2026, Chess.com, LLC
 * https://github.com/nmrugg/stockfish.js
 * License: GPLv3
 *
 * Based on Stockfish (c) T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors.
 * https://github.com/official-stockfish/Stockfish
 * Modified by Web Chess, December 2026: see scripts/engine/stockfish.patch
 * in its repository for the changes and how to build this file.
 */

(function () {

var IS_ASYNCIFY = 0;
var enginePartsCount = 0;
var isASMEngine = 0;
var engineTotalBytes=588030;

var Stockfish;
function INIT_ENGINE() {
"use strict";var Stockfish=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var Module=moduleArg;var aa=!!globalThis.window,h=!!globalThis.WorkerGlobalScope,k=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer",l=h&&globalThis.name=="em-pthread";if(k){var worker_threads=require("node:worker_threads");globalThis.Worker=worker_threads.Worker;l=(h=!worker_threads.isMainThread)&&worker_threads.workerData=="em-pthread"}
typeof global!=="undefined"&&Object.prototype.toString.call(global.process)==="[object process]"&&typeof fetch!=="undefined"&&(typeof XMLHttpRequest==="undefined"&&(global.XMLHttpRequest=function(){var a,b={readyState:0,status:0,onerror:null,onreadystatechange:null,onload:null,open:function(c,d){a=d},send:function(){require("fs").readFile(a,function(c,d){b.readyState=4;c?(console.error(c),b.status=404,b.onerror(c)):(b.status=200,b.response=d,b.onreadystatechange(),b.onload())})}};return b}),fetch=
null);Module.print=function(a){Module.listener?Module.listener(a):console.log(a)};Module.printErr=function(a){Module.listener?Module.listener(a):console.error(a)};Module.terminate=function(){typeof ba!=="undefined"&&ca()};
typeof l!=="undefined"&&l||(Module.preRun=[].concat(Module.preRun||[],function(){da();Promise.resolve(globalThis.stockfishNetwork).then(function(a){globalThis.stockfishNetwork=null;if(!a)throw Error("No network was given to the engine.");(n(),r).set(new Uint8Array(a),ea(a.byteLength));t--;t||fa()}).catch(function(a){setTimeout(function(){throw a;},1)})}));var ha=[],ia="./this.program",ja=(a,b)=>{throw b;};typeof __filename!=="undefined"?_scriptName=__filename:h&&(_scriptName=self.location.href);
var v="",ka,la;
if(k){var fs=require("node:fs");v=__dirname+"/";la=a=>{a=ma(a)?new URL(a):a;return fs.readFileSync(a)};ka=async a=>{a=ma(a)?new URL(a):a;return fs.readFileSync(a,void 0)};process.argv.length>1&&(ia=process.argv[1].replace(/\\/g,"/"));ha=process.argv.slice(2);ja=(a,b)=>{process.exitCode=a;throw b;}}else if(aa||h){try{v=(new URL(".",_scriptName)).href}catch{}k||(h&&(la=a=>{var b=new XMLHttpRequest;b.open("GET",a,!1);b.responseType="arraybuffer";b.send(null);return new Uint8Array(b.response)}),ka=async a=>
{a=await fetch(a,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw Error(a.status+" : "+a.url);})}var na=console.log.bind(console),oa=console.error.bind(console);if(k){var pa=require("node:util"),qa=a=>typeof a==="object"?pa.inspect(a):a;na=(...a)=>fs.writeSync(1,a.map(qa).join(" ")+"\n");oa=(...a)=>fs.writeSync(2,a.map(qa).join(" ")+"\n")}var ta=na,w=oa,x,y,ua=!1,z,ma=a=>a.startsWith("file://");function n(){A.buffer!=B.buffer&&va()}
if(k&&l){globalThis.self=globalThis;var wa=worker_threads.parentPort;globalThis.postMessage||(wa.on("message",a=>globalThis.onmessage?.({data:a})),globalThis.postMessage=a=>wa.postMessage(a));process.on("uncaughtException",a=>{postMessage({fa:8,error:a});process.exit(1)})}var xa=!1;function va(){if(!B?.buffer?.growable){var a=A.buffer;B=new Int8Array(a);ya=new Int16Array(a);r=new Uint8Array(a);C=new Int32Array(a);D=new Uint32Array(a);za=new Float64Array(a);E=new BigInt64Array(a)}}
function Aa(){xa=!0;l||(Module.noFSInit||Ba||(Ba=!0,Ca("/dev/tty","/dev/stdin"),Ca("/dev/tty","/dev/stdout"),Ca("/dev/tty1","/dev/stderr"),Da("/dev/stdin",0),Da("/dev/stdout",1),Da("/dev/stderr",1)),F.F(),Ea=!1)}function Fa(a){a=`Aborted(${a})`;w(a);ua=!0;throw new WebAssembly.RuntimeError(a+". Build with -sASSERTIONS for more info.");}var Ga;
async function Ha(a){if(!x)try{return await ka(a)}catch{}if(a==Ga&&x)a=new Uint8Array(x);else if(la)a=la(a);else throw"both async and sync fetching of the wasm failed";return a}async function Ia(a,b){try{var c=await Ha(a);return await WebAssembly.instantiate(c,b)}catch(d){w(`failed to asynchronously prepare wasm: ${d}`),Fa(d)}}
async function Ja(a){var b=Ga;if(!x&&!k)try{var c=fetch(b,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(c,a)}catch(d){w(`wasm streaming compile failed: ${d}`),w("falling back to ArrayBuffer instantiation")}return Ia(b,a)}function Ka(){La={C:Ma,h:Na,y:Oa,z:Pa,n:Qa,l:Ra,B:Sa,d:Ta,q:Ua,i:Va,k:Wa,g:Xa,r:Ya,s:Za,D:$a,E:ab,j:bb,m:cb,c:db,e:eb,A:fb,o:gb,t:hb,u:ib,b:jb,f:kb,x:lb,v:mb,w:nb,a:A,p:ob};return{a:La}}
async function pb(){function a(e){F=e.exports;qb.push(F.L);e=F;Module._main=e.G;Module._isReady=e.H;Module._isSearching=e.I;ea=Module._network_buffer=e.J;Module._uci=e.K;rb=e.M;sb=Module.__emscripten_proxy_main=e.N;tb=e.P;ub=e.R;vb=e.S;wb=e.T;xb=e.U;yb=e.V;zb=e.W;Ab=e.X;Bb=e.Y;Cb=e.Z;H=e._;Db=e.$;Eb=e.O;return F}var b=Ka(),c=Module.instantiateWasm;if(c)return new Promise(e=>{c(b,(f,g)=>{y=g;e(a(f))})});if(l){var d=new WebAssembly.Instance(y,Ka());return a(d)}Ga??=Module.locateFile?Module.locateFile("stockfish.wasm",
v):v+"stockfish.wasm";d=await Ja(b);y=d.module;return a(d.instance)}class Fb{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`;this.status=a}}var B,C,Gb=a=>{a instanceof Fb||a=="unwind"||ja(1,a)},I=0,gb=()=>I>0,E,za,Hb=a=>{var b=Db();a=a();Cb(b);return a},J=(a,b,c,...d)=>Hb(()=>{var e=8*d.length*2;var f=H(e);var g=f>>3,m;for(m of d)typeof m==="bigint"?((n(),E)[g++]=1n,(n(),E)[g++]=m):((n(),E)[g++]=0n,(n(),za)[g++]=m);[e,f]=[f,e];return wb(a,b,f,e,c)});
function Ib(a){if(l)return J(0,0,0,a);--I;jb(a)}function ob(a){if(l)return J(1,0,1,a);z=a;I>0||(ca(),Module.onExit?.(a),ua=!0);ja(a,new Fb(a))}
var jb=a=>{z=a;if(l)throw Ib(a),"unwind";ob(a)},Jb=(a,...b)=>{if(!ua)try{a(...b)}catch(c){Gb(c)}finally{if(!(I>0))try{l?rb()&&yb(z):jb(z)}catch(c){Gb(c)}}},Kb=!Atomics.waitAsync,Wa=a=>{Kb||(Atomics.waitAsync((n(),C),a>>2,a).value.then(Lb),a+=144,Atomics.store((n(),C),a>>2,1))},Lb=()=>{var a=rb();a&&Jb(()=>{Wa(a);Ab()})},Nb=a=>{if(K.length==0){var b=_scriptName;Module.mainScriptUrlOrBlob&&(b=Module.mainScriptUrlOrBlob,typeof b!=="string"&&(b=URL.createObjectURL(b)));b=new Worker(b,{workerData:"em-pthread",
name:"em-pthread"});K.push(b);Mb(b)}b=K.pop();if(!b)return 6;L[a.ja]=b;b.ja=a.ja;b.postMessage({fa:2,Sa:a.Ra,qa:a.qa,ja:a.ja},a.Va);return 0},Ob=a=>{a.terminate();a.onmessage=()=>{}},A,K=[],qb=[],L={},ca=()=>{for(var a of Object.values(L))Ob(a);for(a of K)Ob(a);K=[];L={}},Pb=a=>{var b=a.ja;delete L[b];K.push(a);a.ja=0;k&&a.unref();Kb||Atomics.notify((n(),C),b>>2);xb(b)};function Qb(){qb.forEach(a=>a())}
var Mb=a=>{new Promise(b=>{a.onmessage=({data:f})=>{var g=f.fa;if(f.wa&&f.wa!=rb())L[f.wa]?.postMessage(f);else if(f==="setimmediate"||f==="_si")a.postMessage(f);else switch(g){case 4:Lb();break;case 5:Nb(f);break;case 6:Jb(()=>{Pb(L[f.Ua])});break;case 3:k&&!a.Ta&&a.unref();b(a);break;case 8:a.onerror(f.error);break;case 9:Module[f.handler](...f.args);break;default:g&&w(`worker sent an unknown command ${g}`)}};a.onerror=f=>{w(`worker sent an error! ${f.filename}:${f.lineno}: ${f.message}`);throw f;
};k&&(a.on("message",f=>a.onmessage({data:f})),a.on("error",f=>a.onerror(f)));var c=[],d=["onExit","print","printErr"],e;for(e of d)Module.propertyIsEnumerable(e)&&c.push(e);a.postMessage({fa:1,Ha:c,Xa:A,Ya:y})})},ba={},Rb=[],D;function Sb(a){var b=(n(),D)[a+48>>2];a=(n(),D)[a+52>>2];Bb(b,b-a);Cb(b)}var Tb=[],Ub=(a,b)=>{I=0;var c=Tb[a];c||(Tb[a]=c=Eb.get(a));a=c(b);I>0?z=a:yb(a)};function Vb(a,b,c,d){return l?J(2,0,1,a,b,c,d):Ma(a,b,c,d)}
var Ma=(a,b,c,d)=>{if(!globalThis.SharedArrayBuffer)return 6;var e=[];if(l&&!e.length)return Vb(a,b,c,d);a={Ra:c,ja:a,qa:d,Va:e};return l?(a.fa=5,postMessage(a,e),0):Nb(a)},Wb=(a,b)=>{for(var c=0,d=a.length-1;d>=0;d--){var e=a[d];e==="."?a.splice(d,1):e===".."?(a.splice(d,1),c++):c&&(a.splice(d,1),c--)}if(b)for(;c;c--)a.unshift("..");return a},Xb=a=>{var b=a.charAt(0)==="/",c=a.slice(-1)==="/";(a=Wb(a.split("/").filter(d=>!!d),!b).join("/"))||b||(a=".");a&&c&&(a+="/");return(b?"/":"")+a},Yb=a=>{var b=
/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(a).slice(1);a=b[0];b=b[1];if(!a&&!b)return".";b&&=b.slice(0,-1);return a+b},Zb=(...a)=>{for(var b="",c=!1,d=a.length-1;d>=-1&&!c;d--){c=d>=0?a[d]:"/";if(typeof c!=="string")throw new TypeError("Arguments to path.resolve must be strings");if(!c)return"";b=c+"/"+b;c=c.charAt(0)==="/"}b=Wb(b.split("/").filter(e=>!!e),!c).join("/");return(c?"/":"")+b||"."},$b=null,fa=null,ac=async()=>$b,t=0,da=()=>{t||($b=new Promise(a=>fa=a));t++},
bc=a=>{for(var b=0,c=0;c<a.length;++c){var d=a.codePointAt(c);d<=127?b++:d<=2047?b+=2:d<=65535?b+=3:(b+=4,c++)}return b},cc=(a,b,c,d)=>{if(!(d>0))return 0;var e=c;d=c+d-1;for(var f=0;f<a.length;++f){var g=a.codePointAt(f);if(g<=127){if(c>=d)break;b[c++]=g}else if(g<=2047){if(c+1>=d)break;b[c++]=192|g>>6;b[c++]=128|g&63}else if(g<=65535){if(c+2>=d)break;b[c++]=224|g>>12;b[c++]=128|g>>6&63;b[c++]=128|g&63}else{if(c+3>=d)break;b[c++]=240|g>>18;b[c++]=128|g>>12&63;b[c++]=128|g>>6&63;b[c++]=128|g&63;f++}}b[c]=
0;return c-e},dc=a=>{var b=0;a&&(b|=365);return b},M={ia:null,ka(){return M.createNode(null,"/",16895,0)},createNode(a,b,c,d){if((c&61440)===24576||(c&61440)===4096)throw new N(63);M.ia||(M.ia={dir:{node:{na:M.ba.na,ma:M.ba.ma,lookup:M.ba.lookup,oa:M.ba.oa,rename:M.ba.rename,unlink:M.ba.unlink,rmdir:M.ba.rmdir,readdir:M.ba.readdir,symlink:M.ba.symlink},stream:{ha:M.aa.ha}},file:{node:{na:M.ba.na,ma:M.ba.ma},stream:{ha:M.aa.ha,read:M.aa.read,write:M.aa.write,Aa:M.aa.Aa,Ca:M.aa.Ca}},link:{node:{na:M.ba.na,
ma:M.ba.ma,readlink:M.ba.readlink},stream:{}},ya:{node:{na:M.ba.na,ma:M.ba.ma},stream:ec}});c=fc(a,b,c,d);(c.mode&61440)===16384?(c.ba=M.ia.dir.node,c.aa=M.ia.dir.stream,c.da={}):(c.mode&61440)===32768?(c.ba=M.ia.file.node,c.aa=M.ia.file.stream,c.ea=0,c.da=M.Ea??(M.Ea=new Uint8Array(0))):(c.mode&61440)===40960?(c.ba=M.ia.link.node,c.aa=M.ia.link.stream):(c.mode&61440)===8192&&(c.ba=M.ia.ya.node,c.aa=M.ia.ya.stream);c.atime=c.mtime=c.ctime=Date.now();a&&(a.da[b]=c,a.atime=a.mtime=a.ctime=c.atime);
return c},Ga(a){return a.da.subarray(0,a.ea)},Fa(a,b){var c=a.da.length;c>=b||(b=Math.max(b,c*(c<1048576?2:1.125)>>>0),c&&(b=Math.max(b,256)),c=M.Ga(a),a.da=new Uint8Array(b),a.da.set(c))},Qa(a,b){if(a.ea!=b){var c=a.da;a.da=new Uint8Array(b);a.da.set(c.subarray(0,Math.min(b,a.ea)));a.ea=b}},ba:{na(a){var b={};b.dev=(a.mode&61440)===8192?a.id:1;b.ino=a.id;b.mode=a.mode;b.nlink=1;b.uid=0;b.gid=0;b.rdev=a.rdev;(a.mode&61440)===16384?b.size=4096:(a.mode&61440)===32768?b.size=a.ea:(a.mode&61440)===40960?
b.size=a.link.length:b.size=0;b.atime=new Date(a.atime);b.mtime=new Date(a.mtime);b.ctime=new Date(a.ctime);b.blksize=4096;b.blocks=Math.ceil(b.size/b.blksize);return b},ma(a,b){for(let c of["mode","atime","mtime","ctime"])b[c]!=null&&(a[c]=b[c]);b.size!==void 0&&M.Qa(a,b.size)},lookup(){M.ra||(M.ra=new N(44),M.ra.stack="<generic error, no stack>");throw M.ra;},oa(a,b,c,d){return M.createNode(a,b,c,d)},rename(a,b,c){try{var d=hc(b,c)}catch(f){}if(d&&(a.mode&61440)===16384)for(var e in d.da)throw new N(55);
delete a.parent.da[a.name];b.da[c]=a;a.name=c;b.ctime=b.mtime=a.parent.ctime=a.parent.mtime=Date.now()},unlink(a,b){delete a.da[b];a.ctime=a.mtime=Date.now()},rmdir(a,b){var c=hc(a,b),d;for(d in c.da)throw new N(55);delete a.da[b];a.ctime=a.mtime=Date.now()},readdir(a){return[".","..",...Object.keys(a.da)]},symlink(a,b,c){a=M.createNode(a,b,41471,0);a.link=c;return a},readlink(a){if((a.mode&61440)!==40960)throw new N(28);return a.link}},aa:{read(a,b,c,d,e){if(e>=a.node.ea)return 0;d=Math.min(a.node.ea-
e,d);b.set(a.node.da.subarray(e,e+d),c);return d},write(a,b,c,d,e,f){b.buffer===(n(),B).buffer&&(f=!1);if(!d)return 0;a=a.node;a.mtime=a.ctime=Date.now();f?(a.da=b.subarray(c,c+d),a.ea=d):a.ea||e?(M.Fa(a,e+d),a.da.set(b.subarray(c,c+d),e),a.ea=Math.max(a.ea,e+d)):(a.da=b.slice(c,c+d),a.ea=d);return d},ha(a,b,c){c===1?b+=a.position:c===2&&(a.node.mode&61440)===32768&&(b+=a.node.ea);if(b<0)throw new N(28);return b},Aa(a,b,c,d,e){if((a.node.mode&61440)!==32768)throw new N(43);a=a.node.da;if(e&2||a.buffer!==
(n(),B).buffer){d=!0;Fa();e=void 0;if(!e)throw new N(48);if(a){if(c>0||c+b<a.length)a=a.subarray?a.subarray(c,c+b):a.slice(c,c+b);(n(),B).set(a,e)}}else d=!1,e=a.byteOffset;return{ib:e,Za:d}},Ca(a,b,c,d){M.aa.write(a,b,0,d,c,!1);return 0}}},mc=[],nc=globalThis.TextDecoder&&new TextDecoder,P=(a,b=0)=>{var c=b;for(var d=c+NaN;a[c]&&!(c>=d);)++c;if(c-b>16&&a.buffer&&nc)return nc.decode(a.buffer instanceof ArrayBuffer?a.subarray(b,c):a.slice(b,c));for(d="";b<c;){var e=a[b++];if(e&128){var f=a[b++]&63;
if((e&224)==192)d+=String.fromCharCode((e&31)<<6|f);else{var g=a[b++]&63;e=(e&240)==224?(e&15)<<12|f<<6|g:(e&7)<<18|f<<12|g<<6|a[b++]&63;e<65536?d+=String.fromCharCode(e):(e-=65536,d+=String.fromCharCode(55296|e>>10,56320|e&1023))}}else d+=String.fromCharCode(e)}return d},oc=[];function pc(a,b){oc[a]={input:[],output:[],la:b};qc(a,rc)}
var rc={open(a){var b=oc[a.node.rdev];if(!b)throw new N(43);a.tty=b;a.seekable=!1},close(a){a.tty.la.fsync(a.tty)},fsync(a){a.tty.la.fsync(a.tty)},read(a,b,c,d){if(!a.tty||!a.tty.la.za)throw new N(60);for(var e=0,f=0;f<d;f++){try{var g=a.tty.la.za(a.tty)}catch(m){throw new N(29);}if(g===void 0&&!e)throw new N(6);if(g===null||g===void 0)break;e++;b[c+f]=g;if(g===10)break}e&&(a.node.atime=Date.now());return e},write(a,b,c,d){if(!a.tty||!a.tty.la.va)throw new N(60);try{for(var e=0;e<d;e++)a.tty.la.va(a.tty,
b[c+e])}catch(f){throw new N(29);}d&&(a.node.mtime=a.node.ctime=Date.now());return e}},sc={za(){a:{if(!mc.length){var a=null;if(k){var b=Buffer.alloc(256),c=0;try{c=fs.readSync(process.stdin.fd,b,0,256)}catch(d){if(d.toString().includes("EOF"))c=0;else throw d;}c>0&&(a=b.toString("utf-8",0,c))}else globalThis.window?.prompt&&(a=window.prompt("Input: "),a!==null&&(a+="\n"));if(!a){a=null;break a}b=Array(bc(a)+1);a=cc(a,b,0,b.length);b.length=a;mc=b}a=mc.shift()}return a},va(a,b){b===null||b===10?(ta(P(a.output)),
a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(ta(P(a.output)),a.output=[])},Ja(){return{bb:25856,eb:5,ab:191,cb:35387,$a:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},Ka(){return 0},La(){return[24,80]}},tc={va(a,b){b===null||b===10?(w(P(a.output)),a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(w(P(a.output)),a.output=[])}},uc=()=>{if(k){var a=require("node:crypto");return b=>(a.randomFillSync(b),0)}return b=>(b.set(crypto.getRandomValues(new Uint8Array(b.byteLength))),
0)},vc=a=>(vc=uc())(a),wc=null,xc={},Q=[],yc=1,R=[],Ba=!1,Ea=!0,N=class{name="ErrnoError";constructor(a){this.ga=a}},zc=class{shared={};node=null;get flags(){return this.shared.flags}set flags(a){this.shared.flags=a}get position(){return this.shared.position}set position(a){this.shared.position=a}},Ac=class{ba={};aa={};pa=null;listeners=null;xa=0;constructor(a,b,c,d){a||=this;this.parent=a;this.ka=a.ka;this.id=yc++;this.name=b;this.mode=c;this.rdev=d;this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&
365)===365}set read(a){a?this.mode|=365:this.mode&=-366}get write(){return(this.mode&146)===146}set write(a){a?this.mode|=146:this.mode&=-147}Pa(){if(this.listeners){var a;for(b of this.listeners)b.exclusive?(a||=[]).push(b):b.Da(32);if(a){var b=(this.xa||0)%a.length;this.xa=b+1;a[b].Da(32)}}}};
function S(a,b={}){if(!a)throw new N(44);b.ta??(b.ta=!0);a.charAt(0)==="/"||(a="//"+a);var c=0;a:for(;c<40;c++){a=a.split("/").filter(m=>!!m);for(var d=wc,e="/",f=0;f<a.length;f++){var g=f===a.length-1;if(g&&b.parent)break;if(a[f]!==".")if(a[f]==="..")if(e=Yb(e),d===d.parent){a=e+"/"+a.slice(f+1).join("/");c--;continue a}else d=d.parent;else{e=Xb(e+"/"+a[f]);try{d=hc(d,a[f])}catch(m){if(m?.ga===44&&g&&b.Oa)return{path:e};throw m;}!d.pa||g&&!b.ta||(d=d.pa.root);if((d.mode&61440)===40960&&(!g||b.sa)){if(!d.ba.readlink)throw new N(52);
d=d.ba.readlink(d);d.charAt(0)==="/"||(d=Yb(e)+"/"+d);a=d+"/"+a.slice(f+1).join("/");continue a}}}return{path:e,node:d}}throw new N(32);}function Bc(a,b){for(var c=0,d=0;d<b.length;d++)c=(c<<5)-c+b.charCodeAt(d)|0;return(a+c>>>0)%R.length}function hc(a,b){var c=(a.mode&61440)===16384?(c=Cc(a,"x"))?c:a.ba.lookup?0:2:54;if(c)throw new N(c);for(c=R[Bc(a.id,b)];c;c=c.Na){var d=c.name;if(c.parent.id===a.id&&d===b)return c}return a.ba.lookup(a,b)}
function fc(a,b,c,d){a=new Ac(a,b,c,d);b=Bc(a.parent.id,a.name);a.Na=R[b];return R[b]=a}function Cc(a,b){return Ea?0:b.includes("r")&&!(a.mode&292)||b.includes("w")&&!(a.mode&146)||b.includes("x")&&!(a.mode&73)?2:0}function Dc(a,b){if((a.mode&61440)!==16384)return 54;try{return hc(a,b),20}catch(c){}return Cc(a,"wx")}function T(a){a=Q[a];if(!a)throw new N(8);return a}
function Ec(a,b=-1){a=Object.assign(new zc,a);if(b==-1)a:{for(b=0;b<=4096;b++)if(!Q[b])break a;throw new N(33);}a.fd=b;return Q[b]=a}function Fc(a,b=-1){a=Ec(a,b);a.aa?.gb?.(a);return a}function Gc(a,b){var c=void 0,d=c?null:a;c??=a.ba.ma;if(!c)throw new N(63);try{c(d,b)}catch(e){if(e instanceof RangeError)throw new N(22);throw e;}}var ec={open(a){a.aa=xc[a.node.rdev].aa;a.aa.open?.(a)},ha(){throw new N(70);}};function qc(a,b){xc[a]={aa:b}}
function Hc(a,b){var c=b==="/";if(c&&wc)throw new N(10);if(!c&&b){var d=S(b,{ta:!1});b=d.path;d=d.node;if(d.pa)throw new N(10);if((d.mode&61440)!==16384)throw new N(54);}b={type:a,hb:{},Ba:b,Ma:[]};a=a.ka(b);a.ka=b;b.root=a;c?wc=a:d&&(d.pa=b,d.ka&&d.ka.Ma.push(b))}function Ic(a,b,c){var d=S(a,{parent:!0}).node;a=a&&a.match(/([^\/]+|\/)\/*$/)[1];if(!a)throw new N(28);if(a==="."||a==="..")throw new N(20);var e=Dc(d,a);if(e)throw new N(e);if(!d.ba.oa)throw new N(63);return d.ba.oa(d,a,b,c)}
function U(a){return Ic(a,16895,0)}function Jc(a,b,c){typeof c==="undefined"&&(c=b,b=438);Ic(a,b|8192,c)}function Ca(a,b){if(!Zb(a))throw new N(44);var c=S(b,{parent:!0}).node;if(!c)throw new N(44);b=b&&b.match(/([^\/]+|\/)\/*$/)[1];var d=Dc(c,b);if(d)throw new N(d);if(!c.ba.symlink)throw new N(63);c.ba.symlink(c,b,a)}
function Da(a,b,c=438){if(a==="")throw new N(44);if(typeof b==="string"){var d={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090}[b];if(typeof d==="undefined")throw Error(`Unknown file open mode: ${b}`);b=d}c=b&64?c&4095|32768:0;if(typeof a==="object")d=a;else{var e=a.endsWith("/");({node:d,path:a}=S(a,{sa:!(b&131072),Oa:!0}))}var f=!1;if(b&64)if(d){if(b&128)throw new N(20);}else{if(e)throw new N(31);d=Ic(a,c|511,0);f=!0}if(!d)throw new N(44);(d.mode&61440)===8192&&(b&=-513);if(b&65536&&(d.mode&61440)!==
16384)throw new N(54);if(!f&&(d?(d.mode&61440)===40960?a=32:(a=["r","w","rw"][b&3],b&512&&(a+="w"),a=(d.mode&61440)===16384&&(a!=="r"||b&576)?31:Cc(d,a)):a=44,a))throw new N(a);if(b&512&&!f){a=d;a=typeof a==="string"?S(a,{sa:!0}).node:a;if((a.mode&61440)===16384)throw new N(31);if((a.mode&61440)!==32768)throw new N(28);if(e=Cc(a,"w"))throw new N(e);Gc(a,{size:0,timestamp:Date.now()})}a:{for(a=d;;){if(a===a.parent){a=a.ka.Ba;var g=g?a[a.length-1]!=="/"?`${a}/${g}`:a+g:a;break a}g=g?`${a.name}/${g}`:
a.name;a=a.parent}g=void 0}b=Ec({node:d,path:g,flags:b&-131713,seekable:!0,position:0,aa:d.aa,Wa:[],error:!1});b.aa.open&&b.aa.open(b);f&&(c&=511,d=typeof d==="string"?S(d,{sa:!0}).node:d,Gc(d,{mode:c&4095|d.mode&-4096,ctime:Date.now(),fb:!1}));return b}function Kc(a,b,c){if(a.fd===null)throw new N(8);if(!a.seekable||!a.aa.ha)throw new N(70);if(c!=0&&c!=1&&c!=2)throw new N(28);a.position=a.aa.ha(a,b,c);a.Wa=[]}
function Lc(a,b,c,d){var e=void 0;if(d<0||e<0)throw new N(28);if(a.fd===null)throw new N(8);if((a.flags&2097155)===0)throw new N(8);if((a.node.mode&61440)===16384)throw new N(31);if(!a.aa.write)throw new N(28);a.seekable&&a.flags&1024&&Kc(a,0,2);var f=typeof e!=="undefined";if(!f)e=a.position;else if(!a.seekable)throw new N(70);b=a.aa.write(a,b,c,d,e,void 0);f||(a.position+=b);return b}
function Mc(){U("/dev");qc(259,{read:()=>0,write:(d,e,f,g)=>g,ha:()=>0});Jc("/dev/null",259);pc(1280,sc);pc(1536,tc);Jc("/dev/tty",1280);Jc("/dev/tty1",1536);var a=new Uint8Array(1024),b=0,c=()=>{b||(vc(a),b=a.byteLength);return a[--b]};Nc("random",c);Nc("urandom",c);U("/dev/shm");U("/dev/shm/tmp")}
function Oc(){U("/proc");var a=U("/proc/self");U("/proc/self/fd");Hc({ka(){var b=fc(a,"fd",16895,73);b.aa={ha:M.aa.ha};b.ba={lookup(c,d){c=+d;var e=T(c);c={parent:null,ka:{Ba:"fake"},ba:{readlink:()=>e.path},id:c+1};return c.parent=c},readdir(){return Array.from(Q.entries()).filter(([,c])=>c).map(([c])=>c.toString())}};return b}},"/proc/self/fd")}
function Nc(a,b){a=Xb("/dev/"+a);var c=dc(!!b);Pc??=64;var d=Pc++<<8|0;qc(d,{open(e){e.seekable=!1},close(){},read(e,f,g,m){for(var q=0,p=0;p<m;p++){try{var u=b()}catch(O){throw new N(29);}if(u===void 0&&!q)throw new N(6);if(u===null||u===void 0)break;q++;f[g+p]=u}q&&(e.node.atime=Date.now());return q},write(e,f,g,m){for(var q=0;q<m;q++)try{(void 0)(f[g+q])}catch(p){throw new N(29);}m&&(e.node.mtime=e.node.ctime=Date.now());return q}});Jc(a,c,d)}
var Pc,V={},ya,r,Qc={},Rc=a=>{var b=a>=1024&&a<127604;if(b){var c=Qc[a];if(c!=null)return c}c=a?P((n(),r),a):"";b&&(Qc[a]=c);return c},Sc=18,W=void 0,X=()=>{var a=(n(),C)[+W>>2];W+=4;return a};
function Na(a,b,c){if(l)return J(3,0,1,a,b,c);W=c;try{var d=T(a);switch(b){case 0:var e=X();if(e<0)break;for(;Q[e];)e++;return Fc(d,e).fd;case 1:case 2:return 0;case 3:return d.flags;case 4:return e=X(),d.flags=d.flags&-289793|e&289792,0;case 12:return e=X(),(n(),ya)[e+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(f){if(typeof V==="undefined"||f.name!=="ErrnoError")throw f;return-f.ga}}
function Oa(a,b,c){if(l)return J(4,0,1,a,b,c);W=c;try{var d=T(a);switch(b){case 21509:return d.tty?0:-59;case 21505:if(!d.tty)return-59;if(d.tty.la.Ja){a=[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];var e=X();(n(),C)[e>>2]=25856;(n(),C)[e+4>>2]=5;(n(),C)[e+8>>2]=191;(n(),C)[e+12>>2]=35387;for(var f=0;f<32;f++)(n(),B)[e+f+17]=a[f]||0}return 0;case 21510:case 21511:case 21512:return d.tty?0:-59;case 21506:case 21507:case 21508:if(!d.tty)return-59;if(d.tty.la.Ka)for(e=
X(),n(),n(),n(),n(),a=[],f=0;f<32;f++)a.push((n(),B)[e+f+17]);return 0;case 21519:if(!d.tty)return-59;e=X();return(n(),C)[e>>2]=0;case 21520:return d.tty?-28:-59;case 21537:case 21531:e=X();if(!d.aa.Ia)throw new N(59);return d.aa.Ia(d,b,e);case 21523:if(!d.tty)return-59;d.tty.la.La&&(f=[24,80],e=X(),(n(),ya)[e>>1]=f[0],(n(),ya)[e+2>>1]=f[1]);return 0;case 21524:return d.tty?0:-59;case 21515:return d.tty?0:-59;default:return-28}}catch(g){if(typeof V==="undefined"||g.name!=="ErrnoError")throw g;return-g.ga}}
function Pa(a,b,c,d){if(l)return J(5,0,1,a,b,c,d);W=d;try{b=Rc(b);var e=b;if(e.charAt(0)==="/")b=e;else{var f=a===-100?"/":T(a).path;if(e.length==0)throw new N(44);b=f+"/"+e}var g=d?X():0;c&64&&(g&=~Sc);return Da(b,c,g).fd}catch(m){if(typeof V==="undefined"||m.name!=="ErrnoError")throw m;return-m.ga}}
var Qa=()=>Fa(""),Ra=a=>{var b=!aa;try{Atomics.wait((n(),C),0,0,0),b=!0}catch(c){}tb(a,!h,1,b,65536,!1);Qb()},Sa=(a,b)=>{a==b?setTimeout(Lb):l?postMessage({wa:a,fa:4}):(a=L[a])&&a.postMessage({fa:4})},Tc=[],Ta=(a,b,c,d,e,f,g)=>{Tc.length=0;c=e>>3;for(d=e+d>>3;c<d;){var m;(n(),E)[c++]?m=(n(),E)[c++]:m=(n(),za)[c++];Tc.push(m)}a=(b?Uc[b]:Vc[a])(...Tc);if(f)Promise.resolve(a).then(q=>vb(f,g,q,!0),()=>vb(f,g,0,!1));else return a},Ua=()=>{I=0},Va=a=>{l?postMessage({fa:6,Ua:a}):Pb(L[a])},Xa=a=>{k&&(a=L[a],
a.ref(),a.Ta=1)},Y=new Map,Wc=performance.timeOrigin,db=()=>Wc+performance.now();function Ya(a,b){if(l)return J(6,0,1,a,b);Y.has(a)&&(clearTimeout(Y.get(a)),Y.delete(a));if(!b)return 0;b=setTimeout(()=>{Y.delete(a);Jb(zb,a,Wc+performance.now())},b);Y.set(a,b);return 0}
var Z=(a,b,c)=>cc(a,(n(),r),b,c),Za=(a,b,c,d)=>{var e=(new Date).getFullYear(),f=(new Date(e,0,1)).getTimezoneOffset();e=(new Date(e,6,1)).getTimezoneOffset();var g=Math.max(f,e);(n(),D)[a>>2]=g*60;(n(),C)[b>>2]=Number(f!=e);b=m=>{var q=Math.abs(m);return`UTC${m>=0?"-":"+"}${String(Math.floor(q/60)).padStart(2,"0")}${String(q%60).padStart(2,"0")}`};a=b(f);b=b(e);e<f?(Z(a,c,17),Z(b,d,17)):(Z(a,d,17),Z(b,c,17))};
function $a(a,b,c){if(!(a>=0&&a<=3))return 28;a=Math.round((a===0?Date.now():Wc+performance.now())*1E6);(n(),E)[c>>3]=BigInt(a);return 0}
var Xc=[],ab=(a,b,c)=>{Xc.length=0;for(var d;d=(n(),r)[b++];){var e=d!=105;e&=d!=112;c+=e&&c%8?4:0;Xc.push(d==112?(n(),D)[c>>2]:d==106?(n(),E)[c>>3]:d==105?(n(),C)[c>>2]:(n(),za)[c>>3]);c+=e?8:4}return l?J(0,a,0,...Xc):Uc[a](...Xc)},Yc,bb=()=>{if(!k&&!h){var a="Blocking on the main thread is very dangerous, see https://emscripten.org/docs/porting/pthreads.html#blocking-on-the-main-browser-thread";Yc||={};Yc[a]||(Yc[a]=1,k&&(a="warning: "+a),w(a));Fa("Blocking on the main thread is not allowed by default. See https://emscripten.org/docs/porting/pthreads.html#blocking-on-the-main-browser-thread")}},
cb=()=>{I+=1;throw"unwind";},eb=()=>k?require("node:os").cpus().length:navigator.hardwareConcurrency,fb=a=>{var b=(n(),r).length;a>>>=0;if(a<=b||a>2147483648)return!1;for(var c=1;c<=4;c*=2){var d=b*(1+.2/c);d=Math.min(d,a+100663296);a:{d=(Math.min(2147483648,Math.ceil(Math.max(a,d)/65536)*65536)-A.buffer.byteLength+65535)/65536|0;try{A.grow(d);va();var e=1;break a}catch(f){}e=void 0}if(e)return!0}return!1},Zc={},ad=()=>{if(!$c){var a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",
LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:ia},b;for(b in Zc)Zc[b]===void 0?delete a[b]:a[b]=Zc[b];var c=[];for(b in a)c.push(`${b}=${a[b]}`);$c=c}return $c},$c;function hb(a,b){if(l)return J(7,0,1,a,b);var c=0,d=0,e;for(e of ad()){var f=b+c;(n(),D)[a+d>>2]=f;c+=Z(e,f,Infinity)+1;d+=4}return 0}function ib(a,b){if(l)return J(8,0,1,a,b);var c=ad();(n(),D)[a>>2]=c.length;a=0;for(var d of c)a+=bc(d)+1;(n(),D)[b>>2]=a;return 0}
function kb(a){if(l)return J(9,0,1,a);try{var b=T(a);if(b.fd===null)throw new N(8);b.ua&&(b.ua=null);b.node?.Pa();try{b.aa.close&&b.aa.close(b)}catch(c){throw c;}finally{Q[b.fd]=null}b.fd=null;return 0}catch(c){if(typeof V==="undefined"||c.name!=="ErrnoError")throw c;return c.ga}}
function lb(a,b,c,d){if(l)return J(10,0,1,a,b,c,d);try{a:{var e=T(a);a=b;for(var f,g=b=0;g<c;g++){var m=(n(),D)[a>>2],q=(n(),D)[a+4>>2];a+=8;try{var p=e,u=(n(),B),O=m,ic=q,ra=f;if(ic<0||ra<0)throw new N(28);if(p.fd===null)throw new N(8);if((p.flags&2097155)===1)throw new N(8);if((p.node.mode&61440)===16384)throw new N(31);if(!p.aa.read)throw new N(28);var jc=typeof ra!=="undefined";if(!jc)ra=p.position;else if(!p.seekable)throw new N(70);var kc=p.aa.read(p,u,O,ic,ra);jc||(p.position+=kc);var sa=kc}catch(G){if(b>
0&&G instanceof N&&(G.ga==6||G.ga==6))break;throw G;}if(sa<0){var lc=-1;break a}b+=sa;if(sa<q)break;typeof f!=="undefined"&&(f+=sa)}lc=b}(n(),D)[d>>2]=lc;return 0}catch(G){if(typeof V==="undefined"||G.name!=="ErrnoError")throw G;return G.ga}}
function mb(a,b,c,d){if(l)return J(11,0,1,a,b,c,d);b=b<-9007199254740992||b>9007199254740992?NaN:Number(b);try{if(isNaN(b))return 22;var e=T(a);Kc(e,b,c);(n(),E)[d>>3]=BigInt(e.position);e.ua&&!b&&c===0&&(e.ua=null);return 0}catch(f){if(typeof V==="undefined"||f.name!=="ErrnoError")throw f;return f.ga}}
function nb(a,b,c,d){if(l)return J(12,0,1,a,b,c,d);try{var e=T(a);a=b;if(c==1)var f=Lc(e,(n(),B),(n(),D)[a>>2],(n(),D)[a+4>>2]);else{for(var g=b=0,m=a;g<c;g++,m+=8)b+=(n(),D)[m+4>>2];var q=new Uint8Array(b);for(g=m=0;g<c;g++,a+=8){var p=(n(),D)[a>>2],u=(n(),D)[a+4>>2];q.set((n(),r).subarray(p,p+u),m);m+=u}f=Lc(e,q,0,b)}(n(),D)[d>>2]=f;return 0}catch(O){if(typeof V==="undefined"||O.name!=="ErrnoError")throw O;return O.ga}}var bd=a=>{var b=bc(a)+1,c=H(b);Z(a,c,b);return c};
l||(R.length=4096,Hc(M,"/"),U("/tmp"),U("/home"),U("/home/web_user"),Mc(),Oc());l||(Module.wasmMemory?A=Module.wasmMemory:A=new WebAssembly.Memory({initial:2048,maximum:32768,shared:!0}),va());Module.print&&(ta=Module.print);Module.printErr&&(w=Module.printErr);Module.wasmBinary&&(x=Module.wasmBinary);
Module.ccall=(a,b,c,d)=>{var e={string:p=>{var u=0;p!==null&&p!==void 0&&p!==0&&(u=bd(p));return u},array:p=>{var u=H(p.length);(n(),B).set(p,u);return u}};a=Module["_"+a];var f=[],g=0;if(d)for(var m=0;m<d.length;m++){var q=e[c[m]];q?(g||=Db(),f[m]=q(d[m])):f[m]=d[m]}c=a(...f);return c=function(p){g&&Cb(g);return b==="string"?Rc(p):b==="boolean"?!!p:p}(c)};
var Vc=[Ib,ob,Vb,Na,Oa,Pa,Ya,hb,ib,kb,lb,mb,nb],Uc={128932:()=>{try{Module.onDoneSearching()}catch(a){}}},ea,rb,sb,tb,ub,vb,wb,xb,yb,zb,Ab,Bb,Cb,H,Db,Eb,La,cd;
if(l){var dd=!1;self.onunhandledrejection=b=>{throw b.reason||b;};function a(b){try{var c=b.data,d=c.fa;if(d==1){let e=[];self.onmessage=f=>e.push(f);cd=()=>{postMessage({fa:3});for(let f of e)a(f);self.onmessage=a};for(let f of c.Ha)if(!Module[f]||Module[f].proxy)Module[f]=(...g)=>{postMessage({fa:9,handler:f,args:g})},f=="print"&&(ta=Module[f]),f=="printErr"&&(w=Module[f]);A=c.Xa;va();y=c.Ya;pb();ed();cd()}else if(d==2){Sb(c.ja);tb(c.ja,0,0,1,0,0);Qb();Wa(c.ja);dd||=!0;try{Ub(c.Sa,c.qa)}catch(e){if(e!=
"unwind")throw e;}}else d==4?dd&&Lb():d&&(w(`worker: received unknown command ${d}`),w(c))}catch(e){throw xa&&ub(),e;}}self.onmessage=a}function fd(a=[]){var b=sb;I+=1;a.unshift(ia);var c=a.length,d=H((c+1)*4),e=d,f;for(f of a)(n(),D)[e>>2]=bd(f),e+=4;(n(),D)[e>>2]=0;try{var g=b(c,d);jb(g,!0)}catch(m){Gb(m)}}async function ed(){var a=ha;if(l)Aa();else{var b=Module.preRun;b&&(typeof b==="function"&&(b=[b]),Rb.push(...b));for(;Rb.length>0;)Rb.shift()(Module);t&&await ac();ua||(Aa(),fd(a))}}var F;
l||(F=await (pb()),await (ed()));
;return Module}})();if(typeof exports==="object"&&typeof module==="object"){module.exports=Stockfish;module.exports.default=Stockfish}else if(typeof define==="function"&&define["amd"])define([],()=>Stockfish);var isPthread=globalThis.name=="em-pthread";var isNode=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";if(isNode)isPthread=require("node:worker_threads").workerData==="em-pthread";isPthread&&Stockfish();
return Stockfish;
}

///NOTE: Since emscripten 3.1.58, pthread workers no longer use a separate
///worker.js file. They load this very script, and are detected by the
///"em-pthread" worker name (web) or workerData (Node.js). Emscripten's
///built-in runtime bootstraps them: it receives the shared wasm module and
///memory via postMessage and runs the thread entry point itself.
///
///That bootstrap lives at the top level of the generated module
///(`isPthread && Stockfish()`), which we wrap inside INIT_ENGINE(). In a
///pthread worker nothing else calls INIT_ENGINE(), so we must call it here;
///doing so runs the module and registers the worker's onmessage handler,
///after which it idles until the main thread posts the load/run commands.
var isPthreadWorker = (typeof globalThis !== "undefined" && typeof globalThis.name === "string" && globalThis.name.indexOf("em-pthread") === 0) ||
    (typeof global !== "undefined" && Object.prototype.toString.call(global.process) === "[object process]" && require("node:worker_threads").workerData === "em-pthread");

if (isPthreadWorker) {
    /// Pthread worker: create the module to run the built-in bootstrap.
    INIT_ENGINE();
/// Is it a web worker?
} else if (typeof onmessage !== "undefined" && (typeof window === "undefined" || typeof window.document === "undefined") || typeof global !== "undefined" && Object.prototype.toString.call(global.process) === "[object process]") {
    (function ()
    {
        var isNode = typeof global !== "undefined" && Object.prototype.toString.call(global.process) === "[object process]";
        var engine = {};
        var startUpQueue = [];
        var queue = [];
        var wasmPath;
        var queueTimer;
        
        function completer(line)
        {
            var completions = [
                "compiler",
                "d",
                "eval",
                "flip",
                "go ",
                "isready",
                "ponderhit",
                "position fen ",
                "position startpos",
                "position startpos moves ",
                "quit",
                "setoption name Clear Hash value true",
                "setoption name Hash value ",
                "setoption name Minimum Thinking Time value ",
                "setoption name Move Overhead value ",
                "setoption name MultiPV value ",
                "setoption name Ponder value ",
                "setoption name Skill Level value ",
                "setoption name Slow Mover value ",
                "setoption name Threads value ",
                "setoption name UCI_Chess960 value false",
                "setoption name UCI_Chess960 value true",
                "setoption name UCI_LimitStrength value true",
                "setoption name UCI_LimitStrength value false",
                "setoption name UCI_Elo value ",
                "setoption name UCI_ShowWDL value true",
                "setoption name UCI_ShowWDL value false",
                "setoption name nodestime value ",
                "stop",
                "uci",
                "ucinewgame"
            ];
            var completionsMid = [
                "binc ",
                "btime ",
                "confidence ",
                "depth ",
                "infinite ",
                "mate ",
                "maxdepth ",
                "maxtime ",
                "mindepth ",
                "mintime ",
                "moves ", /// for position fen ... moves
                "movestogo ",
                "movetime ",
                "ponder ",
                "searchmoves ",
                "shallow ",
                "winc ",
                "wtime "
            ];
            
            function filter(c)
            {
                return c.toLowerCase().indexOf(line.toLowerCase()) === 0;
            }
            
            /// This looks for completions starting at the very beginning of the line.
            /// If the user has typed nothing, it will match everything.
            var hits = completions.filter(filter);
            
            if (!hits.length) {
                /// Just get the last word.
                line = line.replace(/^.*\s/, "");
                if (line) {
                    /// Find completion mid line too.
                    hits = completionsMid.filter(filter);
                } else {
                    /// If no word has been typed, show all options.
                    hits = completionsMid;
                }
            }
            
            return [hits, line];
        }
        
        function sendCommand(cmd)
        {
            ///NOTE: The single-threaded engine (IS_ASYNCIFY truthy) uses the
            ///on-demand command() ccall; ASYNCIFY suspends/resumes around any
            ///blocking work, and main() has already returned. The multithreaded
            ///engine pushes commands onto the glue queue (uci() in glue.cpp),
            ///which uciP->loop() on the (proxy) main thread consumes.
            var fn = IS_ASYNCIFY ? "command" : "uci";
            engine.ccall(fn, null, ["string"], [cmd], {async: IS_ASYNCIFY && /^go\b/.test(cmd)});
            ///NOTE: The engine must be fully initialized before we can close the Pthreads. so we have to check this here, not in onmessage.sendCommand
            if (cmd === "quit") {
                /// Close the Pthreads.
                try {
                    engine.terminate();
                } catch (e) {}
                try {
                    self.close();
                } catch (e) {}
                try {
                    process.exit();
                } catch (e) {}
            }
            return true;
        }
        
        function processQueue()
        {
            while (queue.length && (!engine._isSearching || !engine._isSearching())) {
                sendCommand(queue.shift());
            }
        }
        
        function processCommand(cmd)
        {
            cmd = cmd.trim();
            /// Certain commands need to be blocked.
            if (cmd.substring(0, 2) === "go" || cmd.substring(0, 9) === "setoption" || cmd.substring(0, 10) === "ucinewgame") {
                queue.push(cmd);
            } else {
                sendCommand(cmd);
            }
            processQueue();
        }
        
        function processStartUpQueue()
        {
            var i = 0;
            (function loop()
            {
                var cmd;
                while (i < startUpQueue.length) {
                    cmd = startUpQueue[i++];
                    if (cmd.startsWith("sleep ")) {
                        return setTimeout(loop, cmd.slice(6));
                    } else {
                        processCommand(cmd);
                    }
                }
            }());
        }
        
        function checkIfReady()
        {
            if (engine._isReady && !engine._isReady()) {
                return setTimeout(checkIfReady, 10);
            }
            
            if (!IS_ASYNCIFY) {
                engine.onDoneSearching = processQueue;
            } else {
                engine.onDoneSearching = function ()
                {
                    /// The delay is only necessary for the single-threaded engine.
                    setTimeout(processQueue, 1);
                };
            }
            engine.processCommand = processCommand;
            if (startUpQueue.length) {
                processStartUpQueue();
            }
        }
        
        if (isNode) {
            /// Was it called directly?
            ///NOTE: Node.js v14-19 needs --experimental-wasm-threads --experimental-wasm-simd
            
            (function ()
            {
                var p = require("path");
                
                wasmPath = p.join(__dirname, p.basename(__filename, p.extname(__filename)) + ".wasm");
                engine = {
                    locateFile: function (path)
                    {
                        if (path.indexOf(".wasm") > -1) {
                            if (path.indexOf(".wasm.map") > -1) {
                                /// Set the path to the wasm map.
                                return wasmPath + ".map"
                            }
                            /// Set the path to the wasm binary.
                            return wasmPath;
                        }
                        /// Set path to worker
                        
                        return __filename;
                    },
                    listener: function onMessage(line)
                    {
                        process.stdout.write(line + "\n");
                    },
                };
                
                if (enginePartsCount > 0) {
                    /// Prepare the wasm data because it is in parts.
                    engine.wasmBinary = (function assembleWASM()
                    {
                        var fs = require("fs");
                        var ext = p.extname(wasmPath);
                        var basename = wasmPath.slice(0, -ext.length);
                        var i;
                        var buffers = [];
                        
                        for (i = 0; i < enginePartsCount; ++i) {
                            buffers.push(fs.readFileSync(basename + "-part-" + i + ".wasm"));
                        }
                        
                        return Buffer.concat(buffers);
                    }());
                }
            }());
            
            startUpQueue = process.argv.slice(2);
            
            /// Was this executed directly?
            if (require.main === module) {
                INIT_ENGINE()(engine).then(checkIfReady);
                
                require("readline").createInterface({
                    input: process.stdin,
                    output: process.stdout,
                    completer: completer,
                    historySize: 100,
                }).on("line", function online(cmd)
                {
                    if (cmd) {
                        if (engine.processCommand) {
                            engine.processCommand(cmd);
                        } else {
                            startUpQueue.push(cmd);
                        }
                        if (cmd === "quit") {
                            process.exit();
                        }
                    }
                }).on("close", function onend()
                {
                    process.exit();
                }).setPrompt("");
            } else {
                module.exports = function initSF()
                {
                    INIT_ENGINE()(engine).then(checkIfReady);
                    engine.processCommand = function (cmd)
                    {
                        startUpQueue.push(cmd);
                    };
                    return engine;
                };
            }
        } else {
            (function ()
            {
                var progressPort;
                
                function formatSpeed(bytesPerSec)
                {
                    if (bytesPerSec < 1024) {
                        return Math.round(bytesPerSec) + " B/s";
                    }
                    if (bytesPerSec < 1048576) {
                        return (bytesPerSec / 1024).toFixed(1) + " KB/s";
                    }
                    return (bytesPerSec / 1048576).toFixed(1) + " MB/s";
                }
                
                function formatEta(s)
                {
                    if (!s || s < 0) {
                        return "";
                    }
                    if (s < 60) {
                        return Math.ceil(s) + " sec";
                    }
                    return Math.round(s / 60) + " min";
                }
                
                function calcProgressData(loaded, total, startTime)
                {
                    /// To avoid dividing by zero, we round up to 1 ms.
                    var elapsed = (Date.now() - startTime) || 1;
                    var speedBytesPerSec = loaded / (elapsed / 1000);
                    var eta = 0;
                    
                    if (speedBytesPerSec > 0 && loaded < total) {
                        eta = (total - loaded) / speedBytesPerSec;
                    }
                    
                    return {
                        percent: loaded / total,
                        loaded: loaded,
                        total: total,
                        speedBytesPerSec: speedBytesPerSec,
                        speedText: formatSpeed(speedBytesPerSec),
                        eta: eta,
                        etaText: formatEta(eta),
                    };
                }
                
                function loadSplitEngine(onLoaded)
                {
                    function fetchBinary(path, cb, onProg)
                    {
                        var req = new XMLHttpRequest();
                        
                        req.open("GET", path);
                        req.setRequestHeader("Content-Type", "application/octet-stream");
                        req.responseType = "blob";
                        
                        req.send();
                        
                        req.onload = function ()
                        {
                            if (req.status >= 400) {
                                throw new Error("ERROR " + req.status + ": Unable to download " + path);
                            } else {
                                cb(req.response);
                            }
                        };
                        req.onerror = function (err)
                        {
                            throw err;
                        };
                        
                        req.onprogress = onProg;
                    }
                    
                    function loadParts(totalParts)
                    {
                        var doneCount = 0;
                        var i;
                        var parts = [];
                        var ext = wasmPath.slice((wasmPath.lastIndexOf(".") - 1 >>> 0) + 1);
                        var basename = wasmPath.slice(0, -ext.length);
                        var progress = [];
                        var startTime = Date.now();
                        
                        function createOnDownload(num)
                        {
                            return function onDownload(data)
                            {
                                var wasmBlob;
                                ++doneCount;
                                parts[num] = data;
                                if (doneCount === totalParts) {
                                    wasmBlob = URL.createObjectURL(new Blob(parts, {type: "application/wasm"}));
                                    onLoaded(wasmBlob);
                                }
                            };
                        }
                        
                        function updateProgress()
                        {
                            var loaded = 0;
                            progress.forEach(function (el)
                            {
                                loaded += el.loaded;
                            });
                            var data = calcProgressData(loaded, engineTotalBytes, startTime);
                            progressPort.postMessage(data);
                            if (data.percent === 1) {
                                progressPort.close();
                                progressPort = null;
                            }
                        }
                        
                        function createOnProgress(num)
                        {
                            progress[num] = {
                                total: 0,
                                loaded: 0,
                            };
                            return function onProg(e)
                            {
                                progress[num].total = e.total;
                                progress[num].loaded = e.loaded;
                                if (progressPort) {
                                    updateProgress();
                                }
                            }
                        }
                        for (i = 0; i < totalParts; ++i) {
                            fetchBinary(basename + "-part-" + i + ext, createOnDownload(i), createOnProgress(i));
                        }
                    }
                    loadParts(enginePartsCount);
                }
                
                var args = self.location.hash.substr(1).split(",");
                wasmPath = decodeURIComponent(args[0] || location.origin + location.pathname.replace(/\.js$/i, ".wasm"));
                
                if (enginePartsCount > 0) {
                    loadSplitEngine(beginEngineInitialization);
                } else {
                    beginEngineInitialization();
                }
                
                function beginEngineInitialization(wasmBlob)
                {
                    engine = {
                        locateFile: function (path)
                        {
                            if (path.indexOf(".wasm") > -1) {
                                if (path.indexOf(".wasm.map") > -1) {
                                    /// Set the path to the wasm map.
                                    return wasmPath + ".map"
                                }
                                /// Set the path to the wasm binary.
                                return wasmBlob || wasmPath;
                            }
                            /// Pthread workers load this very script.
                            return self.location.href;
                        },
                        listener: function onMessage(line)
                        {
                            postMessage(line);
                        },
                    };
                    
                    /// If the WASM file is not split, we can process the bytecode while streaming it with WebAssembly.instantiateStreaming().
                    if (!enginePartsCount) {
                        var updateTimer;
                        var updateData;
                        
                        function updateDelayed(data)
                        {
                            updateData = data;
                            if (!updateTimer) {
                                updateTimer = setTimeout(function ()
                                {
                                    updateTimer = null;
                                    progressPort.postMessage(updateData);
                                    
                                    if (updateData.percent >= 1) {
                                        progressPort.close();
                                        progressPort = null;
                                    }
                                }, 4);
                            }
                        }
                        
                        function fetchWasmWithProgress(url, onProgress, onError)
                        {
                            return fetch(url).then(function onFetch(response)
                            {
                                var startTime = Date.now();
                                
                                if (!response.ok) {
                                    throw new Error("HTTP " + response.status + ": " + response.statusText);
                                }
                                
                                var totalBytes = engineTotalBytes;
                                
                                var loadedBytes = 0;
                                var reader = response.body.getReader();
                                
                                var progressStream = new ReadableStream({
                                    start: function (controller)
                                    {
                                        function push()
                                        {
                                            reader.read().then(function onRead(result)
                                            {
                                                var done = result.done;
                                                var value = result.value;
                                                
                                                if (done) {
                                                    onProgress(startTime, totalBytes, totalBytes);
                                                    controller.close();
                                                    return;
                                                }
                                                loadedBytes += value.byteLength;
                                                onProgress(startTime, loadedBytes, totalBytes);
                                                controller.enqueue(value);
                                                push();
                                            }).catch(function onReadError(err)
                                            {
                                                controller.error(err);
                                                if (typeof onError === "function") {
                                                    onError(err);
                                                }
                                            });
                                        }
                                        push();
                                    }
                                });
                                
                                /// Preserve original headers (Wasm compilation is strict about content-type)
                                var headers = new Headers(response.headers);
                                
                                return new Response(progressStream, {
                                    status: response.status,
                                    statusText: response.statusText,
                                    headers: headers
                                });
                            });
                        }
                        
                        function createProgressHandler()
                        {
                            return function onProgress(startTime, loaded, total)
                            {
                                if (progressPort) {
                                    updateDelayed(calcProgressData(loaded, total, startTime));
                                }
                            };
                        }
                        
                        if (!isASMEngine) {
                            engine.instantiateWasm = function (info, receiveInstance)
                            {
                                var onProgress = createProgressHandler();
                                
                                return fetchWasmWithProgress(wasmPath, onProgress).then(function onFetch(response)
                                {
                                    /// Stream directly to WebAssembly
                                    return WebAssembly.instantiateStreaming(response, info);
                                }).then(function onInstantiate(result)
                                {
                                    /// Hand off to Emscripten
                                    receiveInstance(result.instance, result.module);
                                    return result.instance.exports;
                                }).catch(function onError(e)
                                {
                                    console.error("WASM streaming failed:", e);
                                    throw e;
                                });
                            };
                        }
                    }
                    
                    INIT_ENGINE()(engine).then(checkIfReady).catch(function (e)
                    {
                        /// Web Workers will not trigger the error event when errors occur in promises, so we need to create a new context and throw an error there.
                        setTimeout(function throwError()
                        {
                            throw e;
                        }, 1);
                    });
                }
                
                /// Make sure that this is only added once.
                if (!onmessage) {
                    onmessage = function (event)
                    {
                        /// For backwards compatibility, the engine can inform the frontend of the ability to output download progress.
                        if (event.data === "setoption name CanOutputEngineDownloadProgress") {
                            postMessage("info WillOutputEngineDownloadProgress");
                        } else if (event.data.progressPort) {
                            progressPort = event.data.progressPort;
                        } else if (event.data.tableFile) {
                            /// An endgame table, for SyzygyPath "/". Only the build with tables has a file system to put it in.
                            engine.FS.writeFile("/" + event.data.tableFile, new Uint8Array(event.data.bytes));
                        } else {
                            if (engine.processCommand) {
                                engine.processCommand(event.data);
                            } else {
                                startUpQueue.push(event.data);
                            }
                            ///NOTE: We check this here, not just in engine.processCommand, because the engine might never finish loading.
                            if (event.data === "quit") {
                                try {
                                    self.close();
                                } catch (e) {}
                            }
                        }
                    };
                }
            }());
        }
    }());
} else {
    ///NOTE: If it's a normal browser, the client can use the engine without polluting the global scope.
    if (typeof document === "object" && document.currentScript) {
        document.currentScript._exports = INIT_ENGINE();
    } else {
        Stockfish = INIT_ENGINE();
    }
}
}());
