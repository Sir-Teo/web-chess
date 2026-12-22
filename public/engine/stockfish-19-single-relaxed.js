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

var IS_ASYNCIFY = 1;
var enginePartsCount = 0;
var isASMEngine = 0;
var engineTotalBytes=728657;

var Stockfish;
function INIT_ENGINE() {
var Stockfish=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var Module=moduleArg;var aa=!!globalThis.window,ba=!!globalThis.WorkerGlobalScope,h=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";
typeof global!=="undefined"&&Object.prototype.toString.call(global.process)==="[object process]"&&typeof fetch!=="undefined"&&(typeof XMLHttpRequest==="undefined"&&(global.XMLHttpRequest=function(){var a,b={readyState:0,status:0,onerror:null,onreadystatechange:null,onload:null,open:function(c,d){a=d},send:function(){require("fs").readFile(a,function(c,d){b.readyState=4;c?(console.error(c),b.status=404,b.onerror(c)):(b.status=200,b.response=d,b.onreadystatechange(),b.onload())})}};return b}),fetch=
null);Module.print=function(a){Module.listener?Module.listener(a):console.log(a)};Module.printErr=function(a){Module.listener?Module.listener(a):console.error(a)};Module.terminate=function(){typeof PThread!=="undefined"&&PThread.Ka()};
typeof ENVIRONMENT_IS_PTHREAD!=="undefined"&&ENVIRONMENT_IS_PTHREAD||(Module.preRun=[].concat(Module.preRun||[],function(){ca();Promise.resolve(globalThis.stockfishNetwork).then(function(a){globalThis.stockfishNetwork=null;if(!a)throw Error("No network was given to the engine.");k.set(new Uint8Array(a),da(a.byteLength));p--;p||ea()}).catch(function(a){setTimeout(function(){throw a;},1)})}));var fa=[],ia="./this.program",r=(a,b)=>{throw b;};
typeof __filename!=="undefined"?_scriptName=__filename:ba&&(_scriptName=self.location.href);var u="",ja,v;
if(h){var fs=require("node:fs");u=__dirname+"/";v=a=>{a=ka(a)?new URL(a):a;return fs.readFileSync(a)};ja=async a=>{a=ka(a)?new URL(a):a;return fs.readFileSync(a,void 0)};process.argv.length>1&&(ia=process.argv[1].replace(/\\/g,"/"));fa=process.argv.slice(2);r=(a,b)=>{process.exitCode=a;throw b;}}else if(aa||ba){try{u=(new URL(".",_scriptName)).href}catch{}ba&&(v=a=>{var b=new XMLHttpRequest;b.open("GET",a,!1);b.responseType="arraybuffer";b.send(null);return new Uint8Array(b.response)});ja=async a=>
{a=await fetch(a,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw Error(a.status+" : "+a.url);}}var la=console.log.bind(console),w=console.error.bind(console),y,z=!1,ka=a=>a.startsWith("file://");function ma(){if(!A?.buffer?.resizable){var a=B.buffer;A=new Int8Array(a);D=new Int16Array(a);k=new Uint8Array(a);E=new Int32Array(a);F=new Uint32Array(a);na=new Float64Array(a);G=new BigInt64Array(a)}}
function H(a){a=`Aborted(${a})`;w(a);z=!0;throw new WebAssembly.RuntimeError(a+". Build with -sASSERTIONS for more info.");}var oa;async function pa(a){if(!y)try{return await ja(a)}catch{}if(a==oa&&y)a=new Uint8Array(y);else if(v)a=v(a);else throw"both async and sync fetching of the wasm failed";return a}async function qa(a,b){try{var c=await pa(a);return await WebAssembly.instantiate(c,b)}catch(d){w(`failed to asynchronously prepare wasm: ${d}`),H(d)}}
async function ra(a){var b=oa;if(!y&&!h)try{var c=fetch(b,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(c,a)}catch(d){w(`wasm streaming compile failed: ${d}`),w("falling back to ArrayBuffer instantiation")}return qa(b,a)}class I{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`;this.status=a}}
var A,sa=[],ta=(a,b)=>{for(var c=0,d=a.length-1;d>=0;d--){var e=a[d];e==="."?a.splice(d,1):e===".."?(a.splice(d,1),c++):c&&(a.splice(d,1),c--)}if(b)for(;c;c--)a.unshift("..");return a},ua=a=>{var b=a.charAt(0)==="/",c=a.slice(-1)==="/";(a=ta(a.split("/").filter(d=>!!d),!b).join("/"))||b||(a=".");a&&c&&(a+="/");return(b?"/":"")+a},va=a=>{var b=/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(a).slice(1);a=b[0];b=b[1];if(!a&&!b)return".";b&&=b.slice(0,-1);return a+b},wa=(...a)=>
{for(var b="",c=!1,d=a.length-1;d>=-1&&!c;d--){c=d>=0?a[d]:"/";if(typeof c!=="string")throw new TypeError("Arguments to path.resolve must be strings");if(!c)return"";b=c+"/"+b;c=c.charAt(0)==="/"}b=ta(b.split("/").filter(e=>!!e),!c).join("/");return(c?"/":"")+b||"."},xa=null,ea=null,ya=async()=>xa,p=0,ca=()=>{p||(xa=new Promise(a=>ea=a));p++},za=a=>{for(var b=0,c=0;c<a.length;++c){var d=a.codePointAt(c);d<=127?b++:d<=2047?b+=2:d<=65535?b+=3:(b+=4,c++)}return b},J=(a,b,c,d)=>{if(!(d>0))return 0;var e=
c;d=c+d-1;for(var f=0;f<a.length;++f){var g=a.codePointAt(f);if(g<=127){if(c>=d)break;b[c++]=g}else if(g<=2047){if(c+1>=d)break;b[c++]=192|g>>6;b[c++]=128|g&63}else if(g<=65535){if(c+2>=d)break;b[c++]=224|g>>12;b[c++]=128|g>>6&63;b[c++]=128|g&63}else{if(c+3>=d)break;b[c++]=240|g>>18;b[c++]=128|g>>12&63;b[c++]=128|g>>6&63;b[c++]=128|g&63;f++}}b[c]=0;return c-e},Aa=a=>{var b=0;a&&(b|=365);return b},K={O:null,R(){return K.createNode(null,"/",16895,0)},createNode(a,b,c,d){if((c&61440)===24576||(c&61440)===
4096)throw new L(63);K.O||(K.O={dir:{node:{U:K.H.U,T:K.H.T,lookup:K.H.lookup,V:K.H.V,rename:K.H.rename,unlink:K.H.unlink,rmdir:K.H.rmdir,readdir:K.H.readdir,symlink:K.H.symlink},stream:{N:K.G.N}},file:{node:{U:K.H.U,T:K.H.T},stream:{N:K.G.N,read:K.G.read,write:K.G.write,ia:K.G.ia,ka:K.G.ka}},link:{node:{U:K.H.U,T:K.H.T,readlink:K.H.readlink},stream:{}},ga:{node:{U:K.H.U,T:K.H.T},stream:Ba}});c=Ca(a,b,c,d);(c.mode&61440)===16384?(c.H=K.O.dir.node,c.G=K.O.dir.stream,c.J={}):(c.mode&61440)===32768?(c.H=
K.O.file.node,c.G=K.O.file.stream,c.K=0,c.J=K.ma??(K.ma=new Uint8Array(0))):(c.mode&61440)===40960?(c.H=K.O.link.node,c.G=K.O.link.stream):(c.mode&61440)===8192&&(c.H=K.O.ga.node,c.G=K.O.ga.stream);c.atime=c.mtime=c.ctime=Date.now();a&&(a.J[b]=c,a.atime=a.mtime=a.ctime=c.atime);return c},pa(a){return a.J.subarray(0,a.K)},na(a,b){var c=a.J.length;c>=b||(b=Math.max(b,c*(c<1048576?2:1.125)>>>0),c&&(b=Math.max(b,256)),c=K.pa(a),a.J=new Uint8Array(b),a.J.set(c))},ya(a,b){if(a.K!=b){var c=a.J;a.J=new Uint8Array(b);
a.J.set(c.subarray(0,Math.min(b,a.K)));a.K=b}},H:{U(a){var b={};b.dev=(a.mode&61440)===8192?a.id:1;b.ino=a.id;b.mode=a.mode;b.nlink=1;b.uid=0;b.gid=0;b.rdev=a.rdev;(a.mode&61440)===16384?b.size=4096:(a.mode&61440)===32768?b.size=a.K:(a.mode&61440)===40960?b.size=a.link.length:b.size=0;b.atime=new Date(a.atime);b.mtime=new Date(a.mtime);b.ctime=new Date(a.ctime);b.blksize=4096;b.blocks=Math.ceil(b.size/b.blksize);return b},T(a,b){for(let c of["mode","atime","mtime","ctime"])b[c]!=null&&(a[c]=b[c]);
b.size!==void 0&&K.ya(a,b.size)},lookup(){K.X||(K.X=new L(44),K.X.stack="<generic error, no stack>");throw K.X;},V(a,b,c,d){return K.createNode(a,b,c,d)},rename(a,b,c){try{var d=M(b,c)}catch(f){}if(d&&(a.mode&61440)===16384)for(var e in d.J)throw new L(55);delete a.parent.J[a.name];b.J[c]=a;a.name=c;b.ctime=b.mtime=a.parent.ctime=a.parent.mtime=Date.now()},unlink(a,b){delete a.J[b];a.ctime=a.mtime=Date.now()},rmdir(a,b){var c=M(a,b),d;for(d in c.J)throw new L(55);delete a.J[b];a.ctime=a.mtime=Date.now()},
readdir(a){return[".","..",...Object.keys(a.J)]},symlink(a,b,c){a=K.createNode(a,b,41471,0);a.link=c;return a},readlink(a){if((a.mode&61440)!==40960)throw new L(28);return a.link}},G:{read(a,b,c,d,e){if(e>=a.node.K)return 0;d=Math.min(a.node.K-e,d);b.set(a.node.J.subarray(e,e+d),c);return d},write(a,b,c,d,e,f){b.buffer===A.buffer&&(f=!1);if(!d)return 0;a=a.node;a.mtime=a.ctime=Date.now();f?(a.J=b.subarray(c,c+d),a.K=d):a.K||e?(K.na(a,e+d),a.J.set(b.subarray(c,c+d),e),a.K=Math.max(a.K,e+d)):(a.J=b.slice(c,
c+d),a.K=d);return d},N(a,b,c){c===1?b+=a.position:c===2&&(a.node.mode&61440)===32768&&(b+=a.node.K);if(b<0)throw new L(28);return b},ia(a,b,c,d,e){if((a.node.mode&61440)!==32768)throw new L(43);a=a.node.J;if(e&2||a.buffer!==A.buffer){d=!0;H();e=void 0;if(!e)throw new L(48);if(a){if(c>0||c+b<a.length)a=a.subarray?a.subarray(c,c+b):a.slice(c,c+b);A.set(a,e)}}else d=!1,e=a.byteOffset;return{Ja:e,Aa:d}},ka(a,b,c,d){K.G.write(a,b,0,d,c,!1);return 0}}},Da=[],Ea=globalThis.TextDecoder&&new TextDecoder,
N=(a,b=0)=>{var c=b;for(var d=c+NaN;a[c]&&!(c>=d);)++c;if(c-b>16&&a.buffer&&Ea)return Ea.decode(a.subarray(b,c));for(d="";b<c;){var e=a[b++];if(e&128){var f=a[b++]&63;if((e&224)==192)d+=String.fromCharCode((e&31)<<6|f);else{var g=a[b++]&63;e=(e&240)==224?(e&15)<<12|f<<6|g:(e&7)<<18|f<<12|g<<6|a[b++]&63;e<65536?d+=String.fromCharCode(e):(e-=65536,d+=String.fromCharCode(55296|e>>10,56320|e&1023))}}else d+=String.fromCharCode(e)}return d},Fa=[];
function Ga(a,b){Fa[a]={input:[],output:[],S:b};Ha(a,Ia)}
var Ia={open(a){var b=Fa[a.node.rdev];if(!b)throw new L(43);a.tty=b;a.seekable=!1},close(a){a.tty.S.fsync(a.tty)},fsync(a){a.tty.S.fsync(a.tty)},read(a,b,c,d){if(!a.tty||!a.tty.S.ha)throw new L(60);for(var e=0,f=0;f<d;f++){try{var g=a.tty.S.ha(a.tty)}catch(l){throw new L(29);}if(g===void 0&&!e)throw new L(6);if(g===null||g===void 0)break;e++;b[c+f]=g;if(g===10)break}e&&(a.node.atime=Date.now());return e},write(a,b,c,d){if(!a.tty||!a.tty.S.ea)throw new L(60);try{for(var e=0;e<d;e++)a.tty.S.ea(a.tty,
b[c+e])}catch(f){throw new L(29);}d&&(a.node.mtime=a.node.ctime=Date.now());return e}},Ja={ha(){a:{if(!Da.length){var a=null;if(h){var b=Buffer.alloc(256),c=0;try{c=fs.readSync(process.stdin.fd,b,0,256)}catch(d){if(d.toString().includes("EOF"))c=0;else throw d;}c>0&&(a=b.toString("utf-8",0,c))}else globalThis.window?.prompt&&(a=window.prompt("Input: "),a!==null&&(a+="\n"));if(!a){a=null;break a}b=Array(za(a)+1);a=J(a,b,0,b.length);b.length=a;Da=b}a=Da.shift()}return a},ea(a,b){b===null||b===10?(la(N(a.output)),
a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(la(N(a.output)),a.output=[])},ra(){return{Da:25856,Fa:5,Ca:191,Ea:35387,Ba:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},sa(){return 0},ta(){return[24,80]}},Ka={ea(a,b){b===null||b===10?(w(N(a.output)),a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(w(N(a.output)),a.output=[])}},La=()=>{if(h){var a=require("node:crypto");return b=>(a.randomFillSync(b),0)}return b=>(crypto.getRandomValues(b),
0)},Ma=a=>(Ma=La())(a),Na=null,Oa={},O=[],Pa=1,P=[],Qa=!1,Ra=!0,L=class{name="ErrnoError";constructor(a){this.M=a}},Sa=class{shared={};node=null;get flags(){return this.shared.flags}set flags(a){this.shared.flags=a}get position(){return this.shared.position}set position(a){this.shared.position=a}},Ta=class{H={};G={};W=null;listeners=null;fa=0;constructor(a,b,c,d){a||=this;this.parent=a;this.R=a.R;this.id=Pa++;this.name=b;this.mode=c;this.rdev=d;this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&
365)===365}set read(a){a?this.mode|=365:this.mode&=-366}get write(){return(this.mode&146)===146}set write(a){a?this.mode|=146:this.mode&=-147}xa(){if(this.listeners){var a;for(b of this.listeners)b.exclusive?(a||=[]).push(b):b.la(32);if(a){var b=(this.fa||0)%a.length;this.fa=b+1;a[b].la(32)}}}};
function Q(a,b={}){if(!a)throw new L(44);b.Z??(b.Z=!0);a.charAt(0)==="/"||(a="//"+a);var c=0;a:for(;c<40;c++){a=a.split("/").filter(l=>!!l);for(var d=Na,e="/",f=0;f<a.length;f++){var g=f===a.length-1;if(g&&b.parent)break;if(a[f]!==".")if(a[f]==="..")if(e=va(e),d===d.parent){a=e+"/"+a.slice(f+1).join("/");c--;continue a}else d=d.parent;else{e=ua(e+"/"+a[f]);try{d=M(d,a[f])}catch(l){if(l?.M===44&&g&&b.wa)return{path:e};throw l;}!d.W||g&&!b.Z||(d=d.W.root);if((d.mode&61440)===40960&&(!g||b.Y)){if(!d.H.readlink)throw new L(52);
d=d.H.readlink(d);d.charAt(0)==="/"||(d=va(e)+"/"+d);a=d+"/"+a.slice(f+1).join("/");continue a}}}return{path:e,node:d}}throw new L(32);}function Ua(a,b){for(var c=0,d=0;d<b.length;d++)c=(c<<5)-c+b.charCodeAt(d)|0;return(a+c>>>0)%P.length}function M(a,b){var c=(a.mode&61440)===16384?(c=Va(a,"x"))?c:a.H.lookup?0:2:54;if(c)throw new L(c);for(c=P[Ua(a.id,b)];c;c=c.va){var d=c.name;if(c.parent.id===a.id&&d===b)return c}return a.H.lookup(a,b)}
function Ca(a,b,c,d){a=new Ta(a,b,c,d);b=Ua(a.parent.id,a.name);a.va=P[b];return P[b]=a}function Va(a,b){return Ra?0:b.includes("r")&&!(a.mode&292)||b.includes("w")&&!(a.mode&146)||b.includes("x")&&!(a.mode&73)?2:0}function Wa(a,b){if((a.mode&61440)!==16384)return 54;try{return M(a,b),20}catch(c){}return Va(a,"wx")}function R(a){a=O[a];if(!a)throw new L(8);return a}
function Xa(a,b=-1){a=Object.assign(new Sa,a);if(b==-1)a:{for(b=0;b<=4096;b++)if(!O[b])break a;throw new L(33);}a.fd=b;return O[b]=a}function Ya(a,b=-1){a=Xa(a,b);a.G?.Ha?.(a);return a}function Za(a,b){var c=void 0,d=c?null:a;c??=a.H.T;if(!c)throw new L(63);try{c(d,b)}catch(e){if(e instanceof RangeError)throw new L(22);throw e;}}var Ba={open(a){a.G=Oa[a.node.rdev].G;a.G.open?.(a)},N(){throw new L(70);}};function Ha(a,b){Oa[a]={G:b}}
function $a(a,b){var c=b==="/";if(c&&Na)throw new L(10);if(!c&&b){var d=Q(b,{Z:!1});b=d.path;d=d.node;if(d.W)throw new L(10);if((d.mode&61440)!==16384)throw new L(54);}b={type:a,Ia:{},ja:b,ua:[]};a=a.R(b);a.R=b;b.root=a;c?Na=a:d&&(d.W=b,d.R&&d.R.ua.push(b))}function ab(a,b,c){var d=Q(a,{parent:!0}).node;a=a&&a.match(/([^\/]+|\/)\/*$/)[1];if(!a)throw new L(28);if(a==="."||a==="..")throw new L(20);var e=Wa(d,a);if(e)throw new L(e);if(!d.H.V)throw new L(63);return d.H.V(d,a,b,c)}
function S(a){return ab(a,16895,0)}function bb(a,b,c){typeof c==="undefined"&&(c=b,b=438);ab(a,b|8192,c)}function cb(a,b){if(!wa(a))throw new L(44);var c=Q(b,{parent:!0}).node;if(!c)throw new L(44);b=b&&b.match(/([^\/]+|\/)\/*$/)[1];var d=Wa(c,b);if(d)throw new L(d);if(!c.H.symlink)throw new L(63);c.H.symlink(c,b,a)}
function db(a,b,c=438){if(a==="")throw new L(44);if(typeof b==="string"){var d={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090}[b];if(typeof d==="undefined")throw Error(`Unknown file open mode: ${b}`);b=d}c=b&64?c&4095|32768:0;if(typeof a==="object")d=a;else{var e=a.endsWith("/");({node:d,path:a}=Q(a,{Y:!(b&131072),wa:!0}))}var f=!1;if(b&64)if(d){if(b&128)throw new L(20);}else{if(e)throw new L(31);d=ab(a,c|511,0);f=!0}if(!d)throw new L(44);(d.mode&61440)===8192&&(b&=-513);if(b&65536&&(d.mode&61440)!==
16384)throw new L(54);if(!f&&(d?(d.mode&61440)===40960?a=32:(a=["r","w","rw"][b&3],b&512&&(a+="w"),a=(d.mode&61440)===16384&&(a!=="r"||b&576)?31:Va(d,a)):a=44,a))throw new L(a);if(b&512&&!f){a=d;a=typeof a==="string"?Q(a,{Y:!0}).node:a;if((a.mode&61440)===16384)throw new L(31);if((a.mode&61440)!==32768)throw new L(28);if(e=Va(a,"w"))throw new L(e);Za(a,{size:0,timestamp:Date.now()})}a:{for(a=d;;){if(a===a.parent){a=a.R.ja;var g=g?a[a.length-1]!=="/"?`${a}/${g}`:a+g:a;break a}g=g?`${a.name}/${g}`:
a.name;a=a.parent}g=void 0}b=Xa({node:d,path:g,flags:b&-131713,seekable:!0,position:0,G:d.G,za:[],error:!1});b.G.open&&b.G.open(b);f&&(c&=511,d=typeof d==="string"?Q(d,{Y:!0}).node:d,Za(d,{mode:c&4095|d.mode&-4096,ctime:Date.now(),Ga:!1}));return b}function eb(a,b,c){if(a.fd===null)throw new L(8);if(!a.seekable||!a.G.N)throw new L(70);if(c!=0&&c!=1&&c!=2)throw new L(28);a.position=a.G.N(a,b,c);a.za=[]}
function fb(a,b,c,d){var e=void 0;if(d<0||e<0)throw new L(28);if(a.fd===null)throw new L(8);if((a.flags&2097155)===0)throw new L(8);if((a.node.mode&61440)===16384)throw new L(31);if(!a.G.write)throw new L(28);a.seekable&&a.flags&1024&&eb(a,0,2);var f=typeof e!=="undefined";if(!f)e=a.position;else if(!a.seekable)throw new L(70);b=a.G.write(a,b,c,d,e,void 0);f||(a.position+=b);return b}
function gb(a,b){a=ua("/dev/"+a);var c=Aa(!!b);hb??=64;var d=hb++<<8|0;Ha(d,{open(e){e.seekable=!1},close(){},read(e,f,g,l){for(var n=0,m=0;m<l;m++){try{var t=b()}catch(q){throw new L(29);}if(t===void 0&&!n)throw new L(6);if(t===null||t===void 0)break;n++;f[g+m]=t}n&&(e.node.atime=Date.now());return n},write(e,f,g,l){for(var n=0;n<l;n++)try{(void 0)(f[g+n])}catch(m){throw new L(29);}l&&(e.node.mtime=e.node.ctime=Date.now());return n}});bb(a,c,d)}
var hb,T={},D,E,G,F,k,ib={},jb=a=>{var b=a>=1024&&a<127544;if(b){var c=ib[a];if(c!=null)return c}c=a?N(k,a):"";b&&(ib[a]=c);return c},U=void 0,V=()=>{var a=E[+U>>2];U+=4;return a},kb=(a,...b)=>{if(!z)try{return a(...b)}catch(c){c instanceof I||c=="unwind"||r(1,c)}finally{}},W=new Map,na,lb=[],mb=a=>{try{a()}catch(b){H(b)}};
function nb(a){var b=(...c)=>{ob.push(a);try{return a(...c)}finally{z||(ob.pop(),X&&Y===1&&!ob.length&&(Y=0,mb(pb),typeof Fibers!=="undefined"&&Fibers.La()))}};qb.set(a,b);return b}var Y=0,X=null,ub=0,ob=[],vb=new Map,wb=new Map,qb=new Map,xb=0,yb=null,zb=[];function Ab(){return new Promise((a,b)=>{yb={resolve:a,reject:b}})}function Bb(){var a=Cb(10485772),b=a+12;F[a>>2]=b;F[a+4>>2]=b+10485760;b=ob[0];if(!vb.has(b)){var c=xb++;vb.set(b,c);wb.set(c,b)}b=vb.get(b);E[a+8>>2]=b;return a}
function Db(){var a=wb.get(E[X+8>>2]);a=qb.get(a);return kb(a)}
function Eb(a){if(!z){if(Y===0){var b=!1,c=!1;a((e=0)=>{if(!z&&(ub=e,b=!0,c)){Y=2;mb(()=>Fb(X));typeof MainLoop!=="undefined"&&MainLoop.oa&&MainLoop.resume();e=!1;try{var f=Db()}catch(n){f=n,e=!0}var g=!1;if(!X){var l=yb;l&&(yb=null,(e?l.reject:l.resolve)(f),g=!0)}if(e&&!g)throw f;}});c=!0;b||(Y=1,X=Bb(),typeof MainLoop!=="undefined"&&MainLoop.oa&&MainLoop.pause(),mb(()=>Gb(X)))}else if(Y===2){Y=0;mb(Hb);Ib(X);X=null;for(var d of zb)kb(d)}else H(`invalid state: ${Y}`);return ub}}
var Jb=a=>Eb(async b=>{b(await a())}),Kb={},Mb=()=>{if(!Lb){var a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:ia},b;for(b in Kb)Kb[b]===void 0?delete a[b]:a[b]=Kb[b];var c=[];for(b in a)c.push(`${b}=${a[b]}`);Lb=c}return Lb},Lb,Ob=a=>{var b=za(a)+1,c=Nb(b);J(a,k,c,b);return c};P.length=4096;$a(K,"/");S("/tmp");S("/home");S("/home/web_user");
(function(){S("/dev");Ha(259,{read:()=>0,write:(d,e,f,g)=>g,N:()=>0});bb("/dev/null",259);Ga(1280,Ja);Ga(1536,Ka);bb("/dev/tty",1280);bb("/dev/tty1",1536);var a=new Uint8Array(1024),b=0,c=()=>{b||(Ma(a),b=a.byteLength);return a[--b]};gb("random",c);gb("urandom",c);S("/dev/shm");S("/dev/shm/tmp")})();
(function(){S("/proc");var a=S("/proc/self");S("/proc/self/fd");$a({R(){var b=Ca(a,"fd",16895,73);b.G={N:K.G.N};b.H={lookup(c,d){c=+d;var e=R(c);c={parent:null,R:{ja:"fake"},H:{readlink:()=>e.path},id:c+1};return c.parent=c},readdir(){return Array.from(O.entries()).filter(([,c])=>c).map(([c])=>c.toString())}};return b}},"/proc/self/fd")})();Module.print&&(la=Module.print);Module.printErr&&(w=Module.printErr);Module.wasmBinary&&(y=Module.wasmBinary);
Module.ccall=(a,b,c,d,e)=>{function f(q){n&&Pb(n);return b==="string"?jb(q):b==="boolean"?!!q:q}var g={string:q=>{var x=0;q!==null&&q!==void 0&&q!==0&&(x=Ob(q));return x},array:q=>{var x=Nb(q.length);A.set(q,x);return x}};a=Module["_"+a];var l=[],n=0;if(d)for(var m=0;m<d.length;m++){var t=g[c[m]];t?(n||=Qb(),l[m]=t(d[m])):l[m]=d[m]}c=X;d=a(...l);e=e?.async;if(X!=c)return Ab().then(f);d=f(d);return e?Promise.resolve(d):d};
var Rb={128792:()=>{try{Module.onDoneSearching()}catch(a){}}},Sb,da,Cb,Ib,Tb,Pb,Nb,Qb,dynCall_vi,dynCall_vii,dynCall_iii,dynCall_v,Gb,pb,Fb,Hb,B,Vb={b:function(a,b,c){U=c;try{var d=R(a);switch(b){case 0:var e=V();if(e<0)break;for(;O[e];)e++;return Ya(d,e).fd;case 1:case 2:return 0;case 3:return d.flags;case 4:return e=V(),d.flags=d.flags&-289793|e&289792,0;case 12:return e=V(),D[e+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(f){if(typeof T==="undefined"||f.name!=="ErrnoError")throw f;return-f.M}},
r:function(a,b,c){U=c;try{var d=R(a);switch(b){case 21509:return d.tty?0:-59;case 21505:if(!d.tty)return-59;if(d.tty.S.ra){a=[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];var e=V();E[e>>2]=25856;E[e+4>>2]=5;E[e+8>>2]=191;E[e+12>>2]=35387;for(var f=0;f<32;f++)A[e+f+17]=a[f]||0}return 0;case 21510:case 21511:case 21512:return d.tty?0:-59;case 21506:case 21507:case 21508:if(!d.tty)return-59;if(d.tty.S.sa)for(e=V(),a=[],f=0;f<32;f++)a.push(A[e+f+17]);return 0;case 21519:if(!d.tty)return-59;
e=V();return E[e>>2]=0;case 21520:return d.tty?-28:-59;case 21537:case 21531:e=V();if(!d.G.qa)throw new L(59);return d.G.qa(d,b,e);case 21523:if(!d.tty)return-59;d.tty.S.ta&&(f=[24,80],e=V(),D[e>>1]=f[0],D[e+2>>1]=f[1]);return 0;case 21524:return d.tty?0:-59;case 21515:return d.tty?0:-59;default:return-28}}catch(g){if(typeof T==="undefined"||g.name!=="ErrnoError")throw g;return-g.M}},d:function(a,b,c,d){U=d;try{b=jb(b);var e=b;if(e.charAt(0)==="/")b=e;else{var f=a===-100?"/":R(a).path;if(e.length==
0)throw new L(44);b=f+"/"+e}var g=d?V():0;c&64&&(g&=-19);return db(b,c,g).fd}catch(l){if(typeof T==="undefined"||l.name!=="ErrnoError")throw l;return-l.M}},i:()=>H(""),h:()=>{},k:(a,b)=>{W.has(a)&&(clearTimeout(W.get(a)),W.delete(a));if(!b)return 0;b=setTimeout(()=>{W.delete(a);kb(Tb,a,performance.now())},b);W.set(a,b);return 0},l:(a,b,c,d)=>{var e=(new Date).getFullYear(),f=(new Date(e,0,1)).getTimezoneOffset();e=(new Date(e,6,1)).getTimezoneOffset();F[a>>2]=Math.max(f,e)*60;E[b>>2]=Number(f!=e);
b=g=>{var l=Math.abs(g);return`UTC${g>=0?"-":"+"}${String(Math.floor(l/60)).padStart(2,"0")}${String(l%60).padStart(2,"0")}`};a=b(f);b=b(e);e<f?(J(a,k,c,17),J(b,k,d,17)):(J(a,k,d,17),J(b,k,c,17))},e:function(a,b,c){if(!(a>=0&&a<=3))return 28;G[c>>3]=BigInt(Math.round((a===0?Date.now():performance.now())*1E6));return 0},j:(a,b,c)=>{lb.length=0;for(var d;d=k[b++];){var e=d!=105;e&=d!=112;c+=e&&c%8?4:0;lb.push(d==112?F[c>>2]:d==106?G[c>>3]:d==105?E[c>>2]:na[c>>3]);c+=e?8:4}return Rb[a](...lb)},f:a=>
{var b=k.length;a>>>=0;if(a>2147483648)return!1;for(var c=1;c<=4;c*=2){var d=b*(1+.2/c);d=Math.min(d,a+100663296);a:{d=(Math.min(2147483648,Math.ceil(Math.max(a,d)/65536)*65536)-B.buffer.byteLength+65535)/65536|0;try{B.grow(d);ma();var e=1;break a}catch(f){}e=void 0}if(e)return!0}return!1},s:function(a){return Jb(()=>new Promise(b=>setTimeout(b,a)))},m:(a,b)=>{var c=0,d=0,e;for(e of Mb()){var f=b+c;F[a+d>>2]=f;c+=J(e,k,f,Infinity)+1;d+=4}return 0},n:(a,b)=>{var c=Mb();F[a>>2]=c.length;a=0;for(var d of c)a+=
za(d)+1;F[b>>2]=a;return 0},a:a=>{r(a,new I(a))},c:function(a){try{var b=R(a);if(b.fd===null)throw new L(8);b.da&&(b.da=null);b.node?.xa();try{b.G.close&&b.G.close(b)}catch(c){throw c;}finally{O[b.fd]=null}b.fd=null;return 0}catch(c){if(typeof T==="undefined"||c.name!=="ErrnoError")throw c;return c.M}},q:function(a,b,c,d){try{a:{var e=R(a);a=b;for(var f,g=b=0;g<c;g++){var l=F[a>>2],n=F[a+4>>2];a+=8;try{var m=e,t=l,q=n,x=f,Ub=A;if(q<0||x<0)throw new L(28);if(m.fd===null)throw new L(8);if((m.flags&
2097155)===1)throw new L(8);if((m.node.mode&61440)===16384)throw new L(31);if(!m.G.read)throw new L(28);var rb=typeof x!=="undefined";if(!rb)x=m.position;else if(!m.seekable)throw new L(70);var sb=m.G.read(m,Ub,t,q,x);rb||(m.position+=sb);var ha=sb}catch(C){if(b>0&&C instanceof L&&(C.M==6||C.M==6))break;throw C;}if(ha<0){var tb=-1;break a}b+=ha;if(ha<n)break;typeof f!=="undefined"&&(f+=ha)}tb=b}F[d>>2]=tb;return 0}catch(C){if(typeof T==="undefined"||C.name!=="ErrnoError")throw C;return C.M}},o:function(a,
b,c,d){b=b<-9007199254740992||b>9007199254740992?NaN:Number(b);try{if(isNaN(b))return 22;var e=R(a);eb(e,b,c);G[d>>3]=BigInt(e.position);e.da&&!b&&c===0&&(e.da=null);return 0}catch(f){if(typeof T==="undefined"||f.name!=="ErrnoError")throw f;return f.M}},p:function(a,b,c,d){try{var e=R(a);a=b;if(c==1)var f=fb(e,A,F[a>>2],F[a+4>>2]);else{for(var g=b=0,l=a;g<c;g++,l+=8)b+=F[l+4>>2];var n=new Uint8Array(b);for(g=l=0;g<c;g++,a+=8){var m=F[a>>2],t=F[a+4>>2];n.set(k.subarray(m,m+t),l);l+=t}f=fb(e,n,0,b)}F[d>>
2]=f;return 0}catch(q){if(typeof T==="undefined"||q.name!=="ErrnoError")throw q;return q.M}},g:a=>{r(a,new I(a))}};function Wb(a=[]){var b=Sb;a.unshift(ia);var c=a.length,d=Nb((c+1)*4),e=d,f;for(f of a)F[e>>2]=Ob(f),e+=4;F[e>>2]=0;try{var g=b(c,d);r(g,new I(g))}catch(l){l instanceof I||l=="unwind"||r(1,l)}}var Z;
Z=await (async function(){function a(e){var f=Z=e.exports;e={};for(let [g,l]of Object.entries(f))typeof l==="function"?(f=nb(l),e[g]=f):e[g]=l;e=Z=e;Sb=Module._main=e.v;Module._command=e.w;Module._isSearching=e.x;da=Module._network_buffer=e.y;Cb=e.z;Ib=e.A;Tb=e.B;Pb=e.C;Nb=e.D;Qb=e.E;dynCall_vi=e.F;dynCall_vii=e.I;dynCall_iii=e.L;dynCall_v=e.P;Gb=e.$;pb=e.aa;Fb=e.ba;Hb=e.ca;B=e.t;ma();return Z}var b={a:Vb},c=Module.instantiateWasm;if(c)return new Promise(e=>{c(b,f=>{e(a(f))})});oa??=Module.locateFile?
Module.locateFile("stockfish.wasm",u):u+"stockfish.wasm";var d=await ra(b);return a(d.instance)}());await (async function(a=fa){var b=Module.preRun;b&&(typeof b==="function"&&(b=[b]),sa.push(...b));for(;sa.length>0;)sa.shift()(Module);p&&await ya();z||(Module.noFSInit||Qa||(Qa=!0,cb("/dev/tty","/dev/stdin"),cb("/dev/tty","/dev/stdout"),cb("/dev/tty1","/dev/stderr"),db("/dev/stdin",0),db("/dev/stdout",1),db("/dev/stderr",1)),Z.u(),Ra=!1,Wb(a))}());
;return Module}})();if(typeof exports==="object"&&typeof module==="object"){module.exports=Stockfish;module.exports.default=Stockfish}else if(typeof define==="function"&&define["amd"])define([],()=>Stockfish);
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
