// Works out a play's poses off to the side, so the page keeps drawing while the next plays get ready.
import{bake,slim}from'./motion.js';
onmessage=e=>{try{const b=slim(bake(e.data.play)),l=[b.ball.p.buffer,b.ball.q.buffer];for(const id in b.men)l.push(b.men[id].P.buffer,b.men[id].Q.buffer);postMessage({k:e.data.k,b},l)}catch(x){postMessage({k:e.data.k,err:String(x)})}};
