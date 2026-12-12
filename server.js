const express=require('express');
const http=require('http');
const path=require('path');
const {Server}=require('socket.io');
const app=express(),server=http.createServer(app),io=new Server(server,{cors:{origin:"*"}});
app.use(express.static(path.join(__dirname,'public')));
app.get('/health',(req,res)=>res.json({ok:true,service:'ONE PIECE CARD ARENA 3D'}));
const rooms=new Map(), players=new Map(), offers=new Map();
function roomPlayers(room){return [...(rooms.get(room)||new Map()).values()].map(p=>({id:p.id,name:p.name,online:true}))}
function sendErr(s,msg){s.emit('tradeError',msg)}
function owned(socket,cardId,qty){const p=players.get(socket.id);return !!p&&Number.isInteger(qty)&&qty>0&&(p.inventory[cardId]||0)>=qty}
function tradeView(o){return {id:o.id,room:o.room,from:{id:o.from,name:o.fromName,items:o.fromItems},to:{id:o.to,name:o.toName,items:o.toItems},status:o.status,acceptedBy:[...o.acceptedBy]}}
io.on('connection',socket=>{
 socket.on('registerPlayer',({name,inventory})=>{
  const safeName=String(name||'Pirate').trim().slice(0,18)||'Pirate';
  const safeInv={};
  if(inventory&&typeof inventory==='object')for(const [id,q] of Object.entries(inventory))if(/^[A-Z0-9-]{3,24}$/.test(id)&&Number.isInteger(q)&&q>0)safeInv[id]=Math.min(q,999);
  players.set(socket.id,{id:socket.id,name:safeName,inventory:safeInv,room:null});
  socket.emit('playerRegistered',{id:socket.id,name:safeName});
 });
 socket.on('joinRoom',({room,name,inventory})=>{
  if(!players.has(socket.id)){
   const safeInv={};if(inventory&&typeof inventory==='object')for(const [id,q] of Object.entries(inventory))if(/^[A-Z0-9-]{3,24}$/.test(id)&&Number.isInteger(q)&&q>0)safeInv[id]=Math.min(q,999);
   players.set(socket.id,{id:socket.id,name:String(name||'Pirate').slice(0,18),inventory:safeInv,room:null});
  }
  const p=players.get(socket.id);p.name=String(name||p.name).slice(0,18);
  room=String(room||'LOBBY').slice(0,24);
  if(p.room&&p.room!==room){socket.leave(p.room);rooms.get(p.room)?.delete(socket.id);io.to(p.room).emit('roomUpdate',{room:p.room,players:roomPlayers(p.room)})}
  p.room=room;socket.join(room);
  if(!rooms.has(room))rooms.set(room,new Map());
  rooms.get(room).set(socket.id,{id:socket.id,name:p.name});
  io.to(room).emit('roomUpdate',{room,players:roomPlayers(room)});
  socket.emit('serverMessage','เข้าห้องแล้ว · ผู้เล่นในห้องนี้เป็นผู้เล่นจริงที่เชื่อมต่ออยู่');
 });
 socket.on('tradeOffer',({toId,items})=>{
  const from=players.get(socket.id),to=players.get(toId);
  if(!from||!to||!from.room||from.room!==to.room||toId===socket.id)return sendErr(socket,'ต้องเลือกผู้เล่นจริงในห้องเดียวกัน');
  if(!Array.isArray(items)||!items.length||items.length>12)return sendErr(socket,'รายการการ์ดที่เสนอไม่ถูกต้อง');
  const clean=[];for(const it of items){const id=String(it.id||'');const qty=Number(it.qty);if(!/^[A-Z0-9-]{3,24}$/.test(id)||!Number.isInteger(qty)||qty<1||!owned(socket,id,qty))return sendErr(socket,'จำนวนการ์ดที่เสนอไม่ถูกต้องหรือมีไม่พอ');clean.push({id,qty})}
  const offer={id:Math.random().toString(36).slice(2,10).toUpperCase(),room:from.room,from:socket.id,fromName:from.name,to:toId,toName:to.name,fromItems:clean,toItems:[],status:'pending',acceptedBy:new Set(),created:Date.now()};
  offers.set(offer.id,offer);io.to(toId).emit('tradeIncoming',tradeView(offer));socket.emit('tradeSent',tradeView(offer));
 });
 socket.on('tradeRespond',({offerId,action,items})=>{
  const o=offers.get(String(offerId)),p=players.get(socket.id);
  if(!o||o.status!=='pending'||!p)return sendErr(socket,'ข้อเสนอนี้หมดอายุหรือไม่พร้อมใช้งาน');
  if(action==='reject'){
   if(socket.id!==o.to)return sendErr(socket,'มีเพียงผู้รับข้อเสนอเท่านั้นที่ปฏิเสธได้');
   o.status='rejected';io.to(o.from).emit('tradeUpdate',tradeView(o));socket.emit('tradeUpdate',tradeView(o));offers.delete(o.id);return;
  }
  if(action==='cancel'){
   if(socket.id!==o.from)return sendErr(socket,'เฉพาะผู้เสนอเท่านั้นที่ยกเลิกได้');
   o.status='cancelled';io.to(o.to).emit('tradeUpdate',tradeView(o));socket.emit('tradeUpdate',tradeView(o));offers.delete(o.id);return;
  }
  if(action==='counter'){
   if(socket.id!==o.to)return sendErr(socket,'มีเพียงผู้รับข้อเสนอเท่านั้นที่เพิ่มการ์ดตอบกลับได้');
   if(!Array.isArray(items)||!items.length||items.length>12)return sendErr(socket,'กรุณาเพิ่มการ์ดอย่างน้อย 1 ใบ');
   const clean=[];for(const it of items){const id=String(it.id||''),qty=Number(it.qty);if(!/^[A-Z0-9-]{3,24}$/.test(id)||!Number.isInteger(qty)||qty<1||!owned(socket,id,qty))return sendErr(socket,'การ์ดตอบกลับไม่ถูกต้องหรือมีไม่พอ');clean.push({id,qty})}
   o.toItems=clean;o.acceptedBy.clear();io.to(o.room).emit('tradeUpdate',tradeView(o));return;
  }
  if(action==='accept'){
   if(socket.id!==o.to&&socket.id!==o.from)return sendErr(socket,'คุณไม่ใช่ผู้เล่นในการแลกนี้');
   if(socket.id===o.to&&!o.toItems.length)return sendErr(socket,'ผู้รับต้องเพิ่มการ์ดตอบกลับก่อนยืนยัน');
   // Require recipient and proposer to both confirm the exact final terms.
   o.acceptedBy.add(socket.id);
   if(o.acceptedBy.size<2){io.to(o.room).emit('tradeUpdate',tradeView(o));return}
   const a=players.get(o.from),b=players.get(o.to);
   const enough=(player,items)=>items.every(it=>(player.inventory[it.id]||0)>=it.qty);
   if(!a||!b||!enough(a,o.fromItems)||!enough(b,o.toItems)){
    o.status='failed';io.to(o.room).emit('tradeUpdate',tradeView(o));offers.delete(o.id);return;
   }
   for(const it of o.fromItems){a.inventory[it.id]-=it.qty;if(!a.inventory[it.id])delete a.inventory[it.id];b.inventory[it.id]=(b.inventory[it.id]||0)+it.qty}
   for(const it of o.toItems){b.inventory[it.id]-=it.qty;if(!b.inventory[it.id])delete b.inventory[it.id];a.inventory[it.id]=(a.inventory[it.id]||0)+it.qty}
   o.status='completed';io.to(o.room).emit('tradeCompleted',{...tradeView(o),inventories:{[a.id]:a.inventory,[b.id]:b.inventory}});offers.delete(o.id);return;
  }
  sendErr(socket,'คำสั่งแลกเปลี่ยนไม่ถูกต้อง');
 });
 socket.on('disconnect',()=>{
  const p=players.get(socket.id);
  for(const [id,o] of offers){if(o.from===socket.id||o.to===socket.id){o.status='cancelled';io.to(o.room).emit('tradeUpdate',tradeView(o));offers.delete(id)}}
  if(p?.room){rooms.get(p.room)?.delete(socket.id);io.to(p.room).emit('roomUpdate',{room:p.room,players:roomPlayers(p.room)});if(!rooms.get(p.room)?.size)rooms.delete(p.room)}
  players.delete(socket.id);
 });
});
const PORT=process.env.PORT||3000;server.listen(PORT,'0.0.0.0',()=>console.log(`CARD ARENA server on ${PORT}`));
