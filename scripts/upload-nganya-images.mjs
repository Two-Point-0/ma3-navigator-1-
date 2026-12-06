// Uploads every picture in a folder to Supabase and adds each one to the Mirth Nganya tab for voting.
// File names become the matatu names. Optional route after a dash:  "Mighty Maverick - 111.jpg"  (no dash = route "NGA").
// Run it again any time you add more pictures: it updates the ones it already has.
//
// 1) $env:SUPABASE_URL = "https://uygefywqxtqpfaibjete.supabase.co"
// 2) $env:SUPABASE_SERVICE_ROLE_KEY = Read-Host "Paste the secret key"
// 3) node scripts/upload-nganya-images.mjs "C:\Users\denni\OneDrive\Desktop\project 2\NGANYA"
// 4) Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY ; Remove-Item Env:SUPABASE_URL
import fs from "node:fs"; import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const [folder] = process.argv.slice(2);
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!folder || !url || !key) { console.error("Usage: node scripts/upload-nganya-images.mjs <folder>  (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first)"); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });
const types = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
let ok = 0, bad = 0;
for (const file of fs.readdirSync(folder).sort()) {
  const ext = path.extname(file).toLowerCase(); if (!types[ext]) continue;
  const base = path.basename(file, path.extname(file)).replace(/\s*\(\d+\)$/, "");
  const [namePart, routePart] = base.split(/\s+-\s+/);
  const name = namePart.trim(), route = (routePart ?? "NGA").trim().toUpperCase(), id = slug(name);
  const storagePath = `matatus/${id}${ext === ".jpeg" ? ".jpg" : ext}`;
  const up = await sb.storage.from("posters").upload(storagePath, fs.readFileSync(path.join(folder, file)), { contentType: types[ext], upsert: true });
  if (up.error) { console.log("FAILED upload", file, up.error.message); bad++; continue; }
  const publicUrl = sb.storage.from("posters").getPublicUrl(storagePath).data.publicUrl;
  const row = await sb.from("nganya_matatus").upsert({ import_key: `img-${id}`, display_name: name, route_code: route, route_label: route === "NGA" ? "Nganya" : `Route ${route}`, image_url: publicUrl, active: true }, { onConflict: "import_key" });
  if (row.error) { console.log("FAILED row", file, row.error.message); bad++; continue; }
  console.log("ok", name); ok++;
}
console.log(`Done. ${ok} added or updated, ${bad} failed.`);
