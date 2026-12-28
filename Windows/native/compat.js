// Windows JSRT implements ES2015. No browser host, filesystem or network bindings.
if (!Object.entries) Object.entries = function(o){return Object.keys(o).map(function(k){return [k,o[k]];});};
if (!Object.fromEntries) Object.fromEntries = function(list){
    var o={}; list.forEach(function(pair){ o[pair[0]]=pair[1]; }); return o;
};
if (!Object.hasOwn) Object.hasOwn = function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};
if (!Array.prototype.includes) Array.prototype.includes = function(x){return this.indexOf(x)>=0;};
if (!Array.prototype.at) Array.prototype.at = function(i){return this[i<0 ? this.length+i : i];};
