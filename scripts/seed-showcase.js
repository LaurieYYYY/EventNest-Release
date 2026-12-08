// EventNest showcase data. Fictional events only; run explicitly, never on startup.
// Place in scripts/ and run from the project root.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash } from 'bcryptjs';
import { databasePath } from '../server/config.js';
import { openDatabase, withWriteTransaction } from '../server/db/index.js';
import { validateEvent } from '../server/events.js';

const groups = [
  ['Sports Association', 'sports', [
    ['Campus Badminton Tournament','Sports','Indoor Court 2, Shaw Sports Complex, PolyU, Hung Hom',32,'Play friendly doubles matches in a round-robin tournament. Beginners and experienced players are welcome.','Bring indoor sports shoes and a racket if available.'],
    ['Interdepartmental Basketball Cup','Sports','Basketball Court 1, Wai Hang Sports Centre, HKBU, Kowloon Tong',48,'Represent your department in friendly basketball games and cheer on fellow students.','Wear suitable sports clothing and bring water.']]],
  ['Music Society','music',[
    ['Winter Acoustic Concert','Club','Loke Yew Hall, Main Building, HKU, Pok Fu Lam',100,'Enjoy student performances featuring acoustic guitar, piano and vocal ensembles.','Please arrive before the first performance.'],
    ['Campus Open Mic Night','Club','Room 3505, Li Dak Sum Yip Yio Chin Academic Building, CityUHK',45,'Share a song, poem or short performance, or simply enjoy the student talent on stage.','Performers should prepare a piece under five minutes.']]],
  ['Photography Club','photo',[
    ['Sunset Photography Walk','Club','University Mall, CUHK, Sha Tin',25,'Explore campus architecture and outdoor spaces while practising composition and natural-light photography.','Bring a camera or phone and comfortable walking shoes.'],
    ['Portrait Photography Workshop','Workshop','Room V302, Jockey Club Innovation Tower, PolyU',20,'Practise framing, lighting and respectful portrait photography in small groups.','Ask permission before photographing others.']]],
  ['Art and Design Society','art',[
    ['Watercolour Painting Workshop','Workshop','Studio 203, Hong Kong Visual Arts Centre, Central',24,'Explore colour mixing and washes while creating a small landscape painting. Materials are provided.','Wear clothing suitable for an art studio.'],
    ['Ceramic Art Experience','Workshop','Studio L3-08, JCCAC, Shek Kip Mei',18,'Learn basic hand-building techniques and shape a small decorative clay piece with guidance.','Follow studio instructions; materials are provided.']]],
  ['International Student Association','culture',[
    ['International Cultural Festival','Other','University Mall, CUHK, Sha Tin',150,'Discover student-led cultural displays, traditional games and performances from around the world.','Respect the customs and displays of participating groups.'],
    ['Language Exchange Café','Club','Room 2302, Academic Building, HKUST, Clear Water Bay',40,'Meet students from different backgrounds and practise conversational languages through guided activities.','All language levels are welcome.']]],
  ['Volunteer Association','volunteer',[
    ['Community Care Day','Other','Activity Room 2, Sham Shui Po Community Centre',35,'Work in teams to prepare greeting cards and care packages for a community outreach project.','Materials are provided; arrive on time for the briefing.'],
    ['Charity Book Donation Drive','Other','Activity Room 1, Hong Kong Central Library, Causeway Bay',null,'Donate gently used books for a student-led community collection and help sort donated items.','Bring clean books in good condition.']]],
  ['Green Campus Society','green',[
    ['Campus Recycling Campaign','Other','Main Entrance Plaza, Lingnan University, Tuen Mun',null,'Visit student-run information booths and learn how to sort common recyclable materials.','Follow the collection point instructions.'],
    ['Sustainable Living Workshop','Workshop','Room B2-204, Tai Po Campus, EdUHK',30,'Explore practical ways to reduce waste and reuse everyday materials through group activities.','Bring a reusable notebook or bottle if you have one.']]],
  ['Career Development Club','career',[
    ['CV Writing and Career Planning','Career','Room Y302, Block Y, PolyU, Hung Hom',40,'Learn to structure a CV, describe achievements and identify suitable internship opportunities.','Bring a draft CV if available; remove private details before sharing.'],
    ['Alumni Career Sharing Session','Career','Room CPD-2.58, Centennial Campus, HKU',80,'Hear fictional alumni panel topics on career exploration, workplace skills and preparing for graduation in this demo event.','Prepare a question for the discussion.']]],
  ['Business Society','business',[
    ['Campus Entrepreneurship Challenge','Academic','Room 1103, Academic Building, HKUST',36,'Develop a small business concept in teams and present a short pitch to fellow students.','Bring a notebook; teams will be formed at the session.'],
    ['Business Case Competition','Academic','Room 302, Cheng Yu Tung Building, CUHK',48,'Analyse a fictional business case and present recommendations in a collaborative team challenge.','Bring a laptop if available.']]],
  ['Culinary Club','food',[
    ['International Food Festival','Other','Podium, Shaw Campus, HKBU',120,'Explore student-led food displays and learn about culinary traditions from different regions.','Check ingredient and allergen information before tasting.'],
    ['Christmas Cookie Decorating','Workshop','Studio S304, PMQ, Central',25,'Decorate prepared cookies with colourful icing and share festive design ideas.','Inform the organizer of food allergies; materials are provided.']]],
  ['Debate Society','debate',[
    ['Inter-University Debate Competition','Academic','Room 4203, Yeung Kin Man Academic Building, CityUHK',90,'Watch student teams discuss a range of educational and social topics in a structured debate format.','Keep phones silent during speeches.'],
    ['Public Speaking Masterclass','Workshop','Room CPD-3.28, Centennial Campus, HKU',28,'Build confidence through short presentations, storytelling exercises and constructive peer feedback.','Prepare a one-minute introduction if you wish.']]],
  ['Student Recreation Club','recreation',[
    ['Board Game Social Night','Club','Room Z213, Block Z, PolyU',40,'Meet new friends over cooperative games, strategy games and casual group activities.','Games are provided; beginners are welcome.'],
    ['Outdoor Movie Night','Other','Campus Lawn, Lingnan University, Tuen Mun',100,'Enjoy a student social evening with an outdoor film screening and a relaxed campus atmosphere.','Bring a picnic mat and check event updates for weather changes.']]],
];
// External Unsplash cover photos, in the same order as the 24 events.
// Remote image availability is not guaranteed.
const coverImages = [
  'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1493106641515-6b5631de4bb9?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1533174072545-7a2bca8d7c4e?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80',
];
const seedName = 'showcase-v1';
const path = databasePath();
if (path === ':memory:' || !existsSync(path)) {
  throw new Error(`Existing database required: ${path}. Check DB_PATH and initialize the intended database first.`);
}
console.log(`Target database: ${resolve(path)}`);
const accounts = [...groups.map(([name, slug]) => ({ username: `showcase-${slug}`, email: `showcase-${slug}@eventnest.example` })), ...Array.from({length:10}, (_,i) => ({username:`showcase-attendee-${i+1}`,email:`showcase-attendee-${i+1}@eventnest.example`}))];
// Random, undisclosed passwords prevent public demo accounts from becoming shared logins.
const hashes = await Promise.all(accounts.map(() => hash(randomBytes(24).toString('hex'), 10)));
const db = openDatabase(path);
try {
  const result = withWriteTransaction(db, () => {
    db.exec('CREATE TABLE IF NOT EXISTS seed_history (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL) STRICT');
    if (db.prepare('SELECT 1 FROM seed_history WHERE name = ?').get(seedName)) return null;
    const now = new Date();
    const stamp = now.toISOString();
    const user = db.prepare('INSERT INTO users (username,email,password_hash,created_at,updated_at) VALUES (?,?,?,?,?)');
    const ids = accounts.map((a,i) => user.run(a.username,a.email,hashes[i],stamp,stamp).lastInsertRowid);
    const insert = db.prepare(`INSERT INTO events (creator_id,title,category,description,location,organizer_name,start_at,end_at,join_method,join_url,join_email,capacity,join_notes,cover_image_url,created_at,updated_at) VALUES ($creator_id,$title,$category,$description,$location,$organizer_name,$start_at,$end_at,$join_method,$join_url,$join_email,$capacity,$join_notes,$cover_image_url,$now,$now)`);
    const update = db.prepare('INSERT INTO event_updates (event_id,author_id,title,content,created_at,updated_at) VALUES (?,?,?,?,?,?)');
    const bookmark = db.prepare('INSERT INTO bookmarks (user_id,event_id,note,saved_at) VALUES (?,?,?,?)');
    const events = [];
    // 18 upcoming, 2 ongoing, 4 past at execution time. Upcoming dates use Hong Kong afternoon hours.
    const past = new Set([3,9,15,21]);
    const ongoing = new Set([5,16]);
    function times(i) {
      if (ongoing.has(i)) return [new Date(+now-3600000),new Date(+now+7200000)];
      const d = new Date(+now+8*3600000);
      d.setUTCHours(14+(i%4),0,0,0);
      d.setUTCDate(d.getUTCDate()+(past.has(i)?-2-(i%3):2+i));
      return [new Date(+d-8*3600000),new Date(+d-6*3600000)];
    }
    groups.forEach(([name,slug,items],g) => items.forEach(([title,category,location,capacity,description,note],j) => {
      const i = g*2+j;
      const [start,end] = times(i);
      const method = capacity === null ? 'walk_in' : (i%5===0 ? 'email' : 'first_come_first_served');
      const raw = {title,category,location,description,organizer_name:name,start_at:start.toISOString(),end_at:end.toISOString(),join_method:method,join_email:method==='email'?accounts[g].email:null,capacity:method==='first_come_first_served'?capacity:null,join_notes:note,cover_image_url:coverImages[i]};
      const {event,errors} = validateEvent(raw,raw);
      if (Object.keys(errors).length) throw new Error(`${title}: ${JSON.stringify(errors)}`);
      const id = insert.run({...event,creator_id:ids[g],now:stamp}).lastInsertRowid;
      events.push(id);
      if (j===0) update.run(id,ids[g],'Participation reminder',`${note} Please check the event details before attending.`,stamp,stamp);
    }));
    for(let i=0;i<10;i++) for(let j=0;j<3;j++) bookmark.run(ids[12+i],events[(i*2+j*7)%events.length],['','Check the venue before attending.','Review participation notes.'][j],stamp);
    db.prepare('INSERT INTO seed_history (name,applied_at) VALUES (?,?)').run(seedName,stamp);
    return {users:ids.length,events:events.length,updates:12,bookmarks:30};
  });
  console.log(result ? `Showcase data added: ${JSON.stringify(result)}` : 'Showcase data already seeded; no changes made.');
} finally { db.close(); }
