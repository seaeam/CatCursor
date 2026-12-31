'use strict';

// animals.js has the original Playground curves, including the differences
// between the four dogs. Use the matching skeleton for the eight originals
// and borrow its angles, not its dimensions, for the other land mammals.
function registerTails(rig,base) {
    const lib=CatClips;
    const {mix,ss,clone}=lib.tools;
    const stretch=lib.stretchAt, call=lib.scream;
    const source={
        black:'cat', orange:'cat', scottishFold:'cat', britishShorthair:'cat',
        munchkin:'cat', japaneseBobtail:'cat', ragdoll:'cat', bengal:'cat',
        sphynx:'cat', persian:'cat',
        dog:'dog', pug:'pug', dachshund:'dachshund', golden:'golden',
        jackRussell:'dog', borderCollie:'golden', spitz:'pug',
        hamster:'hamster', rabbit:'rabbit',
        fox:'golden', panda:'golden', possum:'cat', wolf:'golden',
        lion:'cat', tiger:'cat', giantPanda:'hamster'
    };

    // The canine clips consult lib.animal for the breed, including when
    // they call scream(). Always restore it before the next body sample.
    const brushActions=new Set(['idle','walk','run','purr360','stretch']);
    let reading=false, brushRest;
    function apply(p,name,t,yaw,height=0,liveCall) {
        const coat=rig.coat, donor=source[coat];
        if (!donor) return p; // aquatic tails, feathers and shell-specific channels
        // The pug call changes lift, not the lateral swing borrowed by
        // the spitz. The live pose already carries that swing.
        if (coat==='spitz' && (name==='meow' || name==='sit' || name==='loading')) return p;
        const animal=lib.animal;
        // Same gait and skeleton: keep the sampled tail already on the body.
        if ((name==='walk'||name==='run') && donor===animal) return p;
        let q;
        reading=true;
        lib.animal=donor;
        try {
            if (donor==='golden' && coat!=='golden') brushRest ??= base.idle(0).tail.curlSide;
            if (liveCall) q=call(clone(p),...liveCall).tail;
            else if (name==='stretch') q=stretch(t,height).tail;
            else q=base[name](t,yaw).tail;
        } finally {
            lib.animal=animal;
            reading=false;
        }

        if (coat==='spitz') {
            // A longer coil sits beside the hip. Transfer only the pug's
            // oscillation around its neutral angles (0 and .12 radians).
            p.tail.side+=q.side;
            p.tail.curlSide+=q.curlSide-.12;
        } else {
            if (donor==='golden' && coat!=='golden' && brushActions.has(name)) {
                // The retriever's skeleton ends in a 22-unit fringe. A
                // full-length brush needs a smaller angle for the same arc.
                const width=rig.ANIMALS.golden.dim.tailLen/rig.ANIMALS[rig.animal].dim.tailLen;
                q.side*=width;
                q.curlSide=mix(brushRest,q.curlSide,width);
            }
            if (donor==='hamster' || donor==='rabbit') {
                // The short-tail adapters use these two channels for the
                // cheeks and ears. They don't bend a link on these rigs.
                q.wave=p.tail.wave;
                q.phase=p.tail.phase;
            }
            p.tail=q;
        }
        return p;
    }

    // Normal gait and wagging use the clip directly. Carry the previous pose
    // into a greeting and across rapid desktop turns of up to 30°
    // in one frame. Never apply a second spring to the repeating animation.
    lib.tailDynamics=()=>{
        const donor=source[rig.coat];
        if (!donor && rig.coat!=='axolotl' && rig.coat!=='otter') return;
        let heading,previous,weight=0,moving=false,entry,elapsed=0;
        return {
            orient(p,yaw,state) {
                moving=state==='walk'||state==='run';
            },
            follow(p,dt,state,reduced) {
                if (!reduced && state==='purr360') {
                    if (!elapsed) entry=previous;
                    elapsed+=dt;
                    if (entry && elapsed<.18) {
                        const w=ss(0,.18,elapsed);
                        for (const k of ['lift','side','curlUp','curlSide']) {
                            p.tail[k]=mix(entry[k],p.tail[k],w);
                        }
                    }
                } else {
                    entry=undefined;
                    elapsed=0;
                }
                if (reduced || state==='spinFall' || state==='roll' || state==='purr360') {
                    heading=previous=undefined;
                    weight=0;
                    return;
                }
                const q=p.tail;
                if (previous && dt>0) {
                    const turn=CatPose.wrap(p.root.yaw-heading);
                    const fast=moving ? ss(5,13,Math.abs(turn)/dt) : 0;
                    weight=Math.max(fast,weight-1.1*dt);
                    const keep=weight*Math.exp(-dt*9);
                    const lag=donor==='pug' ? .15 : .53;
                    q.side=mix(q.side,previous.side+fast*turn*lag,keep);
                    q.curlSide=mix(q.curlSide,previous.curlSide,keep);
                    q.lift=mix(q.lift,previous.lift,keep);
                    q.curlUp=mix(q.curlUp,previous.curlUp,keep);
                }
                heading=p.root.yaw;
                previous=q;
            }
        };
    };
    return {apply,get reading(){return reading;}};
}
