// Update existing fictional showcase events only. Run explicitly from project root.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { databasePath } from '../server/config.js';
import { openDatabase, withWriteTransaction } from '../server/db/index.js';

const entries = [
  [
    "showcase-sports",
    "Campus Badminton Tournament",
    "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-sports",
    "Interdepartmental Basketball Cup",
    "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-music",
    "Winter Acoustic Concert",
    "https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-music",
    "Campus Open Mic Night",
    "https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-photo",
    "Sunset Photography Walk",
    "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-photo",
    "Portrait Photography Workshop",
    "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-art",
    "Watercolour Painting Workshop",
    "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1493106641515-6b5631de4bb9?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-art",
    "Ceramic Art Experience",
    "https://images.unsplash.com/photo-1493106641515-6b5631de4bb9?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-culture",
    "International Cultural Festival",
    "https://images.unsplash.com/photo-1533174072545-7a2bca8d7c4e?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-culture",
    "Language Exchange Café",
    "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1533174072545-7a2bca8d7c4e?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-volunteer",
    "Community Care Day",
    "https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-volunteer",
    "Charity Book Donation Drive",
    "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-green",
    "Campus Recycling Campaign",
    "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-green",
    "Sustainable Living Workshop",
    "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-career",
    "CV Writing and Career Planning",
    "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-career",
    "Alumni Career Sharing Session",
    "https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-business",
    "Campus Entrepreneurship Challenge",
    "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-business",
    "Business Case Competition",
    "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-food",
    "International Food Festival",
    "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-food",
    "Christmas Cookie Decorating",
    "https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-debate",
    "Inter-University Debate Competition",
    "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-debate",
    "Public Speaking Masterclass",
    "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-recreation",
    "Board Game Social Night",
    "https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1000&q=80"
  ],
  [
    "showcase-recreation",
    "Outdoor Movie Night",
    "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=1000&q=80"
  ]
];
const disclaimer = 'Disclaimer: This is a fictional demo event created for the EventNest course project. It is not a real event and is not affiliated with the named university or venue.';
const path = databasePath();
if (path === ':memory:' || !existsSync(path)) throw new Error(`Existing database required: ${path}`);
console.log(`Target database: ${resolve(path)}`);
const db = openDatabase(path);
try {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='seed_history'").get() || !db.prepare('SELECT 1 FROM seed_history WHERE name=?').get('showcase-v1')) throw new Error('Showcase v1 not found.');
  const find = db.prepare(`SELECT e.event_id,e.description,e.cover_image_url FROM events e JOIN users u ON u.user_id=e.creator_id WHERE u.username=? AND u.email=? AND e.title=?`);
  function read([username,title]) {
    const rows = find.all(username, `${username}@eventnest.example`, title);
    if (rows.length !== 1) throw new Error(`Expected one showcase event: ${title}; found ${rows.length}`);
    return rows[0];
  }
  const cache = new Map();
  function usable(url) {
    if (!cache.has(url)) cache.set(url,(async()=>{
      for(let attempt=0;attempt<2;attempt++) {
        try {
          const r=await fetch(url,{signal:AbortSignal.timeout(10000)});
          const ok=r.ok && /^image\/(jpeg|png|webp|avif|gif)(;|$)/i.test(r.headers.get('content-type')||'');
          if(r.body) await r.body.cancel();
          if(ok) return true;
          if(r.status===404||r.status===410) return false;
        } catch { /* retry */ }
      }
      return false;
    })());
    return cache.get(url);
  }
  const snapshots=entries.map(read);
  const plans=await Promise.all(entries.map(async ([username,title,original,alternate],i)=>{
    const event=snapshots[i], current=event.cover_image_url;
    if(current && current!==original && current!==alternate) {
      console.warn(`Custom cover preserved (not checked): ${title}`);
      return {event,cover:current,warning:true};
    }
    const candidates=title==='International Cultural Festival' ? [alternate] : [...new Set([current,original,alternate].filter(Boolean))];
    for(const url of candidates) if(await usable(url)) return {event,cover:url,warning:false};
    console.warn(`No verified replacement: ${title}; existing cover preserved.`);
    return {event,cover:current,warning:true};
  }));
  const result=withWriteTransaction(db,()=>{
    const change=db.prepare('UPDATE events SET description=?, cover_image_url=? WHERE event_id=?');
    let updated=0,unchanged=0,coversUpdated=0,descriptionsUpdated=0,warnings=0;
    for(let i=0;i<entries.length;i++) {
      const {event,cover,warning}=plans[i], current=read(entries[i]);
      if(current.event_id!==event.event_id || current.description!==event.description || current.cover_image_url!==event.cover_image_url) throw new Error(`Concurrent change: ${entries[i][1]}`);
      const description=event.description.includes(disclaimer)?event.description:`${event.description}\n\n${disclaimer}`;
      if(description.length>5000) throw new Error(`Description too long: ${entries[i][1]}`);
      if(warning) warnings++;
      if(description===event.description && cover===event.cover_image_url) {unchanged++;continue;}
      if(change.run(description,cover,event.event_id).changes!==1) throw new Error(`Update failed: ${entries[i][1]}`);
      updated++;
      if(description!==event.description) descriptionsUpdated++;
      if(cover!==event.cover_image_url) coversUpdated++;
    }
    return {matched:entries.length,updated,unchanged,coversUpdated,descriptionsUpdated,warnings};
  });
  console.log(`Showcase v3: ${JSON.stringify(result)}`);
  if(result.warnings) console.warn('Review cover warnings before deployment.');
} finally {db.close();}
