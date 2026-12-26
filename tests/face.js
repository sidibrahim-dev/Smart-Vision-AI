/**
 * Browser script for tests: replaces the camera with a DRAWN face (no real person) whose eyes can close and move.
 * window.pose(t) returns { r, l, x, y, turn }: openness of the person's right and left eye, gaze (x: +1 = image right), head turn.
 * It proves that the page reacts to a changing picture. It says nothing about accuracy with real people.
 */
(() => {
  const c = document.createElement('canvas'); c.width = 960; c.height = 720; const g = c.getContext('2d');
  const draw = (o) => {const {r=1,l=1,x=0,y=0,turn=0}=o;g.filter='none';let b=g.createLinearGradient(0,0,960,720);b.addColorStop(0,'#b9c4cc');b.addColorStop(1,'#8d99a3');g.fillStyle=b;g.fillRect(0,0,960,720);
g.fillStyle='#39495c';g.beginPath();g.ellipse(480,760,330,170,0,0,7);g.fill();g.fillStyle='#b98264';g.fillRect(405,520,150,140);
let s=g.createRadialGradient(450,300,40,480,360,290);s.addColorStop(0,'#e9b896');s.addColorStop(.6,'#d69d7a');s.addColorStop(1,'#a96f52');
g.fillStyle='#2b1d16';g.beginPath();g.ellipse(480,300,205,245,0,0,7);g.fill();g.fillStyle=s;g.beginPath();g.ellipse(480,365,175,225,0,0,7);g.fill();
g.fillStyle='#c98f6e';for(const k of[-1,1]){g.beginPath();g.ellipse(480+k*178,370,20,45,0,0,7);g.fill()}
// turn: -1 = towards the image's left (the person's right). The features slide across the head, the nose most.
g.save();g.translate(480+turn*62,0);g.scale(1-.16*Math.abs(turn),1);g.translate(-480,0);
for(const k of[-1,1]){const open=k<0?r:l,cx=480+k*72,cy=335;g.fillStyle='rgba(120,70,50,.25)';g.beginPath();g.ellipse(cx,cy,50,30,0,0,7);g.fill();
 g.strokeStyle='#2b1d16';g.lineWidth=11;g.lineCap='round';g.beginPath();g.moveTo(cx-k*38,cy-42);g.quadraticCurveTo(cx+k*8,cy-62,cx+k*46,cy-44);g.stroke();
 const h=15*open+.6;g.save();g.beginPath();g.moveTo(cx-37,cy+2);g.quadraticCurveTo(cx,cy-h*1.75,cx+37,cy);g.quadraticCurveTo(cx,cy+h*1.45,cx-37,cy+2);g.clip();g.fillStyle='#f4f1ee';g.fillRect(cx-45,cy-40,90,80);
 g.fillStyle='#4a3120';g.beginPath();g.arc(cx+x*17,cy+y*9-1,14.5,0,7);g.fill();g.fillStyle='#0c0705';g.beginPath();g.arc(cx+x*17,cy+y*9-1,6.5,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(cx+x*17+4,cy+y*9-6,2.6,0,7);g.fill();g.restore();
 g.strokeStyle='#3a2219';g.lineWidth=4;g.beginPath();g.moveTo(cx-37,cy+2);g.quadraticCurveTo(cx,cy-h*1.75,cx+37,cy);g.stroke();g.lineWidth=1.6;g.beginPath();g.moveTo(cx+37,cy);g.quadraticCurveTo(cx,cy+h*1.45,cx-37,cy+2);g.stroke()}
g.translate(turn*34,0);g.strokeStyle='rgba(110,60,40,.55)';g.lineWidth=4;g.beginPath();g.moveTo(462,345);g.quadraticCurveTo(452,420,442,440);g.quadraticCurveTo(480,468,518,440);g.stroke();g.fillStyle='rgba(70,30,20,.6)';for(const k of[-1,1]){g.beginPath();g.ellipse(480+k*17,449,8,4,0,0,7);g.fill()}
g.translate(-turn*16,0);g.fillStyle='#a8483f';g.beginPath();g.moveTo(420,505);g.quadraticCurveTo(460,488,480,496);g.quadraticCurveTo(500,488,540,505);g.quadraticCurveTo(480,545,420,505);g.fill();g.strokeStyle='#6d2a25';g.lineWidth=2.5;g.beginPath();g.moveTo(420,505);g.quadraticCurveTo(480,512,540,505);g.stroke();g.restore()};
  window.pose = () => ({});
  const real = navigator.mediaDevices.getUserMedia?.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (q) => {
    if (!q.video) return real(q); // the microphone stays the browser's own (test sound)
    const loop = () => { draw(window.pose(performance.now())); setTimeout(loop, 40); }; loop();
    return c.captureStream(25);
  };
})();
