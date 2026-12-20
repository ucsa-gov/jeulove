const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const fail=(s=400)=>json({error:({400:'Requête invalide',401:'Accès refusé',404:'Introuvable',409:'Conflit',413:'Fichier trop volumineux',403:'Action impossible'})[s]||'Erreur'},s);
const id=()=>crypto.randomUUID();
const norm=s=>String(s||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.!?]/g,'').trim();
const clean=(s,n=120)=>typeof s==='string'?s.trim().slice(0,n):'';
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x%32]).join('');
const q=(e,s,...v)=>e.DB.prepare(s).bind(...v);
export default {async fetch(r,e){try{
 const u=new URL(r.url), p=u.pathname, m=r.method;
 if(!p.startsWith('/api/')) return e.ASSETS.fetch(r);
 const token=(r.headers.get('Authorization')||'').replace(/^Bearer /,'');
 const admin=!!e.ADMIN_PASSWORD&&token===e.ADMIN_PASSWORD;
 const member=token?await q(e,'SELECT team_id,name FROM members WHERE token=?',token).first():null;
 const body=async()=>await r.json();
 if(p==='/api/create'&&m==='POST'){
  const b=await body(), name=clean(b.team,60), person=clean(b.name,40); if(!name||!person)return fail();
  const tid=id(), t=id(), c=code(); await e.DB.batch([q(e,'INSERT INTO teams(id,name,code) VALUES(?,?,?)',tid,name,c),q(e,'INSERT INTO members(token,team_id,name) VALUES(?,?,?)',t,tid,person)]); return json({token:t,code:c});
 }
 if(p==='/api/join'&&m==='POST'){
  const b=await body(), person=clean(b.name,40), c=clean(b.code,20).toUpperCase(); if(!person)return fail();
  const team=await q(e,'SELECT id FROM teams WHERE code=?',c).first(); if(!team)return fail(404);
  const t=id(); const res=await q(e,'INSERT INTO members(token,team_id,name) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM members WHERE team_id=?)<2 AND NOT EXISTS(SELECT 1 FROM members WHERE team_id=? AND name=?)',t,team.id,person,team.id,team.id,person).run(); if(!res.meta.changes)return fail(409); return json({token:t,code:c});
 }
 if(p==='/api/admin/login'&&m==='POST')return admin?json({ok:true}):fail(401);
 if(p.startsWith('/api/admin/')){
  if(!admin)return fail(401);
  if(p==='/api/admin/data'&&m==='GET'){
   const [teams,riddles,photos,settings]=await Promise.all(['SELECT t.*, (SELECT group_concat(name, \' / \') FROM members WHERE team_id=t.id) members,(SELECT count(*) FROM progress WHERE team_id=t.id) completed FROM teams t','SELECT * FROM riddles ORDER BY position,id','SELECT p.*,t.name team FROM photos p JOIN teams t ON t.id=p.team_id ORDER BY p.created_at DESC','SELECT * FROM settings'].map(s=>e.DB.prepare(s).all()));return json({teams:teams.results,riddles:riddles.results,photos:photos.results,settings:settings.results});
  }
  if(p==='/api/admin/riddle'&&m==='POST'){
   const b=await body(), title=clean(b.title), question=clean(b.question,2000), answer=clean(b.answer,300), hint=clean(b.hint,1000), kind=b.kind==='photo'?'photo':'text', pos=Number(b.position), points=Number(b.points);
   if(!title||!question||(kind==='text'&&!answer)||!Number.isInteger(pos)||pos<1||!Number.isInteger(points)||points<0||points>1000)return fail();
   if(b.id)await q(e,'UPDATE riddles SET title=?,question=?,answer=?,hint=?,kind=?,position=?,points=? WHERE id=?',title,question,answer,hint,kind,pos,points,b.id).run();
   else await q(e,'INSERT INTO riddles(title,question,answer,hint,kind,position,points) VALUES(?,?,?,?,?,?,?)',title,question,answer,hint,kind,pos,points).run();return json({ok:true});
  }
  if(p==='/api/admin/delete'&&m==='POST'){const b=await body(); const used=await q(e,'SELECT (SELECT count(*) FROM progress WHERE riddle_id=?)+(SELECT count(*) FROM photos WHERE riddle_id=?) n',b.id,b.id).first();if(used.n)return fail(409);await q(e,'DELETE FROM riddles WHERE id=?',b.id).run();return json({ok:true});}
  if(p==='/api/admin/active'&&m==='POST'){const b=await body();await q(e,"UPDATE settings SET value=? WHERE key='active'",b.active?'1':'0').run();return json({ok:true});}
  if(p==='/api/admin/review'&&m==='POST'){
   const b=await body();if(!['approved','rejected'].includes(b.status))return fail(); const photo=await q(e,'SELECT * FROM photos WHERE id=?',b.id).first();if(!photo)return fail(404);
   const stm=[q(e,'UPDATE photos SET status=? WHERE id=?',b.status,b.id)];
   if(b.status==='approved')stm.push(q(e,'INSERT OR IGNORE INTO progress(team_id,riddle_id) VALUES(?,?)',photo.team_id,photo.riddle_id));
   else stm.push(q(e,"DELETE FROM progress WHERE team_id=? AND riddle_id=? AND NOT EXISTS(SELECT 1 FROM photos WHERE team_id=? AND riddle_id=? AND status='approved' AND id<>?)",photo.team_id,photo.riddle_id,photo.team_id,photo.riddle_id,b.id));
   await e.DB.batch(stm);return json({ok:true});
  }
 }
 if(p==='/api/photo'&&m==='GET'){
  const ph=await q(e,'SELECT * FROM photos WHERE id=?',u.searchParams.get('id')||'').first();if(!ph||(!admin&&(!member||member.team_id!==ph.team_id)))return fail(404);
  const obj=await e.PHOTOS.get(ph.object_key);if(!obj)return fail(404);return new Response(obj.body,{headers:{'Content-Type':obj.httpMetadata?.contentType||'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }
 if(!member)return fail(401);
 const tid=member.team_id;
 if(p==='/api/state'&&m==='GET'){
  const team=await q(e,'SELECT * FROM teams WHERE id=?',tid).first();
  const [members,rr,done,photos,rank,active]=await Promise.all([
   q(e,'SELECT name FROM members WHERE team_id=?',tid).all(),e.DB.prepare('SELECT id,title,question,hint,kind,position,points FROM riddles ORDER BY position,id').all(),q(e,'SELECT riddle_id FROM progress WHERE team_id=?',tid).all(),q(e,'SELECT id,riddle_id,caption,status FROM photos WHERE team_id=? ORDER BY created_at',tid).all(),e.DB.prepare('SELECT t.name,COALESCE(SUM(r.points),0) score FROM teams t LEFT JOIN progress p ON p.team_id=t.id LEFT JOIN riddles r ON r.id=p.riddle_id GROUP BY t.id ORDER BY score DESC,t.created_at').all(),q(e,"SELECT value FROM settings WHERE key='active'").first()]);
  const ids=new Set(done.results.map(x=>x.riddle_id));let locked=false;const riddles=rr.results.map(x=>{const out=locked?{id:x.id,position:x.position,locked:true}: {...x,done:ids.has(x.id)};if(!ids.has(x.id))locked=true;return out;});return json({team,members:members.results,riddles,photos:photos.results,rank:rank.results,active:active?.value==='1'});
 }
 const active=await q(e,"SELECT value FROM settings WHERE key='active'").first();if(active?.value!=='1')return fail(403);
 if((p==='/api/answer'||p==='/api/upload')&&m==='POST'){
  const rid=Number(u.searchParams.get('id'));const rr=await q(e,'SELECT * FROM riddles WHERE id=?',rid).first();if(!rr)return fail(404);
  const prior=await q(e,'SELECT count(*) n FROM riddles r WHERE (r.position<? OR (r.position=? AND r.id<?)) AND NOT EXISTS(SELECT 1 FROM progress p WHERE p.team_id=? AND p.riddle_id=r.id)',rr.position,rr.position,rid,tid).first();if(prior.n)return fail(403);
  if(p==='/api/answer'&&rr.kind==='text'){const b=await body();if(!norm(b.answer)||norm(b.answer)!==norm(rr.answer))return json({correct:false});await q(e,'INSERT OR IGNORE INTO progress VALUES(?,?)',tid,rid).run();return json({correct:true});}
  if(p==='/api/upload'&&rr.kind==='photo'){
   const ct=(r.headers.get('Content-Type')||'').split(';')[0];if(!['image/jpeg','image/png','image/webp'].includes(ct))return fail();
   if(Number(r.headers.get('Content-Length')||0)>8000000)return fail(413);const buf=await r.arrayBuffer();if(buf.byteLength>8000000||buf.byteLength<12)return fail(413);
   const a=new Uint8Array(buf);if(!(ct==='image/jpeg'&&a[0]===255&&a[1]===216&&a[2]===255)&&!(ct==='image/png'&&a[0]===137&&a[1]===80&&a[2]===78&&a[3]===71)&&!(ct==='image/webp'&&String.fromCharCode(...a.slice(0,4))==='RIFF'&&String.fromCharCode(...a.slice(8,12))==='WEBP'))return fail();
   const pid=id(),key=`${tid}/${pid}`;await e.PHOTOS.put(key,buf,{httpMetadata:{contentType:ct}});await q(e,'INSERT INTO photos(id,team_id,riddle_id,object_key,caption) VALUES(?,?,?,?,?)',pid,tid,rid,key,clean(u.searchParams.get('caption'),300)).run();return json({ok:true});
  }
 }
 return fail(404);
 }catch(err){return json({error:'Erreur serveur. Vérifiez la configuration ou réessayez.'},500);}}};
