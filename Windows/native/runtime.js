// Call by index on a fixed entry table. The only external text is passed
// as an argument to JSON.parse; it can never be used as source code.
globalThis.dispatch = function(op,a,b,c,d,e,f,g,h,i,j,k,l,m,n) {
    switch(op) {
        case 0: reset(); appearance.configure(a,!!b,c); return;
        case 1: return updatePet(a,b,c,d,e,f,g,h,i,0,0,j,!!k,l||0);
        case 2: return ballFrame();
        case 3: movePointer(a,b,c); return;
        case 4: scrollPointer(a,b,c); return;
        case 5: return samplePet(a,b,c,d,!!e,f,m||4,g,-Math.PI/4,false,h,i,j,k,!!l);
        case 6: {
            try {
                const p=JSON.parse(a);
                if (typeof p.coat!=='string'||!Object.hasOwn(CatRig.COATS,p.coat)||
                    typeof p.color!=='string'||(p.color!==''&&!/^#[0-9a-fA-F]{6}$/.test(p.color))||
                    typeof p.shading!=='boolean'||typeof p.scale!=='number'||!(p.scale>=.55&&p.scale<=1.16)||
                    (p.stripes!==undefined && (typeof p.stripes!=='string' ||
                        !/^(off|auto|#[0-9a-fA-F]{6})$/.test(p.stripes)))||
                    typeof p.opacity!=='number'||!(p.opacity>=.1&&p.opacity<=1)) return '';
                return [p.coat,p.color||'-',+p.shading,Math.round(p.scale*100),Math.round(p.opacity*100)].join(' ')+
                    (p.stripes ? ' '+p.stripes : '');
            } catch (_) { return ''; }
        }
        case 7: appearance.configure(a,!!b,c); return;
        // Native self-test compares the same pose through both implementations.
        case 8: CatRig.kernels=a ? accelerated : null; return +!!CatRig.kernels;
    }
};
