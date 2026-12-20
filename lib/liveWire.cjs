const net = require('node:net');
const crypto = require('node:crypto');
const path = require('node:path');
const os = require('node:os');
const sign = (key, data) => crypto.createHmac('sha256', key).update(data).digest('hex');
function endpoint(key) {
  const name = 'pneuma-' + sign(key, 'live-v1').slice(0,40);
  return process.platform === 'win32' ? '\\\\.\\pipe\\' + name : path.join(os.tmpdir(),name+'.sock');
}
function packet(key, data) {
  const body = JSON.stringify(data);
  return sign(key,body) + body + '\n';
}
function receive(socket,key,limit,fn) {
  let buf = '';
  socket.setTimeout(30000,()=>socket.destroy());
  socket.setEncoding('utf8');
  socket.on('data',chunk=>{
    buf += chunk;
    if (buf.length>limit) return socket.destroy();
    if (!buf.includes('\n')) return;
    socket.removeAllListeners('data');
    try {
      const body=buf.slice(64,-1);
      if (buf.slice(0,64)!==sign(key,body)) return socket.destroy();
      fn(JSON.parse(body));
    } catch { socket.destroy(); }
  });
}
function listen(key, dispatch) {
  const seen=new Set(), connections=new Set();
  const server=net.createServer(socket=>{
    connections.add(socket);
    socket.on('error',()=>{});
    socket.on('close',()=>connections.delete(socket));
    receive(socket,key,100000,async msg=>{
      const {nonce,time}=msg;
      if (!Number.isFinite(time)||Math.abs(time-Date.now())>15000||typeof nonce!=='string'||seen.has(nonce)||seen.size>=2000) return socket.destroy();
      seen.add(nonce);
      setTimeout(()=>seen.delete(nonce),31000).unref();
      const controller=new AbortController();
      socket.once('close',()=>controller.abort());
      let reply;
      try { reply={nonce,value:await dispatch(msg,controller.signal)}; }
      catch(e) { reply={nonce,error:e.publicMessage || 'Request refused or unavailable'}; }
      if(!socket.destroyed) socket.end(packet(key,reply));
    });
  });
  server.maxConnections=32;
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(endpoint(key),()=>resolve(()=>{server.close(); for(const s of connections)s.destroy();}));
  });
}
function request(key,msg,signal) {
  return new Promise((resolve,reject)=>{
    const nonce=crypto.randomUUID();
    const s=net.connect(endpoint(key),()=>s.write(packet(key,{...msg,nonce,time:Date.now()})));
    const abort=()=>s.destroy();
    if(signal?.aborted) abort();
    signal?.addEventListener('abort',abort,{once:true});
    s.on('error',()=>{});
    s.on('close',()=>{signal?.removeEventListener('abort',abort);reject(Error('Pneuma offline, access revoked or request cancelled. Recheck state before retrying.'));});
    receive(s,key,8000000,r=>{
      if(r.nonce!==nonce||r.error) reject(Error(r.error||'Invalid reply'));
      else resolve(r.value);
      s.end();
    });
  });
}
module.exports={request,listen};
