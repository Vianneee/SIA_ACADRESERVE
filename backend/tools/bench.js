// Measures how much the cache helps: first answer from the database (MISS) versus the next ones from the cache (HIT).
// Run the server first (npm start), then:  npm run bench   (or: node tools/bench.js https://acad-reserve.onrender.com)
const base = process.argv[2] || "http://localhost:3000";
const paths = ["/api/rooms", "/api/rooms/status", "/api/slots"];

async function timed(path) {
  const t = process.hrtime.bigint();
  const res = await fetch(base + path);
  await res.text();
  return { ms: Number(process.hrtime.bigint() - t) / 1e6, cache: res.headers.get("x-cache") || "-" };
}

(async () => {
  console.log(`Benchmark against ${base}`);
  for (const path of paths) {
    const first = await timed(path);
    const runs = [];
    for (let i = 0; i < 100; i += 1) runs.push(await timed(path));
    const hits = runs.filter((r) => r.cache === "HIT");
    const avg = (list) => (list.reduce((a, r) => a + r.ms, 0) / (list.length || 1)).toFixed(1);
    console.log(`${path.padEnd(18)} first request ${first.ms.toFixed(1)} ms (${first.cache}) | next 100: average ${avg(runs)} ms, ${hits.length} served from cache`);
  }
})();
