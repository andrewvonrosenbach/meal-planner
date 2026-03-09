// Serverless function for Vercel/Netlify
// Extracts recipe data from photos using Claude API

export default async function handler(req, res) {
    // Only allow POST requests
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { image } = req.body;

        if (!image) {
            return res.status(400).json({ error: 'No image provided' });
        }

        // Get Claude API key from environment variable
        const apiKey = process.env.CLAUDE_API_KEY;

        console.log('API Key present:', !!apiKey);
        console.log('API Key prefix:', apiKey ? apiKey.substring(0, 10) + '...' : 'none');

        if (!apiKey) {
            console.error('No API key found in environment');
            return res.status(500).json({
                error: 'Claude API key not configured. Please add CLAUDE_API_KEY to environment variables.'
            });
        }

        if (!apiKey.startsWith('sk-ant-')) {
            console.error('Invalid API key format');
            return res.status(500).json({
                error: 'Invalid Claude API key format. Key should start with sk-ant-'
            });
        }

        // Remove data URL prefix if present (e.g., "data:image/jpeg;base64,")
        const base64Image = image.includes(',') ? image.split(',')[1] : image;

        // Determine media type from data URL
        let mediaType = 'image/jpeg';
        if (image.startsWith('data:')) {
            const match = image.match(/data:([^;]+);/);
            if (match) mediaType = match[1];
        }

        // Call Claude API with vision capabilities
        console.log('Calling Claude API...');
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify({
                model: 'claude-sonnet-4-5-20250929',
                max_tokens: 1024,
                messages: [
                    {
                        role: 'user',
                        content: [
                            {
                                type: 'image',
                                source: {
                                    type: 'base64',
                                    media_type: mediaType,
                                    data: base64Image
                                }
                            },
                            {
                                type: 'text',
                                text: `Please extract the recipe information from this image. Return a JSON object with the following structure:

{
  "name": "Recipe name",
  "ingredients": ["ingredient 1", "ingredient 2", ...],
  "instructions": "Step-by-step instructions (optional)",
  "category": "healthy", "comfort", or "side" (your best guess based on the recipe — use "side" for side dishes, salads, or accompaniments)
}

IMPORTANT RULES FOR INGREDIENTS:
1. Simplify each ingredient to just quantity + ingredient name
2. Remove ALL preparation details (diced, chopped, sliced, minced, etc.)
3. Remove serving suggestions (for serving, optional, etc.)
4. If multiple options are given (e.g., "jasmine or basmati rice"), choose one
5. Convert fractional quantities to decimals (e.g., "1 1/2" becomes "1.5")
6. If no quantity is specified, just list the ingredient name
7. Use standard abbreviations: lbs, oz, cups, tbsp, tsp

Examples:
- "Steamed rice, such as jasmine or basmati, for serving" → "rice"
- "1 (1 1/2 pound) salmon filet, cut into 2-inch pieces" → "1.5 lbs salmon"
- "1 medium red onion, halved and sliced 1/2-inch thick (about 2 cups)" → "1 medium red onion"
- "2 cloves garlic, minced" → "2 cloves garlic"
- "Salt and pepper to taste" → "salt" and "pepper" as separate entries

If you cannot find certain information, use empty strings or empty arrays. Only return the JSON object, no other text.`
                            }
                        ]
                    }
                ]
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            let errorData;
            try {
                errorData = JSON.parse(errorText);
            } catch {
                errorData = { message: errorText };
            }
            console.error('Claude API error:', response.status, errorData);
            return res.status(response.status).json({
                error: `Failed to process image with Claude API (${response.status})`,
                details: errorData,
                message: errorData.error?.message || errorData.message || 'Unknown error'
            });
        }

        const data = await response.json();

        // Extract the text content from Claude's response
        const textContent = data.content.find(c => c.type === 'text')?.text;

        if (!textContent) {
            return res.status(500).json({ error: 'No text response from Claude API' });
        }

        // Parse the JSON response from Claude
        // Claude might wrap it in markdown code blocks, so we need to extract it
        let jsonStr = textContent.trim();
        if (jsonStr.startsWith('```json')) {
            jsonStr = jsonStr.replace(/```json\n?/g, '').replace(/```\n?/g, '');
        } else if (jsonStr.startsWith('```')) {
            jsonStr = jsonStr.replace(/```\n?/g, '');
        }

        const recipeData = JSON.parse(jsonStr);

        // Format ingredients as newline-separated string
        const formattedRecipe = {
            name: recipeData.name || '',
            ingredients: Array.isArray(recipeData.ingredients)
                ? recipeData.ingredients.join('\n')
                : recipeData.ingredients || '',
            instructions: recipeData.instructions || '',
            category: recipeData.category || 'healthy'
        };

        return res.status(200).json(formattedRecipe);

    } catch (error) {
        console.error('Error processing recipe:', error);
        return res.status(500).json({
            error: 'Failed to extract recipe data',
            details: error.message
        });
    }
}
