'use strict';

// The shared rig owns the poses and drawing order. Batch its grid work into
// synchronous calls on the same JSRT thread, using the rig's typed arrays
// directly. A browser or a JS-only parity test still runs the original loops.
function nativeKernels(run) {
    const fieldInfo = new Float64Array(31), lightInfo = new Float64Array(20);
    const traceInfo = new Float64Array(12);
    let operations = new Float64Array(5*256), contours = new Float64Array(8192);
    let grid, shapes, size, cursor, opCount;
    return {
        begin(current,n,part,x,y,z,radius2,xx,xy,yy,invXX,invXY,invYY,slopeX,slopeY,variance) {
            grid=current;
            shapes={n,part,x,y,z,radius2,xx,xy,yy,invXX,invXY,invYY,slopeX,slopeY,variance};
            const {gw,gh,gx,gy,gs}=grid;
            fieldInfo.set([gw,gh,gx,gy,gs]);
            fieldInfo[30]=n;
            traceInfo.set([gw,gh,gx,gy,gs]);
            size=gw*gh;
            cursor=opCount=0;
        },
        segment(surface,first,last,blend,inset) {
            if (opCount===operations.length) {
                const next=new Float64Array(opCount*2);
                next.set(operations);
                operations=next;
            }
            operations[opCount++]=grid.field.indexOf(surface);
            operations[opCount++]=first;
            operations[opCount++]=last;
            operations[opCount++]=blend;
            operations[opCount++]=inset;
        },
        bodyEnd(marked) {
            fieldInfo[12]=marked ? opCount/5 : -1;
        },
        field(step,rest,earMelt,left,right,bounds,support,cosine,sine,raw,tmp) {
            fieldInfo.set([step,rest,earMelt,left.x,left.y,right.x,right.y],5);
            fieldInfo[13]=opCount/5;
            for (let leg=1;leg<=4;leg++) fieldInfo.set(bounds(leg),14+4*(leg-1));
            const {x,y,xx,xy,yy}=shapes;
            run(0,fieldInfo,operations,support,cosine,sine,x,y,xx,xy,yy,...grid.field,grid.sum,raw,tmp);
        },
        visibility(owners) {
            const {n,part,x,y,z,radius2,invXX,invXY,invYY,slopeX,slopeY,variance}=shapes;
            run(1,fieldInfo,owners,n,part,x,y,z,radius2,invXX,invXY,invYY,slopeX,slopeY,variance,...grid.field);
        },
        mask(owners,values,id,legs) {
            run(2,size,owners,values,id,legs,grid.field[id],grid.field[1],grid.field[2],grid.field[3],grid.field[4]);
        },
        trace(values,level,passes,box) {
            traceInfo[5]=level;
            traceInfo[6]=passes;
            traceInfo.set(box || [0,0,grid.gw-1,grid.gh-1],7);
            // Multiple paths live until the end of this draw (outline, fill,
            // markings). Their views must not alias subsequent traces.
            traceInfo[11]=cursor;
            let end=run(3,traceInfo,values,contours);
            if (end<0) {
                // At most two edges per cell, two coordinates per edge plus
                // a length for each closed contour.
                contours=new Float64Array(cursor+5*size);
                end=run(3,traceInfo,values,contours);
            }
            const paths=[];
            while (cursor<end) {
                const length=contours[cursor++];
                paths.push(contours.subarray(cursor,cursor+length));
                cursor+=length;
            }
            return paths;
        },
        curve(ctx,points) {
            // Move to the initial midpoint, emit the quadratic segments, close.
            const length=4+5*points.length/2;
            ctx.reserve(length);
            run(5,points,ctx.data,ctx.n);
            ctx.n+=length;
        },
        light(ctx,style,key,rim,left,top,pitch,w,h) {
            const {n,x,y,z,xx,yy,invXX,invXY,invYY,slopeX,slopeY,variance}=shapes;
            lightInfo.set([key.x,key.y,key.z,rim.x,rim.y,rim.z,style.from??-.15,style.to??.62,
                style.dark,style.bright,style.rim||0]);
            lightInfo.set(style.shade,11);
            lightInfo.set(style.glow,14);
            if (style.rim>0) lightInfo.set(style.back,17);
            // Write RGBX pairs directly into command 21, including the zero
            // padding in the final slot for an odd number of samples.
            ctx.emit(21,left-pitch/2,top-pitch/2,w*pitch,h*pitch,w,h);
            const slots=Math.ceil(w*h/2);
            ctx.reserve(slots);
            run(4,n,x,y,z,xx,yy,invXX,invXY,invYY,slopeX,slopeY,variance,
                left,top,pitch,w,h,lightInfo,ctx.data,ctx.n);
            ctx.n+=slots;
        }
    };
}
const accelerated=typeof globalThis.petKernel==='function' ? nativeKernels(globalThis.petKernel) : null;
CatRig.kernels=accelerated;
