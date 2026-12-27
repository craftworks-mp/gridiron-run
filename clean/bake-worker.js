// Works out a play's poses off to the side, so the game keeps drawing while the next play gets ready.
import{bake,slim}from'./motion.js';
onmessage=e=>{const t0=performance.now();try{const b=slim(bake(e.data.play)),l=[b.ball.p.buffer,b.ball.q.buffer];for(const id in b.men)l.push(b.men[id].P.buffer,b.men[id].Q.buffer);postMessage({n:e.data.n,b,ms:performance.now()-t0},l)}catch(x){postMessage({n:e.data.n,err:String(x&&x.stack||x)})}};
