/*!
 * Stockfish.js 19 (c) 2026, Chess.com, LLC
 * https://github.com/nmrugg/stockfish.js
 * License: GPLv3
 *
 * Based on Stockfish (c) T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors.
 * https://github.com/official-stockfish/Stockfish
 *
 * Nets by Chris Bao (sscg13)
 * https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d
 * Modified by Web Chess, December 2026: see scripts/engine/stockfish.patch
 * in its repository for the changes and how to build this file.
 */

(function () {

var IS_ASYNCIFY = 0;
var enginePartsCount = 0;
var isASMEngine = 0;
var engineTotalBytes=1687933;

var Stockfish;
function INIT_ENGINE() {
"use strict";var Stockfish=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var Module=moduleArg;var aa=!!globalThis.window,h=!!globalThis.WorkerGlobalScope,k=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer",l=h&&globalThis.name=="em-pthread";if(k){var worker_threads=require("node:worker_threads");globalThis.Worker=worker_threads.Worker;l=(h=!worker_threads.isMainThread)&&worker_threads.workerData=="em-pthread"}
typeof global!=="undefined"&&Object.prototype.toString.call(global.process)==="[object process]"&&typeof fetch!=="undefined"&&(typeof XMLHttpRequest==="undefined"&&(global.XMLHttpRequest=function(){var a,b={readyState:0,status:0,onerror:null,onreadystatechange:null,onload:null,open:function(c,d){a=d},send:function(){require("fs").readFile(a,function(c,d){b.readyState=4;c?(console.error(c),b.status=404,b.onerror(c)):(b.status=200,b.response=d,b.onreadystatechange(),b.onload())})}};return b}),fetch=
null);Module.print=function(a){Module.listener?Module.listener(a):console.log(a)};Module.printErr=function(a){Module.listener?Module.listener(a):console.error(a)};Module.terminate=function(){typeof ba!=="undefined"&&ca()};var da=[],ea="./this.program",fa=(a,b)=>{throw b;};typeof __filename!=="undefined"?_scriptName=__filename:h&&(_scriptName=self.location.href);var p="",ha,r;
if(k){var fs=require("node:fs");p=__dirname+"/";r=a=>{a=ia(a)?new URL(a):a;return fs.readFileSync(a)};ha=async a=>{a=ia(a)?new URL(a):a;return fs.readFileSync(a,void 0)};process.argv.length>1&&(ea=process.argv[1].replace(/\\/g,"/"));da=process.argv.slice(2);fa=(a,b)=>{process.exitCode=a;throw b;}}else if(aa||h){try{p=(new URL(".",_scriptName)).href}catch{}k||(h&&(r=a=>{var b=new XMLHttpRequest;b.open("GET",a,!1);b.responseType="arraybuffer";b.send(null);return new Uint8Array(b.response)}),ha=async a=>
{a=await fetch(a,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw Error(a.status+" : "+a.url);})}var ja=console.log.bind(console),ka=console.error.bind(console);if(k){var la=require("node:util"),ma=a=>typeof a==="object"?la.inspect(a):a;ja=(...a)=>fs.writeSync(1,a.map(ma).join(" ")+"\n");ka=(...a)=>fs.writeSync(2,a.map(ma).join(" ")+"\n")}var na=ja,t=ka,v,w,oa=!1,x,ia=a=>a.startsWith("file://");function y(){z.buffer!=A.buffer&&pa()}
if(k&&l){globalThis.self=globalThis;var sa=worker_threads.parentPort;globalThis.postMessage||(sa.on("message",a=>globalThis.onmessage?.({data:a})),globalThis.postMessage=a=>sa.postMessage(a));process.on("uncaughtException",a=>{postMessage({da:8,error:a});process.exit(1)})}var ta=!1;function pa(){if(!A?.buffer?.growable){var a=z.buffer;A=new Int8Array(a);ua=new Int16Array(a);B=new Uint8Array(a);C=new Int32Array(a);D=new Uint32Array(a);va=new Float64Array(a);E=new BigInt64Array(a)}}
function wa(){ta=!0;l||(Module.noFSInit||xa||(xa=!0,ya("/dev/tty","/dev/stdin"),ya("/dev/tty","/dev/stdout"),ya("/dev/tty1","/dev/stderr"),za("/dev/stdin",0),za("/dev/stdout",1),za("/dev/stderr",1)),F.F(),Aa=!1)}function Ba(a){a=`Aborted(${a})`;t(a);oa=!0;throw new WebAssembly.RuntimeError(a+". Build with -sASSERTIONS for more info.");}var Ca;
async function Da(a){if(!v)try{return await ha(a)}catch{}if(a==Ca&&v)a=new Uint8Array(v);else if(r)a=r(a);else throw"both async and sync fetching of the wasm failed";return a}async function Ea(a,b){try{var c=await Da(a);return await WebAssembly.instantiate(c,b)}catch(d){t(`failed to asynchronously prepare wasm: ${d}`),Ba(d)}}
async function Fa(a){var b=Ca;if(!v&&!k)try{var c=fetch(b,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(c,a)}catch(d){t(`wasm streaming compile failed: ${d}`),t("falling back to ArrayBuffer instantiation")}return Ea(b,a)}function Ga(){Ha={C:Ia,h:Ja,y:Ka,z:La,n:Ma,l:Na,B:Oa,d:Pa,q:Qa,i:Ra,k:Sa,g:Ta,r:Ua,s:Va,D:Wa,E:Xa,j:Ya,m:Za,c:$a,e:ab,A:bb,o:cb,t:db,u:eb,b:fb,f:gb,x:hb,v:ib,w:jb,a:z,p:kb};return{a:Ha}}
async function lb(){function a(e){F=e.exports;mb.push(F.K);e=F;Module._main=e.G;Module._isReady=e.H;Module._isSearching=e.I;Module._uci=e.J;nb=e.L;ob=Module.__emscripten_proxy_main=e.M;pb=e.O;qb=e.Q;rb=e.R;sb=e.S;tb=e.T;ub=e.U;vb=e.V;wb=e.W;xb=e.X;yb=e.Y;H=e.Z;zb=e._;Ab=e.N;return F}var b=Ga(),c=Module.instantiateWasm;if(c)return new Promise(e=>{c(b,(f,g)=>{w=g;e(a(f))})});if(l){var d=new WebAssembly.Instance(w,Ga());return a(d)}Ca??=Module.locateFile?Module.locateFile("stockfish.wasm",p):p+"stockfish.wasm";
d=await Fa(b);w=d.module;return a(d.instance)}class Bb{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`;this.status=a}}var A,C,Cb=a=>{a instanceof Bb||a=="unwind"||fa(1,a)},I=0,cb=()=>I>0,E,va,Db=a=>{var b=zb();a=a();yb(b);return a},J=(a,b,c,...d)=>Db(()=>{var e=8*d.length*2;var f=H(e);var g=f>>3,m;for(m of d)typeof m==="bigint"?((y(),E)[g++]=1n,(y(),E)[g++]=m):((y(),E)[g++]=0n,(y(),va)[g++]=m);[e,f]=[f,e];return sb(a,b,f,e,c)});
function Eb(a){if(l)return J(0,0,0,a);--I;fb(a)}function kb(a){if(l)return J(1,0,1,a);x=a;I>0||(ca(),Module.onExit?.(a),oa=!0);fa(a,new Bb(a))}
var fb=a=>{x=a;if(l)throw Eb(a),"unwind";kb(a)},Fb=(a,...b)=>{if(!oa)try{a(...b)}catch(c){Cb(c)}finally{if(!(I>0))try{l?nb()&&ub(x):fb(x)}catch(c){Cb(c)}}},Gb=!Atomics.waitAsync,Sa=a=>{Gb||(Atomics.waitAsync((y(),C),a>>2,a).value.then(Hb),a+=144,Atomics.store((y(),C),a>>2,1))},Hb=()=>{var a=nb();a&&Fb(()=>{Sa(a);wb()})},Jb=a=>{if(K.length==0){var b=_scriptName;Module.mainScriptUrlOrBlob&&(b=Module.mainScriptUrlOrBlob,typeof b!=="string"&&(b=URL.createObjectURL(b)));b=new Worker(b,{workerData:"em-pthread",
name:"em-pthread"});K.push(b);Ib(b)}b=K.pop();if(!b)return 6;L[a.ha]=b;b.ha=a.ha;b.postMessage({da:2,Qa:a.Pa,oa:a.oa,ha:a.ha},a.Ta);return 0},Kb=a=>{a.terminate();a.onmessage=()=>{}},z,K=[],mb=[],L={},ca=()=>{for(var a of Object.values(L))Kb(a);for(a of K)Kb(a);K=[];L={}},Lb=a=>{var b=a.ha;delete L[b];K.push(a);a.ha=0;k&&a.unref();Gb||Atomics.notify((y(),C),b>>2);tb(b)};function Mb(){mb.forEach(a=>a())}
var Ib=a=>{new Promise(b=>{a.onmessage=({data:f})=>{var g=f.da;if(f.ua&&f.ua!=nb())L[f.ua]?.postMessage(f);else if(f==="setimmediate"||f==="_si")a.postMessage(f);else switch(g){case 4:Hb();break;case 5:Jb(f);break;case 6:Fb(()=>{Lb(L[f.Sa])});break;case 3:k&&!a.Ra&&a.unref();b(a);break;case 8:a.onerror(f.error);break;case 9:Module[f.handler](...f.args);break;default:g&&t(`worker sent an unknown command ${g}`)}};a.onerror=f=>{t(`worker sent an error! ${f.filename}:${f.lineno}: ${f.message}`);throw f;
};k&&(a.on("message",f=>a.onmessage({data:f})),a.on("error",f=>a.onerror(f)));var c=[],d=["onExit","print","printErr"],e;for(e of d)Module.propertyIsEnumerable(e)&&c.push(e);a.postMessage({da:1,Fa:c,Va:z,Wa:w})})},ba={},D;function Nb(a){var b=(y(),D)[a+48>>2];a=(y(),D)[a+52>>2];xb(b,b-a);yb(b)}var Ob=[],Pb=(a,b)=>{I=0;var c=Ob[a];c||(Ob[a]=c=Ab.get(a));a=c(b);I>0?x=a:ub(a)};function Qb(a,b,c,d){return l?J(2,0,1,a,b,c,d):Ia(a,b,c,d)}
var Ia=(a,b,c,d)=>{if(!globalThis.SharedArrayBuffer)return 6;var e=[];if(l&&!e.length)return Qb(a,b,c,d);a={Pa:c,ha:a,oa:d,Ta:e};return l?(a.da=5,postMessage(a,e),0):Jb(a)},Rb=(a,b)=>{for(var c=0,d=a.length-1;d>=0;d--){var e=a[d];e==="."?a.splice(d,1):e===".."?(a.splice(d,1),c++):c&&(a.splice(d,1),c--)}if(b)for(;c;c--)a.unshift("..");return a},Sb=a=>{var b=a.charAt(0)==="/",c=a.slice(-1)==="/";(a=Rb(a.split("/").filter(d=>!!d),!b).join("/"))||b||(a=".");a&&c&&(a+="/");return(b?"/":"")+a},Tb=a=>{var b=
/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(a).slice(1);a=b[0];b=b[1];if(!a&&!b)return".";b&&=b.slice(0,-1);return a+b},Ub=(...a)=>{for(var b="",c=!1,d=a.length-1;d>=-1&&!c;d--){c=d>=0?a[d]:"/";if(typeof c!=="string")throw new TypeError("Arguments to path.resolve must be strings");if(!c)return"";b=c+"/"+b;c=c.charAt(0)==="/"}b=Rb(b.split("/").filter(e=>!!e),!c).join("/");return(c?"/":"")+b||"."},Vb=a=>{for(var b=0,c=0;c<a.length;++c){var d=a.codePointAt(c);d<=127?b++:d<=2047?
b+=2:d<=65535?b+=3:(b+=4,c++)}return b},Wb=(a,b,c,d)=>{if(!(d>0))return 0;var e=c;d=c+d-1;for(var f=0;f<a.length;++f){var g=a.codePointAt(f);if(g<=127){if(c>=d)break;b[c++]=g}else if(g<=2047){if(c+1>=d)break;b[c++]=192|g>>6;b[c++]=128|g&63}else if(g<=65535){if(c+2>=d)break;b[c++]=224|g>>12;b[c++]=128|g>>6&63;b[c++]=128|g&63}else{if(c+3>=d)break;b[c++]=240|g>>18;b[c++]=128|g>>12&63;b[c++]=128|g>>6&63;b[c++]=128|g&63;f++}}b[c]=0;return c-e},Xb=a=>{var b=0;a&&(b|=365);return b},M={ga:null,ia(){return M.createNode(null,
"/",16895,0)},createNode(a,b,c,d){if((c&61440)===24576||(c&61440)===4096)throw new N(63);M.ga||(M.ga={dir:{node:{la:M.$.la,ka:M.$.ka,lookup:M.$.lookup,ma:M.$.ma,rename:M.$.rename,unlink:M.$.unlink,rmdir:M.$.rmdir,readdir:M.$.readdir,symlink:M.$.symlink},stream:{fa:M.P.fa}},file:{node:{la:M.$.la,ka:M.$.ka},stream:{fa:M.P.fa,read:M.P.read,write:M.P.write,ya:M.P.ya,Aa:M.P.Aa}},link:{node:{la:M.$.la,ka:M.$.ka,readlink:M.$.readlink},stream:{}},wa:{node:{la:M.$.la,ka:M.$.ka},stream:Yb}});c=Zb(a,b,c,d);
(c.mode&61440)===16384?(c.$=M.ga.dir.node,c.P=M.ga.dir.stream,c.aa={}):(c.mode&61440)===32768?(c.$=M.ga.file.node,c.P=M.ga.file.stream,c.ba=0,c.aa=M.Ca??(M.Ca=new Uint8Array(0))):(c.mode&61440)===40960?(c.$=M.ga.link.node,c.P=M.ga.link.stream):(c.mode&61440)===8192&&(c.$=M.ga.wa.node,c.P=M.ga.wa.stream);c.atime=c.mtime=c.ctime=Date.now();a&&(a.aa[b]=c,a.atime=a.mtime=a.ctime=c.atime);return c},Ea(a){return a.aa.subarray(0,a.ba)},Da(a,b){var c=a.aa.length;c>=b||(b=Math.max(b,c*(c<1048576?2:1.125)>>>
0),c&&(b=Math.max(b,256)),c=M.Ea(a),a.aa=new Uint8Array(b),a.aa.set(c))},Oa(a,b){if(a.ba!=b){var c=a.aa;a.aa=new Uint8Array(b);a.aa.set(c.subarray(0,Math.min(b,a.ba)));a.ba=b}},$:{la(a){var b={};b.dev=(a.mode&61440)===8192?a.id:1;b.ino=a.id;b.mode=a.mode;b.nlink=1;b.uid=0;b.gid=0;b.rdev=a.rdev;(a.mode&61440)===16384?b.size=4096:(a.mode&61440)===32768?b.size=a.ba:(a.mode&61440)===40960?b.size=a.link.length:b.size=0;b.atime=new Date(a.atime);b.mtime=new Date(a.mtime);b.ctime=new Date(a.ctime);b.blksize=
4096;b.blocks=Math.ceil(b.size/b.blksize);return b},ka(a,b){for(let c of["mode","atime","mtime","ctime"])b[c]!=null&&(a[c]=b[c]);b.size!==void 0&&M.Oa(a,b.size)},lookup(){M.pa||(M.pa=new N(44),M.pa.stack="<generic error, no stack>");throw M.pa;},ma(a,b,c,d){return M.createNode(a,b,c,d)},rename(a,b,c){try{var d=$b(b,c)}catch(f){}if(d&&(a.mode&61440)===16384)for(var e in d.aa)throw new N(55);delete a.parent.aa[a.name];b.aa[c]=a;a.name=c;b.ctime=b.mtime=a.parent.ctime=a.parent.mtime=Date.now()},unlink(a,
b){delete a.aa[b];a.ctime=a.mtime=Date.now()},rmdir(a,b){var c=$b(a,b),d;for(d in c.aa)throw new N(55);delete a.aa[b];a.ctime=a.mtime=Date.now()},readdir(a){return[".","..",...Object.keys(a.aa)]},symlink(a,b,c){a=M.createNode(a,b,41471,0);a.link=c;return a},readlink(a){if((a.mode&61440)!==40960)throw new N(28);return a.link}},P:{read(a,b,c,d,e){if(e>=a.node.ba)return 0;d=Math.min(a.node.ba-e,d);b.set(a.node.aa.subarray(e,e+d),c);return d},write(a,b,c,d,e,f){b.buffer===(y(),A).buffer&&(f=!1);if(!d)return 0;
a=a.node;a.mtime=a.ctime=Date.now();f?(a.aa=b.subarray(c,c+d),a.ba=d):a.ba||e?(M.Da(a,e+d),a.aa.set(b.subarray(c,c+d),e),a.ba=Math.max(a.ba,e+d)):(a.aa=b.slice(c,c+d),a.ba=d);return d},fa(a,b,c){c===1?b+=a.position:c===2&&(a.node.mode&61440)===32768&&(b+=a.node.ba);if(b<0)throw new N(28);return b},ya(a,b,c,d,e){if((a.node.mode&61440)!==32768)throw new N(43);a=a.node.aa;if(e&2||a.buffer!==(y(),A).buffer){d=!0;Ba();e=void 0;if(!e)throw new N(48);if(a){if(c>0||c+b<a.length)a=a.subarray?a.subarray(c,
c+b):a.slice(c,c+b);(y(),A).set(a,e)}}else d=!1,e=a.byteOffset;return{gb:e,Xa:d}},Aa(a,b,c,d){M.P.write(a,b,0,d,c,!1);return 0}}},ac=[],bc=globalThis.TextDecoder&&new TextDecoder,P=(a,b=0)=>{var c=b;for(var d=c+NaN;a[c]&&!(c>=d);)++c;if(c-b>16&&a.buffer&&bc)return bc.decode(a.buffer instanceof ArrayBuffer?a.subarray(b,c):a.slice(b,c));for(d="";b<c;){var e=a[b++];if(e&128){var f=a[b++]&63;if((e&224)==192)d+=String.fromCharCode((e&31)<<6|f);else{var g=a[b++]&63;e=(e&240)==224?(e&15)<<12|f<<6|g:(e&7)<<
18|f<<12|g<<6|a[b++]&63;e<65536?d+=String.fromCharCode(e):(e-=65536,d+=String.fromCharCode(55296|e>>10,56320|e&1023))}}else d+=String.fromCharCode(e)}return d},hc=[];function ic(a,b){hc[a]={input:[],output:[],ja:b};jc(a,kc)}
var kc={open(a){var b=hc[a.node.rdev];if(!b)throw new N(43);a.tty=b;a.seekable=!1},close(a){a.tty.ja.fsync(a.tty)},fsync(a){a.tty.ja.fsync(a.tty)},read(a,b,c,d){if(!a.tty||!a.tty.ja.xa)throw new N(60);for(var e=0,f=0;f<d;f++){try{var g=a.tty.ja.xa(a.tty)}catch(m){throw new N(29);}if(g===void 0&&!e)throw new N(6);if(g===null||g===void 0)break;e++;b[c+f]=g;if(g===10)break}e&&(a.node.atime=Date.now());return e},write(a,b,c,d){if(!a.tty||!a.tty.ja.ta)throw new N(60);try{for(var e=0;e<d;e++)a.tty.ja.ta(a.tty,
b[c+e])}catch(f){throw new N(29);}d&&(a.node.mtime=a.node.ctime=Date.now());return e}},lc={xa(){a:{if(!ac.length){var a=null;if(k){var b=Buffer.alloc(256),c=0;try{c=fs.readSync(process.stdin.fd,b,0,256)}catch(d){if(d.toString().includes("EOF"))c=0;else throw d;}c>0&&(a=b.toString("utf-8",0,c))}else globalThis.window?.prompt&&(a=window.prompt("Input: "),a!==null&&(a+="\n"));if(!a){a=null;break a}b=Array(Vb(a)+1);a=Wb(a,b,0,b.length);b.length=a;ac=b}a=ac.shift()}return a},ta(a,b){b===null||b===10?(na(P(a.output)),
a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(na(P(a.output)),a.output=[])},Ha(){return{$a:25856,bb:5,Za:191,ab:35387,Ya:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},Ia(){return 0},Ja(){return[24,80]}},mc={ta(a,b){b===null||b===10?(t(P(a.output)),a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(t(P(a.output)),a.output=[])}},nc=()=>{if(k){var a=require("node:crypto");return b=>(a.randomFillSync(b),0)}return b=>(b.set(crypto.getRandomValues(new Uint8Array(b.byteLength))),
0)},oc=a=>(oc=nc())(a),pc=null,qc={},Q=[],rc=1,R=[],xa=!1,Aa=!0,N=class{name="ErrnoError";constructor(a){this.ea=a}},sc=class{shared={};node=null;get flags(){return this.shared.flags}set flags(a){this.shared.flags=a}get position(){return this.shared.position}set position(a){this.shared.position=a}},tc=class{$={};P={};na=null;listeners=null;va=0;constructor(a,b,c,d){a||=this;this.parent=a;this.ia=a.ia;this.id=rc++;this.name=b;this.mode=c;this.rdev=d;this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&
365)===365}set read(a){a?this.mode|=365:this.mode&=-366}get write(){return(this.mode&146)===146}set write(a){a?this.mode|=146:this.mode&=-147}Na(){if(this.listeners){var a;for(b of this.listeners)b.exclusive?(a||=[]).push(b):b.Ba(32);if(a){var b=(this.va||0)%a.length;this.va=b+1;a[b].Ba(32)}}}};
function S(a,b={}){if(!a)throw new N(44);b.ra??(b.ra=!0);a.charAt(0)==="/"||(a="//"+a);var c=0;a:for(;c<40;c++){a=a.split("/").filter(m=>!!m);for(var d=pc,e="/",f=0;f<a.length;f++){var g=f===a.length-1;if(g&&b.parent)break;if(a[f]!==".")if(a[f]==="..")if(e=Tb(e),d===d.parent){a=e+"/"+a.slice(f+1).join("/");c--;continue a}else d=d.parent;else{e=Sb(e+"/"+a[f]);try{d=$b(d,a[f])}catch(m){if(m?.ea===44&&g&&b.Ma)return{path:e};throw m;}!d.na||g&&!b.ra||(d=d.na.root);if((d.mode&61440)===40960&&(!g||b.qa)){if(!d.$.readlink)throw new N(52);
d=d.$.readlink(d);d.charAt(0)==="/"||(d=Tb(e)+"/"+d);a=d+"/"+a.slice(f+1).join("/");continue a}}}return{path:e,node:d}}throw new N(32);}function uc(a,b){for(var c=0,d=0;d<b.length;d++)c=(c<<5)-c+b.charCodeAt(d)|0;return(a+c>>>0)%R.length}function $b(a,b){var c=(a.mode&61440)===16384?(c=vc(a,"x"))?c:a.$.lookup?0:2:54;if(c)throw new N(c);for(c=R[uc(a.id,b)];c;c=c.La){var d=c.name;if(c.parent.id===a.id&&d===b)return c}return a.$.lookup(a,b)}
function Zb(a,b,c,d){a=new tc(a,b,c,d);b=uc(a.parent.id,a.name);a.La=R[b];return R[b]=a}function vc(a,b){return Aa?0:b.includes("r")&&!(a.mode&292)||b.includes("w")&&!(a.mode&146)||b.includes("x")&&!(a.mode&73)?2:0}function wc(a,b){if((a.mode&61440)!==16384)return 54;try{return $b(a,b),20}catch(c){}return vc(a,"wx")}function T(a){a=Q[a];if(!a)throw new N(8);return a}
function xc(a,b=-1){a=Object.assign(new sc,a);if(b==-1)a:{for(b=0;b<=4096;b++)if(!Q[b])break a;throw new N(33);}a.fd=b;return Q[b]=a}function yc(a,b=-1){a=xc(a,b);a.P?.eb?.(a);return a}function zc(a,b){var c=void 0,d=c?null:a;c??=a.$.ka;if(!c)throw new N(63);try{c(d,b)}catch(e){if(e instanceof RangeError)throw new N(22);throw e;}}var Yb={open(a){a.P=qc[a.node.rdev].P;a.P.open?.(a)},fa(){throw new N(70);}};function jc(a,b){qc[a]={P:b}}
function Ac(a,b){var c=b==="/";if(c&&pc)throw new N(10);if(!c&&b){var d=S(b,{ra:!1});b=d.path;d=d.node;if(d.na)throw new N(10);if((d.mode&61440)!==16384)throw new N(54);}b={type:a,fb:{},za:b,Ka:[]};a=a.ia(b);a.ia=b;b.root=a;c?pc=a:d&&(d.na=b,d.ia&&d.ia.Ka.push(b))}function Bc(a,b,c){var d=S(a,{parent:!0}).node;a=a&&a.match(/([^\/]+|\/)\/*$/)[1];if(!a)throw new N(28);if(a==="."||a==="..")throw new N(20);var e=wc(d,a);if(e)throw new N(e);if(!d.$.ma)throw new N(63);return d.$.ma(d,a,b,c)}
function U(a){return Bc(a,16895,0)}function Cc(a,b,c){typeof c==="undefined"&&(c=b,b=438);Bc(a,b|8192,c)}function ya(a,b){if(!Ub(a))throw new N(44);var c=S(b,{parent:!0}).node;if(!c)throw new N(44);b=b&&b.match(/([^\/]+|\/)\/*$/)[1];var d=wc(c,b);if(d)throw new N(d);if(!c.$.symlink)throw new N(63);c.$.symlink(c,b,a)}
function za(a,b,c=438){if(a==="")throw new N(44);if(typeof b==="string"){var d={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090}[b];if(typeof d==="undefined")throw Error(`Unknown file open mode: ${b}`);b=d}c=b&64?c&4095|32768:0;if(typeof a==="object")d=a;else{var e=a.endsWith("/");({node:d,path:a}=S(a,{qa:!(b&131072),Ma:!0}))}var f=!1;if(b&64)if(d){if(b&128)throw new N(20);}else{if(e)throw new N(31);d=Bc(a,c|511,0);f=!0}if(!d)throw new N(44);(d.mode&61440)===8192&&(b&=-513);if(b&65536&&(d.mode&61440)!==
16384)throw new N(54);if(!f&&(d?(d.mode&61440)===40960?a=32:(a=["r","w","rw"][b&3],b&512&&(a+="w"),a=(d.mode&61440)===16384&&(a!=="r"||b&576)?31:vc(d,a)):a=44,a))throw new N(a);if(b&512&&!f){a=d;a=typeof a==="string"?S(a,{qa:!0}).node:a;if((a.mode&61440)===16384)throw new N(31);if((a.mode&61440)!==32768)throw new N(28);if(e=vc(a,"w"))throw new N(e);zc(a,{size:0,timestamp:Date.now()})}a:{for(a=d;;){if(a===a.parent){a=a.ia.za;var g=g?a[a.length-1]!=="/"?`${a}/${g}`:a+g:a;break a}g=g?`${a.name}/${g}`:
a.name;a=a.parent}g=void 0}b=xc({node:d,path:g,flags:b&-131713,seekable:!0,position:0,P:d.P,Ua:[],error:!1});b.P.open&&b.P.open(b);f&&(c&=511,d=typeof d==="string"?S(d,{qa:!0}).node:d,zc(d,{mode:c&4095|d.mode&-4096,ctime:Date.now(),cb:!1}));return b}function Dc(a,b,c){if(a.fd===null)throw new N(8);if(!a.seekable||!a.P.fa)throw new N(70);if(c!=0&&c!=1&&c!=2)throw new N(28);a.position=a.P.fa(a,b,c);a.Ua=[]}
function Ec(a,b,c,d){var e=void 0;if(d<0||e<0)throw new N(28);if(a.fd===null)throw new N(8);if((a.flags&2097155)===0)throw new N(8);if((a.node.mode&61440)===16384)throw new N(31);if(!a.P.write)throw new N(28);a.seekable&&a.flags&1024&&Dc(a,0,2);var f=typeof e!=="undefined";if(!f)e=a.position;else if(!a.seekable)throw new N(70);b=a.P.write(a,b,c,d,e,void 0);f||(a.position+=b);return b}
function Fc(){U("/dev");jc(259,{read:()=>0,write:(d,e,f,g)=>g,fa:()=>0});Cc("/dev/null",259);ic(1280,lc);ic(1536,mc);Cc("/dev/tty",1280);Cc("/dev/tty1",1536);var a=new Uint8Array(1024),b=0,c=()=>{b||(oc(a),b=a.byteLength);return a[--b]};Gc("random",c);Gc("urandom",c);U("/dev/shm");U("/dev/shm/tmp")}
function Hc(){U("/proc");var a=U("/proc/self");U("/proc/self/fd");Ac({ia(){var b=Zb(a,"fd",16895,73);b.P={fa:M.P.fa};b.$={lookup(c,d){c=+d;var e=T(c);c={parent:null,ia:{za:"fake"},$:{readlink:()=>e.path},id:c+1};return c.parent=c},readdir(){return Array.from(Q.entries()).filter(([,c])=>c).map(([c])=>c.toString())}};return b}},"/proc/self/fd")}
function Gc(a,b){a=Sb("/dev/"+a);var c=Xb(!!b);Ic??=64;var d=Ic++<<8|0;jc(d,{open(e){e.seekable=!1},close(){},read(e,f,g,m){for(var q=0,n=0;n<m;n++){try{var u=b()}catch(O){throw new N(29);}if(u===void 0&&!q)throw new N(6);if(u===null||u===void 0)break;q++;f[g+n]=u}q&&(e.node.atime=Date.now());return q},write(e,f,g,m){for(var q=0;q<m;q++)try{(void 0)(f[g+q])}catch(n){throw new N(29);}m&&(e.node.mtime=e.node.ctime=Date.now());return q}});Cc(a,c,d)}
var Ic,V={},ua,B,Jc={},Kc=a=>{var b=a>=1024&&a<1221428;if(b){var c=Jc[a];if(c!=null)return c}c=a?P((y(),B),a):"";b&&(Jc[a]=c);return c},Lc=18,W=void 0,X=()=>{var a=(y(),C)[+W>>2];W+=4;return a};
function Ja(a,b,c){if(l)return J(3,0,1,a,b,c);W=c;try{var d=T(a);switch(b){case 0:var e=X();if(e<0)break;for(;Q[e];)e++;return yc(d,e).fd;case 1:case 2:return 0;case 3:return d.flags;case 4:return e=X(),d.flags=d.flags&-289793|e&289792,0;case 12:return e=X(),(y(),ua)[e+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(f){if(typeof V==="undefined"||f.name!=="ErrnoError")throw f;return-f.ea}}
function Ka(a,b,c){if(l)return J(4,0,1,a,b,c);W=c;try{var d=T(a);switch(b){case 21509:return d.tty?0:-59;case 21505:if(!d.tty)return-59;if(d.tty.ja.Ha){a=[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];var e=X();(y(),C)[e>>2]=25856;(y(),C)[e+4>>2]=5;(y(),C)[e+8>>2]=191;(y(),C)[e+12>>2]=35387;for(var f=0;f<32;f++)(y(),A)[e+f+17]=a[f]||0}return 0;case 21510:case 21511:case 21512:return d.tty?0:-59;case 21506:case 21507:case 21508:if(!d.tty)return-59;if(d.tty.ja.Ia)for(e=
X(),y(),y(),y(),y(),a=[],f=0;f<32;f++)a.push((y(),A)[e+f+17]);return 0;case 21519:if(!d.tty)return-59;e=X();return(y(),C)[e>>2]=0;case 21520:return d.tty?-28:-59;case 21537:case 21531:e=X();if(!d.P.Ga)throw new N(59);return d.P.Ga(d,b,e);case 21523:if(!d.tty)return-59;d.tty.ja.Ja&&(f=[24,80],e=X(),(y(),ua)[e>>1]=f[0],(y(),ua)[e+2>>1]=f[1]);return 0;case 21524:return d.tty?0:-59;case 21515:return d.tty?0:-59;default:return-28}}catch(g){if(typeof V==="undefined"||g.name!=="ErrnoError")throw g;return-g.ea}}
function La(a,b,c,d){if(l)return J(5,0,1,a,b,c,d);W=d;try{b=Kc(b);var e=b;if(e.charAt(0)==="/")b=e;else{var f=a===-100?"/":T(a).path;if(e.length==0)throw new N(44);b=f+"/"+e}var g=d?X():0;c&64&&(g&=~Lc);return za(b,c,g).fd}catch(m){if(typeof V==="undefined"||m.name!=="ErrnoError")throw m;return-m.ea}}
var Ma=()=>Ba(""),Na=a=>{var b=!aa;try{Atomics.wait((y(),C),0,0,0),b=!0}catch(c){}pb(a,!h,1,b,65536,!1);Mb()},Oa=(a,b)=>{a==b?setTimeout(Hb):l?postMessage({ua:a,da:4}):(a=L[a])&&a.postMessage({da:4})},Mc=[],Pa=(a,b,c,d,e,f,g)=>{Mc.length=0;c=e>>3;for(d=e+d>>3;c<d;){var m;(y(),E)[c++]?m=(y(),E)[c++]:m=(y(),va)[c++];Mc.push(m)}a=(b?Nc[b]:Oc[a])(...Mc);if(f)Promise.resolve(a).then(q=>rb(f,g,q,!0),()=>rb(f,g,0,!1));else return a},Qa=()=>{I=0},Ra=a=>{l?postMessage({da:6,Sa:a}):Lb(L[a])},Ta=a=>{k&&(a=L[a],
a.ref(),a.Ra=1)},Y=new Map,Pc=performance.timeOrigin,$a=()=>Pc+performance.now();function Ua(a,b){if(l)return J(6,0,1,a,b);Y.has(a)&&(clearTimeout(Y.get(a)),Y.delete(a));if(!b)return 0;b=setTimeout(()=>{Y.delete(a);Fb(vb,a,Pc+performance.now())},b);Y.set(a,b);return 0}
var Z=(a,b,c)=>Wb(a,(y(),B),b,c),Va=(a,b,c,d)=>{var e=(new Date).getFullYear(),f=(new Date(e,0,1)).getTimezoneOffset();e=(new Date(e,6,1)).getTimezoneOffset();var g=Math.max(f,e);(y(),D)[a>>2]=g*60;(y(),C)[b>>2]=Number(f!=e);b=m=>{var q=Math.abs(m);return`UTC${m>=0?"-":"+"}${String(Math.floor(q/60)).padStart(2,"0")}${String(q%60).padStart(2,"0")}`};a=b(f);b=b(e);e<f?(Z(a,c,17),Z(b,d,17)):(Z(a,d,17),Z(b,c,17))};
function Wa(a,b,c){if(!(a>=0&&a<=3))return 28;a=Math.round((a===0?Date.now():Pc+performance.now())*1E6);(y(),E)[c>>3]=BigInt(a);return 0}
var Qc=[],Xa=(a,b,c)=>{Qc.length=0;for(var d;d=(y(),B)[b++];){var e=d!=105;e&=d!=112;c+=e&&c%8?4:0;Qc.push(d==112?(y(),D)[c>>2]:d==106?(y(),E)[c>>3]:d==105?(y(),C)[c>>2]:(y(),va)[c>>3]);c+=e?8:4}return l?J(0,a,0,...Qc):Nc[a](...Qc)},Rc,Ya=()=>{if(!k&&!h){var a="Blocking on the main thread is very dangerous, see https://emscripten.org/docs/porting/pthreads.html#blocking-on-the-main-browser-thread";Rc||={};Rc[a]||(Rc[a]=1,k&&(a="warning: "+a),t(a));Ba("Blocking on the main thread is not allowed by default. See https://emscripten.org/docs/porting/pthreads.html#blocking-on-the-main-browser-thread")}},
Za=()=>{I+=1;throw"unwind";},ab=()=>k?require("node:os").cpus().length:navigator.hardwareConcurrency,bb=a=>{var b=(y(),B).length;a>>>=0;if(a<=b||a>2147483648)return!1;for(var c=1;c<=4;c*=2){var d=b*(1+.2/c);d=Math.min(d,a+100663296);a:{d=(Math.min(2147483648,Math.ceil(Math.max(a,d)/65536)*65536)-z.buffer.byteLength+65535)/65536|0;try{z.grow(d);pa();var e=1;break a}catch(f){}e=void 0}if(e)return!0}return!1},Sc={},Uc=()=>{if(!Tc){var a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",
LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:ea},b;for(b in Sc)Sc[b]===void 0?delete a[b]:a[b]=Sc[b];var c=[];for(b in a)c.push(`${b}=${a[b]}`);Tc=c}return Tc},Tc;function db(a,b){if(l)return J(7,0,1,a,b);var c=0,d=0,e;for(e of Uc()){var f=b+c;(y(),D)[a+d>>2]=f;c+=Z(e,f,Infinity)+1;d+=4}return 0}function eb(a,b){if(l)return J(8,0,1,a,b);var c=Uc();(y(),D)[a>>2]=c.length;a=0;for(var d of c)a+=Vb(d)+1;(y(),D)[b>>2]=a;return 0}
function gb(a){if(l)return J(9,0,1,a);try{var b=T(a);if(b.fd===null)throw new N(8);b.sa&&(b.sa=null);b.node?.Na();try{b.P.close&&b.P.close(b)}catch(c){throw c;}finally{Q[b.fd]=null}b.fd=null;return 0}catch(c){if(typeof V==="undefined"||c.name!=="ErrnoError")throw c;return c.ea}}
function hb(a,b,c,d){if(l)return J(10,0,1,a,b,c,d);try{a:{var e=T(a);a=b;for(var f,g=b=0;g<c;g++){var m=(y(),D)[a>>2],q=(y(),D)[a+4>>2];a+=8;try{var n=e,u=(y(),A),O=m,cc=q,qa=f;if(cc<0||qa<0)throw new N(28);if(n.fd===null)throw new N(8);if((n.flags&2097155)===1)throw new N(8);if((n.node.mode&61440)===16384)throw new N(31);if(!n.P.read)throw new N(28);var dc=typeof qa!=="undefined";if(!dc)qa=n.position;else if(!n.seekable)throw new N(70);var ec=n.P.read(n,u,O,cc,qa);dc||(n.position+=ec);var ra=ec}catch(G){if(b>
0&&G instanceof N&&(G.ea==6||G.ea==6))break;throw G;}if(ra<0){var fc=-1;break a}b+=ra;if(ra<q)break;typeof f!=="undefined"&&(f+=ra)}fc=b}(y(),D)[d>>2]=fc;return 0}catch(G){if(typeof V==="undefined"||G.name!=="ErrnoError")throw G;return G.ea}}
function ib(a,b,c,d){if(l)return J(11,0,1,a,b,c,d);b=b<-9007199254740992||b>9007199254740992?NaN:Number(b);try{if(isNaN(b))return 22;var e=T(a);Dc(e,b,c);(y(),E)[d>>3]=BigInt(e.position);e.sa&&!b&&c===0&&(e.sa=null);return 0}catch(f){if(typeof V==="undefined"||f.name!=="ErrnoError")throw f;return f.ea}}
function jb(a,b,c,d){if(l)return J(12,0,1,a,b,c,d);try{var e=T(a);a=b;if(c==1)var f=Ec(e,(y(),A),(y(),D)[a>>2],(y(),D)[a+4>>2]);else{for(var g=b=0,m=a;g<c;g++,m+=8)b+=(y(),D)[m+4>>2];var q=new Uint8Array(b);for(g=m=0;g<c;g++,a+=8){var n=(y(),D)[a>>2],u=(y(),D)[a+4>>2];q.set((y(),B).subarray(n,n+u),m);m+=u}f=Ec(e,q,0,b)}(y(),D)[d>>2]=f;return 0}catch(O){if(typeof V==="undefined"||O.name!=="ErrnoError")throw O;return O.ea}}var Vc=a=>{var b=Vb(a)+1,c=H(b);Z(a,c,b);return c};
l||(R.length=4096,Ac(M,"/"),U("/tmp"),U("/home"),U("/home/web_user"),Fc(),Hc());l||(Module.wasmMemory?z=Module.wasmMemory:z=new WebAssembly.Memory({initial:2048,maximum:32768,shared:!0}),pa());Module.print&&(na=Module.print);Module.printErr&&(t=Module.printErr);Module.wasmBinary&&(v=Module.wasmBinary);
Module.ccall=(a,b,c,d)=>{var e={string:n=>{var u=0;n!==null&&n!==void 0&&n!==0&&(u=Vc(n));return u},array:n=>{var u=H(n.length);(y(),A).set(n,u);return u}};a=Module["_"+a];var f=[],g=0;if(d)for(var m=0;m<d.length;m++){var q=e[c[m]];q?(g||=zb(),f[m]=q(d[m])):f[m]=d[m]}c=a(...f);return c=function(n){g&&yb(g);return b==="string"?Kc(n):b==="boolean"?!!n:n}(c)};
var Oc=[Eb,kb,Qb,Ja,Ka,La,Ua,db,eb,gb,hb,ib,jb],Nc={1222756:()=>{try{Module.onDoneSearching()}catch(a){}}},nb,ob,pb,qb,rb,sb,tb,ub,vb,wb,xb,yb,H,zb,Ab,Ha,Wc;
if(l){var Xc=!1;self.onunhandledrejection=b=>{throw b.reason||b;};function a(b){try{var c=b.data,d=c.da;if(d==1){let e=[];self.onmessage=f=>e.push(f);Wc=()=>{postMessage({da:3});for(let f of e)a(f);self.onmessage=a};for(let f of c.Fa)if(!Module[f]||Module[f].proxy)Module[f]=(...g)=>{postMessage({da:9,handler:f,args:g})},f=="print"&&(na=Module[f]),f=="printErr"&&(t=Module[f]);z=c.Va;pa();w=c.Wa;lb();Yc();Wc()}else if(d==2){Nb(c.ha);pb(c.ha,0,0,1,0,0);Mb();Sa(c.ha);Xc||=!0;try{Pb(c.Qa,c.oa)}catch(e){if(e!=
"unwind")throw e;}}else d==4?Xc&&Hb():d&&(t(`worker: received unknown command ${d}`),t(c))}catch(e){throw ta&&qb(),e;}}self.onmessage=a}function Zc(a=[]){var b=ob;I+=1;a.unshift(ea);var c=a.length,d=H((c+1)*4),e=d,f;for(f of a)(y(),D)[e>>2]=Vc(f),e+=4;(y(),D)[e>>2]=0;try{var g=b(c,d);fb(g,!0)}catch(m){Cb(m)}}async function Yc(){var a=da;l?wa():oa||(wa(),Zc(a))}var F;l||(F=await (lb()),await (Yc()));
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
