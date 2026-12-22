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
var engineTotalBytes=569157;

var Stockfish;
function INIT_ENGINE() {
var Stockfish=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var Module=moduleArg;var aa=!!globalThis.window,d=!!globalThis.WorkerGlobalScope,m=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";
typeof global!=="undefined"&&Object.prototype.toString.call(global.process)==="[object process]"&&typeof fetch!=="undefined"&&(typeof XMLHttpRequest==="undefined"&&(global.XMLHttpRequest=function(){var a,b={readyState:0,status:0,onerror:null,onreadystatechange:null,onload:null,open:function(c,e){a=e},send:function(){require("fs").readFile(a,function(c,e){b.readyState=4;c?(console.error(c),b.status=404,b.onerror(c)):(b.status=200,b.response=e,b.onreadystatechange(),b.onload())})}};return b}),fetch=
null);Module.print=function(a){Module.listener?Module.listener(a):console.log(a)};Module.printErr=function(a){Module.listener?Module.listener(a):console.error(a)};Module.terminate=function(){typeof PThread!=="undefined"&&PThread.rc()};
typeof ENVIRONMENT_IS_PTHREAD!=="undefined"&&ENVIRONMENT_IS_PTHREAD||(Module.preRun=[].concat(Module.preRun||[],function(){ba("network");Promise.resolve(globalThis.stockfishNetwork).then(function(a){globalThis.stockfishNetwork=null;if(!a)throw Error("No network was given to the engine.");r.set(new Uint8Array(a),ca(a.byteLength));x--;x||y()}).catch(function(a){setTimeout(function(){throw a;},1)})}));var da=[],ea="./this.program",z=(a,b)=>{throw b;};
typeof __filename!=="undefined"?_scriptName=__filename:d&&(_scriptName=self.location.href);var A="",B,C;
if(m){var fs=require("node:fs");A=__dirname+"/";C=a=>{a=fa(a)?new URL(a):a;return fs.readFileSync(a)};B=async a=>{a=fa(a)?new URL(a):a;return fs.readFileSync(a,void 0)};process.argv.length>1&&(ea=process.argv[1].replace(/\\/g,"/"));da=process.argv.slice(2);z=(a,b)=>{process.exitCode=a;throw b;}}else if(aa||d){try{A=(new URL(".",_scriptName)).href}catch{}d&&(C=a=>{var b=new XMLHttpRequest;b.open("GET",a,!1);b.responseType="arraybuffer";b.send(null);return new Uint8Array(b.response)});B=async a=>{a=
await fetch(a,{credentials:"same-origin"});if(a.ok)return a.arrayBuffer();throw Error(a.status+" : "+a.url);}}var D=console.log.bind(console),E=console.error.bind(console),F,ha=!1,fa=a=>a.startsWith("file://");function ia(){if(!G?.buffer?.resizable){var a=H.buffer;G=new Int8Array(a);I=new Int16Array(a);r=new Uint8Array(a);L=new Int32Array(a);M=new Uint32Array(a);ja=new Float64Array(a);N=new BigInt64Array(a)}}
function P(a){a=`Aborted(${a})`;E(a);ha=!0;throw new WebAssembly.RuntimeError(a+". Build with -sASSERTIONS for more info.");}var ka;async function la(a){if(!F)try{return await B(a)}catch{}if(a==ka&&F)a=new Uint8Array(F);else if(C)a=C(a);else throw"both async and sync fetching of the wasm failed";return a}async function ma(a,b){try{var c=await la(a);return await WebAssembly.instantiate(c,b)}catch(e){E(`failed to asynchronously prepare wasm: ${e}`),P(e)}}
async function na(a){var b=ka;if(!F&&!m)try{var c=fetch(b,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(c,a)}catch(e){E(`wasm streaming compile failed: ${e}`),E("falling back to ArrayBuffer instantiation")}return ma(b,a)}class Q{name="ExitStatus";constructor(a){this.message=`Program terminated with exit(${a})`;this.status=a}}
var G,oa=[],pa=[],qa=async(a,b)=>{typeof Browser!=="undefined"&&Browser.init();for(var c of pa)if(c.canHandle(b))return c.handle(a,b);return a},ra=(a,b)=>{for(var c=0,e=a.length-1;e>=0;e--){var f=a[e];f==="."?a.splice(e,1):f===".."?(a.splice(e,1),c++):c&&(a.splice(e,1),c--)}if(b)for(;c;c--)a.unshift("..");return a},R=a=>{var b=a.charAt(0)==="/",c=a.slice(-1)==="/";(a=ra(a.split("/").filter(e=>!!e),!b).join("/"))||b||(a=".");a&&c&&(a+="/");return(b?"/":"")+a},S=a=>{var b=/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/.exec(a).slice(1);
a=b[0];b=b[1];if(!a&&!b)return".";b&&=b.slice(0,-1);return a+b},T=a=>a&&a.match(/([^\/]+|\/)\/*$/)[1],sa=(a,b)=>R(a+"/"+b),ta=(...a)=>{for(var b="",c=!1,e=a.length-1;e>=-1&&!c;e--){c=e>=0?a[e]:U.cwd();if(typeof c!=="string")throw new TypeError("Arguments to path.resolve must be strings");if(!c)return"";b=c+"/"+b;c=c.charAt(0)==="/"}b=ra(b.split("/").filter(f=>!!f),!c).join("/");return(c?"/":"")+b||"."},ua=(a,b)=>{function c(h){for(var l=0;l<h.length&&h[l]==="";l++);for(var n=h.length-1;n>=0&&h[n]===
"";n--);return l>n?[]:h.slice(l,n-l+1)}a=ta(a).slice(1);b=ta(b).slice(1);a=c(a.split("/"));b=c(b.split("/"));for(var e=Math.min(a.length,b.length),f=e,g=0;g<e;g++)if(a[g]!==b[g]){f=g;break}e=[];for(g=f;g<a.length;g++)e.push("..");e=e.concat(b.slice(f));return e.join("/")},va=null,y=null,wa=async()=>va,x=0,ba=()=>{x||(va=new Promise(a=>y=a));x++},xa=async a=>{a=await B(a);return new Uint8Array(a)},ya=async(a,b,c,e,f,g,h,l)=>{var n=b?ta(R(a+"/"+b)):a;ba(`cp ${n}`);try{var k=c;typeof c==="string"&&(k=
await xa(c));k=await qa(k,n);l?.();g||U.Pa(a,b,k,e,f,h)}finally{x--,x||y()}},za=a=>{for(var b=0,c=0;c<a.length;++c){var e=a.codePointAt(c);e<=127?b++:e<=2047?b+=2:e<=65535?b+=3:(b+=4,c++)}return b},Aa=(a,b,c,e)=>{if(!(e>0))return 0;var f=c;e=c+e-1;for(var g=0;g<a.length;++g){var h=a.codePointAt(g);if(h<=127){if(c>=e)break;b[c++]=h}else if(h<=2047){if(c+1>=e)break;b[c++]=192|h>>6;b[c++]=128|h&63}else if(h<=65535){if(c+2>=e)break;b[c++]=224|h>>12;b[c++]=128|h>>6&63;b[c++]=128|h&63}else{if(c+3>=e)break;
b[c++]=240|h>>18;b[c++]=128|h>>12&63;b[c++]=128|h>>6&63;b[c++]=128|h&63;g++}}b[c]=0;return c-f},Ba=a=>{var b=Array(za(a)+1);a=Aa(a,b,0,b.length);b.length=a;return b},Ca=a=>{typeof a==="string"&&(a=Ba(a));a.subarray||(a=new Uint8Array(a));return a},Da=(a,b)=>{var c=0;a&&(c|=365);b&&(c|=146);return c},r,Fa=a=>{a=Math.ceil(a/65536)*65536;var b=Ea(65536,a);b&&r.fill(0,b,b+a);return b},V={T:null,K(){return V.createNode(null,"/",16895,0)},createNode(a,b,c,e){if(U.Fb(c)||U.isFIFO(c))throw new U.F(63);V.T||
(V.T={dir:{node:{S:V.G.S,U:V.G.U,lookup:V.G.lookup,W:V.G.W,rename:V.G.rename,unlink:V.G.unlink,rmdir:V.G.rmdir,readdir:V.G.readdir,symlink:V.G.symlink},stream:{P:V.H.P}},file:{node:{S:V.G.S,U:V.G.U},stream:{P:V.H.P,read:V.H.read,write:V.H.write,da:V.H.da,ha:V.H.ha}},link:{node:{S:V.G.S,U:V.G.U,readlink:V.G.readlink},stream:{}},Oa:{node:{S:V.G.S,U:V.G.U},stream:U.kb}});c=U.createNode(a,b,c,e);U.M(c.mode)?(c.G=V.T.dir.node,c.H=V.T.dir.stream,c.I={}):U.isFile(c.mode)?(c.G=V.T.file.node,c.H=V.T.file.stream,
c.O=0,c.I=V.ub??(V.ub=new Uint8Array(0))):U.ia(c.mode)?(c.G=V.T.link.node,c.H=V.T.link.stream):U.pa(c.mode)&&(c.G=V.T.Oa.node,c.H=V.T.Oa.stream);c.atime=c.mtime=c.ctime=Date.now();a&&(a.I[b]=c,a.atime=a.mtime=a.ctime=c.atime);return c},Ab(a){return a.I.subarray(0,a.O)},xb(a,b){var c=a.I.length;c>=b||(b=Math.max(b,c*(c<1048576?2:1.125)>>>0),c&&(b=Math.max(b,256)),c=V.Ab(a),a.I=new Uint8Array(b),a.I.set(c))},Qb(a,b){if(a.O!=b){var c=a.I;a.I=new Uint8Array(b);a.I.set(c.subarray(0,Math.min(b,a.O)));a.O=
b}},G:{S(a){var b={};b.dev=U.pa(a.mode)?a.id:1;b.ino=a.id;b.mode=a.mode;b.nlink=1;b.uid=0;b.gid=0;b.rdev=a.rdev;U.M(a.mode)?b.size=4096:U.isFile(a.mode)?b.size=a.O:U.ia(a.mode)?b.size=a.link.length:b.size=0;b.atime=new Date(a.atime);b.mtime=new Date(a.mtime);b.ctime=new Date(a.ctime);b.blksize=4096;b.blocks=Math.ceil(b.size/b.blksize);return b},U(a,b){for(let c of["mode","atime","mtime","ctime"])b[c]!=null&&(a[c]=b[c]);b.size!==void 0&&V.Qb(a,b.size)},lookup(){V.ya||(V.ya=new U.F(44),V.ya.stack="<generic error, no stack>");
throw V.ya;},W(a,b,c,e){return V.createNode(a,b,c,e)},rename(a,b,c){try{var e=U.V(b,c)}catch(g){}if(e&&U.M(a.mode))for(var f in e.I)throw new U.F(55);delete a.parent.I[a.name];b.I[c]=a;a.name=c;b.ctime=b.mtime=a.parent.ctime=a.parent.mtime=Date.now()},unlink(a,b){delete a.I[b];a.ctime=a.mtime=Date.now()},rmdir(a,b){var c=U.V(a,b),e;for(e in c.I)throw new U.F(55);delete a.I[b];a.ctime=a.mtime=Date.now()},readdir(a){return[".","..",...Object.keys(a.I)]},symlink(a,b,c){a=V.createNode(a,b,41471,0);a.link=
c;return a},readlink(a){if(!U.ia(a.mode))throw new U.F(28);return a.link}},H:{read(a,b,c,e,f){if(f>=a.node.O)return 0;e=Math.min(a.node.O-f,e);b.set(a.node.I.subarray(f,f+e),c);return e},write(a,b,c,e,f,g){b.buffer===G.buffer&&(g=!1);if(!e)return 0;a=a.node;a.mtime=a.ctime=Date.now();g?(a.I=b.subarray(c,c+e),a.O=e):a.O||f?(V.xb(a,f+e),a.I.set(b.subarray(c,c+e),f),a.O=Math.max(a.O,f+e)):(a.I=b.slice(c,c+e),a.O=e);return e},P(a,b,c){c===1?b+=a.position:c===2&&U.isFile(a.node.mode)&&(b+=a.node.O);if(b<
0)throw new U.F(28);return b},da(a,b,c,e,f){if(!U.isFile(a.node.mode))throw new U.F(43);a=a.node.I;if(f&2||a.buffer!==G.buffer){e=!0;f=Fa(b);if(!f)throw new U.F(48);if(a){if(c>0||c+b<a.length)a=a.subarray?a.subarray(c,c+b):a.slice(c,c+b);G.set(a,f)}}else e=!1,f=a.byteOffset;return{bb:f,Na:e}},ha(a,b,c,e){V.H.write(a,b,0,e,c,!1);return 0}}},Ga=[],Ha=globalThis.TextDecoder&&new TextDecoder,W=(a,b=0)=>{var c=b;for(var e=c+NaN;a[c]&&!(c>=e);)++c;if(c-b>16&&a.buffer&&Ha)return Ha.decode(a.subarray(b,c));
for(e="";b<c;){var f=a[b++];if(f&128){var g=a[b++]&63;if((f&224)==192)e+=String.fromCharCode((f&31)<<6|g);else{var h=a[b++]&63;f=(f&240)==224?(f&15)<<12|g<<6|h:(f&7)<<18|g<<12|h<<6|a[b++]&63;f<65536?e+=String.fromCharCode(f):(f-=65536,e+=String.fromCharCode(55296|f>>10,56320|f&1023))}}else e+=String.fromCharCode(f)}return e},Ia=[];function Ja(a,b){Ia[a]={input:[],output:[],Y:b};U.Ja(a,Ka)}
var Ka={open(a){var b=Ia[a.node.rdev];if(!b)throw new U.F(43);a.tty=b;a.seekable=!1},close(a){a.tty.Y.fsync(a.tty)},fsync(a){a.tty.Y.fsync(a.tty)},read(a,b,c,e){if(!a.tty||!a.tty.Y.Ya)throw new U.F(60);for(var f=0,g=0;g<e;g++){try{var h=a.tty.Y.Ya(a.tty)}catch(l){throw new U.F(29);}if(h===void 0&&!f)throw new U.F(6);if(h===null||h===void 0)break;f++;b[c+g]=h;if(h===10)break}f&&(a.node.atime=Date.now());return f},write(a,b,c,e){if(!a.tty||!a.tty.Y.Ia)throw new U.F(60);try{for(var f=0;f<e;f++)a.tty.Y.Ia(a.tty,
b[c+f])}catch(g){throw new U.F(29);}e&&(a.node.mtime=a.node.ctime=Date.now());return f}},La={Ya(){a:{if(!Ga.length){var a=null;if(m){var b=Buffer.alloc(256),c=0;try{c=fs.readSync(process.stdin.fd,b,0,256)}catch(e){if(e.toString().includes("EOF"))c=0;else throw e;}c>0&&(a=b.toString("utf-8",0,c))}else globalThis.window?.prompt&&(a=window.prompt("Input: "),a!==null&&(a+="\n"));if(!a){a=null;break a}Ga=Ba(a)}a=Ga.shift()}return a},Ia(a,b){b===null||b===10?(D(W(a.output)),a.output=[]):b!=0&&a.output.push(b)},
fsync(a){a.output?.length>0&&(D(W(a.output)),a.output=[])},Cb(){return{Zb:25856,ac:5,Yb:191,$b:35387,Xb:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},Db(){return 0},Eb(){return[24,80]}},Ma={Ia(a,b){b===null||b===10?(E(W(a.output)),a.output=[]):b!=0&&a.output.push(b)},fsync(a){a.output?.length>0&&(E(W(a.output)),a.output=[])}},Na=()=>{if(m){var a=require("node:crypto");return b=>(a.randomFillSync(b),0)}return b=>(crypto.getRandomValues(b),0)},Oa=a=>(Oa=Na())(a),U={root:null,
la:[],Sa:{},streams:[],Ha:1,X:[],Ra:"/",Da:!1,$a:!0,ua:0,F:class{name="ErrnoError";constructor(a){this.L=a}},hb:class{shared={};node=null;get object(){return this.node}set object(a){this.node=a}get flags(){return this.shared.flags}set flags(a){this.shared.flags=a}get position(){return this.shared.position}set position(a){this.shared.position=a}},gb:class{G={};H={};ka=null;listeners=null;$=0;constructor(a,b,c,e){a||=this;this.parent=a;this.K=a.K;this.id=U.Ha++;this.name=b;this.mode=c;this.rdev=e;this.atime=
this.mtime=this.ctime=Date.now()}get read(){return(this.mode&365)===365}set read(a){a?this.mode|=365:this.mode&=-366}get write(){return(this.mode&146)===146}set write(a){a?this.mode|=146:this.mode&=-147}get Gb(){return U.M(this.mode)}get Fa(){return U.pa(this.mode)}Lb(){if(this.listeners){var a;for(b of this.listeners)b.exclusive?(a||=[]).push(b):b.jb(32);if(a){var b=(this.$||0)%a.length;this.$=b+1;a[b].jb(32)}}}},J(a,b={}){if(!a)throw new U.F(44);b.oa??(b.oa=!0);a.charAt(0)==="/"||(a=U.cwd()+"/"+
a);var c=0;a:for(;c<40;c++){a=a.split("/").filter(l=>!!l);for(var e=U.root,f="/",g=0;g<a.length;g++){var h=g===a.length-1;if(h&&b.parent)break;if(a[g]!==".")if(a[g]==="..")if(f=S(f),U.ja(e)){a=f+"/"+a.slice(g+1).join("/");c--;continue a}else e=e.parent;else{f=R(f+"/"+a[g]);try{e=U.V(e,a[g])}catch(l){if(l?.L===44&&h&&b.Kb)return{path:f};throw l;}!U.aa(e)||h&&!b.oa||(e=e.ka.root);if(U.ia(e.mode)&&(!h||b.R)){if(!e.G.readlink)throw new U.F(52);e=e.G.readlink(e);e.charAt(0)==="/"||(e=S(f)+"/"+e);a=e+"/"+
a.slice(g+1).join("/");continue a}}}return{path:f,node:e}}throw new U.F(32);},ga(a){for(var b;;){if(U.ja(a))return a=a.K.ab,b?a[a.length-1]!=="/"?`${a}/${b}`:a+b:a;b=b?`${a.name}/${b}`:a.name;a=a.parent}},Ba(a,b){for(var c=0,e=0;e<b.length;e++)c=(c<<5)-c+b.charCodeAt(e)|0;return(a+c>>>0)%U.X.length},Za(a){var b=U.Ba(a.parent.id,a.name);a.ea=U.X[b];U.X[b]=a},Ca(a){var b=U.Ba(a.parent.id,a.name);if(U.X[b]===a)U.X[b]=a.ea;else for(b=U.X[b];b;){if(b.ea===a){b.ea=a.ea;break}b=b.ea}},V(a,b){var c=U.Hb(a);
if(c)throw new U.F(c);for(c=U.X[U.Ba(a.id,b)];c;c=c.ea){var e=c.name;if(c.parent.id===a.id&&e===b)return c}return U.lookup(a,b)},createNode(a,b,c,e){a=new U.gb(a,b,c,e);U.Za(a);return a},xa(a){U.Ca(a)},ja(a){return a===a.parent},aa(a){return!!a.ka},isFile(a){return(a&61440)===32768},M(a){return(a&61440)===16384},ia(a){return(a&61440)===40960},pa(a){return(a&61440)===8192},Fb(a){return(a&61440)===24576},isFIFO(a){return(a&61440)===4096},isSocket(a){return(a&49152)===49152},yb(a){var b=["r","w","rw"][a&
3];a&512&&(b+="w");return b},fa(a,b){return U.$a?0:b.includes("r")&&!(a.mode&292)||b.includes("w")&&!(a.mode&146)||b.includes("x")&&!(a.mode&73)?2:0},Hb(a){if(!U.M(a.mode))return 54;var b=U.fa(a,"x");return b?b:a.G.lookup?0:2},ra(a,b){if(!U.M(a.mode))return 54;try{return U.V(a,b),20}catch(c){}return U.fa(a,"wx")},sa(a,b,c){try{var e=U.V(a,b)}catch(f){return f.L}if(a=U.fa(a,"wx"))return a;if(c){if(!U.M(e.mode))return 54;if(U.ja(e)||U.ga(e)===U.cwd())return 10}else if(U.M(e.mode))return 31;return 0},
Ib(a,b){if(!a)return 44;if(U.ia(a.mode))return 32;var c=U.yb(b);return U.M(a.mode)&&(c!=="r"||b&576)?31:U.fa(a,c)},ma(a,b){if(!a)throw new U.F(b);return a},Jb(){for(var a=0;a<=4096;a++)if(!U.streams[a])return a;throw new U.F(33);},N(a){a=U.Bb(a);if(!a)throw new U.F(8);return a},Bb:a=>U.streams[a],Qa(a,b=-1){a=Object.assign(new U.hb,a);b==-1&&(b=U.Jb());a.fd=b;return U.streams[b]=a},lb(a){U.streams[a]=null},tb(a,b=-1){a=U.Qa(a,b);a.H?.dc?.(a);return a},na(a,b,c){var e=a?.H.U;a=e?a:b;e??=b.G.U;U.ma(e,
63);try{e(a,c)}catch(f){if(f instanceof RangeError)throw new U.F(22);throw f;}},kb:{open(a){a.H=U.zb(a.node.rdev).H;a.H.open?.(a)},P(){throw new U.F(70);}},Ga:a=>a>>8,kc:a=>a&255,ba:(a,b)=>a<<8|b,Ja(a,b){U.Sa[a]={H:b}},zb:a=>U.Sa[a],Xa(a){var b=[];for(a=[a];a.length;){var c=a.pop();b.push(c);a.push(...c.la)}return b},fb(a,b){function c(l){U.ua--;return b(l)}function e(l){if(l){if(!e.wb)return e.wb=!0,c(l)}else++g>=f.length&&c(null)}typeof a==="function"&&(b=a,a=!1);U.ua++;U.ua>1&&E(`warning: ${U.ua} FS.syncfs operations in flight at once, probably just doing extra work`);
var f=U.Xa(U.root.K),g=0,h;for(h of f)h.type.fb?h.type.fb(h,a,e):e(null)},K(a,b,c){var e=c==="/";if(e&&U.root)throw new U.F(10);if(!e&&c){var f=U.J(c,{oa:!1});c=f.path;f=f.node;if(U.aa(f))throw new U.F(10);if(!U.M(f.mode))throw new U.F(54);}b={type:a,Mb:b,ab:c,la:[]};a=a.K(b);a.K=b;b.root=a;e?U.root=a:f&&(f.ka=b,f.K&&f.K.la.push(b));return a},sc(a){a=U.J(a,{oa:!1});if(!U.aa(a.node))throw new U.F(28);a=a.node;var b=a.ka,c=U.Xa(b);for([,f]of Object.entries(U.X))for(;f;){var e=f.ea;c.includes(f.K)&&
U.xa(f);var f=e}a.ka=null;a.K.la.splice(a.K.la.indexOf(b),1)},lookup(a,b){return a.G.lookup(a,b)},W(a,b,c){var e=U.J(a,{parent:!0}).node;a=T(a);if(!a)throw new U.F(28);if(a==="."||a==="..")throw new U.F(20);var f=U.ra(e,a);if(f)throw new U.F(f);if(!e.G.W)throw new U.F(63);return e.G.W(e,a,b,c)},cb(a){return U.eb(U.J(a,{R:!0}).node)},qc(a){return U.eb(a.node)},eb(a){var b={Wb:4096,fc:4096,blocks:1E6,Vb:5E5,Ub:5E5,files:U.Ha,ec:U.Ha-1,hc:42,flags:2,mc:255};a.G.cb&&Object.assign(b,a.G.cb(a.K.Mb.root));
return b},create(a,b=438){return U.W(a,b&4095|32768,0)},mkdir(a,b=511){return U.W(a,b&1023|16384,0)},lc(a,b=511){var c=a.split("/"),e="",f;for(f of c)if(f){if(e||a.charAt(0)==="/")e+="/";e+=f;try{U.mkdir(e,b)}catch(g){if(g.L!=20)throw g;}}},ta(a,b,c){typeof c==="undefined"&&(c=b,b=438);return U.W(a,b|8192,c)},symlink(a,b){if(!ta(a))throw new U.F(44);var c=U.J(b,{parent:!0}).node;if(!c)throw new U.F(44);b=T(b);var e=U.ra(c,b);if(e)throw new U.F(e);if(!c.G.symlink)throw new U.F(63);return c.G.symlink(c,
b,a)},link(a,b,c){var e=U.J(b,{parent:!0}).node;if(!e)throw new U.F(44);b=T(b);var f=U.ra(e,b);if(f)throw new U.F(f);if(!e.G.link)throw new U.F(34);return e.G.link(e,b,a,c)},rename(a,b){var c=S(a),e=S(b),f=T(a),g=T(b);var h=U.J(a,{parent:!0});var l=h.node;h=U.J(b,{parent:!0});h=h.node;if(!l||!h)throw new U.F(44);if(l.K!==h.K)throw new U.F(75);var n=U.V(l,f);a=ua(a,e);if(a.charAt(0)!==".")throw new U.F(28);a=ua(b,c);if(a.charAt(0)!==".")throw new U.F(55);try{var k=U.V(h,g)}catch(p){}if(n!==k){b=U.M(n.mode);
if(f=U.sa(l,f,b))throw new U.F(f);if(f=k?U.sa(h,g,b):U.ra(h,g))throw new U.F(f);if(!l.G.rename)throw new U.F(63);if(U.aa(n)||k&&U.aa(k))throw new U.F(10);if(h!==l&&(f=U.fa(l,"w")))throw new U.F(f);U.Ca(n);try{l.G.rename(n,h,g),k&&U.Ca(k),n.parent=h}catch(p){throw p;}finally{U.Za(n)}}},rmdir(a){var b=U.J(a,{parent:!0}).node;a=T(a);var c=U.V(b,a),e=U.sa(b,a,!0);if(e)throw new U.F(e);if(!b.G.rmdir)throw new U.F(63);if(U.aa(c))throw new U.F(10);b.G.rmdir(b,a);U.xa(c)},readdir(a){a=U.J(a,{R:!0}).node;
return U.ma(a.G.readdir,54)(a)},unlink(a){var b=U.J(a,{parent:!0}).node;if(!b)throw new U.F(44);a=T(a);var c=U.V(b,a),e=U.sa(b,a,!1);if(e)throw new U.F(e);if(!b.G.unlink)throw new U.F(63);if(U.aa(c))throw new U.F(10);b.G.unlink(b,a);U.xa(c)},readlink(a){a=U.J(a).node;if(!a)throw new U.F(44);if(!a.G.readlink)throw new U.F(28);return a.G.readlink(a)},stat(a,b=!1){a=U.J(a,{R:!b}).node;return U.ma(a.G.S,63)(a)},fstat(a){var b=U.N(a);a=b.node;var c=b.H.S;b=c?b:a;c??=a.G.S;U.ma(c,63);return c(b)},lstat(a){return U.stat(a,
!0)},Ta(a,b,c,e=!1){U.na(a,b,{mode:c&4095|b.mode&-4096,ctime:Date.now(),Wa:e})},chmod(a,b,c=!1){a=typeof a==="string"?U.J(a,{R:!c}).node:a;U.Ta(null,a,b,c)},lchmod(a,b){U.chmod(a,b,!0)},fchmod(a,b){a=U.N(a);U.Ta(a,a.node,b,!1)},Ua(a,b,c=!1){U.na(a,b,{timestamp:Date.now(),Wa:c})},chown(a,b,c,e=!1){a=typeof a==="string"?U.J(a,{R:!e}).node:a;U.Ua(null,a,e)},lchown(a,b,c){U.chown(a,b,c,!0)},fchown(a){a=U.N(a);U.Ua(a,a.node,!1)},Va(a,b,c){if(U.M(b.mode))throw new U.F(31);if(!U.isFile(b.mode))throw new U.F(28);
var e=U.fa(b,"w");if(e)throw new U.F(e);U.na(a,b,{size:c,timestamp:Date.now()})},truncate(a,b){if(b<0)throw new U.F(28);a=typeof a==="string"?U.J(a,{R:!0}).node:a;U.Va(null,a,b)},jc(a,b){a=U.N(a);if(b<0||(a.flags&2097155)===0)throw new U.F(28);U.Va(a,a.node,b)},tc(a,b,c,e=!1){a=U.J(a,{R:!e});U.na(null,a.node,{atime:b,mtime:c,Wa:e})},open(a,b,c=438){if(a==="")throw new U.F(44);if(typeof b==="string"){var e={r:0,"r+":2,w:577,"w+":578,a:1089,"a+":1090}[b];if(typeof e==="undefined")throw Error(`Unknown file open mode: ${b}`);
b=e}c=b&64?c&4095|32768:0;if(typeof a==="object")e=a;else{var f=a.endsWith("/");({node:e,path:a}=U.J(a,{R:!(b&131072),Kb:!0}))}var g=!1;if(b&64)if(e){if(b&128)throw new U.F(20);}else{if(f)throw new U.F(31);e=U.W(a,c|511,0);g=!0}if(!e)throw new U.F(44);U.pa(e.mode)&&(b&=-513);if(b&65536&&!U.M(e.mode))throw new U.F(54);if(!g&&(a=U.Ib(e,b)))throw new U.F(a);b&512&&!g&&U.truncate(e,0);b&=-131713;b=U.Qa({node:e,path:U.ga(e),flags:b,seekable:!0,position:0,H:e.H,Sb:[],error:!1});b.H.open&&b.H.open(b);g&&
U.chmod(e,c&511);return b},close(a){if(U.qa(a))throw new U.F(8);a.Aa&&(a.Aa=null);a.node?.Lb();try{a.H.close&&a.H.close(a)}catch(b){throw b;}finally{U.lb(a.fd)}a.fd=null},qa(a){return a.fd===null},P(a,b,c){if(U.qa(a))throw new U.F(8);if(!a.seekable||!a.H.P)throw new U.F(70);if(c!=0&&c!=1&&c!=2)throw new U.F(28);a.position=a.H.P(a,b,c);a.Sb=[];return a.position},read(a,b,c,e,f){if(e<0||f<0)throw new U.F(28);if(U.qa(a))throw new U.F(8);if((a.flags&2097155)===1)throw new U.F(8);if(U.M(a.node.mode))throw new U.F(31);
if(!a.H.read)throw new U.F(28);var g=typeof f!=="undefined";if(!g)f=a.position;else if(!a.seekable)throw new U.F(70);b=a.H.read(a,b,c,e,f);g||(a.position+=b);return b},write(a,b,c,e,f,g){if(e<0||f<0)throw new U.F(28);if(U.qa(a))throw new U.F(8);if((a.flags&2097155)===0)throw new U.F(8);if(U.M(a.node.mode))throw new U.F(31);if(!a.H.write)throw new U.F(28);a.seekable&&a.flags&1024&&U.P(a,0,2);var h=typeof f!=="undefined";if(!h)f=a.position;else if(!a.seekable)throw new U.F(70);b=a.H.write(a,b,c,e,f,
g);h||(a.position+=b);return b},da(a,b,c,e,f){if(e&2&&!(f&2)&&(a.flags&2097155)!==2)throw new U.F(2);if((a.flags&2097155)===1)throw new U.F(2);if(!a.H.da)throw new U.F(43);if(!b)throw new U.F(28);return a.H.da(a,b,c,e,f)},ha(a,b,c,e,f){return a.H.ha?a.H.ha(a,b,c,e,f):0},Ea(a,b,c){if(!a.H.Ea)throw new U.F(59);return a.H.Ea(a,b,c)},readFile(a,b={}){b.flags??(b.flags=0);b.encoding??(b.encoding="binary");b.encoding!=="utf8"&&b.encoding!=="binary"&&P(`Invalid encoding type "${b.encoding}"`);var c=U.open(a,
b.flags);a=U.stat(a).size;var e=new Uint8Array(a);U.read(c,e,0,a,0);b.encoding==="utf8"&&(e=W(e));U.close(c);return e},writeFile(a,b,c={}){c.flags??(c.flags=577);a=U.open(a,c.flags,c.mode);b=Ca(b);U.write(a,b,0,b.byteLength,void 0,c.bc);U.close(a)},cwd:()=>U.Ra,chdir(a){a=U.J(a,{R:!0});if(a.node===null)throw new U.F(44);if(!U.M(a.node.mode))throw new U.F(54);var b=U.fa(a.node,"x");if(b)throw new U.F(b);U.Ra=a.path},nb(){U.mkdir("/tmp");U.mkdir("/home");U.mkdir("/home/web_user")},mb(){U.mkdir("/dev");
U.Ja(U.ba(1,3),{read:()=>0,write:(e,f,g,h)=>h,P:()=>0});U.ta("/dev/null",U.ba(1,3));Ja(U.ba(5,0),La);Ja(U.ba(6,0),Ma);U.ta("/dev/tty",U.ba(5,0));U.ta("/dev/tty1",U.ba(6,0));var a=new Uint8Array(1024),b=0,c=()=>{b||(Oa(a),b=a.byteLength);return a[--b]};U.Z("/dev","random",c);U.Z("/dev","urandom",c);U.mkdir("/dev/shm");U.mkdir("/dev/shm/tmp")},rb(){U.mkdir("/proc");var a=U.mkdir("/proc/self");U.mkdir("/proc/self/fd");U.K({K(){var b=U.createNode(a,"fd",16895,73);b.H={P:V.H.P};b.G={lookup(c,e){c=+e;var f=
U.N(c);c={parent:null,K:{ab:"fake"},G:{readlink:()=>f.path},id:c+1};return c.parent=c},readdir(){return Array.from(U.streams.entries()).filter(([,c])=>c).map(([c])=>c.toString())}};return b}},{},"/proc/self/fd")},sb(a,b,c){a?U.Z("/dev","stdin",a):U.symlink("/dev/tty","/dev/stdin");b?U.Z("/dev","stdout",null,b):U.symlink("/dev/tty","/dev/stdout");c?U.Z("/dev","stderr",null,c):U.symlink("/dev/tty1","/dev/stderr");U.open("/dev/stdin",0);U.open("/dev/stdout",1);U.open("/dev/stderr",1)},Rb(){U.X.length=
4096;U.K(V,{},"/");U.nb();U.mb();U.rb()},init(a,b,c){U.Da=!0;U.sb(a,b,c)},oc(){U.Da=!1;for(var a of U.streams)a&&U.close(a)},Tb(a,b=!1){try{var c=U.J(a,{R:!b});a=c.path}catch(f){}var e={ja:!1,exists:!1,error:0,name:null,path:null,object:null,Nb:!1,Pb:null,Ob:null};try{c=U.J(a,{parent:!0}),e.Nb=!0,e.Pb=c.path,e.Ob=c.node,e.name=T(a),c=U.J(a,{R:!b}),e.exists=!0,e.path=c.path,e.object=c.node,e.name=c.node.name,e.ja=c.path==="/"}catch(f){e.error=f.L}return e},qb(a,b){a=typeof a==="string"?a:U.ga(a);for(b=
b.split("/").reverse();b.length;){var c=b.pop();if(c){var e=R(a+"/"+c);try{U.mkdir(e)}catch(f){if(f.L!=20)throw f;}a=e}}return e},ob(a,b,c,e,f){a=typeof a==="string"?a:U.ga(a);b=R(a+"/"+b);return U.create(b,Da(e,f))},Pa(a,b,c,e,f,g){var h=b;a&&(a=typeof a==="string"?a:U.ga(a),h=b?R(a+"/"+b):a);a=Da(e,f);h=U.create(h,a);c&&(c=Ca(c),U.chmod(h,a|146),b=U.open(h,577),U.write(b,c,0,c.length,0,g),U.close(b),U.chmod(h,a))},Z(a,b,c,e){a=sa(typeof a==="string"?a:U.ga(a),b);b=Da(!!c,!!e);var f;(f=U.Z).Ga??
(f.Ga=64);f=U.ba(U.Z.Ga++,0);U.Ja(f,{open(g){g.seekable=!1},close(){e?.buffer?.length&&e(10)},read(g,h,l,n){for(var k=0,p=0;p<n;p++){try{var q=c()}catch(u){throw new U.F(29);}if(q===void 0&&!k)throw new U.F(6);if(q===null||q===void 0)break;k++;h[l+p]=q}k&&(g.node.atime=Date.now());return k},write(g,h,l,n){for(var k=0;k<n;k++)try{e(h[l+k])}catch(p){throw new U.F(29);}n&&(g.node.mtime=g.node.ctime=Date.now());return k}});return U.ta(a,b,f)},za(a){if(a.Fa||a.Gb||a.link||a.I)return!0;if(globalThis.XMLHttpRequest)P("Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.");
else try{a.I=C(a.url)}catch(b){throw new U.F(29);}},pb(a,b,c,e,f){function g(k,p,q,u,v){k=k.node.I;if(v>=k.length)return 0;u=Math.min(k.length-v,u);if(k.slice)for(var t=0;t<u;t++)p[q+t]=k[v+t];else for(t=0;t<u;t++)p[q+t]=k.get(v+t);return u}class h{wa=!1;$=[];va=void 0;La=0;Ka=0;get(k){if(!(k>this.length-1||k<0)){var p=k%this.chunkSize;return this.va(k/this.chunkSize|0)[p]}}ib(k){this.va=k}Ma(){var k=new XMLHttpRequest;k.open("HEAD",c,!1);k.send(null);k.status>=200&&k.status<300||k.status===304||
P(`Couldn't load ${c}. Status: ${k.status}`);var p=Number(k.getResponseHeader("Content-length")),q,u=(q=k.getResponseHeader("Accept-Ranges"))&&q==="bytes";k=(q=k.getResponseHeader("Content-Encoding"))&&q==="gzip";var v=1048576;u||(v=p);var t=this;t.ib(J=>{var O=J*v,K=(J+1)*v-1;K=Math.min(K,p-1);if(typeof t.$[J]==="undefined"){var bb=t.$;O>K&&P(`invalid range (${O}, ${K}) or no bytes requested!`);K>p-1&&P(`only ${p} bytes available! programmer error!`);var w=new XMLHttpRequest;w.open("GET",c,!1);p!==
v&&w.setRequestHeader("Range",`bytes=${O}-${K}`);w.responseType="arraybuffer";w.overrideMimeType&&w.overrideMimeType("text/plain; charset=x-user-defined");w.send(null);w.status>=200&&w.status<300||w.status===304||P(`Couldn't load ${c}. Status: ${w.status}`);O=w.response!==void 0?new Uint8Array(w.response||[]):Ba(w.responseText??"");bb[J]=O}typeof t.$[J]==="undefined"&&P("doXHR failed!");return t.$[J]});if(k||!p)v=p=1,v=p=this.va(0).length,D("LazyFiles on gzip forces download of the whole file when length is accessed");
this.La=p;this.Ka=v;this.wa=!0}get length(){this.wa||this.Ma();return this.La}get chunkSize(){this.wa||this.Ma();return this.Ka}}if(globalThis.XMLHttpRequest){d||P("Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc");var l={Fa:!1,I:new h}}else l={Fa:!1,url:c};var n=U.ob(a,b,l,e,f);l.I?n.I=l.I:l.url&&(n.I=null,n.url=l.url);Object.defineProperties(n,{O:{get:function(){return this.I.length}}});a={};for(let [k,p]of Object.entries(n.H))a[k]=
(...q)=>{U.za(n);return p(...q)};a.read=(k,p,q,u,v)=>{U.za(n);return g(k,p,q,u,v)};a.da=(k,p,q)=>{U.za(n);var u=Fa(p);if(!u)throw new U.F(48);g(k,G,u,p,q);return{bb:u,Na:!0}};n.H=a;return n}},I,L,N,M,Pa={},Qa=a=>{var b=a>=1024&&a<56552;if(b){var c=Pa[a];if(c!=null)return c}c=a?W(r,a):"";b&&(Pa[a]=c);return c},X=void 0,Y=()=>{var a=L[+X>>2];X+=4;return a},Z=new Map,ja,Ra=[],Sa={},Ua=()=>{if(!Ta){var a={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??
"C").replace("-","_")+".UTF-8",_:ea},b;for(b in Sa)Sa[b]===void 0?delete a[b]:a[b]=Sa[b];var c=[];for(b in a)c.push(`${b}=${a[b]}`);Ta=c}return Ta},Ta,Wa=a=>{var b=za(a)+1,c=Va(b);Aa(a,r,c,b);return c};U.cc=(a,b,c,e,f,g,h,l,n,k)=>{ya(a,b,c,e,f,l,n,k).then(g).catch(h)};U.nc=ya;U.Rb();Module.print&&(D=Module.print);Module.printErr&&(E=Module.printErr);Module.wasmBinary&&(F=Module.wasmBinary);Module.addRunDependency=ba;Module.removeRunDependency=()=>{x--;x||y()};
Module.ccall=(a,b,c,e)=>{var f={string:k=>{var p=0;k!==null&&k!==void 0&&k!==0&&(p=Wa(k));return p},array:k=>{var p=Va(k.length);G.set(k,p);return p}};a=Module["_"+a];var g=[],h=0;if(e)for(var l=0;l<e.length;l++){var n=f[c[l]];n?(h||=Xa(),g[l]=n(e[l])):g[l]=e[l]}c=a(...g);return c=function(k){h&&Ya(h);return b==="string"?Qa(k):b==="boolean"?!!k:k}(c)};Module.FS_preloadFile=ya;Module.FS_unlink=(...a)=>U.unlink(...a);Module.FS_createPath=(...a)=>U.qb(...a);Module.FS_createDevice=(...a)=>U.Z(...a);
Module.FS=U;Module.FS_createDataFile=(...a)=>U.Pa(...a);Module.FS_createLazyFile=(...a)=>U.pb(...a);
var Za={57800:()=>{try{Module.onDoneSearching()}catch(a){}}},$a,ca,Ea,ab,Ya,Va,Xa,H,cb={d:function(a,b,c){X=c;try{var e=U.N(a);switch(b){case 0:var f=Y();if(f<0)break;for(;U.streams[f];)f++;return U.tb(e,f).fd;case 1:case 2:return 0;case 3:return e.flags;case 4:return f=Y(),e.flags=e.flags&-289793|f&289792,0;case 12:return f=Y(),I[f+0>>1]=2,0;case 13:case 14:return 0}return-28}catch(g){if(typeof U==="undefined"||g.name!=="ErrnoError")throw g;return-g.L}},i:function(a,b){try{var c=U.fstat(a);M[b>>
2]=c.dev;M[b+4>>2]=c.mode;M[b+8>>2]=c.nlink;M[b+12>>2]=c.uid;M[b+16>>2]=c.gid;M[b+20>>2]=c.rdev;N[b+24>>3]=BigInt(c.size);L[b+32>>2]=4096;L[b+36>>2]=c.blocks;var e=c.atime.getTime(),f=c.mtime.getTime(),g=c.ctime.getTime();N[b+40>>3]=BigInt(Math.floor(e/1E3));M[b+48>>2]=e%1E3*1E3*1E3;N[b+56>>3]=BigInt(Math.floor(f/1E3));M[b+64>>2]=f%1E3*1E3*1E3;N[b+72>>3]=BigInt(Math.floor(g/1E3));M[b+80>>2]=g%1E3*1E3*1E3;N[b+88>>3]=BigInt(c.ino);return 0}catch(h){if(typeof U==="undefined"||h.name!=="ErrnoError")throw h;
return-h.L}},q:function(a,b,c){X=c;try{var e=U.N(a);switch(b){case 21509:return e.tty?0:-59;case 21505:if(!e.tty)return-59;if(e.tty.Y.Cb){a=[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];var f=Y();L[f>>2]=25856;L[f+4>>2]=5;L[f+8>>2]=191;L[f+12>>2]=35387;for(var g=0;g<32;g++)G[f+g+17]=a[g]||0}return 0;case 21510:case 21511:case 21512:return e.tty?0:-59;case 21506:case 21507:case 21508:if(!e.tty)return-59;if(e.tty.Y.Db)for(f=Y(),a=[],g=0;g<32;g++)a.push(G[f+g+17]);return 0;
case 21519:if(!e.tty)return-59;f=Y();return L[f>>2]=0;case 21520:return e.tty?-28:-59;case 21537:case 21531:return f=Y(),U.Ea(e,b,f);case 21523:if(!e.tty)return-59;e.tty.Y.Eb&&(g=[24,80],f=Y(),I[f>>1]=g[0],I[f+2>>1]=g[1]);return 0;case 21524:return e.tty?0:-59;case 21515:return e.tty?0:-59;default:return-28}}catch(h){if(typeof U==="undefined"||h.name!=="ErrnoError")throw h;return-h.L}},c:function(a,b,c,e){X=e;try{b=Qa(b);var f=b;if(f.charAt(0)==="/")b=f;else{var g=a===-100?U.cwd():U.N(a).path;if(f.length==
0)throw new U.F(44);b=g+"/"+f}var h=e?Y():0;c&64&&(h&=-19);return U.open(b,c,h).fd}catch(l){if(typeof U==="undefined"||l.name!=="ErrnoError")throw l;return-l.L}},k:()=>P(""),f:()=>{},g:function(a,b,c,e,f,g,h){f=f<-9007199254740992||f>9007199254740992?NaN:Number(f);try{var l=U.N(e),n=U.da(l,a,f,b,c),k=n.bb;L[g>>2]=n.Na;M[h>>2]=k;return 0}catch(p){if(typeof U==="undefined"||p.name!=="ErrnoError")throw p;return-p.L}},h:function(a,b,c,e,f,g){g=g<-9007199254740992||g>9007199254740992?NaN:Number(g);try{var h=
U.N(f);if(c&2){c=g;if(!U.isFile(h.node.mode))throw new U.F(43);e&2||U.ha(h,r.subarray(a,a+b),c,b,e)}}catch(l){if(typeof U==="undefined"||l.name!=="ErrnoError")throw l;return-l.L}},j:(a,b)=>{Z.has(a)&&(clearTimeout(Z.get(a)),Z.delete(a));if(!b)return 0;b=setTimeout(()=>{Z.delete(a);var c=[a,performance.now()],e=ab;if(!ha)try{e(...c)}catch(f){f instanceof Q||f=="unwind"||z(1,f)}finally{}},b);Z.set(a,b);return 0},r:function(a,b,c){if(!(a>=0&&a<=3))return 28;N[c>>3]=BigInt(Math.round((a===0?Date.now():
performance.now())*1E6));return 0},t:(a,b,c)=>{Ra.length=0;for(var e;e=r[b++];){var f=e!=105;f&=e!=112;c+=f&&c%8?4:0;Ra.push(e==112?M[c>>2]:e==106?N[c>>3]:e==105?L[c>>2]:ja[c>>3]);c+=f?8:4}return Za[a](...Ra)},s:a=>{var b=r.length;a>>>=0;if(a>2147483648)return!1;for(var c=1;c<=4;c*=2){var e=b*(1+.2/c);e=Math.min(e,a+100663296);a:{e=(Math.min(2147483648,Math.ceil(Math.max(a,e)/65536)*65536)-H.buffer.byteLength+65535)/65536|0;try{H.grow(e);ia();var f=1;break a}catch(g){}f=void 0}if(f)return!0}return!1},
l:(a,b)=>{var c=0,e=0,f;for(f of Ua()){var g=b+c;M[a+e>>2]=g;c+=Aa(f,r,g,Infinity)+1;e+=4}return 0},m:(a,b)=>{var c=Ua();M[a>>2]=c.length;a=0;for(var e of c)a+=za(e)+1;M[b>>2]=a;return 0},a:a=>{z(a,new Q(a))},b:function(a){try{var b=U.N(a);U.close(b);return 0}catch(c){if(typeof U==="undefined"||c.name!=="ErrnoError")throw c;return c.L}},p:function(a,b,c,e){try{a:{var f=U.N(a);a=b;for(var g,h=b=0;h<c;h++){var l=M[a>>2],n=M[a+4>>2];a+=8;try{var k=U.read(f,G,l,n,g)}catch(q){if(b>0&&q instanceof U.F&&
(q.L==6||q.L==6))break;throw q;}if(k<0){var p=-1;break a}b+=k;if(k<n)break;typeof g!=="undefined"&&(g+=k)}p=b}M[e>>2]=p;return 0}catch(q){if(typeof U==="undefined"||q.name!=="ErrnoError")throw q;return q.L}},n:function(a,b,c,e){b=b<-9007199254740992||b>9007199254740992?NaN:Number(b);try{if(isNaN(b))return 22;var f=U.N(a);U.P(f,b,c);N[e>>3]=BigInt(f.position);f.Aa&&!b&&c===0&&(f.Aa=null);return 0}catch(g){if(typeof U==="undefined"||g.name!=="ErrnoError")throw g;return g.L}},o:function(a,b,c,e){try{var f=
U.N(a);a=b;if(c==1)var g=U.write(f,G,M[a>>2],M[a+4>>2],void 0);else{for(var h=b=0,l=a;h<c;h++,l+=8)b+=M[l+4>>2];var n=new Uint8Array(b);for(h=l=0;h<c;h++,a+=8){var k=M[a>>2],p=M[a+4>>2];n.set(r.subarray(k,k+p),l);l+=p}g=U.write(f,n,0,b,void 0)}M[e>>2]=g;return 0}catch(q){if(typeof U==="undefined"||q.name!=="ErrnoError")throw q;return q.L}},e:a=>{z(a,new Q(a))}};
function db(a=[]){var b=$a;a.unshift(ea);var c=a.length,e=Va((c+1)*4),f=e,g;for(g of a)M[f>>2]=Wa(g),f+=4;M[f>>2]=0;try{var h=b(c,e);z(h,new Q(h))}catch(l){l instanceof Q||l=="unwind"||z(1,l)}}var eb;
eb=await (async function(){function a(f){f=eb=f.exports;$a=Module._main=f.w;Module._command=f.x;Module._isSearching=f.y;ca=Module._network_buffer=f.z;Ea=f.A;ab=f.B;Ya=f.C;Va=f.D;Xa=f.E;H=f.u;ia();return eb}var b={a:cb},c=Module.instantiateWasm;if(c)return new Promise(f=>{c(b,g=>{f(a(g))})});ka??=Module.locateFile?Module.locateFile("stockfish.wasm",A):A+"stockfish.wasm";var e=await na(b);return a(e.instance)}());
await (async function(a=da){var b=Module.preRun;b&&(typeof b==="function"&&(b=[b]),oa.push(...b));for(;oa.length>0;)oa.shift()(Module);x&&await wa();ha||(Module.noFSInit||U.Da||U.init(),eb.v(),U.$a=!1,db(a))}());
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
