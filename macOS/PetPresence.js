'use strict';

// Progress is eased by the native clock. A single reversible path means a
// tiny mouse movement can interrupt any pose, including a jump in mid-air.
// Only the drawing copy moves. Keep input, grab targets and clip blending
// in the controller's original coordinates.
function presencePose(frame, coat, progress) {
    if (!(progress > 0)) return frame;
    const {sin, cos, PI, max, min} = Math;
    const {ss, mix} = CatClips.tools;
    const t = min(1,progress);
    const p = {};
    for (const joint in frame.pose) p[joint] = {...frame.pose[joint]};
    const {root,head,chest,pelvis,tail,earL,earR,legFL,legFR,legBL,legBR,eyes,shadow} = p;
    const arc = sin(PI*t), fold = ss(.04,.76,t), tip = ss(.17,.92,t);
    const beat = arc*sin(2*PI*t);
    const standing = .28+.72*ss(15,34,head.y);
    let shrink = .23, dx = 0, dy = 0;
    function bow(depth, tilt, lean, turn = 0) {
        head.y -= depth*fold*standing;
        chest.y -= depth*.52*fold*standing;
        head.pitch += tilt*fold;
        head.roll += lean*arc;
        head.yaw += turn*tip;
    }
    function foldEars(angle, spread) {
        earL.pitch += angle*tip;
        earR.pitch += angle*ss(.1,.83,t);
        earL.splay += spread*arc;
        earR.splay += spread*arc;
    }
    function paws(rise,back) {
        for (const paw of [legFL,legFR]) {
            paw.y += rise*arc;
            paw.z -= back*fold;
            paw.curl += .5*fold;
        }
    }
    function wrap(side,amount) {
        tail.side += side*fold;
        tail.curlSide -= amount*tip;
        tail.lift -= .36*tip;
        tail.wave += .32*arc;
    }
    function hop(height, lean, tuck) {
        // Plant, compress, then push off and let the feet trail the chest.
        const spring = ss(.13,.64,t), air = sin(PI*ss(.12,1,t));
        root.squash *= 1-.12*sin(PI*ss(0,.31,t))+.08*air;
        root.y += height*(.72*air+.28*spring);
        root.roll += lean*air;
        head.pitch -= .17*air;
        head.y += 3*air;
        for (const heel of [legBL,legBR]) {
            heel.y += 5*air;
            heel.z -= tuck*air;
        }
        paws(tuck,.4*tuck);
        shadow.scale *= 1-.37*air;
        shadow.alpha *= 1-.45*air;
    }
    function dogBow(depth, tilt, wag, ears) {
        bow(depth,.24,tilt,.12);
        foldEars(ears,.21);
        legFL.z += 6*fold;
        legFR.z += 5*tip;
        tail.side += wag*arc*sin(PI*3*t);
        tail.lift += .41*arc;
        pelvis.y += 1.8*arc;
        root.squash *= 1-.07*fold;
    }
    switch (coat) {
    case 'black':
        bow(12,.34,-.18,-.36);
        foldEars(.68,.13);
        wrap(1.33,1.46);
        legFR.y += 8*beat;
        break;
    case 'orange':
        bow(14,.23,.24,.32);
        paws(5,5);
        wrap(-1.18,-1.41);
        root.roll += .13*arc;
        break;
    case 'scottishFold':
        bow(15,.36,.12,-.15);
        foldEars(.57,.27);
        paws(4,6);
        head.y -= 2*beat;
        break;
    case 'japaneseBobtail':
        hop(12,-.1,7);
        root.yaw += .33*tip;
        tail.lift += .86*arc;
        earL.pitch += .43*beat;
        break;
    case 'britishShorthair':
        bow(9,.26,-.12,.13);
        root.squash *= 1-.11*fold;
        paws(3,4);
        wrap(1.02,.95);
        break;
    case 'munchkin':
        bow(7,.19,-.23,.21);
        legFL.y += 10*arc;
        legFL.z += 4*beat;
        legFR.z -= 4*tip;
        tail.curlUp += .57*tip;
        break;
    case 'ragdoll':
        bow(14,.22,-.31,-.19);
        foldEars(.42,.18);
        legFL.z += 8*fold;
        legFR.z += 6*tip;
        wrap(1.5,1.18);
        break;
    case 'bengal':
        hop(14,.12,8);
        root.yaw -= .34*tip;
        root.pitch += .09*arc;
        tail.lift += .68*beat;
        foldEars(.47,.21);
        break;
    case 'sphynx':
        bow(10,.29,.19,-.12);
        foldEars(1.04,.43);
        earL.splay += .16*beat;
        wrap(-.89,-.78);
        break;
    case 'persian':
        bow(13,.3,-.15,.25);
        paws(6,5);
        wrap(-1.63,-1.61);
        chest.x += 2.8*arc;
        break;
    case 'dog':
        dogBow(15,-.21,.87,.64);
        legFR.y += 6*arc;
        break;
    case 'pug':
        dogBow(9,.32,.48,.29);
        head.x += 2.5*beat;
        tail.curlUp += .53*fold;
        break;
    case 'dachshund':
        dogBow(8,-.14,.72,.88);
        head.z += 6*fold;
        root.yaw += .18*arc;
        shrink = .19;
        break;
    case 'golden':
        dogBow(14,.23,1.04,.82);
        legFL.y += 8*arc;
        earR.pitch += .28*beat;
        break;
    case 'jackRussell':
        hop(17,.16,9);
        head.roll -= .28*beat;
        tail.side += .92*sin(4*PI*t)*arc;
        foldEars(.91,.18);
        break;
    case 'borderCollie':
        dogBow(17,-.13,.59,.49);
        head.yaw -= .51*arc;
        chest.x -= 4*arc;
        break;
    case 'spitz':
        hop(11,-.18,6);
        foldEars(.45,.12);
        tail.curlUp += .83*arc;
        head.roll += .3*arc;
        break;
    case 'rabbit':
        hop(25,.067,10);
        foldEars(1.03,.17);
        head.roll -= .1*beat;
        earR.pitch += .28*beat;
        break;
    case 'hamster':
        bow(8,.23,.18,-.26);
        paws(14,3);
        root.squash *= 1-.14*fold;
        shrink = .34;
        break;
    case 'burgerHamster':
        bow(8,.2,-.23,.2);
        root.squash *= 1-.15*fold+.07*beat;
        legFL.y += 9*arc;
        legFR.y += 12*arc;
        root.roll += .17*beat;
        shrink = .29;
        break;
    case 'spider':
        // The elevated abdomen takes the weight as the eight feet fold in.
        head.y += 9*arc;
        root.y += 43*t;
        root.roll += .11*beat;
        legFL.y += 24*fold;
        legFR.y += 20*tip;
        shadow.alpha *= 1-fold;
        shrink = .32;
        break;
    case 'crab':
        dx = 29*t;
        head.yaw += .28*arc;
        root.roll -= .095*beat;
        legFL.y += 22*arc;
        legFR.y += 15*tip;
        legFL.z += 16*fold;
        legFR.z += 14*tip;
        shrink = .16;
        break;
    case 'hermitCrab':
        bow(6,.32,.1);
        foldEars(.9,.24);
        for (const arm of [legFL,legFR]) {
            arm.x *= 1-.53*fold;
            arm.z -= 12*tip;
            arm.y += 5*beat;
        }
        head.z -= 18*tip;
        root.yaw += .37*fold;
        shrink = .14;
        break;
    case 'axolotl':
        head.yaw -= .37*arc;
        head.pitch += .22*tip;
        head.roll += .17*beat;
        root.yaw += .46*beat;
        tail.side -= .95*sin(PI*2*t);
        tail.curlSide += .82*arc;
        foldEars(.66,.32);
        dy = 12*t;
        shadow.alpha *= 1-tip;
        break;
    case 'frog':
        hop(32,-.045,14);
        root.pitch -= .19*arc;
        head.roll += .08*arc;
        legBL.x += 6*arc;
        legBR.x -= 6*arc;
        break;
    case 'duck': {
        const wing = arc*(.62+.38*cos(4*PI*t));
        hop(10,.14,3);
        head.z += 4*beat;
        legFL.x += 12*wing;
        legFR.x -= 12*wing;
        legFL.y += 17*wing;
        legFR.y += 17*wing;
        break;
    }
    case 'penguin':
        bow(6,.17,-.21);
        root.roll += .21*beat;
        legFL.x += 10*arc;
        legFR.x -= 10*arc;
        legFL.y += 17*arc;
        legFR.y += 5*tip;
        legBL.y += 7*max(0,beat);
        legBR.y += 7*max(0,-beat);
        dx = 10*fold;
        break;
    case 'fox':
        bow(12,.22,.21,-.47);
        foldEars(.66,.15);
        wrap(1.85,1.39);
        root.yaw += .39*fold;
        break;
    case 'panda': // Red panda balances with a large ringed tail.
        bow(8,.15,-.19,.33);
        paws(16,2);
        wrap(-1.63,-1.26);
        root.roll += .094*beat;
        break;
    case 'possum':
        bow(10,.24,.34,-.34);
        paws(9,6);
        root.roll += .29*fold;
        tail.curlSide -= 1.74*fold;
        tail.curlUp += 1.05*tip;
        break;
    case 'otter':
        bow(8,.27,-.26,.2);
        paws(12,4);
        legFL.x *= 1-.53*fold;
        legFR.x *= 1-.53*fold;
        root.roll += .19*arc;
        tail.side += 1.1*beat;
        break;
    case 'capybara':
        bow(11,.32,-.09,-.06);
        earL.pitch += .41*beat;
        earR.pitch -= .3*beat;
        root.squash *= 1-.09*fold;
        shrink = .16;
        break;
    case 'giantPanda':
        bow(13,.32,.29,.23);
        paws(14,7);
        root.roll -= .24*arc;
        root.squash *= 1-.1*fold;
        break;
    case 'wolf':
        dogBow(8,-.19,.42,.68);
        head.pitch -= .55*arc;
        head.y += 7*arc;
        root.yaw -= .28*fold;
        break;
    case 'lion':
        bow(12,.28,-.09,-.32);
        head.roll += .28*beat;
        legFL.z += 9*fold;
        tail.curlUp += .62*tip;
        break;
    case 'tiger':
        hop(12,-.14,10);
        root.yaw += .3*arc;
        head.yaw -= .42*arc;
        legFR.z += 12*tip;
        wrap(-1.09,-.82);
        break;
    }
    eyes.open *= 1-ss(.17,.72,t);
    eyes.happy = mix(eyes.happy,1,ss(.1,.63,t));
    shadow.alpha *= 1-tip;
    p.fx.zzz *= 1-fold;
    return {...frame, pose:p, scale:frame.scale*(1-shrink*t),
        x:frame.x+frame.scale*dx, y:frame.y+frame.scale*dy};
}
