# Weekly Feast - Setup Guide

This guide will help you deploy your meal planner with photo import functionality powered by Claude AI.

## Features Implemented

✅ **Photo Import with AI Extraction**
- Clipboard paste support (Ctrl+V / Cmd+V)
- File upload and camera capture
- Automatic recipe extraction using Claude AI

✅ **Enhanced Shopping List**
- Common ingredients section
- Ingredients grouped by recipe

✅ **Customizable Meal Planning**
- Adjustable total meals (1-7)
- Control healthy vs comfort meal ratio

✅ **Recipe URL Storage**
- Store recipe URLs
- Quick access links in meal plan and recipe cards

## Deployment Instructions

### Option 1: Deploy to Vercel (Recommended)

1. **Create a Vercel Account**
   - Go to https://vercel.com
   - Sign up with GitHub (recommended)

2. **Install Vercel CLI** (optional, for local testing)
   ```bash
   npm install -g vercel
   ```

3. **Deploy Your Project**

   **Via GitHub:**
   - Push your `meal-planner` folder to a GitHub repository
   - Go to Vercel dashboard → "Add New Project"
   - Import your GitHub repository
   - Vercel will auto-detect the configuration

   **Via CLI:**
   ```bash
   cd meal-planner
   vercel
   ```
   Follow the prompts - choose defaults for most options

4. **Add Environment Variable**
   - In Vercel Dashboard → Your Project → Settings → Environment Variables
   - Add a new variable:
     - **Name:** `CLAUDE_API_KEY`
     - **Value:** Your Claude API key (get from https://console.anthropic.com)
   - Click "Save"

5. **Redeploy** (if already deployed)
   - Go to Deployments → Click the three dots → "Redeploy"
   - This ensures the environment variable is loaded

### Option 2: Deploy to Netlify

1. **Create a Netlify Account**
   - Go to https://netlify.com
   - Sign up with GitHub

2. **Create netlify.toml** in your meal-planner folder:
   ```toml
   [build]
     publish = "."

   [functions]
     directory = "api"

   [[redirects]]
     from = "/api/*"
     to = "/.netlify/functions/:splat"
     status = 200
   ```

3. **Deploy Your Project**
   - Drag and drop your `meal-planner` folder to Netlify dashboard
   OR
   - Connect GitHub repository → Select repo → Deploy

4. **Add Environment Variable**
   - Site Settings → Environment Variables
   - Add variable:
     - **Key:** `CLAUDE_API_KEY`
     - **Value:** Your Claude API key

5. **Trigger Redeploy** if needed

## Getting Your Claude API Key

1. Go to https://console.anthropic.com
2. Sign in or create an account
3. Navigate to "API Keys" section
4. Click "Create Key"
5. Copy the key (it starts with `sk-ant-...`)
6. **Important:** Never commit this key to GitHub!

## Testing Locally

To test the photo import locally before deploying:

1. **Install Vercel CLI:**
   ```bash
   npm install -g vercel
   ```

2. **Create `.env` file** in meal-planner folder:
   ```
   CLAUDE_API_KEY=sk-ant-your-actual-key-here
   ```

3. **Run development server:**
   ```bash
   cd meal-planner
   vercel dev
   ```

4. **Open** http://localhost:3000

5. **Test photo import:**
   - Go to "Add Recipe"
   - Try pasting a screenshot (Ctrl+V)
   - Or upload a photo of a recipe

## Cost Considerations

### Claude API Pricing (as of 2024)
- Claude 3.5 Sonnet: ~$3 per million input tokens
- Images count as tokens based on size
- Typical recipe photo: ~1,500 tokens (~$0.005 per extraction)

### Vercel/Netlify Free Tier
- **Vercel Free:** 100GB bandwidth, unlimited API calls
- **Netlify Free:** 100GB bandwidth, 125k function requests/month
- Both are more than enough for personal use!

**Estimated cost for 100 recipe extractions:** ~$0.50

## How to Use Photo Import

### Desktop Workflow:
1. Find a recipe online or take a screenshot
2. Go to "Add Recipe" in meal planner
3. Click the paste area
4. Press **Ctrl+V** (Windows) or **Cmd+V** (Mac)
5. Claude AI will extract the recipe automatically!
6. Review and adjust the extracted data
7. Save the recipe

### Mobile Workflow:
1. Open meal planner on your phone
2. Go to "Add Recipe"
3. Tap "📷 Take or Upload Photo"
4. Take a photo of your recipe card/cookbook
5. Claude AI extracts the recipe
6. Review and save

## Troubleshooting

### "Claude API key not configured" error
- Make sure you added `CLAUDE_API_KEY` to environment variables
- Redeploy your site after adding the variable
- Check that the key starts with `sk-ant-`

### Photo extraction not working
- Check browser console (F12) for errors
- Verify your Claude API key has credits
- Try with a clear, well-lit photo

### "Failed to fetch" error
- Check that the API endpoint is accessible
- Verify your deployment includes the `/api` folder
- Check function logs in Vercel/Netlify dashboard

### Image too large
- Compress images before uploading
- Claude API has a 5MB limit per image
- Take photos in good lighting for smaller file sizes

## URL Import (Future Enhancement)

The URL import feature is currently a placeholder. To enable it:

1. Create another serverless function in `/api/extract-from-url.js`
2. Use a web scraping service or library
3. For NYT Cooking, you'll need to handle authentication
4. Consider using services like:
   - Recipe scrapers (recipe-scrapers Python library via API)
   - Puppeteer for authenticated scraping
   - OpenRecipes API (if available)

This would require additional complexity and potentially paid services for password-protected sites.

## Support

If you run into issues:
1. Check Vercel/Netlify function logs
2. Review browser console errors (F12)
3. Verify Claude API key is valid
4. Check that API calls aren't rate-limited

## Privacy & Security

- Your Claude API key is stored securely in environment variables
- Images are processed server-side and not stored
- Recipe data is stored locally in your browser's localStorage
- No data is sent to any third-party services except Claude API

Enjoy your automated meal planning! 🍽️
