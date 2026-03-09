export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const { password } = req.body;

    if (!process.env.APP_PASSWORD) {
        return res.status(500).json({ error: 'APP_PASSWORD not configured' });
    }

    if (password !== process.env.APP_PASSWORD) {
        return res.status(401).json({ error: 'Invalid password' });
    }

    return res.status(200).json({ token: process.env.APP_PASSWORD });
}
