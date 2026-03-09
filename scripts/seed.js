// One-time script to seed Vercel KV with merged local data.
// Run after deploying: node scripts/seed.js https://your-app.vercel.app
const fs = require('fs');
const path = require('path');

const [,, baseUrl] = process.argv;

if (!baseUrl) {
    console.error('Usage: node scripts/seed.js <app-url>');
    console.error('Example: node scripts/seed.js https://meal-planner.vercel.app');
    process.exit(1);
}

const dataPath = path.join(__dirname, '..', 'meal_planner_redis.json');
const raw = JSON.parse(fs.readFileSync(dataPath, 'utf8'));

// Convert recipes from object (keyed by ID) to array
const recipes = Array.isArray(raw.recipes)
    ? raw.recipes
    : Object.values(raw.recipes);

// Build a lookup map to resolve recipeId → full recipe object
const recipeMap = {};
recipes.forEach(r => { recipeMap[r.id] = r; });

// currentWeek may store { day, recipeId } — convert to { day, recipe: {...} }
const currentWeek = raw.currentWeek
    ? raw.currentWeek
        .map(item => ({
            day: item.day,
            recipe: item.recipe || recipeMap[item.recipeId] || null
        }))
        .filter(item => item.recipe)
    : null;

const data = {
    recipes,
    currentWeek: currentWeek && currentWeek.length > 0 ? currentWeek : null,
    staples: raw.staples || [],
    savedPlans: raw.savedPlans || []
};

async function seed() {
    const token = process.env.APP_PASSWORD || 'gatsby77';
    const url = `${baseUrl.replace(/\/$/, '')}/api/data`;

    console.log(`Seeding ${url} with ${recipes.length} recipes and ${data.staples.length} staples...`);

    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(data)
    });

    if (!res.ok) {
        const text = await res.text();
        console.error('Seed failed:', res.status, text);
        process.exit(1);
    }

    console.log(`Done. ${recipes.length} recipes and ${data.staples.length} staples seeded successfully.`);
}

seed().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
});
