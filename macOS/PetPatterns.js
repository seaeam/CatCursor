'use strict';

// Shared by the loading ring and the desktop's screen-edge clearance.
function overheadCenter(m,project,house) {
    const l=project(m.earL.tip), r=project(m.earR.tip);
    const crown=Math.min(l.y,r.y)-(house ? 8 : 12);
    return {x:(l.x+r.x)*.5,y:Math.min(crown,house ? project(house).y-29 : crown)-14};
}

// A decal lives on a unit sphere scaled along the model's three axes. The
// cross product of the two projected rows gives the horizon in sphere space.
// Join the entry and exit points along the horizon. Projecting every hidden
// vertex onto it would turn a large bib inside out at the back of the body.
function coatSurface(ctx,t,center,axes,radii) {
    const {sin,cos,sqrt,max} = Math;
    const {V,project,cross,nrm,dot} = t;
    const origin=project(center);
    const [a,b,c]=axes.map(project);
    const [w,h,d]=radii;
    const u=V(a.x*w,b.x*h,c.x*d), v=V(a.y*w,b.y*h,c.y*d);
    const normal=nrm(cross(v,u));
    const depth=V(a.depth*w,b.depth*h,c.depth*d);
    const width=sqrt(dot(u,u)), shear=dot(u,v)/width, height=sqrt(max(.0001,dot(v,v)-shear*shear));
    const point=(x,y,z)=>{
        const f=normal.x*x+normal.y*y+normal.z*z;
        return {x:origin.x+u.x*x+u.y*y+u.z*z,y:origin.y+v.x*x+v.y*y+v.z*z,
            f,depth:origin.depth+depth.x*x+depth.y*y+depth.z*z};
    };
    function at(az,el) { return point(sin(az)*cos(el),sin(el),cos(az)*cos(el)); }
    function horizon(a,b) {
        const k=a.f/(a.f-b.f);
        const x=(a.x+(b.x-a.x)*k-origin.x)/width;
        const y=(a.y+(b.y-a.y)*k-origin.y-shear*x)/height;
        return Math.atan2(y,x);
    }
    function edge(a) {
        const x=cos(a);
        ctx.lineTo(origin.x+width*x,origin.y+shear*x+height*sin(a));
    }
    function fill(points,color) {
        const first=points.findIndex(p=>p.f>0);
        if(first<0) return;
        ctx.fillStyle=color;
        ctx.beginPath();
        let prev=points[first], start;
        ctx.moveTo(prev.x,prev.y);
        for (let i=1;i<=points.length;i++) {
            const next=points[(first+i)%points.length];
            if (prev.f>0 && next.f<=0) {
                start=horizon(prev,next);
                edge(start);
            } else if(prev.f<=0 && next.f>0) {
                const delta=horizon(prev,next)-start;
                const sweep=Math.atan2(sin(delta),cos(delta));
                const n=max(1,Math.ceil(Math.abs(sweep)/.1));
                for(let j=1;j<=n;j++) edge(start+sweep*j/n);
            }
            if(next.f>0 && i<points.length) ctx.lineTo(next.x,next.y);
            prev=next;
        }
        ctx.closePath();
        ctx.fill();
    }
    function patch(color,az,el,rx,ry,angle=0) {
        const sa=sin(az),ca=cos(az),se=sin(el),ce=cos(el),s=sin(angle),co=cos(angle);
        if (dot(normal,V(sa*ce,se,ca*ce)) < -sin(max(rx,ry))) return;
        const count=max(rx,ry)>.33 ? 32 : 18;
        const points=[];
        for (let i=0;i<count;i++) {
            const a=i*t.TAU/count, x=cos(a)*rx, y=sin(a)*ry;
            const r=sqrt(x*x+y*y), k=sin(r)/r;
            const across=(x*co-y*s)*k, up=(y*co+x*s)*k;
            const z=ce*cos(r)-se*up;
            points.push(point(sa*z+ca*across,se*cos(r)+ce*up,ca*z-sa*across));
        }
        fill(points,color);
    }
    // Interpolate long edges on the surface too. A straight screen-space
    // segment between the two ends would cut through the side of the skull.
    function shape(color,outline,side=1) {
        const points=[];
        for (let i=0;i<outline.length;i++) {
            const [a,b]=outline[i], [x,y]=outline[(i+1)%outline.length];
            const n=Math.ceil(max(Math.abs(x-a),Math.abs(y-b))/.09);
            for(let j=0;j<n;j++) points.push(at((a+(x-a)*j/n)*side,b+(y-b)*j/n));
        }
        fill(points,color);
    }
    return {at, patch, shape, normal};
}

