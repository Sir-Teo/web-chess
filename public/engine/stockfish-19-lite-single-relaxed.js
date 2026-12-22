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

var IS_ASYNCIFY = 1;
var enginePartsCount = 0;
var isASMEngine = 0;
var engineTotalBytes=1832553;

var Stockfish;
function INIT_ENGINE() {
var Stockfish=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var Module=moduleArg;var aa=!!globalThis.window,ba=!!globalThis.WorkerGlobalScope,h=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";
typeof global!=="undefined"&&Object.prototype.toString.call(global.process)==="[object process]"&&typeof fetch!=="undefined"&&(typeof XMLHttpRequest==="undefined"&&(global.XMLHttpRequest=function(){var a,b={readyState:0,status:0,onerror:null,onreadystatechange:null,onload:null,open:function(c,d){a=d},send:function(){require("fs").readFile(a,function(c,d){b.readyState=4;c?(console.error(c),b.status=404,b.onerror(c)):(b.status=200,b.response=d,b.onreadystatechange(),b.onload())})}};return b}),fetch=
null);Module.print=function(a){Module.listener?Module.listener(a):console.log(a)};Module.printErr=function(a){Module.listener?Module.listener(a):console.error(a)};Module.terminate=function(){typeof PThread!=="undefined"&&PThread.Ja()};var ca=[],da="./this.program",k=(a,b)=>{throw b;};typeof __filename!=="undefined"?_scriptName=__filename:ba&&(_scriptName=self.location.href);var p="",ea,t;
if(h){var fs=require("node:fs");p=__dirname+"/";t=a=>{a=ha(a)?new URL(a):a;return fs.readFileSync(a)};ea=async a=>{a=ha(a)?new URL(a):a;return fs.readFileSync(a,void 0)};process.argv.length>1&&(da=process.argv[1].replace(/\\/g,"/"));ca=process.argv.slice(2);k=(a,b)=>{process.exitCode=a;throw b;}}else if(aa||ba){try{p=(new URL(".",_scriptName)).href}catch{}ba&&(t=a=>{var b=new XMLHttpRequest;b.open("GET",a,!1);b.responseType="arraybuffer";b.send(null);return new Uint8Array(b.response)});ea=async a=>
{a=await fetch(a,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw Error(a.status+" : "+a.url);}}var ia=console.log.bind(console),u=console.error.bind(console),v,w=!1,ha=a=>a.startsWith("file://");function ja(){if(!y?.buffer?.resizable){var a=z.buffer;y=new Int8Array(a);A=new Int16Array(a);B=new Uint8Array(a);D=new Int32Array(a);E=new Uint32Array(a);ka=new Float64Array(a);F=new BigInt64Array(a)}}
function G(a){a=`Aborted(${a})`;u(a);w=!0;throw new WebAssembly.RuntimeError(a+". Build with -sASSERTIONS for more info.");}var la;async function ma(a){if(!v)try{return await ea(a)}catch{}if(a==la&&v)a=new Uint8Array(v);else if(t)a=t(a);else throw"both async and sync fetching of the wasm failed";return a}async function na(a,b){try{var c=await ma(a);return await WebAssembly.instantiate(c,b)}catch(d){u(`failed to asynchronously prepare wasm: ${d}`),G(d)}}
async function oa(a){var b=la;if(!v&&!h)try{var c=fetch(b,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(c,a)}catch(d){u(`wasm streaming compile failed: ${d}`),u("falling back to ArrayBuffer instantiation")}return na(b,a)}class H{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`;this.status=a}}
var y,pa=(a,b)=>{for(var c=0,d=a.length-1;d>=0;d--){var e=a[d];e==="."?a.splice(d,1):e===".."?(a.splice(d,1),c++):c&&(a.splice(d,1),c--)}if(b)for(;c;c--)a.unshift("..");return a},qa=a=>{var b=a.charAt(0)==="/",c=a.slice(-1)==="/";(a=pa(a.split("/").filter(d=>!!d),!b).join("/"))||b||(a=".");a&&c&&(a+="/");return(b?"/":"")+a},ra=a=>{var b=/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(a).slice(1);a=b[0];b=b[1];if(!a&&!b)return".";b&&=b.slice(0,-1);return a+b},sa=(...a)=>{for(var b=
"",c=!1,d=a.length-1;d>=-1&&!c;d--){c=d>=0?a[d]:"/";if(typeof c!=="string")throw new TypeError("Arguments to path.resolve must be strings");if(!c)return"";b=c+"/"+b;c=c.charAt(0)==="/"}b=pa(b.split("/").filter(e=>!!e),!c).join("/");return(c?"/":"")+b||"."},ta=a=>{for(var b=0,c=0;c<a.length;++c){var d=a.codePointAt(c);d<=127?b++:d<=2047?b+=2:d<=65535?b+=3:(b+=4,c++)}return b},I=(a,b,c,d)=>{if(!(d>0))return 0;var e=c;d=c+d-1;for(var f=0;f<a.length;++f){var g=a.codePointAt(f);if(g<=127){if(c>=d)break;
b[c++]=g}else if(g<=2047){if(c+1>=d)break;b[c++]=192|g>>6;b[c++]=128|g&63}else if(g<=65535){if(c+2>=d)break;b[c++]=224|g>>12;b[c++]=128|g>>6&63;b[c++]=128|g&63}else{if(c+3>=d)break;b[c++]=240|g>>18;b[c++]=128|g>>12&63;b[c++]=128|g>>6&63;b[c++]=128|g&63;f++}}b[c]=0;return c-e},ua=a=>{var b=0;a&&(b|=365);return b},J={N:null,P(){return J.createNode(null,"/",16895,0)},createNode(a,b,c,d){if((c&61440)===24576||(c&61440)===4096)throw new K(63);J.N||(J.N={dir:{node:{T:J.G.T,S:J.G.S,lookup:J.G.lookup,U:J.G.U,
rename:J.G.rename,unlink:J.G.unlink,rmdir:J.G.rmdir,readdir:J.G.readdir,symlink:J.G.symlink},stream:{M:J.F.M}},file:{node:{T:J.G.T,S:J.G.S},stream:{M:J.F.M,read:J.F.read,write:J.F.write,ha:J.F.ha,ja:J.F.ja}},link:{node:{T:J.G.T,S:J.G.S,readlink:J.G.readlink},stream:{}},fa:{node:{T:J.G.T,S:J.G.S},stream:va}});c=wa(a,b,c,d);(c.mode&61440)===16384?(c.G=J.N.dir.node,c.F=J.N.dir.stream,c.I={}):(c.mode&61440)===32768?(c.G=J.N.file.node,c.F=J.N.file.stream,c.J=0,c.I=J.la??(J.la=new Uint8Array(0))):(c.mode&
61440)===40960?(c.G=J.N.link.node,c.F=J.N.link.stream):(c.mode&61440)===8192&&(c.G=J.N.fa.node,c.F=J.N.fa.stream);c.atime=c.mtime=c.ctime=Date.now();a&&(a.I[b]=c,a.atime=a.mtime=a.ctime=c.atime);return c},oa(a){return a.I.subarray(0,a.J)},ma(a,b){var c=a.I.length;c>=b||(b=Math.max(b,c*(c<1048576?2:1.125)>>>0),c&&(b=Math.max(b,256)),c=J.oa(a),a.I=new Uint8Array(b),a.I.set(c))},xa(a,b){if(a.J!=b){var c=a.I;a.I=new Uint8Array(b);a.I.set(c.subarray(0,Math.min(b,a.J)));a.J=b}},G:{T(a){var b={};b.dev=(a.mode&
61440)===8192?a.id:1;b.ino=a.id;b.mode=a.mode;b.nlink=1;b.uid=0;b.gid=0;b.rdev=a.rdev;(a.mode&61440)===16384?b.size=4096:(a.mode&61440)===32768?b.size=a.J:(a.mode&61440)===40960?b.size=a.link.length:b.size=0;b.atime=new Date(a.atime);b.mtime=new Date(a.mtime);b.ctime=new Date(a.ctime);b.blksize=4096;b.blocks=Math.ceil(b.size/b.blksize);return b},S(a,b){for(let c of["mode","atime","mtime","ctime"])b[c]!=null&&(a[c]=b[c]);b.size!==void 0&&J.xa(a,b.size)},lookup(){J.W||(J.W=new K(44),J.W.stack="<generic error, no stack>");
throw J.W;},U(a,b,c,d){return J.createNode(a,b,c,d)},rename(a,b,c){try{var d=L(b,c)}catch(f){}if(d&&(a.mode&61440)===16384)for(var e in d.I)throw new K(55);delete a.parent.I[a.name];b.I[c]=a;a.name=c;b.ctime=b.mtime=a.parent.ctime=a.parent.mtime=Date.now()},unlink(a,b){delete a.I[b];a.ctime=a.mtime=Date.now()},rmdir(a,b){var c=L(a,b),d;for(d in c.I)throw new K(55);delete a.I[b];a.ctime=a.mtime=Date.now()},readdir(a){return[".","..",...Object.keys(a.I)]},symlink(a,b,c){a=J.createNode(a,b,41471,0);
a.link=c;return a},readlink(a){if((a.mode&61440)!==40960)throw new K(28);return a.link}},F:{read(a,b,c,d,e){if(e>=a.node.J)return 0;d=Math.min(a.node.J-e,d);b.set(a.node.I.subarray(e,e+d),c);return d},write(a,b,c,d,e,f){b.buffer===y.buffer&&(f=!1);if(!d)return 0;a=a.node;a.mtime=a.ctime=Date.now();f?(a.I=b.subarray(c,c+d),a.J=d):a.J||e?(J.ma(a,e+d),a.I.set(b.subarray(c,c+d),e),a.J=Math.max(a.J,e+d)):(a.I=b.slice(c,c+d),a.J=d);return d},M(a,b,c){c===1?b+=a.position:c===2&&(a.node.mode&61440)===32768&&
(b+=a.node.J);if(b<0)throw new K(28);return b},ha(a,b,c,d,e){if((a.node.mode&61440)!==32768)throw new K(43);a=a.node.I;if(e&2||a.buffer!==y.buffer){d=!0;G();e=void 0;if(!e)throw new K(48);if(a){if(c>0||c+b<a.length)a=a.subarray?a.subarray(c,c+b):a.slice(c,c+b);y.set(a,e)}}else d=!1,e=a.byteOffset;return{Ia:e,za:d}},ja(a,b,c,d){J.F.write(a,b,0,d,c,!1);return 0}}},xa=[],ya=globalThis.TextDecoder&&new TextDecoder,M=(a,b=0)=>{var c=b;for(var d=c+NaN;a[c]&&!(c>=d);)++c;if(c-b>16&&a.buffer&&ya)return ya.decode(a.subarray(b,
c));for(d="";b<c;){var e=a[b++];if(e&128){var f=a[b++]&63;if((e&224)==192)d+=String.fromCharCode((e&31)<<6|f);else{var g=a[b++]&63;e=(e&240)==224?(e&15)<<12|f<<6|g:(e&7)<<18|f<<12|g<<6|a[b++]&63;e<65536?d+=String.fromCharCode(e):(e-=65536,d+=String.fromCharCode(55296|e>>10,56320|e&1023))}}else d+=String.fromCharCode(e)}return d},za=[];function Aa(a,b){za[a]={input:[],output:[],R:b};Ba(a,Ca)}
var Ca={open(a){var b=za[a.node.rdev];if(!b)throw new K(43);a.tty=b;a.seekable=!1},close(a){a.tty.R.fsync(a.tty)},fsync(a){a.tty.R.fsync(a.tty)},read(a,b,c,d){if(!a.tty||!a.tty.R.ga)throw new K(60);for(var e=0,f=0;f<d;f++){try{var g=a.tty.R.ga(a.tty)}catch(l){throw new K(29);}if(g===void 0&&!e)throw new K(6);if(g===null||g===void 0)break;e++;b[c+f]=g;if(g===10)break}e&&(a.node.atime=Date.now());return e},write(a,b,c,d){if(!a.tty||!a.tty.R.da)throw new K(60);try{for(var e=0;e<d;e++)a.tty.R.da(a.tty,
b[c+e])}catch(f){throw new K(29);}d&&(a.node.mtime=a.node.ctime=Date.now());return e}},Da={ga(){a:{if(!xa.length){var a=null;if(h){var b=Buffer.alloc(256),c=0;try{c=fs.readSync(process.stdin.fd,b,0,256)}catch(d){if(d.toString().includes("EOF"))c=0;else throw d;}c>0&&(a=b.toString("utf-8",0,c))}else globalThis.window?.prompt&&(a=window.prompt("Input: "),a!==null&&(a+="\n"));if(!a){a=null;break a}b=Array(ta(a)+1);a=I(a,b,0,b.length);b.length=a;xa=b}a=xa.shift()}return a},da(a,b){b===null||b===10?(ia(M(a.output)),
a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(ia(M(a.output)),a.output=[])},qa(){return{Ca:25856,Ea:5,Ba:191,Da:35387,Aa:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},ra(){return 0},sa(){return[24,80]}},Ea={da(a,b){b===null||b===10?(u(M(a.output)),a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(u(M(a.output)),a.output=[])}},Fa=()=>{if(h){var a=require("node:crypto");return b=>(a.randomFillSync(b),0)}return b=>(crypto.getRandomValues(b),
0)},Ga=a=>(Ga=Fa())(a),Ha=null,Ia={},N=[],Ja=1,O=[],Ka=!1,La=!0,K=class{name="ErrnoError";constructor(a){this.L=a}},Ma=class{shared={};node=null;get flags(){return this.shared.flags}set flags(a){this.shared.flags=a}get position(){return this.shared.position}set position(a){this.shared.position=a}},Na=class{G={};F={};V=null;listeners=null;ea=0;constructor(a,b,c,d){a||=this;this.parent=a;this.P=a.P;this.id=Ja++;this.name=b;this.mode=c;this.rdev=d;this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&
365)===365}set read(a){a?this.mode|=365:this.mode&=-366}get write(){return(this.mode&146)===146}set write(a){a?this.mode|=146:this.mode&=-147}wa(){if(this.listeners){var a;for(b of this.listeners)b.exclusive?(a||=[]).push(b):b.ka(32);if(a){var b=(this.ea||0)%a.length;this.ea=b+1;a[b].ka(32)}}}};
function P(a,b={}){if(!a)throw new K(44);b.Y??(b.Y=!0);a.charAt(0)==="/"||(a="//"+a);var c=0;a:for(;c<40;c++){a=a.split("/").filter(l=>!!l);for(var d=Ha,e="/",f=0;f<a.length;f++){var g=f===a.length-1;if(g&&b.parent)break;if(a[f]!==".")if(a[f]==="..")if(e=ra(e),d===d.parent){a=e+"/"+a.slice(f+1).join("/");c--;continue a}else d=d.parent;else{e=qa(e+"/"+a[f]);try{d=L(d,a[f])}catch(l){if(l?.L===44&&g&&b.va)return{path:e};throw l;}!d.V||g&&!b.Y||(d=d.V.root);if((d.mode&61440)===40960&&(!g||b.X)){if(!d.G.readlink)throw new K(52);
d=d.G.readlink(d);d.charAt(0)==="/"||(d=ra(e)+"/"+d);a=d+"/"+a.slice(f+1).join("/");continue a}}}return{path:e,node:d}}throw new K(32);}function Oa(a,b){for(var c=0,d=0;d<b.length;d++)c=(c<<5)-c+b.charCodeAt(d)|0;return(a+c>>>0)%O.length}function L(a,b){var c=(a.mode&61440)===16384?(c=Q(a,"x"))?c:a.G.lookup?0:2:54;if(c)throw new K(c);for(c=O[Oa(a.id,b)];c;c=c.ua){var d=c.name;if(c.parent.id===a.id&&d===b)return c}return a.G.lookup(a,b)}
function wa(a,b,c,d){a=new Na(a,b,c,d);b=Oa(a.parent.id,a.name);a.ua=O[b];return O[b]=a}function Q(a,b){return La?0:b.includes("r")&&!(a.mode&292)||b.includes("w")&&!(a.mode&146)||b.includes("x")&&!(a.mode&73)?2:0}function Pa(a,b){if((a.mode&61440)!==16384)return 54;try{return L(a,b),20}catch(c){}return Q(a,"wx")}function R(a){a=N[a];if(!a)throw new K(8);return a}function Qa(a,b=-1){a=Object.assign(new Ma,a);if(b==-1)a:{for(b=0;b<=4096;b++)if(!N[b])break a;throw new K(33);}a.fd=b;return N[b]=a}
function Ra(a,b=-1){a=Qa(a,b);a.F?.Ga?.(a);return a}function Sa(a,b){var c=void 0,d=c?null:a;c??=a.G.S;if(!c)throw new K(63);try{c(d,b)}catch(e){if(e instanceof RangeError)throw new K(22);throw e;}}var va={open(a){a.F=Ia[a.node.rdev].F;a.F.open?.(a)},M(){throw new K(70);}};function Ba(a,b){Ia[a]={F:b}}
function Ta(a,b){var c=b==="/";if(c&&Ha)throw new K(10);if(!c&&b){var d=P(b,{Y:!1});b=d.path;d=d.node;if(d.V)throw new K(10);if((d.mode&61440)!==16384)throw new K(54);}b={type:a,Ha:{},ia:b,ta:[]};a=a.P(b);a.P=b;b.root=a;c?Ha=a:d&&(d.V=b,d.P&&d.P.ta.push(b))}function Ua(a,b,c){var d=P(a,{parent:!0}).node;a=a&&a.match(/([^\/]+|\/)\/*$/)[1];if(!a)throw new K(28);if(a==="."||a==="..")throw new K(20);var e=Pa(d,a);if(e)throw new K(e);if(!d.G.U)throw new K(63);return d.G.U(d,a,b,c)}
function S(a){return Ua(a,16895,0)}function Va(a,b,c){typeof c==="undefined"&&(c=b,b=438);Ua(a,b|8192,c)}function Wa(a,b){if(!sa(a))throw new K(44);var c=P(b,{parent:!0}).node;if(!c)throw new K(44);b=b&&b.match(/([^\/]+|\/)\/*$/)[1];var d=Pa(c,b);if(d)throw new K(d);if(!c.G.symlink)throw new K(63);c.G.symlink(c,b,a)}
function Xa(a,b,c=438){if(a==="")throw new K(44);if(typeof b==="string"){var d={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090}[b];if(typeof d==="undefined")throw Error(`Unknown file open mode: ${b}`);b=d}c=b&64?c&4095|32768:0;if(typeof a==="object")d=a;else{var e=a.endsWith("/");({node:d,path:a}=P(a,{X:!(b&131072),va:!0}))}var f=!1;if(b&64)if(d){if(b&128)throw new K(20);}else{if(e)throw new K(31);d=Ua(a,c|511,0);f=!0}if(!d)throw new K(44);(d.mode&61440)===8192&&(b&=-513);if(b&65536&&(d.mode&61440)!==
16384)throw new K(54);if(!f&&(d?(d.mode&61440)===40960?a=32:(a=["r","w","rw"][b&3],b&512&&(a+="w"),a=(d.mode&61440)===16384&&(a!=="r"||b&576)?31:Q(d,a)):a=44,a))throw new K(a);if(b&512&&!f){a=d;a=typeof a==="string"?P(a,{X:!0}).node:a;if((a.mode&61440)===16384)throw new K(31);if((a.mode&61440)!==32768)throw new K(28);if(e=Q(a,"w"))throw new K(e);Sa(a,{size:0,timestamp:Date.now()})}a:{for(a=d;;){if(a===a.parent){a=a.P.ia;var g=g?a[a.length-1]!=="/"?`${a}/${g}`:a+g:a;break a}g=g?`${a.name}/${g}`:a.name;
a=a.parent}g=void 0}b=Qa({node:d,path:g,flags:b&-131713,seekable:!0,position:0,F:d.F,ya:[],error:!1});b.F.open&&b.F.open(b);f&&(c&=511,d=typeof d==="string"?P(d,{X:!0}).node:d,Sa(d,{mode:c&4095|d.mode&-4096,ctime:Date.now(),Fa:!1}));return b}function Ya(a,b,c){if(a.fd===null)throw new K(8);if(!a.seekable||!a.F.M)throw new K(70);if(c!=0&&c!=1&&c!=2)throw new K(28);a.position=a.F.M(a,b,c);a.ya=[]}
function Za(a,b,c,d){var e=void 0;if(d<0||e<0)throw new K(28);if(a.fd===null)throw new K(8);if((a.flags&2097155)===0)throw new K(8);if((a.node.mode&61440)===16384)throw new K(31);if(!a.F.write)throw new K(28);a.seekable&&a.flags&1024&&Ya(a,0,2);var f=typeof e!=="undefined";if(!f)e=a.position;else if(!a.seekable)throw new K(70);b=a.F.write(a,b,c,d,e,void 0);f||(a.position+=b);return b}
function $a(a,b){a=qa("/dev/"+a);var c=ua(!!b);ab??=64;var d=ab++<<8|0;Ba(d,{open(e){e.seekable=!1},close(){},read(e,f,g,l){for(var n=0,m=0;m<l;m++){try{var r=b()}catch(q){throw new K(29);}if(r===void 0&&!n)throw new K(6);if(r===null||r===void 0)break;n++;f[g+m]=r}n&&(e.node.atime=Date.now());return n},write(e,f,g,l){for(var n=0;n<l;n++)try{(void 0)(f[g+n])}catch(m){throw new K(29);}l&&(e.node.mtime=e.node.ctime=Date.now());return n}});Va(a,c,d)}
var ab,T={},A,D,F,E,B,bb={},cb=a=>{var b=a>=1024&&a<1221368;if(b){var c=bb[a];if(c!=null)return c}c=a?M(B,a):"";b&&(bb[a]=c);return c},U=void 0,V=()=>{var a=D[+U>>2];U+=4;return a},db=(a,...b)=>{if(!w)try{return a(...b)}catch(c){c instanceof H||c=="unwind"||k(1,c)}finally{}},W=new Map,ka,eb=[],fb=a=>{try{a()}catch(b){G(b)}};
function gb(a){var b=(...c)=>{hb.push(a);try{return a(...c)}finally{w||(hb.pop(),X&&Y===1&&!hb.length&&(Y=0,fb(ib),typeof Fibers!=="undefined"&&Fibers.Ka()))}};jb.set(a,b);return b}var Y=0,X=null,kb=0,hb=[],lb=new Map,pb=new Map,jb=new Map,qb=0,rb=null,sb=[];function tb(){return new Promise((a,b)=>{rb={resolve:a,reject:b}})}function ub(){var a=vb(10485772),b=a+12;E[a>>2]=b;E[a+4>>2]=b+10485760;b=hb[0];if(!lb.has(b)){var c=qb++;lb.set(b,c);pb.set(c,b)}b=lb.get(b);D[a+8>>2]=b;return a}
function wb(){var a=pb.get(D[X+8>>2]);a=jb.get(a);return db(a)}
function xb(a){if(!w){if(Y===0){var b=!1,c=!1;a((e=0)=>{if(!w&&(kb=e,b=!0,c)){Y=2;fb(()=>yb(X));typeof MainLoop!=="undefined"&&MainLoop.na&&MainLoop.resume();e=!1;try{var f=wb()}catch(n){f=n,e=!0}var g=!1;if(!X){var l=rb;l&&(rb=null,(e?l.reject:l.resolve)(f),g=!0)}if(e&&!g)throw f;}});c=!0;b||(Y=1,X=ub(),typeof MainLoop!=="undefined"&&MainLoop.na&&MainLoop.pause(),fb(()=>zb(X)))}else if(Y===2){Y=0;fb(Ab);Bb(X);X=null;for(var d of sb)db(d)}else G(`invalid state: ${Y}`);return kb}}
var Cb=a=>xb(async b=>{b(await a())}),Db={},Fb=()=>{if(!Eb){var a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:da},b;for(b in Db)Db[b]===void 0?delete a[b]:a[b]=Db[b];var c=[];for(b in a)c.push(`${b}=${a[b]}`);Eb=c}return Eb},Eb,Hb=a=>{var b=ta(a)+1,c=Gb(b);I(a,B,c,b);return c};O.length=4096;Ta(J,"/");S("/tmp");S("/home");S("/home/web_user");
(function(){S("/dev");Ba(259,{read:()=>0,write:(d,e,f,g)=>g,M:()=>0});Va("/dev/null",259);Aa(1280,Da);Aa(1536,Ea);Va("/dev/tty",1280);Va("/dev/tty1",1536);var a=new Uint8Array(1024),b=0,c=()=>{b||(Ga(a),b=a.byteLength);return a[--b]};$a("random",c);$a("urandom",c);S("/dev/shm");S("/dev/shm/tmp")})();
(function(){S("/proc");var a=S("/proc/self");S("/proc/self/fd");Ta({P(){var b=wa(a,"fd",16895,73);b.F={M:J.F.M};b.G={lookup(c,d){c=+d;var e=R(c);c={parent:null,P:{ia:"fake"},G:{readlink:()=>e.path},id:c+1};return c.parent=c},readdir(){return Array.from(N.entries()).filter(([,c])=>c).map(([c])=>c.toString())}};return b}},"/proc/self/fd")})();Module.print&&(ia=Module.print);Module.printErr&&(u=Module.printErr);Module.wasmBinary&&(v=Module.wasmBinary);
Module.ccall=(a,b,c,d,e)=>{function f(q){n&&Ib(n);return b==="string"?cb(q):b==="boolean"?!!q:q}var g={string:q=>{var x=0;q!==null&&q!==void 0&&q!==0&&(x=Hb(q));return x},array:q=>{var x=Gb(q.length);y.set(q,x);return x}};a=Module["_"+a];var l=[],n=0;if(d)for(var m=0;m<d.length;m++){var r=g[c[m]];r?(n||=Jb(),l[m]=r(d[m])):l[m]=d[m]}c=X;d=a(...l);e=e?.async;if(X!=c)return tb().then(f);d=f(d);return e?Promise.resolve(d):d};
var Kb={1222616:()=>{try{Module.onDoneSearching()}catch(a){}}},Lb,Bb,Mb,vb,Ib,Gb,Jb,dynCall_vi,dynCall_vii,dynCall_iii,dynCall_v,zb,ib,yb,Ab,z,Ob={b:function(a,b,c){U=c;try{var d=R(a);switch(b){case 0:var e=V();if(e<0)break;for(;N[e];)e++;return Ra(d,e).fd;case 1:case 2:return 0;case 3:return d.flags;case 4:return e=V(),d.flags=d.flags&-289793|e&289792,0;case 12:return e=V(),A[e+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(f){if(typeof T==="undefined"||f.name!=="ErrnoError")throw f;return-f.L}},
r:function(a,b,c){U=c;try{var d=R(a);switch(b){case 21509:return d.tty?0:-59;case 21505:if(!d.tty)return-59;if(d.tty.R.qa){a=[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];var e=V();D[e>>2]=25856;D[e+4>>2]=5;D[e+8>>2]=191;D[e+12>>2]=35387;for(var f=0;f<32;f++)y[e+f+17]=a[f]||0}return 0;case 21510:case 21511:case 21512:return d.tty?0:-59;case 21506:case 21507:case 21508:if(!d.tty)return-59;if(d.tty.R.ra)for(e=V(),a=[],f=0;f<32;f++)a.push(y[e+f+17]);return 0;case 21519:if(!d.tty)return-59;
e=V();return D[e>>2]=0;case 21520:return d.tty?-28:-59;case 21537:case 21531:e=V();if(!d.F.pa)throw new K(59);return d.F.pa(d,b,e);case 21523:if(!d.tty)return-59;d.tty.R.sa&&(f=[24,80],e=V(),A[e>>1]=f[0],A[e+2>>1]=f[1]);return 0;case 21524:return d.tty?0:-59;case 21515:return d.tty?0:-59;default:return-28}}catch(g){if(typeof T==="undefined"||g.name!=="ErrnoError")throw g;return-g.L}},d:function(a,b,c,d){U=d;try{b=cb(b);var e=b;if(e.charAt(0)==="/")b=e;else{var f=a===-100?"/":R(a).path;if(e.length==
0)throw new K(44);b=f+"/"+e}var g=d?V():0;c&64&&(g&=-19);return Xa(b,c,g).fd}catch(l){if(typeof T==="undefined"||l.name!=="ErrnoError")throw l;return-l.L}},i:()=>G(""),h:()=>{},k:(a,b)=>{W.has(a)&&(clearTimeout(W.get(a)),W.delete(a));if(!b)return 0;b=setTimeout(()=>{W.delete(a);db(Mb,a,performance.now())},b);W.set(a,b);return 0},l:(a,b,c,d)=>{var e=(new Date).getFullYear(),f=(new Date(e,0,1)).getTimezoneOffset();e=(new Date(e,6,1)).getTimezoneOffset();E[a>>2]=Math.max(f,e)*60;D[b>>2]=Number(f!=e);
b=g=>{var l=Math.abs(g);return`UTC${g>=0?"-":"+"}${String(Math.floor(l/60)).padStart(2,"0")}${String(l%60).padStart(2,"0")}`};a=b(f);b=b(e);e<f?(I(a,B,c,17),I(b,B,d,17)):(I(a,B,d,17),I(b,B,c,17))},e:function(a,b,c){if(!(a>=0&&a<=3))return 28;F[c>>3]=BigInt(Math.round((a===0?Date.now():performance.now())*1E6));return 0},j:(a,b,c)=>{eb.length=0;for(var d;d=B[b++];){var e=d!=105;e&=d!=112;c+=e&&c%8?4:0;eb.push(d==112?E[c>>2]:d==106?F[c>>3]:d==105?D[c>>2]:ka[c>>3]);c+=e?8:4}return Kb[a](...eb)},f:a=>
{var b=B.length;a>>>=0;if(a>2147483648)return!1;for(var c=1;c<=4;c*=2){var d=b*(1+.2/c);d=Math.min(d,a+100663296);a:{d=(Math.min(2147483648,Math.ceil(Math.max(a,d)/65536)*65536)-z.buffer.byteLength+65535)/65536|0;try{z.grow(d);ja();var e=1;break a}catch(f){}e=void 0}if(e)return!0}return!1},s:function(a){return Cb(()=>new Promise(b=>setTimeout(b,a)))},m:(a,b)=>{var c=0,d=0,e;for(e of Fb()){var f=b+c;E[a+d>>2]=f;c+=I(e,B,f,Infinity)+1;d+=4}return 0},n:(a,b)=>{var c=Fb();E[a>>2]=c.length;a=0;for(var d of c)a+=
ta(d)+1;E[b>>2]=a;return 0},a:a=>{k(a,new H(a))},c:function(a){try{var b=R(a);if(b.fd===null)throw new K(8);b.Z&&(b.Z=null);b.node?.wa();try{b.F.close&&b.F.close(b)}catch(c){throw c;}finally{N[b.fd]=null}b.fd=null;return 0}catch(c){if(typeof T==="undefined"||c.name!=="ErrnoError")throw c;return c.L}},q:function(a,b,c,d){try{a:{var e=R(a);a=b;for(var f,g=b=0;g<c;g++){var l=E[a>>2],n=E[a+4>>2];a+=8;try{var m=e,r=l,q=n,x=f,Nb=y;if(q<0||x<0)throw new K(28);if(m.fd===null)throw new K(8);if((m.flags&2097155)===
1)throw new K(8);if((m.node.mode&61440)===16384)throw new K(31);if(!m.F.read)throw new K(28);var mb=typeof x!=="undefined";if(!mb)x=m.position;else if(!m.seekable)throw new K(70);var nb=m.F.read(m,Nb,r,q,x);mb||(m.position+=nb);var fa=nb}catch(C){if(b>0&&C instanceof K&&(C.L==6||C.L==6))break;throw C;}if(fa<0){var ob=-1;break a}b+=fa;if(fa<n)break;typeof f!=="undefined"&&(f+=fa)}ob=b}E[d>>2]=ob;return 0}catch(C){if(typeof T==="undefined"||C.name!=="ErrnoError")throw C;return C.L}},o:function(a,b,
c,d){b=b<-9007199254740992||b>9007199254740992?NaN:Number(b);try{if(isNaN(b))return 22;var e=R(a);Ya(e,b,c);F[d>>3]=BigInt(e.position);e.Z&&!b&&c===0&&(e.Z=null);return 0}catch(f){if(typeof T==="undefined"||f.name!=="ErrnoError")throw f;return f.L}},p:function(a,b,c,d){try{var e=R(a);a=b;if(c==1)var f=Za(e,y,E[a>>2],E[a+4>>2]);else{for(var g=b=0,l=a;g<c;g++,l+=8)b+=E[l+4>>2];var n=new Uint8Array(b);for(g=l=0;g<c;g++,a+=8){var m=E[a>>2],r=E[a+4>>2];n.set(B.subarray(m,m+r),l);l+=r}f=Za(e,n,0,b)}E[d>>
2]=f;return 0}catch(q){if(typeof T==="undefined"||q.name!=="ErrnoError")throw q;return q.L}},g:a=>{k(a,new H(a))}};function Pb(a=[]){var b=Lb;a.unshift(da);var c=a.length,d=Gb((c+1)*4),e=d,f;for(f of a)E[e>>2]=Hb(f),e+=4;E[e>>2]=0;try{var g=b(c,d);k(g,new H(g))}catch(l){l instanceof H||l=="unwind"||k(1,l)}}var Z;
Z=await (async function(){function a(e){var f=Z=e.exports;e={};for(let [g,l]of Object.entries(f))typeof l==="function"?(f=gb(l),e[g]=f):e[g]=l;e=Z=e;Lb=Module._main=e.v;Module._command=e.w;Module._isSearching=e.x;Bb=e.y;Mb=e.z;vb=e.A;Ib=e.B;Gb=e.C;Jb=e.D;dynCall_vi=e.E;dynCall_vii=e.H;dynCall_iii=e.K;dynCall_v=e.O;zb=e._;ib=e.$;yb=e.aa;Ab=e.ba;z=e.t;ja();return Z}var b={a:Ob},c=Module.instantiateWasm;if(c)return new Promise(e=>{c(b,f=>{e(a(f))})});la??=Module.locateFile?Module.locateFile("stockfish.wasm",
p):p+"stockfish.wasm";var d=await oa(b);return a(d.instance)}());await (async function(a=ca){w||(Module.noFSInit||Ka||(Ka=!0,Wa("/dev/tty","/dev/stdin"),Wa("/dev/tty","/dev/stdout"),Wa("/dev/tty1","/dev/stderr"),Xa("/dev/stdin",0),Xa("/dev/stdout",1),Xa("/dev/stderr",1)),Z.u(),La=!1,Pb(a))}());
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
