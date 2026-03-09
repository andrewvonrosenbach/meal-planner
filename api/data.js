import Redis from 'ioredis';

const DATA_KEY = 'weeklyFeastData';

function checkAuth(req) {
    const auth = req.headers.authorization || '';
    return auth === `Bearer ${process.env.APP_PASSWORD}`;
}

export default async function handler(req, res) {
    if (!checkAuth(req)) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const client = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1 });

    try {
        if (req.method === 'GET') {
            const raw = await client.get(DATA_KEY);
            const data = raw ? JSON.parse(raw) : { recipes: [], currentWeek: null, staples: [], savedPlans: [] };
            return res.status(200).json(data);
        }

        if (req.method === 'POST') {
            await client.set(DATA_KEY, JSON.stringify(req.body));
            return res.status(200).json({ ok: true });
        }

        return res.status(405).json({ error: 'Method not allowed' });
    } catch (err) {
        console.error('Redis error:', err);
        return res.status(500).json({ error: 'Failed to access data', details: err.message });
    } finally {
        client.disconnect();
    }
}