function petPatterns({visibility,mask,spot,eyeRim}) {
    const {sin,cos,PI,max,min,abs,hypot,atan2}=Math;
    const ink='#33202A', milk='#FFF4DC', dark='#262331';
    const legs=['legFL','legFR','legBL','legBR'];
    const sides=[-1,1];
    const headAxes=m=>[m.headAxes.x,m.headAxes.y,m.headAxes.z];
    function headSurface(c,m,t,part) {
        return coatSurface(c,t,part ? t.hp(m,part.x,part.y,part.z) : m.head,
            headAxes(m),part ? part.r : t.DIM.skull);
    }
    function solid(c,color) {
        c.fillStyle=color;
        c.fillRect(-150,-170,300,340);
    }
    function line(c,color,width,points) {
        if(points.length<2) return;
        c.strokeStyle=color;
        c.lineWidth=width;
        c.beginPath();
        points.forEach(({x,y},i)=>i ? c.lineTo(x,y) : c.moveTo(x,y));
        c.stroke();
    }
    // Project a ring across the near half of a round tail. Its width
    // contracts along the bone, and the front of the ring bows toward
    // the viewer. The part mask alone cannot hide a stripe behind a tip
    // when two different parts of the same tail overlap.
    function rings(c,m,t,points,count,color,edgeColor) {
        const n=points.length-1, spacing=t.DIM.tailLen/count;
        for (let i=0;i<count;i++) {
            const u=(i+.67)*n/count, j=Math.floor(u);
            const a=points[j], b=points[j+1];
            const dx=b.x-a.x, dy=b.y-a.y, dz=b.depth-a.depth;
            const span=hypot(dx,dy), length=hypot(span,dz);
            if (span<.001) continue;
            const view=span/length, r=m._.tr(u);
            const width=spacing*.22*view, bow=-1.65*r*dz/length;
            const x=t.mix(a.x,b.x,u-j), y=t.mix(a.y,b.y,u-j);
            const surface=t.mix(a.depth,b.depth,u-j)+r*view;
            const near=t.depthAt(x+dx*bow*.5/span,y+dy*bow*.5/span,~(1<<t.TAIL));
            const visible=t.smooth((surface-near)/r,-.66,-.14);
            if (!visible) continue;
            c.save();
            c.translate(x,y);
            c.rotate(atan2(dy,dx));
            c.globalAlpha*=visible;
            if (edgeColor) {
                const band=c.createLinearGradient(0,-r,0,r);
                band.addColorStop(0,edgeColor);
                band.addColorStop(.5,color);
                band.addColorStop(1,edgeColor);
                c.fillStyle=band;
            } else c.fillStyle=color;
            const edge=r+.65;
            c.beginPath();
            c.moveTo(-width,-edge);
            c.quadraticCurveTo(bow-width,0,-width,edge);
            c.lineTo(width,edge);
            c.quadraticCurveTo(bow+width,0,width,-edge);
            c.fill();
            c.restore();
        }
    }
    function tipVisibility(t,p,r) {
        const depth=t.depthAt(p.x,p.y,~(1<<t.TAIL));
        return t.smooth((p.depth+r-depth)/r,-1.25,-.42);
    }
    function tail(c,m,t,coat,s) {
        if (s.tailColor) solid(c,s.tailColor);
        if (!s.bands && !s.tip) return;
        if (coat.animal==='japaneseBobtail') return solid(c,s.tip);
        const points=m.tail.map(t.project), n=points.length-1;
        // The part mask covers the whole tail. Hide a tip that curls
        // behind its own shaft, e.g. a collie settling down to sleep.
        function tip(i,color) {
            const p=points[i], r=m._.tr(i);
            const visible=tipVisibility(t,p,r);
            if (visible>0) spot(c,p.x,p.y,r+.85,r+.85,color,visible);
        }
        if (s.bands) {
            rings(c,m,t,points,s.bands,s.tabby);
            tip(n,s.tabby);
        }
        if (s.tip) {
            const first=coat.animal==='lion' ? n-2 : n-3;
            for (let i=first;i<=n;i++) tip(i,s.tip);
        }
    }
    function body(c,m,p,t,coat,s) {
        const {project,lerpV,add,nrm,sub,cross,back}=t;
        const key=coat.animal;
        const forward=nrm(sub(m.chest,m.pelvis)), dorsal=back(m);
        const lateral=nrm(cross(dorsal,forward));
        const r=t.mix(...t.spec.body.mid,t.up(m));
        const skin=coatSurface(c,t,m.spine,[lateral,dorsal,forward],[r+.7,r+.7,t.len(sub(m.chest,m.pelvis))*.5+r]);
        if (s.chest) {
            const top=project(m.neck);
            const breast=project(add(lerpV(m.chest,m.neck,.18),dorsal,-r*.52));
            const end=project(add(lerpV(m.chest,m.pelvis,.53),dorsal,-r*.6));
            const visible=t.smooth(project(forward).depth*.52-project(dorsal).depth,-.24,.54);
            const dx=end.x-top.x,dy=end.y-top.y;
            const width=key==='borderCollie' ? 15 : key==='otter' ? 13 : 11.7;
            if(visible>.01) {
                const length=(key==='borderCollie' || key==='otter' ? 11.5 : 7.8)+min(4,hypot(dx,dy)*.17);
                c.save();
                c.translate(breast.x,breast.y);
                c.rotate(atan2(-dx,dy));
                c.scale(width*(.55+.45*visible),length);
                c.globalAlpha*=visible;
                c.fillStyle=s.chest;
                c.beginPath();
                c.moveTo(0,1);
                c.bezierCurveTo(-.48,.77,-1.19,.32,-1,-.74);
                c.bezierCurveTo(-.88,-1.52,.88,-1.52,1,-.74);
                c.bezierCurveTo(1.19,.32,.48,.77,0,1);
                c.fill();
                c.restore();
            }
        }
        if (key==='giantPanda') {
            // Project the saddle around the torso. The neck can line up
            // with the middle of the back and reverse its projected angle.
            const a=project(lerpV(m.pelvis,m.chest,.42)), axis=project(forward);
            const bend=(r+1)*axis.depth, edge=4*(1-abs(axis.depth));
            c.save();
            c.translate(a.x,a.y);
            c.rotate(atan2(axis.y,axis.x));
            c.fillStyle=dark;
            c.beginPath();
            c.moveTo(55,-35);
            c.lineTo(-edge,-35);
            c.lineTo(-edge,-r);
            c.bezierCurveTo(-edge-.6*bend,-r,edge-bend,-.56*r,edge-bend,0);
            c.bezierCurveTo(edge-bend,.56*r,-edge-.6*bend,r,-edge,r);
            c.lineTo(-edge,35);
            c.lineTo(55,35);
            c.fill();
            c.restore();
            for(const arm of [m.legFL,m.legFR]) {
                const shoulder=project(arm.hip), wrist=project(arm.knee);
                const dx=wrist.x-shoulder.x, dy=wrist.y-shoulder.y;
                const exposure=t.smooth(shoulder.depth-project(m.chest).depth,-3,4);
                if(exposure>0) {
                    spot(c,shoulder.x+.28*dx,shoulder.y+.28*dy,11.6+.58*hypot(dx,dy),
                        8.9,dark,exposure,atan2(dy,dx));
                }
            }
        } else if (key==='japaneseBobtail') {
            skin.patch('#D16B32',2.3,.72,.74,.79,-.55);
            skin.patch(dark,-2.46,.86,.8,.57,.7);
            skin.patch(dark,1.44,.24,.32,.4);
        } else if (key==='jackRussell') {
            skin.patch('#B75A29',2.65,.97,.85,.76,.23);
            skin.patch('#7C3929',-1.96,.67,.39,.42);
        } else if (key==='bengal' && s.tabby) {
            for (const side of sides) {
                for (const [a,e,rx,ry] of [[.65,.42,.13,.19],[1.02,.79,.17,.22],[1.23,.17,.12,.21],
                        [1.55,.62,.14,.22],[1.78,-.02,.14,.17],[2.14,.5,.16,.23],[2.39,.08,.12,.17],
                        [2.7,.53,.16,.17],[1.36,1.12,.19,.16],[2.08,1.17,.14,.16]]) {
                    skin.patch(s.tabby,side*a,e,rx,ry,side*.35);
                    if(ry>.18) skin.patch('#E99E54',side*(a+.018),e+.025,rx*.52,ry*.46,side*.4);
                }
            }
        } else if (s.tabby) {
            for (const side of sides) {
                for (let i=0;i<4;i++) {
                    const a=.72+i*.55, end=i%2===0 ? .04 : .36;
                    skin.shape(s.tabby,[[a-.12,1.27],[a+.22,1.37],[a+.09,.78],
                        [a+.07,end+.33],[a-.12,end],[a-.04,end+.42]],side);
                }
            }
        } else if (key==='wolf') {
            skin.patch('#4B596F',PI,1.31,.98,1.03);
        }
    }
    function limb(c,m,t,coat,s,i,pad) {
        const key=coat.animal, leg=m[legs[i]], paw=t.project(leg.foot);
        const toes=t.project(t.nrm(t.sub(leg.toe,leg.foot)));
        const angle=atan2(toes.y,toes.x);
        const spread=hypot(toes.x,toes.y);
        if (key==='giantPanda') solid(c,dark);
        else if (s.socks) {
            // Follow the toes and ankle separately when a paw folds back.
            const knee=t.project(leg.knee), ankle=t.project(leg.paw);
            const [height,length,width]=t.spec.body.foot;
            const r=max(width,height)+.65;
            spot(c,paw.x,paw.y,t.mix(r,length+.8,spread),r,s.socks,1,angle);
            const dx=knee.x-ankle.x, dy=knee.y-ankle.y;
            const reach=key==='borderCollie' ? .37 : .12;
            const cuff=t.spec.body.paw+.7;
            spot(c,ankle.x+dx*reach,ankle.y+dy*reach,cuff+reach*hypot(dx,dy),cuff,
                s.socks,1,atan2(dy,dx));
        }
        if (s.tabby && (key==='tiger' || key==='bengal')) {
            const a=t.project(leg.knee), b=t.project(leg.hip);
            const dx=b.x-paw.x, dy=b.y-paw.y;
            const d=hypot(dx,dy);
            const theta=atan2(dy,dx), side=leg._side;
            const width=key==='tiger' ? 1 : .81;
            // Stripes taper around the near side of the joint. Leave a gap
            // at the inner wrist and compress the second stripe on bent legs.
            for (let j=0;j<2;j++) {
                const opacity=j ? t.smooth(d,10,16) : t.smooth(d,2,8);
                if (!opacity) continue;
                const center=j ? .33 : -.21;
                const x=t.mix(a.x,j ? b.x : paw.x,abs(center));
                const y=t.mix(a.y,j ? b.y : paw.y,abs(center));
                const sweep=(j ? -1 : 1)*side;
                c.save();
                c.globalAlpha*=opacity;
                c.translate(x,y);
                c.rotate(theta+sweep*.21);
                c.scale(width*(1-j*.2),sweep*width);
                c.fillStyle=s.tabby;
                c.beginPath();
                c.moveTo(.7,-8.3);
                c.bezierCurveTo(2.9,-3.1,1.4,1.9,-1,5.9);
                c.quadraticCurveTo(-.69,.4,-2,-2.3);
                c.quadraticCurveTo(-2.8,-5.3,.7,-8.3);
                c.fill();
                c.restore();
            }
        }
        if (pad>0) {
            // Local -Y points from the main pad to the toes. Follow the foot,
            // not the shin, and fade when its long axis points at the camera.
            const size=t.spec.body.paw/5.5;
            const color=s.padColor || (key==='giantPanda' ? '#B68889' : key==='sphynx' ? '#B65B63' :
                s.dog || key==='tiger' || key==='lion' || key==='bengal' ? '#804C43' : '#DA8586');
            c.save();
            c.globalAlpha*=pad*t.smooth(spread,.05,.32);
            c.translate(paw.x,paw.y);
            c.rotate(angle+PI/2);
            c.scale(size,size);
            spot(c,0,1.1,2.52,1.92,color);
            for (let j=-1;j<=1;j++) spot(c,j*2.48,-2.7+.78*abs(j),.97,1.22,color,1,.38*j);
            c.restore();
        }
    }
    function ears(c,m,p,t,coat,s,side) {
        const a=side===1 ? m.earL : m.earR, key=coat.animal;
        const color=side<0 ? s.otherEar || s.earColor : s.earColor;
        if (color) solid(c,color);
        const front=t.project(m.headAxes.z).depth/t.spec.head;
        const top=t.project(a.tip), base=t.project(a.base);
        if(key==='tiger' && front<0)
            spot(c,top.x,top.y,3.8,3.4,milk,t.smooth(-front,.05,.5));
        if (front<.04 || key==='jackRussell') return;
        const len=hypot(top.x-base.x,top.y-base.y);
        const inner=s.earInner || '#F8B398';
        const fade=t.smooth(front,.04,.52);
        if(key==='scottishFold' || (key==='borderCollie' && side<0)) {
            spot(c,top.x,top.y-1,6,3.5,coat.fur,.62*fade,side*-.58);
        } else if(['tiger','lion','otter','giantPanda','possum','capybara','burgerHamster'].includes(key)){
            const r=key==='otter'||key==='capybara' ? 3.3 : 5.2;
            spot(c,top.x,top.y+.6,r,r*.95,inner,fade);
        } else if (len>5) {
            const rx=key==='sphynx' ? 7.6 : 5;
            c.save();
            c.globalAlpha*=fade;
            c.translate(top.x,top.y);
            c.rotate(atan2(top.x-base.x,base.y-top.y));
            const h=len*.77;
            c.fillStyle=inner;
            c.beginPath();
            c.moveTo(0,2);
            c.bezierCurveTo(rx*.56,2,rx, h*.68,rx,h);
            c.quadraticCurveTo(0,h*.65,-rx,h);
            c.bezierCurveTo(-rx,h*.72,-rx*.48,2,0,2);
            c.fill();
            c.restore();
        }
    }
    function head(c,m,p,t,coat,s) {
        const skin=headSurface(c,m,t), key=coat.animal;
        const {patch,shape}=skin, cream=s.muzzleColor || milk;
        if (key==='lion') {
            // The mane is behind the face, including in profile. Clip the
            // honey-coloured oval to the front hemisphere as the lion turns.
            solid(c,'#994323');
            for(let i=0;i<15;i++){
                const a=i*t.TAU/15;
                const q=t.project(t.hp(m,sin(a)*29,cos(a)*26,-5));
                spot(c,q.x,q.y,9.3,9.3,i%2===0 ? '#AD4921' : '#9D4020',.9);
            }
            patch(coat.fur,0,-.035,1.4,1.4);
        }
        if (key==='borderCollie'||key==='japaneseBobtail'||key==='munchkin') {
            const w=key==='borderCollie' ? .137 : .23;
            shape(cream,[[-.45,-.51],[-.34,-.03],[-w,.2],[-w*.88,.84],[0,1.29],
                         [w,.62],[w,.21],[.32,0],[.48,-.46],[0,-.95]]);
        }
        if (key==='japaneseBobtail') {
            patch('#D16B32',-1.18,.84,.67,.77,-.35);
            patch(dark,1.32,.82,.7,.82,.5);
            patch('#D16B32',2.48,.68,.48,.44);
        }
        if (key==='jackRussell') {
            patch('#B75A29',-.86,.48,.7,.91,-.34);
            patch('#9B492B',1.32,.89,.57,.9,.36);
            patch('#D37C42',-.52,.55,.22,.11,.17);
        }
        if (key==='ragdoll') {
            for (const side of sides) {
                patch('#79554F',side*.8,.3,.61,.95,-side*.4);
                patch('#694746',side*.51,.2,.36,.41);
            }
            shape(cream,[[-.91,-.45],[-.52,-.19],[-.27,.06],[-.1,.42],[0,.51],
                         [.1,.42],[.27,.06],[.52,-.19],[.91,-.45],[0,-.92]]);
        }
        if (key==='sphynx') {
            for(let i=0;i<3;i++){
                const h=.57+i*.165, w=.4-i*.068;
                shape('#BE796D',[[-w,h+.07],[0,h+.01],[w,h+.07],[.07,h-.035],[-.12,h-.024]]);
            }
        }
        if (key==='possum') {
            patch(cream,0,.01,1.34,1.21);
            shape('#716877',[[-.53,1.09],[.53,1.09],[.2,.66],[0,.36],[-.2,.66]]);
        }
        if (key==='wolf') {
            patch('#4B596F',PI,.85,1.34,1.39);
            for (const side of sides)
                shape(cream,[[.04,-.25],[.4,-.12],[.66,-.08],[1.46,.22],[1.22,-.09],
                    [1.63,-.03],[1.18,-.58],[.56,-.96],[0,-.91]],side);
        }
        if (s.tabby) {
            for (const side of sides) {
                for (let i=0;i<2;i++) {
                    const y=.15-i*.35;
                    shape(s.tabby,[[1.9,y+.37],[1.33,y+.26],[.85,y-.04],[1.35,y+.03],[1.76,y+.07]],side);
                }
                shape(s.tabby,[[.19,1.53],[.68,1.19],[.43,.68],[.28,.52],[.27,.89]],side);
            }
            shape(s.tabby,[[-.11,1.4],[.13,1.38],[.075,.78],[0,.43],[-.087,.77]]);
        }
        for(const side of sides) {
            if(key==='giantPanda')
                patch(dark,side*.5,.085,.365,.466,side*.49);
            if(key==='possum')
                patch('#453B46',side*.57,.2,.34,.32,side*.34);
            if (key==='tiger'||key==='spitz'||key==='lion'||key==='otter') {
                patch(cream,side*.68,-.405,.61,.286,side*.18);
            }
            if (key==='tiger'||key==='wolf'||key==='otter'||key==='borderCollie')
                patch(cream,side*.49,.55,.187,.08,-side*.17);
            if(s.tabby && (key==='bengal'||key==='tiger'||key==='munchkin')) {
                for(const x of [.72,.84,1.03]) patch(s.tabby,side*x,-.17-(x-.8)*.25,.042,.057);
            }
        }
        if (s.muzzle) {
            const z=skin.normal.z, q=s.muzzle;
            if (z>-.52) {
                c.save();
                // Only the protruding portion of the snout can be seen
                // from behind, never a second nose on the back of the head.
                if(z<0) {
                    c.beginPath();
                    c.rect(-150,-150,300,300);
                    t.lump(c,m,0,0,0,...t.DIM.skull);
                    c.clip('evenodd');
                }
                c.globalAlpha*=t.smooth(z,-.52,-.13);
                c.beginPath();
                t.lump(c,m,q.x,q.y,q.z,...q.r);
                c.fillStyle=cream;
                c.fill();
                c.restore();
            }
        } else if (s.muzzleColor) {
            const small=key==='persian' || key==='britishShorthair';
            for (const side of sides)
                patch(cream,side*.14,small ? -.22 : -.27,small ? .205 : .26,small ? .154 : .205);
        }
    }

    function belly(c,m,t) {
        return coatSurface(c,t,m.belly.p,m.belly.axes,m.belly.r);
    }
    function burger(c,m,t,coat,layer) {
        layer(t.TAIL,()=>{
            solid(c,'#E79742');
            const bun=headSurface(c,m,t,{x:0,y:13,z:-5,r:[29,14.5,23.5]});
            for(let row=0;row<2;row++){
                for (let i=0;i<10;i++) {
                    const az=(i+row*.5)*PI/5;
                    bun.patch('#FFF1AB',az,.41+row*.58,.039+row*.02,.119,cos(3*az)*.76);
                }
            }
        });
        layer(t.BODY,()=>{
            const {shape}=belly(c,m,t);
            solid(c,'#DD873C');
            // Split the bands into quadrants at the longitude seam.
            for (let i=-2;i<2;i++) {
                const az=i*PI*.5, end=az+PI*.5+.02;
                shape('#74392A',[[az,-.43],[end,-.43],[end,.33],[az,.33]]);
                shape('#F9BB31',[[az,-.04],[az+.36,-.33],[az+.72,-.03],[end,-.06],
                    [end,.23],[az,.23]]);
                shape('#DB4028',[[az,.07],[end,.1],[end,.44],[az,.44]]);
                shape('#86BE45',[[az,.33],[az+.24,.21],[az+.56,.33],[az+.9,.14],
                    [az+1.28,.27],[end,.21],[end,.77],[az,.76]]);
            }
        });
        for(let i=0;i<4;i++) layer(i+1,()=>solid(c,i<2 ? '#FFE3B4' : '#F4A29B'));
        layer(t.SKULL,()=>{
            const {patch}=headSurface(c,m,t);
            for(const side of sides) {
                patch('#FFEDC6',side*.51,-.48,.66,.31,.3*side);
                patch('#EE8D7E',side*.75,-.22,.18,.105);
            }
            patch('#FFF0D3',0,-.29,.34,.24);
        });
        for (const side of sides)
            layer(side===1 ? t.EARL : t.EARR,()=>ears(c,m,null,t,coat,{},side));
    }

    function bird(c,m,p,t,coat,layer,s) {
        const penguin=coat.animal==='penguin';
        layer(t.BODY,()=>{
            const {patch}=belly(c,m,t);
            patch(penguin ? '#FFF9EB' : '#FFE99A',0,-.14,1.16,1.47);
            if(penguin) patch('#FFE7A6',0,.78,.98,.33);
        });
        for(const side of sides) {
            layer(side>0 ? 3 : 4,()=>{
                solid(c,penguin ? '#FC9A38' : '#F38622');
                const {heel,web,up,fore}=m.flippers[side];
                for(const j of [-1,1]){
                    const a=t.project(t.at(m,web.x+j*1.3,web.y+3*fore,web.z-3*up));
                    const b=t.project(t.at(m,heel.x+side*2+j*3,heel.y+2*fore+12*up,heel.z+12*fore-2*up));
                    const dx=b.x-a.x,dy=b.y-a.y;
                    spot(c,(a.x+b.x)/2,(a.y+b.y)/2,.5*hypot(dx,dy),.61,'#BA5725',.68,atan2(dy,dx));
                }
            });
            layer(side>0 ? 1 : 2,()=>{
                solid(c,penguin ? '#1D273E' : '#FFE786');
                const paw=side>0 ? p.legFL : p.legFR;
                const wing=t.project(t.at(m,paw.x,paw.y,paw.z));
                spot(c,wing.x,wing.y,7.2,7.2,penguin ? '#48576E' : '#FFF3AE');
            });
        }
        layer(t.SKULL,()=>{
            const {patch,normal}=headSurface(c,m,t);
            for(const side of sides) {
                if(penguin) patch('#FFF9EB',side*.47,-.095,.62,.89,-side*.22);
                patch(penguin ? '#F6B894' : '#FF9B51',side*.79,-.14,.18,.09,-side*.12);
            }
            if (penguin) patch('#FFF9EB',0,-.52,.79,.6);
            if (normal.z<-.49) return;
            if(normal.z<0){
                c.beginPath();
                c.rect(-120,-150,240,300);
                t.lump(c,m,0,0,0,...t.DIM.skull);
                c.clip('evenodd');
            }
            c.globalAlpha*=t.smooth(normal.z,-.49,-.18);
            const a=s.muzzle,gap=3.5*p.mouth.open;
            if(gap>.18) {
                c.beginPath();
                t.lump(c,m,0,a.y-1.4-gap*.31,a.z-.3,a.r[0]*.86,3+gap,a.r[2]*.86);
                c.fillStyle='#853339';
                c.fill();
            }
            c.beginPath();
            t.lump(c,m,0,a.y-2.6-gap,a.z-.8,a.r[0]*.86,3.2,a.r[2]*.94);
            c.fillStyle='#D66320';
            c.fill();
            if(gap>.18) {
                const lower=headSurface(c,m,t,{x:0,y:a.y-2.6-gap,z:a.z-.8,
                    r:[a.r[0]*.86,3.2,a.r[2]*.94]});
                lower.patch('#853339',0,.45,1.36,.65);
                lower.patch('#FF9881',0,.3,.49,.28);
            }
            c.beginPath();
            t.lump(c,m,0,a.y+gap*.48,a.z,...a.r);
            c.fillStyle=s.muzzleColor;
            c.fill();
            const top=headSurface(c,m,t,{...a,y:a.y+gap*.48});
            for (const side of sides)
                top.patch('#BC5827',side*.26,.63,.071,.14);
        });
    }

    function fins(c,m,p,t,coat,layer) {
        for (const side of sides) {
            layer(side>0?t.EARL:t.EARR,()=>{
                solid(c,'#EB467A');
                for(const g of m.gills) {
                    if(g.side!==side) continue;
                    const base=t.project(g.base),tip=t.project(g.tip);
                    const x=tip.x-base.x,y=tip.y-base.y;
                    spot(c,base.x+x*.51,base.y+y*.51,hypot(x,y)*.49,1.21,'#FF96A3',1,atan2(y,x));
                }
            });
        }
        layer(t.TAIL,()=>{
            solid(c,'#F7799E');
            for (let i=0;i<m.tail.length;i++) {
                const a=t.project(m.tail[i]);
                spot(c,a.x,a.y,7-3*i/m.tail.length,6-3*i/m.tail.length,coat.fur);
            }
        });
        for(let i=1;i<=4;i++) layer(i,()=>solid(c,'#FC8DA9'));
        layer(t.SKULL,()=>{
            const {patch}=headSurface(c,m,t);
            patch('#FFD3D9',0,-.72,1.15,.45);
            for (const side of sides) {
                patch('#EF638A',side*.8,-.19,.205,.12,side*.1);
                for(const [a,e] of [[.29,.35],[.48,.49],[.7,.37]])
                    patch('#ED719D',side*a,e,.044,.054);
            }
        });
    }

    function frog(c,m,t,layer) {
        layer(t.SKULL,()=>{
            const {patch}=headSurface(c,m,t);
            patch('#F2F6BB',0,-.75,1.35,.53);
            for (const side of sides) {
                patch('#F2976F',side*.64,-.13,.153,.097);
                patch('#36512F',side*.13,.03,.034,.047);
                patch('#499847',side*1.63,.35,.15,.2);
                patch('#499847',side*2.11,.6,.11,.145);
            }
        });
        layer(t.BODY,()=>{
            const up=t.back(m), forward=t.nrm(t.sub(m.chest,m.pelvis));
            const across=t.nrm(t.cross(up,forward));
            const skin=coatSurface(c,t,m.spine,[across,up,forward],[16.5,17,31]);
            skin.patch('#E4EC9F',0,-.93,1.19,1.18);
            for(const side of sides) for (const [a,e,r] of [[1.91,.69,.21],[1.32,1.04,.16],[2.34,.71,.13]]) {
                skin.patch('#448D42',a*side,e,r,r);
            }
        });
        for (const side of sides) {
            layer(side>0 ? 3 : 4,()=>solid(c,'#5AA541'));
            const part=side>0 ? 1 : 2;
            const toe=t.project(m.pads[part]);
            layer(part,()=>spot(c,toe.x,toe.y,12,10,'#F4B44B'));
        }
    }

    function shell(c,m,p,t,layer) {
        layer(t.TAIL,()=>{
            solid(c,'#99534C');
            const {patch,shape}=coatSurface(c,t,m.house.p,m.house.axes,m.house.r);
            for (let i=0;i<11;i++) {
                const a=2*PI*i/11;
                shape('#DF8761',[[a,-1.25],[a+.22,.15],[a,1.38],[a+.36,1.39],[a+.53,.12],[a+.44,-1.25]]);
            }
            for(const side of sides) {
                const az=side*1.88;
                patch('#F8C791',az,.24,1.12,1.13);
                patch('#BE6646',az,.24,.94,.95);
                // The spiral follows the curved sides of the house, so the
                // coil compresses under rotation along with its outer lip.
                const ribbon=[];
                for(const edge of [1,-1]) for(let j=0;j<=88;j++) {
                    const a=(edge===1 ? j : 88-j)*.147;
                    const r=.06+.059*a+edge*(.051+.005*a);
                    ribbon.push([az+side*r*cos(a),.24+r*sin(a)]);
                }
                shape('#FFD6A1',ribbon);
                patch('#FFD6A1',az+.06*side,.24,.07,.071);
            }
        });
        for (const side of sides) {
            layer(side>0 ? 3 : 4,()=>solid(c,'#A74231'));
            layer(side>0 ? 1 : 2,()=>{
                const a=t.project(m.chest);
                const fill=c.createLinearGradient(0,a.y-18,0,a.y+10);
                fill.addColorStop(0,'#FFBB81');
                fill.addColorStop(.58,'#F56644');
                fill.addColorStop(1,'#CE3F28');
                solid(c,fill);
            });
        }
        layer(t.SKULL,()=>{
            const {patch}=headSurface(c,m,t);
            for(const side of sides) patch('#DF4538',side*.77,.12,.16,.15);
        });
    }

    // A single-colour coat can hide a curled paw against the chest. Check
    // the sole direction through barrel rolls as well as taps and falls.
    function paintLegs(c,m,p,t,coat,s,visible=true) {
        const key=coat.animal;
        const markings=s.socks || key==='tiger' || key==='bengal';
        const paws=key!=='capybara' && key!=='otter' && key!=='possum';
        const front=paws ? t.smooth(cos(p.root.yaw),.12,.78) : 0;
        let up=paws ? p.eyes.dizzy*t.smooth(abs(p.root.roll),1.7,2.5) : 0;
        if (paws && p.root.pivotY>0) {
            const sole=t.project(t.dir(m,t.V(0,-1,0))).depth;
            up=max(up,t.smooth(p.root.pivotY,0,18)*t.smooth(sole,.08,.43));
        }
        if (!markings && !up && (!front || max(p.legFL.y,p.legFR.y)<=24)) return;
        if (!visible) visibility(t);
        for (let i=0;i<4;i++) {
            const opacity=max(up,i<2 ? front*t.smooth(p[legs[i]].y,24,39) : 0);
            if (!markings && !opacity) continue;
            c.save();
            mask(c,t,i+1,true);
            limb(c,m,t,coat,s,i,opacity);
            c.restore();
        }
    }
    function pads(c,m,p,t,{coat},color,visible=false) {
        paintLegs(c,m,p,t,coat,{padColor:color},visible);
    }
    function paint(c,m,p,t,{coat},s) {
        visibility(t);
        function layer(id,draw) {
            c.save();
            mask(c,t,id,true);
            draw();
            c.restore();
        }
        switch(coat.animal) {
        case 'burgerHamster': return burger(c,m,t,coat,layer);
        case 'duck':
        case 'penguin': return bird(c,m,p,t,coat,layer,s);
        case 'axolotl': return fins(c,m,p,t,coat,layer);
        case 'frog': return frog(c,m,t,layer);
        case 'hermitCrab': return shell(c,m,p,t,layer);
        }
        if (s.tailColor || s.bands || s.tip) layer(t.TAIL,()=>tail(c,m,t,coat,s));
        layer(t.BODY,()=>body(c,m,p,t,coat,s));
        paintLegs(c,m,p,t,coat,s);
        layer(t.SKULL,()=>head(c,m,p,t,coat,s));
        for (const side of sides)
            layer(side===1 ? t.EARL : t.EARR,()=>ears(c,m,p,t,coat,s,side));
    }

    function snout(c,m,p,t,coat,s) {
        const key=coat.animal, big=!!s.muzzle;
        const skin=headSurface(c,m,t,s.muzzle);
        const at=skin.at, patch=skin.patch;
        const front=skin.normal.z;
        if(front<.015) return;
        const noseEl=big ? .31 : key==='persian' ? -.114 : -.19;
        const nose=at(0,noseEl);
        if (t.depthAt(nose.x,nose.y,1<<t.SKULL)>nose.depth+1) return;
        c.save();
        c.globalAlpha*=t.smooth(front,.015,.25);
        const open=t.clamp(p.mouth.open,0,1);
        const grin=p.eyes.happy, small=key==='sphynx' || key==='persian';
        const width=big ? .39 : small ? .095 : .12;
        const el=big ? -.19 : noseEl-.154;
        if (open>.07) {
            const rx=big ? .31+.23*open : .125+.157*open;
            const ry=(big ? .5 : .23)*open;
            patch(coat.mouth,0,el-ry*.55,rx,ry);
            patch('#FC8692',0,el-ry*1.04,rx*.66,ry*.4);
            if(s.dog && p.eyes.dizzy<.1) {
                const a=at(0,el-.23), up=t.project(m.headAxes.y);
                const pant=t.smooth(open,.1,.43)*(1-t.smooth(p.fx.meow,.04,.69));
                if(pant>0 && a.f>0) {
                    const d=3.5*open+3.4*pant;
                    const w=(key==='wolf' ? 3.1 : 3.6)*pant;
                    c.save();
                    c.translate(a.x,a.y);
                    c.rotate(atan2(up.x,-up.y)*.51+.085*sin(p.tail.phase));
                    c.scale(.63+.37*front,1);
                    c.fillStyle='#ED7680';
                    c.beginPath();
                    c.moveTo(-w,-1);
                    c.quadraticCurveTo(-.06,-2.6,w,-1);
                    c.bezierCurveTo(w+.9,d*1.62,-w-.9,d*1.62,-w,-1);
                    c.fill();
                    spot(c,0,d*.22,.42,d*.33,'#AE465B',.72);
                    c.restore();
                }
            }
        } else {
            for (const side of sides) {
                const pts=[];
                for (let i=0;i<=9;i++) {
                    const u=i/9;
                    const dx=side*u*width*(big ? 1.12 : 1.25);
                    const dy=(big ? .145 : .073)*(3.6*u*(u-1)+u*(.12+grin));
                    const q=at(dx,el+dy);
                    if(q.f>.03) pts.push(q);
                }
                line(c,ink,max(.91,t.DIM.eyeW*.59),pts);
            }
        }
        if(key==='capybara') {
            for(const side of sides) patch(ink,.18*side,.26,.097,.077,side*.42);
            line(c,ink,1.25,[at(0,.14),at(0,-.21)]);
        } else {
            patch(coat.nose,0,noseEl,width,width*(big?.7:.67));
            patch('#FFF8F0',-width*.31,noseEl+width*.24,width*.21,width*.103,.2);
        }
        if(key==='otter' || key==='possum' || key==='lion' || key==='tiger') {
            for(const side of sides) for(let j=0;j<3;j++) {
                const az=(big?.54:.232)+j%2*(big?.15:.076);
                const y=(big?.086:-.248)-j*(big?.18:.048);
                const r=big ? .061 : .032;
                patch('#77403B',side*az,y,r,r);
            }
        }
        c.restore();
    }
    // A stalk rotates with the head. Its pupil can still track independently.
    // Use the projected up axis to keep lids level through a profile turn.
    function raisedEyes(c,m,p,t,{coat,hi,minW}) {
        const frog=coat.animal==='frog';
        const forward=t.project(m.headAxes.z), up=t.project(m.headAxes.y);
        const roll=atan2(up.x,-up.y), eyes=p.eyes;
        const r=frog ? 7.15 : 5.62, radius=frog ? 9.6 : 7.7;
        const front=forward.depth/t.spec.head;
        for (const side of sides) {
            const a=t.project(side>0 ? m.earL.tip : m.earR.tip);
            const near=t.project(m.headAxes.x).depth*side;
            const facing=front+.37*near;
            const opening=t.smooth(facing,-.08,.1);
            if(opening<.005) continue;
            const aperture=t.smooth(facing,-.08,.76);
            const shift=(frog ? 4.1 : 2.1)+(1-aperture)*radius*.52;
            const x=a.x+forward.x*shift;
            const y=a.y+forward.y*shift;
            const cover=t.depthAt(x,y,1<<(side>0 ? t.EARL : t.EARR));
            if(cover>a.depth+radius+1) continue;
            c.save();
            c.globalAlpha*=opening;
            mask(c,t,side>0 ? t.EARL : t.EARR,true);
            c.translate(x,y);
            c.rotate(roll);
            c.scale(.13+.87*aperture,1);
            const open=t.clamp(eyes.open,0,1.1), happy=t.clamp(eyes.happy,0,1);
            const width=max(minW,frog ? 1.84 : 1.52);
            if(eyes.dizzy>.5) {
                spot(c,0,0,r,r,coat.eye);
                const arc=[], n=hi ? 44 : 30;
                for(let i=0;i<=n;i++) {
                    const u=i/n,a=t.TAU*2.15*u+eyes.phase*side;
                    const rad=r*(.06+.85*u);
                    arc.push({x:side*rad*cos(a),y:rad*sin(a)});
                }
                line(c,coat.lid,width*.86,arc);
            } else {
                const lid=1-min(open,1)*(1-happy);
                const height=r*open*(1-happy);
                const rim=[], n=hi ? 40 : 26;
                for(let i=0;i<n;i++) {
                    const a=t.TAU*i/n;
                    rim.push({x:r*cos(a),y:height*sin(a)+lid*(1-2*happy)*sin(a)**2*r*.47});
                }
                c.beginPath();
                rim.forEach(({x,y},i)=>i ? c.lineTo(x,y) : c.moveTo(x,y));
                c.closePath();
                c.fillStyle=coat.eye;
                c.fill();
                // These lids close linearly, unlike the curved skull decals.
                // The pupil can still peek through until the two rims meet.
                c.strokeStyle=eyeRim(coat.eye,coat.lid,height/width,t.smooth);
                c.lineWidth=width;
                c.stroke();
                if(height>0) {
                    const f=eyes.focus, co=cos(roll), si=sin(roll);
                    const dx=(f ? f.x*co-f.y*si : eyes.lookX)*r*.23;
                    const dy=-(f ? f.x*si+f.y*co : eyes.lookY)*r*.23;
                    c.clip();
                    spot(c,dx,dy,r*.78,r*.81,coat.pupil);
                    spot(c,dx-r*.22,dy-r*.34,r*.21,r*.23,'#FFFFFF');
                    if(hi) spot(c,dx+r*.31,dy+r*.25,r*.092,r*.09,'#FFFFFF',.89);
                }
            }
            c.restore();
        }
        if(p.overhead) {
            const center=overheadCenter(m,t.project,m.house?.p);
            for(let i=0;i<8;i++) {
                const a=t.TAU*i/8;
                const x=center.x+cos(a)*7, top=center.y+sin(a)*7;
                const trail=(p.overhead.phase-i/8+4)%1;
                spot(c,x,top,3.77,2.62,'#FFFDF8',p.overhead.alpha,a);
                spot(c,x,top,2.75,1.61,'#493943',p.overhead.alpha*(.22+.78*trail),a);
            }
        }
    }
    function smile(c,m,p,t,{coat,minW}) {
        const {normal,at,patch}=headSurface(c,m,t);
        if (normal.z<-.14) return;
        const frog=coat.animal==='frog', crab=coat.animal==='hermitCrab';
        const el=frog ? -.24 : crab ? -.14 : -.26;
        const q=at(0,el);
        if (t.depthAt(q.x,q.y,1<<t.SKULL)>q.depth+1.1) return;
        c.save();
        c.globalAlpha*=t.smooth(normal.z,-.14,.28);
        const open=t.clamp(p.mouth.open,0,1);
        const w=frog ? .47 : crab ? .29 : .21;
        const h=(crab ? .25 : .175)*(1+.66*p.eyes.happy);
        if(open>.075) {
            patch(coat.mouth,0,el-.1*open,w*(.66+.27*open),.36*open);
            patch('#FD8F90',0,el-.276*open,w*.44,.136*open);
        } else {
            const pts=[];
            for(let i=-10;i<=10;i++) {
                const u=i*.1, a=at(u*w,el+h*u*u);
                if(a.f>.015) pts.push(a);
            }
            line(c,coat.nose,max(minW,1.56),pts);
        }
        c.restore();
    }
    function face(c,m,p,t,style,s) {
        const key=style.coat.animal;
        if(s.raisedEyes) raisedEyes(c,m,p,t,style);
        if(s.raisedEyes || key==='axolotl') smile(c,m,p,t,style);
        else if(key!=='duck' && key!=='penguin') snout(c,m,p,t,style.coat,s);
    }
    return {paint, face, pads, rings, tipVisibility};
}
