// Update existing fictional showcase events only. Run explicitly from project root.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { databasePath } from '../server/config.js';
import { openDatabase, withWriteTransaction } from '../server/db/index.js';

// [creator username, event title, original location, new location]
// Room numbers are illustrative demo data, not verified bookings.
const locations = [
  ["showcase-sports", "Campus Badminton Tournament", "Sports Hall Court 2", "Indoor Court 2, Shaw Sports Complex, PolyU, Hung Hom"],
  ["showcase-sports", "Interdepartmental Basketball Cup", "Main Sports Hall", "Basketball Court 1, Wai Hang Sports Centre, HKBU, Kowloon Tong"],
  ["showcase-music", "Winter Acoustic Concert", "Campus Auditorium", "Loke Yew Hall, Main Building, HKU, Pok Fu Lam"],
  ["showcase-music", "Campus Open Mic Night", "Student Lounge", "Room 3505, Li Dak Sum Yip Yio Chin Academic Building, CityUHK"],
  ["showcase-photo", "Sunset Photography Walk", "Campus Main Entrance", "University Mall, CUHK, Sha Tin"],
  ["showcase-photo", "Portrait Photography Workshop", "Media Studio", "Room V302, Jockey Club Innovation Tower, PolyU"],
  ["showcase-art", "Watercolour Painting Workshop", "Arts Studio 1", "Studio 203, Hong Kong Visual Arts Centre, Central"],
  ["showcase-art", "Ceramic Art Experience", "Creative Arts Studio", "Studio L3-08, JCCAC, Shek Kip Mei"],
  ["showcase-culture", "International Cultural Festival", "Campus Central Plaza", "University Mall, CUHK, Sha Tin"],
  ["showcase-culture", "Language Exchange Café", "Learning Commons Lounge", "Room 2302, Academic Building, HKUST, Clear Water Bay"],
  ["showcase-volunteer", "Community Care Day", "Student Centre Meeting Room", "Activity Room 2, Sham Shui Po Community Centre"],
  ["showcase-volunteer", "Charity Book Donation Drive", "Library Entrance", "Activity Room 1, Hong Kong Central Library, Causeway Bay"],
  ["showcase-green", "Campus Recycling Campaign", "Central Plaza", "Main Entrance Plaza, Lingnan University, Tuen Mun"],
  ["showcase-green", "Sustainable Living Workshop", "Learning Commons Room 204", "Room B2-204, Tai Po Campus, EdUHK"],
  ["showcase-career", "CV Writing and Career Planning", "Career Centre Room 101", "Room Y302, Block Y, PolyU, Hung Hom"],
  ["showcase-career", "Alumni Career Sharing Session", "Lecture Theatre B", "Room CPD-2.58, Centennial Campus, HKU"],
  ["showcase-business", "Campus Entrepreneurship Challenge", "Business School Seminar Room", "Room 1103, Academic Building, HKUST"],
  ["showcase-business", "Business Case Competition", "Business School Room 302", "Room 302, Cheng Yu Tung Building, CUHK"],
  ["showcase-food", "International Food Festival", "Student Centre Courtyard", "Podium, Shaw Campus, HKBU"],
  ["showcase-food", "Christmas Cookie Decorating", "Student Activity Room 205", "Studio S304, PMQ, Central"],
  ["showcase-debate", "Inter-University Debate Competition", "Lecture Theatre A", "Room 4203, Yeung Kin Man Academic Building, CityUHK"],
  ["showcase-debate", "Public Speaking Masterclass", "Seminar Room 306", "Room CPD-3.28, Centennial Campus, HKU"],
  ["showcase-recreation", "Board Game Social Night", "Student Lounge", "Room Z213, Block Z, PolyU"],
  ["showcase-recreation", "Outdoor Movie Night", "Campus Lawn", "Campus Lawn, Lingnan University, Tuen Mun"],
];
const path = databasePath();
if (path === ':memory:' || !existsSync(path)) throw new Error(`Existing database required: ${path}`);
console.log(`Target database: ${resolve(path)}`);
const db = openDatabase(path);
try {
  const result = withWriteTransaction(db, () => {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='seed_history'").get() ||
        !db.prepare('SELECT 1 FROM seed_history WHERE name = ?').get('showcase-v1')) {
      throw new Error('Showcase v1 not found; no locations updated.');
    }
    const find = db.prepare(`SELECT e.event_id, e.location FROM events e JOIN users u ON u.user_id = e.creator_id
      WHERE u.username = ? AND u.email = ? AND e.title = ?`);
    const change = db.prepare('UPDATE events SET location = ? WHERE event_id = ? AND location = ?');
    let updated = 0, unchanged = 0;
    for (const [username, title, oldLocation, newLocation] of locations) {
      const matches = find.all(username, `${username}@eventnest.example`, title);
      if (matches.length !== 1) throw new Error(`Expected one showcase event: ${title}; found ${matches.length}`);
      const event = matches[0];
      if (event.location === newLocation) { unchanged++; continue; }
      if (event.location !== oldLocation) throw new Error(`Unexpected existing location for ${title}; refusing to overwrite.`);
      if (change.run(newLocation, event.event_id, oldLocation).changes !== 1) throw new Error(`Update failed: ${title}`);
      updated++;
    }
    return { matched: locations.length, updated, unchanged };
  });
  console.log(`Showcase locations: ${JSON.stringify(result)}`);
} finally { db.close(); }
