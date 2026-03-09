# Weekly Feast - Meal Planning App

A beautiful, simple meal planning web app for organizing your family's weekly dinners.

## Features

✨ **Core Features (Complete)**
- Recipe database with manual entry
- Tag recipes as "Healthy" or "Comfort"
- **Customizable meal plans** - adjust total meals (1-7) and healthy/comfort ratio
- Swap individual meals
- **Smart shopping lists** - identifies common ingredients across recipes
- Ingredients grouped by recipe
- **Recipe URL storage** - save and access recipe links
- Beautiful, editorial-inspired design
- Works offline with local storage
- Progressive Web App (add to home screen)

🆕 **AI-Powered Features (Requires Claude API)**
- 📸 **Photo import with AI extraction** - paste or upload recipe photos
- 🤖 Automatic extraction of recipe title, ingredients, and instructions
- 📋 **Clipboard paste support** - Ctrl+V/Cmd+V to paste screenshots
- 📷 Camera capture for recipe cards and cookbooks

## Quick Start

### Option 1: Simple Local Testing (No Installation)

1. Download and unzip this folder
2. Open `index.html` directly in your browser
3. Start adding recipes and planning meals!

**Note**: Some browsers (especially Safari) may have restrictions on localStorage when opening files directly. If you encounter issues, use Option 2 or 3.

### Option 2: Local Server (Recommended for Testing)

If you have Python installed:

```bash
# Navigate to the meal-planner folder
cd meal-planner

# Start a simple server
python3 -m http.server 8000

# Open in browser
# Visit: http://localhost:8000
```

Or if you have Node.js installed, you can use the provided server:

```bash
# Install simple server globally (one time)
npm install -g http-server

# Run in the meal-planner folder
http-server -p 8000

# Visit: http://localhost:8000
```

### Option 3: Deploy Online (Free Hosting)

Deploy to Vercel (recommended):

1. Go to [vercel.com](https://vercel.com) and sign up (free)
2. Click "New Project"
3. Upload the `meal-planner` folder
4. Deploy! You'll get a URL like `your-app.vercel.app`

Deploy to Netlify:

1. Go to [netlify.com](https://netlify.com) and sign up (free)
2. Drag and drop the `meal-planner` folder
3. Your app is live!

## How to Use

### 1. Add Recipes

- Click "Add Recipe" tab
- Enter recipe name, source (optional), ingredients, and instructions
- Choose "Healthy" or "Comfort" category
- Click "Add Recipe"

**Tip**: For ingredients, enter one per line like:
```
2 cups flour
1 lb chicken breast
3 cloves garlic
```

### 2. Generate Meal Plan

- Once you have at least 3 healthy and 1 comfort recipe:
- Go to "Meal Plan" tab
- Click "✨ Generate Week"
- Get 4 meals assigned to Monday-Thursday

### 3. Customize Your Week

- Don't like a meal? Click "🔄 Swap This Meal"
- It will randomly select another recipe from the same category
- Not happy with the whole week? Click "Regenerate"

### 4. Get Shopping List

- Click "🛒 Get Ingredients"
- Review all ingredients from your 4 meals
- Click "📋 Copy to Clipboard"
- Paste into Apple Notes - they'll appear as checkboxes!

## Progressive Web App (Add to Home Screen)

### iOS (iPhone/iPad):
1. Open the app in Safari
2. Tap the Share button
3. Scroll down and tap "Add to Home Screen"
4. Give it a name (e.g., "Weekly Feast")
5. Tap "Add"

Now it appears on your home screen like a native app!

### Android:
1. Open the app in Chrome
2. Tap the three dots menu
3. Tap "Add to Home screen"
4. Confirm

## Data Storage

Your recipes and meal plans are stored locally in your browser using localStorage. This means:
- ✅ Works offline
- ✅ No internet required after loading
- ✅ Private - data stays on your device
- ⚠️ Clearing browser data will erase your recipes
- ⚠️ Not synced between devices yet (Phase 3 feature)

## Browser Compatibility

Works best in:
- Safari (iOS and macOS)
- Chrome (Android and Desktop)
- Edge
- Firefox

## Setup for AI Features

To enable photo import and AI extraction:

1. **Get a Claude API key** from https://console.anthropic.com
2. **Deploy to Vercel or Netlify** (required for serverless functions)
3. **Add your API key** as an environment variable

📖 **See [SETUP.md](SETUP.md) for detailed deployment instructions**

## Future Enhancements

- 🔗 Automatic URL recipe extraction (from NYT Cooking, etc.)
- 🔍 Search and filter recipes
- ⭐ Favorite recipes
- 📊 Smarter ingredient consolidation with unit conversion
- ☁️ Cloud sync between devices
- 👥 Share recipes with family members

## Technical Details

- **Framework**: React 18
- **Styling**: Custom CSS with editorial design system
- **Fonts**: Fraunces (serif) + Inter Tight (sans-serif)
- **Storage**: localStorage API
- **No build step**: Uses Babel standalone for JSX transformation

## Troubleshooting

**Recipes not saving:**
- Make sure you're not in Private/Incognito mode
- Check that localStorage is enabled in your browser
- Try using a local server instead of opening the file directly

**Can't generate meal plan:**
- You need at least 3 healthy recipes and 1 comfort recipe
- Check that recipes are properly categorized

**Shopping list not copying:**
- Make sure you're using a modern browser
- On iOS, Safari works best for clipboard access

## Customization

Want to change the design? Edit `styles.css`:
- Colors are defined in CSS variables at the top
- Change fonts in the `@import` statement
- Adjust the healthy/comfort ratio in `app.js` (search for "selectedHealthy")

## Support

Questions or issues? The app is self-contained in these files:
- `index.html` - Structure
- `styles.css` - Styling
- `app.js` - Functionality

## License

Personal use only. Built with Claude.
