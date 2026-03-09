const { useState, useEffect } = React;

// Auth + storage helpers
const AUTH_KEY = 'mealPlannerToken';
const getToken = () => localStorage.getItem(AUTH_KEY);
const setToken = (token) => localStorage.setItem(AUTH_KEY, token);

const loadData = async () => {
    const res = await fetch('/api/data', {
        headers: { Authorization: `Bearer ${getToken()}` }
    });
    if (res.status === 401) {
        localStorage.removeItem(AUTH_KEY);
        return { authError: true };
    }
    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || body.details || `HTTP ${res.status}`);
    }
    return { data: await res.json() };
};

const saveData = (data) => {
    fetch('/api/data', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${getToken()}`
        },
        body: JSON.stringify(data)
    }).catch(err => console.error('Error saving data:', err));
};

// Ingredient consolidation helper
const consolidateIngredients = (recipes) => {
    const allIngredients = [];

    recipes.forEach(recipe => {
        if (recipe && recipe.ingredients) {
            const lines = recipe.ingredients.split('\n').filter(line => line.trim());
            allIngredients.push(...lines);
        }
    });

    return allIngredients;
};

// Helper to check if an ingredient is a staple
const isStaple = (ingredient, staples) => {
    // Strip leading quantity/unit tokens to get the core ingredient phrase
    const stripped = ingredient.toLowerCase()
        .replace(/^\d[\d./]*\s*(lbs?|oz|cups?|tbsp|tsp|g|kg|ml|l|cloves?|medium|large|small|cans?|bunche?s?|slices?|pieces?|heads?)\s+/i, '')
        .trim();

    const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    return staples.some(staple => {
        const stapleLower = staple.toLowerCase().trim();

        // Exact match on stripped ingredient
        if (stripped === stapleLower) return true;

        // Staple appears as a complete phrase within the stripped ingredient
        if (new RegExp(`\\b${escapeRegex(stapleLower)}\\b`).test(stripped)) return true;

        // Stripped ingredient appears as a complete phrase within the staple
        // (covers "salt" → "kosher salt": ingredient is a specific form of the staple)
        if (stripped && new RegExp(`\\b${escapeRegex(stripped)}\\b`).test(stapleLower)) return true;

        return false;
    });
};

// Helper to identify common ingredients across recipes
const identifyCommonIngredients = (recipes, staples = []) => {
    if (recipes.length < 2) return { common: [], byRecipe: [] };

    // Parse ingredients by recipe
    const recipeIngredients = recipes.map(recipe => ({
        recipe: recipe,
        ingredients: recipe.ingredients.split('\n').filter(line => line.trim())
    }));

    // Extract ingredient names (simplified matching - looks for common ingredient names)
    const normalizeIngredient = (ing) => {
        const lower = ing.toLowerCase().trim();
        // Extract the main ingredient word (very basic parsing)
        const words = lower.split(' ').filter(w => !['cup', 'cups', 'tbsp', 'tsp', 'oz', 'lb', 'g', 'kg', 'ml', 'l'].includes(w));
        return words.join(' ');
    };

    // Find ingredients that appear in multiple recipes
    const ingredientMap = new Map();

    recipeIngredients.forEach(({ recipe, ingredients }, recipeIndex) => {
        ingredients.forEach(ing => {
            const normalized = normalizeIngredient(ing);
            if (!ingredientMap.has(normalized)) {
                ingredientMap.set(normalized, []);
            }
            ingredientMap.get(normalized).push({
                recipeIndex,
                recipeName: recipe.name,
                original: ing
            });
        });
    });

    // Separate common (2+ recipes) from unique ingredients
    const commonIngredients = [];
    const uniqueByRecipe = recipes.map(() => []);

    ingredientMap.forEach((occurrences, normalized) => {
        if (occurrences.length > 1) {
            // Common ingredient - appears in multiple recipes
            commonIngredients.push({
                name: normalized,
                occurrences: occurrences
            });
        } else {
            // Unique to one recipe
            const { recipeIndex, original } = occurrences[0];
            uniqueByRecipe[recipeIndex].push(original);
        }
    });

    // Categorize all ingredients by staple status
    const allStaples = [];
    const allNonStaples = [];

    recipeIngredients.forEach(({ recipe, ingredients }) => {
        ingredients.forEach(ing => {
            if (isStaple(ing, staples)) {
                allStaples.push({ ingredient: ing, recipeName: recipe.name });
            } else {
                allNonStaples.push({ ingredient: ing, recipeName: recipe.name });
            }
        });
    });

    return {
        common: commonIngredients,
        recipeIngredients: recipeIngredients,
        staples: allStaples,
        nonStaples: allNonStaples
    };
};

// Main App Component
function App() {
    const [view, setView] = useState('planner');
    const [authenticated, setAuthenticated] = useState(!!getToken());
    const [data, setData] = useState(null);
    const [dataLoaded, setDataLoaded] = useState(false);
    const [loadError, setLoadError] = useState(null);
    const [editingRecipe, setEditingRecipe] = useState(null);

    useEffect(() => {
        if (!authenticated) return;
        setLoadError(null);
        loadData()
            .then(result => {
                if (result.authError) { setAuthenticated(false); return; }
                setData(result.data);
                setDataLoaded(true);
            })
            .catch(err => {
                console.error('Failed to load data:', err);
                setLoadError(err.message);
            });
    }, [authenticated]);

    useEffect(() => {
        if (!dataLoaded || !data) return;
        saveData(data);
    }, [data, dataLoaded]);
    
    const addRecipe = (recipe) => {
        const newRecipe = {
            id: Date.now(),
            ...recipe,
            createdAt: new Date().toISOString()
        };
        setData(prev => ({
            ...prev,
            recipes: [...prev.recipes, newRecipe]
        }));
    };
    
    const updateRecipe = (id, updates) => {
        setData(prev => ({
            ...prev,
            recipes: prev.recipes.map(r => r.id === id ? { ...r, ...updates } : r)
        }));
    };
    
    const deleteRecipe = (id) => {
        if (confirm('Are you sure you want to delete this recipe?')) {
            setData(prev => ({
                ...prev,
                recipes: prev.recipes.filter(r => r.id !== id)
            }));
        }
    };
    
    const generateWeek = (healthyCount = 2, comfortCount = 2) => {
        const healthyRecipes = data.recipes.filter(r => r.category === 'healthy');
        const comfortRecipes = data.recipes.filter(r => r.category === 'comfort');

        if (healthyRecipes.length < healthyCount || comfortRecipes.length < comfortCount) {
            alert(`You need at least ${healthyCount} healthy recipes and ${comfortCount} comfort recipe(s) to generate a week!`);
            return;
        }

        const shuffleArray = (array) => {
            const newArray = [...array];
            for (let i = newArray.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
            }
            return newArray;
        };

        const selectedHealthy = shuffleArray(healthyRecipes).slice(0, healthyCount);
        const selectedComfort = shuffleArray(comfortRecipes).slice(0, comfortCount);

        const allSelected = shuffleArray([...selectedHealthy, ...selectedComfort]);

        const totalMeals = healthyCount + comfortCount;
        const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        const days = dayNames.slice(0, totalMeals);

        setData(prev => ({
            ...prev,
            currentWeek: days.map((day, index) => ({
                day,
                recipe: allSelected[index],
                sideDish: null
            }))
        }));
    };
    
    const [swapPickerDay, setSwapPickerDay] = useState(null);
    const [sideDishPickerDay, setSideDishPickerDay] = useState(null);

    const openSwapPicker = (dayIndex) => {
        setSwapPickerDay(dayIndex);
    };

    const swapMeal = (dayIndex, recipe) => {
        setData(prev => ({
            ...prev,
            currentWeek: prev.currentWeek.map((meal, index) =>
                index === dayIndex ? { ...meal, recipe, sideDish: null } : meal
            )
        }));
        setSwapPickerDay(null);
    };

    const setSideDish = (dayIndex, recipe) => {
        setData(prev => ({
            ...prev,
            currentWeek: prev.currentWeek.map((meal, index) =>
                index === dayIndex ? { ...meal, sideDish: recipe } : meal
            )
        }));
        setSideDishPickerDay(null);
    };

    const removeSideDish = (dayIndex) => {
        setData(prev => ({
            ...prev,
            currentWeek: prev.currentWeek.map((meal, index) =>
                index === dayIndex ? { ...meal, sideDish: null } : meal
            )
        }));
    };
    
    const clearWeek = () => {
        if (confirm('Clear the current meal plan?')) {
            setData(prev => ({
                ...prev,
                currentWeek: null
            }));
        }
    };

    const addStaple = (staple) => {
        setData(prev => ({
            ...prev,
            staples: [...prev.staples, staple]
        }));
    };

    const deleteStaple = (index) => {
        setData(prev => ({
            ...prev,
            staples: prev.staples.filter((_, i) => i !== index)
        }));
    };

    const savePlan = (name) => {
        if (!data.currentWeek) {
            alert('No current meal plan to save!');
            return;
        }

        // Check for duplicate names
        if (data.savedPlans.some(plan => plan.name.toLowerCase() === name.toLowerCase())) {
            alert('A meal plan with this name already exists. Please choose a different name.');
            return false;
        }

        const newPlan = {
            id: Date.now(),
            name: name.trim(),
            plan: data.currentWeek,
            savedAt: new Date().toISOString()
        };

        setData(prev => ({
            ...prev,
            savedPlans: [...prev.savedPlans, newPlan]
        }));

        return true;
    };

    const loadPlan = (planId) => {
        const plan = data.savedPlans.find(p => p.id === planId);
        if (!plan) {
            alert('Plan not found!');
            return;
        }

        if (data.currentWeek) {
            if (!confirm(`Load "${plan.name}"?\n\nThis will replace your current meal plan.`)) {
                return;
            }
        }

        setData(prev => ({
            ...prev,
            currentWeek: plan.plan
        }));

        // Switch to planner view to show the loaded plan
        setView('planner');
    };

    const deletePlan = (planId) => {
        const plan = data.savedPlans.find(p => p.id === planId);
        if (!plan) return;

        if (confirm(`Delete "${plan.name}"?`)) {
            setData(prev => ({
                ...prev,
                savedPlans: prev.savedPlans.filter(p => p.id !== planId)
            }));
        }
    };

    if (!authenticated) {
        return <LoginScreen onLogin={setAuthenticated} />;
    }

    if (!dataLoaded) {
        return (
            <div className="app login-screen">
                <Header />
                <div className="login-loading">
                    {loadError ? `Error: ${loadError}` : 'Loading your data…'}
                </div>
            </div>
        );
    }

    return (
        <div className="app">
            <Header />
            <Navigation view={view} setView={setView} />
            <div className="content fade-in" key={view}>
                {view === 'planner' && (
                    <MealPlanner
                        currentWeek={data.currentWeek}
                        generateWeek={generateWeek}
                        onSwap={openSwapPicker}
                        clearWeek={clearWeek}
                        recipes={data.recipes}
                        staples={data.staples}
                        onSavePlan={savePlan}
                        onOpenSideDishPicker={setSideDishPickerDay}
                        onRemoveSideDish={removeSideDish}
                    />
                )}
                {view === 'plans' && (
                    <SavedPlans
                        savedPlans={data.savedPlans}
                        onLoad={loadPlan}
                        onDelete={deletePlan}
                    />
                )}
                {view === 'recipes' && (
                    <RecipeLibrary
                        recipes={data.recipes}
                        onEdit={(recipe) => {
                            setEditingRecipe(recipe);
                            setView('add');
                        }}
                        onDelete={deleteRecipe}
                        staples={data.staples}
                    />
                )}
                {view === 'add' && (
                    <AddRecipe
                        onAdd={addRecipe}
                        onCancel={() => {
                            setEditingRecipe(null);
                            setView('recipes');
                        }}
                        editingRecipe={editingRecipe}
                        onUpdate={updateRecipe}
                        onCancelEdit={() => {
                            setEditingRecipe(null);
                            setView('recipes');
                        }}
                    />
                )}
                {view === 'staples' && (
                    <StaplesManager
                        staples={data.staples}
                        onAdd={addStaple}
                        onDelete={deleteStaple}
                    />
                )}
            </div>
            {swapPickerDay !== null && (
                <SwapPicker
                    dayIndex={swapPickerDay}
                    currentWeek={data.currentWeek}
                    recipes={data.recipes}
                    onSelect={swapMeal}
                    onClose={() => setSwapPickerDay(null)}
                />
            )}
            {sideDishPickerDay !== null && (
                <SideDishPicker
                    dayIndex={sideDishPickerDay}
                    recipes={data.recipes}
                    onSelect={setSideDish}
                    onClose={() => setSideDishPickerDay(null)}
                />
            )}
        </div>
    );
}

function Header() {
    return (
        <header className="header">
            <h1>Weekly Feast</h1>
            <p className="subtitle">Your family meal planning companion</p>
        </header>
    );
}

function Navigation({ view, setView }) {
    const [menuOpen, setMenuOpen] = useState(false);

    const handleNavClick = (newView) => {
        setView(newView);
        setMenuOpen(false);
    };

    return (
        <nav className="nav">
            <div className="nav-primary">
                <button
                    className={`nav-button ${view === 'planner' ? 'active' : ''}`}
                    onClick={() => handleNavClick('planner')}
                >
                    Meal Plan
                </button>
                <button
                    className={`nav-button ${view === 'plans' ? 'active' : ''}`}
                    onClick={() => handleNavClick('plans')}
                >
                    Saved Plans
                </button>
                <button
                    className={`nav-button ${view === 'add' ? 'active' : ''}`}
                    onClick={() => handleNavClick('add')}
                >
                    Add Recipe
                </button>
            </div>
            <div className="nav-menu-container">
                <button
                    className="hamburger-btn"
                    onClick={() => setMenuOpen(!menuOpen)}
                    aria-label="More options"
                >
                    <span></span>
                    <span></span>
                    <span></span>
                </button>
                <div className={`nav-dropdown ${menuOpen ? 'open' : ''}`}>
                    <button
                        className={`nav-button ${view === 'recipes' ? 'active' : ''}`}
                        onClick={() => handleNavClick('recipes')}
                    >
                        Recipes
                    </button>
                    <button
                        className={`nav-button ${view === 'staples' ? 'active' : ''}`}
                        onClick={() => handleNavClick('staples')}
                    >
                        Staples
                    </button>
                </div>
            </div>
        </nav>
    );
}

function MealPlanner({ currentWeek, generateWeek, onSwap, clearWeek, recipes, staples, onSavePlan, onOpenSideDishPicker, onRemoveSideDish }) {
    const [showShoppingList, setShowShoppingList] = useState(false);
    const [copySuccess, setCopySuccess] = useState(false);
    const [totalMeals, setTotalMeals] = useState(4);
    const [healthyMeals, setHealthyMeals] = useState(2);
    const [comfortMeals, setComfortMeals] = useState(2);
    const [showSaveDialog, setShowSaveDialog] = useState(false);
    const [planName, setPlanName] = useState('');

    const healthyRecipesCount = recipes.filter(r => r.category === 'healthy').length;
    const comfortRecipesCount = recipes.filter(r => r.category === 'comfort').length;
    const hasEnoughRecipes = healthyRecipesCount >= healthyMeals && comfortRecipesCount >= comfortMeals;

    const generateShoppingList = () => {
        if (!currentWeek) return { text: '', html: '' };

        const allRecipesForWeek = [];
        currentWeek.forEach(m => {
            allRecipesForWeek.push(m.recipe);
            if (m.sideDish) allRecipesForWeek.push(m.sideDish);
        });
        const { recipeIngredients, staples: weekStaples } = identifyCommonIngredients(allRecipesForWeek, staples);

        let text = '';
        let html = '<meta charset="utf-8">';

        // Add ingredients by recipe (non-staples only)
        recipeIngredients.forEach(({ recipe, ingredients }) => {
            const nonStapleIngredients = ingredients.filter(ing => !isStaple(ing, staples));

            if (nonStapleIngredients.length > 0) {
                const heading = `─── ${recipe.name.toUpperCase()} ───`;
                text += `${heading}\n\n`;
                html += `<p><strong>${heading}</strong></p><ul>`;
                nonStapleIngredients.forEach(ing => {
                    text += `${ing}\n`;
                    html += `<li><input type="checkbox"> ${ing}</li>`;
                });
                text += '\n';
                html += '</ul>';
            }
        });

        // Add staples section at the bottom
        if (weekStaples.length > 0) {
            const staplesHeading = '═══ STAPLES NEEDED ═══';
            text += `${staplesHeading}\n\n`;
            html += `<p><strong>${staplesHeading}</strong></p><ul>`;

            const uniqueStaples = new Set();
            weekStaples.forEach(({ ingredient }) => {
                uniqueStaples.add(ingredient);
            });

            uniqueStaples.forEach(staple => {
                text += `${staple}\n`;
                html += `<li><input type="checkbox"> ${staple}</li>`;
            });
            html += '</ul>';
        }

        return { text: text.trim(), html };
    };

    const copyToClipboard = async () => {
        const { text, html } = generateShoppingList();
        try {
            await navigator.clipboard.write([
                new ClipboardItem({
                    'text/plain': new Blob([text], { type: 'text/plain' }),
                    'text/html': new Blob([html], { type: 'text/html' }),
                })
            ]);
        } catch {
            await navigator.clipboard.writeText(text);
        }
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
    };

    const handleSavePlan = () => {
        if (!planName.trim()) {
            alert('Please enter a name for this meal plan');
            return;
        }

        const success = onSavePlan(planName);
        if (success) {
            setPlanName('');
            setShowSaveDialog(false);
            alert(`"${planName}" saved successfully!`);
        }
    };
    
    if (!currentWeek) {
        const handleHealthyChange = (value) => {
            const newHealthy = Math.max(0, parseInt(value) || 0);
            setHealthyMeals(newHealthy);
            setTotalMeals(newHealthy + comfortMeals);
        };

        const handleComfortChange = (value) => {
            const newComfort = Math.max(0, parseInt(value) || 0);
            setComfortMeals(newComfort);
            setTotalMeals(healthyMeals + newComfort);
        };

        const handleTotalChange = (value) => {
            const newTotal = Math.max(1, parseInt(value) || 1);
            setTotalMeals(newTotal);
            // Maintain ratio as much as possible
            const ratio = healthyMeals / (healthyMeals + comfortMeals) || 0.5;
            const newHealthy = Math.round(newTotal * ratio);
            const newComfort = newTotal - newHealthy;
            setHealthyMeals(newHealthy);
            setComfortMeals(newComfort);
        };

        return (
            <div>
                <div className="meal-plan-header">
                    <h2>This Week's Meals</h2>
                </div>

                {!hasEnoughRecipes && (
                    <div style={{
                        background: 'rgba(214, 69, 69, 0.1)',
                        padding: '1rem',
                        borderRadius: '12px',
                        marginBottom: '2rem',
                        border: '2px solid rgba(214, 69, 69, 0.2)'
                    }}>
                        <p style={{ color: 'var(--accent-comfort)', fontWeight: 600 }}>
                            ⚠️ You need at least {healthyMeals} healthy recipes and {comfortMeals} comfort recipe(s) to generate a meal plan.
                        </p>
                    </div>
                )}

                <div style={{
                    background: 'var(--bg-secondary)',
                    border: '2px solid var(--border)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '1.5rem',
                    marginBottom: '2rem'
                }}>
                    <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem' }}>Meal Plan Settings</h3>

                    <div style={{ marginBottom: '1.5rem' }}>
                        <label className="form-label">Total Meals: {totalMeals}</label>
                        <input
                            type="range"
                            min="1"
                            max="7"
                            value={totalMeals}
                            onChange={(e) => handleTotalChange(e.target.value)}
                            style={{ width: '100%' }}
                        />
                    </div>

                    <div style={{ marginBottom: '1.5rem' }}>
                        <label className="form-label" style={{ color: 'var(--accent-healthy)' }}>
                            🥗 Healthy Meals: {healthyMeals}
                        </label>
                        <input
                            type="range"
                            min="0"
                            max={totalMeals}
                            value={healthyMeals}
                            onChange={(e) => handleHealthyChange(e.target.value)}
                            style={{ width: '100%' }}
                        />
                    </div>

                    <div>
                        <label className="form-label" style={{ color: 'var(--accent-comfort)' }}>
                            🍕 Comfort Meals: {comfortMeals}
                        </label>
                        <input
                            type="range"
                            min="0"
                            max={totalMeals}
                            value={comfortMeals}
                            onChange={(e) => handleComfortChange(e.target.value)}
                            style={{ width: '100%' }}
                        />
                    </div>
                </div>

                <div className="empty-state">
                    <div className="empty-state-icon">🍽️</div>
                    <h3 className="empty-state-title">No meal plan yet</h3>
                    <p className="empty-state-text">
                        Generate a meal plan with {healthyMeals} healthy and {comfortMeals} comfort meal(s)
                    </p>
                    <button
                        className="btn btn-primary"
                        onClick={() => generateWeek(healthyMeals, comfortMeals)}
                        disabled={!hasEnoughRecipes}
                        style={{ opacity: hasEnoughRecipes ? 1 : 0.5 }}
                    >
                        ✨ Generate Week
                    </button>
                </div>
            </div>
        );
    }
    
    if (showShoppingList) {
        return (
            <div>
                <div className="meal-plan-header">
                    <h2>Shopping List</h2>
                    <button 
                        className="btn btn-secondary"
                        onClick={() => setShowShoppingList(false)}
                    >
                        ← Back to Plan
                    </button>
                </div>
                
                <div className="shopping-list-container">
                    <div className="shopping-list">
                        {generateShoppingList().text}
                    </div>
                    <button 
                        className={`btn btn-full ${copySuccess ? 'copy-success' : 'btn-primary'}`}
                        onClick={copyToClipboard}
                    >
                        {copySuccess ? '✓ Copied!' : '📋 Copy to Clipboard'}
                    </button>
                </div>
                
                <p style={{ 
                    textAlign: 'center', 
                    color: 'var(--text-tertiary)', 
                    fontSize: '0.9rem',
                    marginTop: '1rem'
                }}>
                    Paste into Apple Notes to get checkboxes
                </p>
            </div>
        );
    }
    
    return (
        <div>
            <div className="meal-plan-header">
                <h2>This Week's Meals</h2>
                <div className="meal-plan-controls">
                    <button className="btn btn-secondary" onClick={clearWeek}>
                        Clear
                    </button>
                    <button className="btn btn-primary" onClick={() => {
                        // Use current week's meal counts for regeneration
                        const currentHealthy = currentWeek.filter(m => m.recipe.category === 'healthy').length;
                        const currentComfort = currentWeek.filter(m => m.recipe.category === 'comfort').length;
                        generateWeek(currentHealthy, currentComfort);
                    }}>
                        Regenerate
                    </button>
                </div>
            </div>
            
            <div className="stats">
                <div className="stat-card">
                    <div className="stat-value" style={{ color: 'var(--accent-healthy)' }}>
                        {currentWeek.filter(m => m.recipe.category === 'healthy').length}
                    </div>
                    <div className="stat-label">Healthy</div>
                </div>
                <div className="stat-card">
                    <div className="stat-value" style={{ color: 'var(--accent-comfort)' }}>
                        {currentWeek.filter(m => m.recipe.category === 'comfort').length}
                    </div>
                    <div className="stat-label">Comfort</div>
                </div>
            </div>
            
            <div className="meal-slots">
                {currentWeek.map((meal, index) => (
                    <div key={meal.day} className={`meal-slot ${meal.recipe.category}`}>
                        <div className="meal-day">{meal.day}</div>
                        <div className="meal-recipe-name">{meal.recipe.name}</div>
                        <div className="meal-recipe-category">
                            <span className={`recipe-tag tag-${meal.recipe.category}`}>
                                {meal.recipe.category === 'healthy' ? '🥗 Healthy' : '🍕 Comfort'}
                            </span>
                        </div>
                        {meal.recipe.source && (
                            <div className="recipe-source">from {meal.recipe.source}</div>
                        )}
                        {meal.recipe.url && (
                            <div style={{ marginTop: '0.5rem' }}>
                                <a
                                    href={meal.recipe.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                        color: 'var(--accent-healthy)',
                                        textDecoration: 'none',
                                        fontSize: '0.85rem',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.25rem'
                                    }}
                                >
                                    🔗 View Recipe
                                </a>
                            </div>
                        )}
                        <button
                            className="btn btn-secondary btn-small swap-btn"
                            onClick={() => onSwap(index)}
                        >
                            🔄 Swap This Meal
                        </button>
                        <div className="side-dish-slot">
                            <div className="side-dish-label">🍚 Side Dish</div>
                            {meal.sideDish ? (
                                <div className="side-dish-name">
                                    <span>{meal.sideDish.name}</span>
                                    <button
                                        className="side-dish-remove"
                                        onClick={() => onRemoveSideDish(index)}
                                        title="Remove side dish"
                                    >
                                        ×
                                    </button>
                                </div>
                            ) : (
                                <button
                                    className="btn-add-side"
                                    onClick={() => onOpenSideDishPicker(index)}
                                >
                                    + Add Side Dish
                                </button>
                            )}
                        </div>
                    </div>
                ))}
            </div>
            
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                <button
                    className="btn btn-secondary"
                    onClick={() => setShowSaveDialog(true)}
                    style={{ flex: 1 }}
                >
                    💾 Save Plan
                </button>
                <button
                    className="btn btn-primary"
                    onClick={() => setShowShoppingList(true)}
                    style={{ flex: 1 }}
                >
                    🛒 Get Ingredients
                </button>
            </div>

            {/* Save Plan Dialog */}
            {showSaveDialog && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0, 0, 0, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                    padding: '1rem'
                }}>
                    <div style={{
                        background: 'var(--bg-secondary)',
                        borderRadius: 'var(--radius-lg)',
                        padding: '2rem',
                        maxWidth: '400px',
                        width: '100%',
                        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)'
                    }}>
                        <h3 style={{ marginBottom: '1rem' }}>Save Meal Plan</h3>
                        <input
                            type="text"
                            className="form-input"
                            value={planName}
                            onChange={(e) => setPlanName(e.target.value)}
                            placeholder="e.g., Winter Comfort Week"
                            autoFocus
                            onKeyPress={(e) => {
                                if (e.key === 'Enter') {
                                    handleSavePlan();
                                }
                            }}
                        />
                        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
                            <button
                                className="btn btn-secondary"
                                onClick={() => {
                                    setShowSaveDialog(false);
                                    setPlanName('');
                                }}
                                style={{ flex: 1 }}
                            >
                                Cancel
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={handleSavePlan}
                                style={{ flex: 1 }}
                            >
                                Save
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function RecipeLibrary({ recipes, onEdit, onDelete, staples }) {
    const [query, setQuery] = useState('');

    if (recipes.length === 0) {
        return (
            <div className="empty-state">
                <div className="empty-state-icon">📖</div>
                <h3 className="empty-state-title">No recipes yet</h3>
                <p className="empty-state-text">
                    Add your first recipe to get started
                </p>
            </div>
        );
    }

    const healthyCount = recipes.filter(r => r.category === 'healthy').length;
    const comfortCount = recipes.filter(r => r.category === 'comfort').length;
    const sideCount = recipes.filter(r => r.category === 'side').length;

    const q = query.toLowerCase().trim();
    const filteredRecipes = q === '' ? recipes : (() => {
        const titleMatches = [];
        const bodyMatches = [];
        recipes.forEach(r => {
            if (r.name.toLowerCase().includes(q)) {
                titleMatches.push(r);
            } else if (
                r.ingredients.toLowerCase().includes(q) ||
                (r.instructions || '').toLowerCase().includes(q)
            ) {
                bodyMatches.push(r);
            }
        });
        return [...titleMatches, ...bodyMatches];
    })();

    return (
        <div>
            <div className="meal-plan-header">
                <h2>Recipe Library</h2>
            </div>

            <input
                type="search"
                className="form-input"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search recipes…"
                style={{ marginBottom: '1.5rem' }}
            />

            <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                <div className="stat-card">
                    <div className="stat-value" style={{ color: 'var(--accent-healthy)' }}>
                        {healthyCount}
                    </div>
                    <div className="stat-label">Healthy</div>
                </div>
                <div className="stat-card">
                    <div className="stat-value" style={{ color: 'var(--accent-comfort)' }}>
                        {comfortCount}
                    </div>
                    <div className="stat-label">Comfort</div>
                </div>
                <div className="stat-card">
                    <div className="stat-value" style={{ color: 'var(--accent-side)' }}>
                        {sideCount}
                    </div>
                    <div className="stat-label">Side Dish</div>
                </div>
            </div>

            {filteredRecipes.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '2rem 0' }}>
                    No recipes match "{query}"
                </p>
            ) : (
                <div className="recipe-list">
                    {filteredRecipes.map(recipe => (
                        <RecipeCard
                            key={recipe.id}
                            recipe={recipe}
                            onEdit={onEdit}
                            onDelete={onDelete}
                            staples={staples}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

function RecipeCard({ recipe, onEdit, onDelete, staples = [] }) {
    const [expanded, setExpanded] = useState(false);
    const ingredientsList = recipe.ingredients ? recipe.ingredients.split('\n').filter(line => line.trim()) : [];
    const nonStaples = ingredientsList.filter(ing => !isStaple(ing, staples));
    const recipeStaples = ingredientsList.filter(ing => isStaple(ing, staples));
    const categoryEmoji = recipe.category === 'healthy' ? '🥗' : recipe.category === 'comfort' ? '🍕' : '🍚';
    const tagClass = recipe.category === 'side' ? 'tag-side' : `tag-${recipe.category}`;

    return (
        <div className={`recipe-card ${recipe.category}`}>
            <div className={`recipe-header ${expanded ? 'expanded' : ''}`} onClick={() => setExpanded(e => !e)}>
                <h3 className="recipe-title">{recipe.name}</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                    <span className={`recipe-tag ${tagClass}`}>
                        {categoryEmoji}
                    </span>
                    <span className={`recipe-chevron ${expanded ? 'expanded' : ''}`}>▼</span>
                </div>
            </div>

            {expanded && (
                <>
                    {recipe.source && (
                        <div className="recipe-source">from {recipe.source}</div>
                    )}

                    {recipe.url && (
                        <div style={{ marginBottom: '0.75rem' }}>
                            <a
                                href={recipe.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                    color: 'var(--accent-healthy)',
                                    textDecoration: 'none',
                                    fontSize: '0.9rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem'
                                }}
                            >
                                🔗 View Recipe Online
                            </a>
                        </div>
                    )}

                    {nonStaples.length > 0 && (
                        <div className="recipe-ingredients">
                            <div className="recipe-ingredients-title">Ingredients</div>
                            <div className="recipe-ingredients-list">
                                {nonStaples.join('\n')}
                            </div>
                        </div>
                    )}

                    {recipeStaples.length > 0 && (
                        <div className="recipe-ingredients" style={{ background: 'rgba(82, 183, 136, 0.08)', marginTop: '0.5rem' }}>
                            <div className="recipe-ingredients-title" style={{ color: 'var(--accent-healthy)' }}>
                                Staple Ingredients
                            </div>
                            <div className="recipe-ingredients-list" style={{ opacity: 0.8 }}>
                                {recipeStaples.join('\n')}
                            </div>
                        </div>
                    )}

                    {recipe.instructions && (
                        <div style={{
                            fontSize: '0.95rem',
                            color: 'var(--text-secondary)',
                            lineHeight: '1.6',
                            marginTop: '1rem'
                        }}>
                            {recipe.instructions}
                        </div>
                    )}

                    <div className="recipe-actions">
                        <button
                            className="btn btn-secondary btn-small"
                            onClick={() => onEdit(recipe)}
                        >
                            Edit
                        </button>
                        <button
                            className="btn btn-secondary btn-small"
                            onClick={() => onDelete(recipe.id)}
                        >
                            Delete
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}

function AddRecipe({ onAdd, onCancel, editingRecipe, onUpdate, onCancelEdit }) {
    const [formData, setFormData] = useState(
        editingRecipe || {
            name: '',
            source: '',
            url: '',
            ingredients: '',
            instructions: '',
            category: 'healthy'
        }
    );
    const [importUrl, setImportUrl] = useState('');
    const [importing, setImporting] = useState(false);
    const [selectedPhoto, setSelectedPhoto] = useState(null);
    const [processingPhoto, setProcessingPhoto] = useState(false);
    const [extractionError, setExtractionError] = useState(null);
    const [showSuccess, setShowSuccess] = useState(false);
    
    useEffect(() => {
        if (editingRecipe) {
            setFormData(editingRecipe);
        }
    }, [editingRecipe]);

    const importFromUrl = async () => {
        if (!importUrl.trim()) {
            alert('Please enter a URL');
            return;
        }

        setImporting(true);

        try {
            // NOTE: This is a placeholder for URL import functionality
            // In production, this would need a backend service to:
            // 1. Fetch the URL content (handling CORS)
            // 2. Parse the recipe data (using recipe schema markup or AI)
            // 3. Handle authentication for password-protected sites

            // For demonstration, we'll use a simple client-side approach
            // that won't work for most sites due to CORS
            alert('URL import feature requires a backend service to handle web scraping and parse recipes. This would need to be implemented with a server-side API that can:\n\n1. Fetch content from URLs (bypassing CORS)\n2. Parse recipe data from HTML\n3. Handle authentication for sites like NYT\n\nFor now, you can manually copy the recipe details.');

            // Store the URL even if we can't auto-import
            setFormData(prev => ({
                ...prev,
                url: importUrl
            }));

        } catch (error) {
            alert('Error importing recipe: ' + error.message);
        } finally {
            setImporting(false);
        }
    };

    const processImageWithClaude = async (imageDataUrl) => {
        try {
            const response = await fetch('/api/extract-recipe', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ image: imageDataUrl })
            });

            if (!response.ok) {
                const errorData = await response.json();
                console.error('API Error Response:', errorData);
                const errorMessage = errorData.message || errorData.error || 'Failed to extract recipe';
                throw new Error(errorMessage);
            }

            const recipeData = await response.json();
            return recipeData;
        } catch (error) {
            console.error('Error calling API:', error);
            throw error;
        }
    };

    const handlePhotoUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            alert('Please select an image file');
            return;
        }

        await processPhoto(file);
    };

    const handlePaste = async (event) => {
        const items = event.clipboardData?.items;
        if (!items) return;

        for (const item of items) {
            if (item.type.startsWith('image/')) {
                event.preventDefault();
                const file = item.getAsFile();
                if (file) {
                    await processPhoto(file);
                }
                break;
            }
        }
    };

    const processPhoto = async (file) => {
        setSelectedPhoto(URL.createObjectURL(file));
        setProcessingPhoto(true);
        setExtractionError(null);

        try {
            // Convert file to base64 data URL
            const reader = new FileReader();
            reader.readAsDataURL(file);

            reader.onload = async () => {
                try {
                    const imageDataUrl = reader.result;

                    // Call the serverless function to extract recipe data
                    const recipeData = await processImageWithClaude(imageDataUrl);

                    // Populate the form with extracted data
                    setFormData(prev => ({
                        ...prev,
                        name: recipeData.name || prev.name,
                        ingredients: recipeData.ingredients || prev.ingredients,
                        instructions: recipeData.instructions || prev.instructions,
                        category: recipeData.category || prev.category
                    }));

                    // Show success message
                    alert('✓ Recipe extracted successfully! Please review and adjust as needed.');

                } catch (error) {
                    console.error('Error extracting recipe:', error);
                    setExtractionError(error.message);
                    alert(`Error extracting recipe: ${error.message}\n\nYou can still view the photo and manually enter the recipe details.`);
                } finally {
                    setProcessingPhoto(false);
                }
            };

            reader.onerror = () => {
                setProcessingPhoto(false);
                setExtractionError('Failed to read image file');
                alert('Failed to read image file');
            };

        } catch (error) {
            setProcessingPhoto(false);
            setExtractionError(error.message);
            alert('Error processing photo: ' + error.message);
        }
    };
    
    const resetForm = () => {
        setFormData({
            name: '',
            source: '',
            url: '',
            ingredients: '',
            instructions: '',
            category: 'healthy'
        });
        setSelectedPhoto(null);
        setExtractionError(null);
        setImportUrl('');
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        if (!formData.name.trim()) {
            alert('Please enter a recipe name');
            return;
        }

        if (!formData.ingredients.trim()) {
            alert('Please enter ingredients');
            return;
        }

        if (editingRecipe) {
            onUpdate(editingRecipe.id, formData);
            onCancelEdit();
        } else {
            onAdd(formData);

            // Show success message
            setShowSuccess(true);
            setTimeout(() => setShowSuccess(false), 3000);

            // Reset form for next recipe
            resetForm();

            // Scroll to top for next entry
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };
    
    const handleChange = (field, value) => {
        setFormData(prev => ({
            ...prev,
            [field]: value
        }));
    };
    
    return (
        <div>
            <div className="meal-plan-header">
                <h2>{editingRecipe ? 'Edit Recipe' : 'Add New Recipe'}</h2>
            </div>

            {/* Success notification */}
            {showSuccess && (
                <div style={{
                    background: 'linear-gradient(135deg, rgba(82, 183, 136, 0.2), rgba(82, 183, 136, 0.1))',
                    border: '2px solid var(--accent-healthy)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '1rem 1.5rem',
                    marginBottom: '1.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    animation: 'slideIn 0.3s ease-out'
                }}>
                    <span style={{ fontSize: '1.5rem' }}>✓</span>
                    <div>
                        <div style={{ fontWeight: 600, color: 'var(--accent-healthy)' }}>
                            Recipe saved successfully!
                        </div>
                        <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                            Ready to add the next one
                        </div>
                    </div>
                </div>
            )}

            <form onSubmit={handleSubmit}>
                <div style={{
                    background: 'var(--bg-tertiary)',
                    border: '2px solid var(--border)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '1.5rem',
                    marginBottom: '1rem'
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <h3 style={{ fontSize: '1.1rem', margin: 0 }}>📸 Import from Photo</h3>
                        {(selectedPhoto || extractionError) && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectedPhoto(null);
                                    setExtractionError(null);
                                }}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--text-tertiary)',
                                    cursor: 'pointer',
                                    fontSize: '0.9rem',
                                    textDecoration: 'underline',
                                    padding: '0.25rem 0.5rem'
                                }}
                            >
                                Clear photo
                            </button>
                        )}
                    </div>

                    {/* Paste Area */}
                    <div
                        onPaste={handlePaste}
                        tabIndex={0}
                        style={{
                            border: '2px dashed var(--border)',
                            borderRadius: 'var(--radius-md)',
                            padding: '2rem',
                            textAlign: 'center',
                            background: 'var(--bg-secondary)',
                            cursor: 'pointer',
                            marginBottom: '1rem',
                            transition: 'all 0.2s'
                        }}
                        onFocus={(e) => e.target.style.borderColor = 'var(--accent-healthy)'}
                        onBlur={(e) => e.target.style.borderColor = 'var(--border)'}
                    >
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📋</div>
                        <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                            Click here and press Ctrl+V (or Cmd+V)
                        </div>
                        <div style={{ fontSize: '0.9rem', color: 'var(--text-tertiary)' }}>
                            Paste a screenshot or copied image
                        </div>
                    </div>

                    {/* Upload Button */}
                    <div>
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handlePhotoUpload}
                            style={{ display: 'none' }}
                            id="photo-upload"
                        />
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => document.getElementById('photo-upload').click()}
                            disabled={processingPhoto}
                            style={{ width: '100%', marginBottom: '1rem' }}
                        >
                            {processingPhoto ? '⏳ Processing...' : '📷 Take or Upload Photo'}
                        </button>
                    </div>

                    {/* Photo Preview */}
                    {selectedPhoto && (
                        <div style={{ marginTop: '1rem' }}>
                            <img
                                src={selectedPhoto}
                                alt="Recipe preview"
                                style={{
                                    width: '100%',
                                    maxHeight: '200px',
                                    objectFit: 'contain',
                                    borderRadius: 'var(--radius-sm)',
                                    border: '2px solid var(--border)'
                                }}
                            />
                            {processingPhoto && (
                                <div style={{
                                    textAlign: 'center',
                                    marginTop: '0.5rem',
                                    color: 'var(--accent-healthy)',
                                    fontWeight: 600
                                }}>
                                    ✨ Extracting recipe with Claude AI...
                                </div>
                            )}
                        </div>
                    )}

                    {/* Error Message */}
                    {extractionError && (
                        <div style={{
                            marginTop: '1rem',
                            padding: '0.75rem',
                            background: 'rgba(214, 69, 69, 0.1)',
                            border: '1px solid rgba(214, 69, 69, 0.3)',
                            borderRadius: 'var(--radius-sm)',
                            fontSize: '0.9rem',
                            color: 'var(--accent-comfort)'
                        }}>
                            ⚠️ {extractionError}
                        </div>
                    )}

                    <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginTop: '0.5rem' }}>
                        Powered by Claude AI - automatically extracts recipe title, ingredients, and instructions
                    </p>
                </div>

                <div style={{
                    background: 'var(--bg-tertiary)',
                    border: '2px solid var(--border)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '1.5rem',
                    marginBottom: '2rem'
                }}>
                    <h3 style={{ marginBottom: '1rem', fontSize: '1.1rem' }}>🔗 Import from URL</h3>
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                        <input
                            type="url"
                            className="form-input"
                            value={importUrl}
                            onChange={(e) => setImportUrl(e.target.value)}
                            placeholder="https://cooking.nytimes.com/recipes/..."
                            style={{ flex: 1, marginBottom: 0 }}
                        />
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={importFromUrl}
                            disabled={importing}
                        >
                            {importing ? 'Importing...' : 'Import'}
                        </button>
                    </div>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginTop: '0.5rem' }}>
                        Note: URL import requires a backend service. For now, paste the URL and manually enter details.
                    </p>
                </div>

                <div className="form-group">
                    <label className="form-label">Recipe Name *</label>
                    <input
                        type="text"
                        className="form-input"
                        value={formData.name}
                        onChange={(e) => handleChange('name', e.target.value)}
                        placeholder="e.g., Grilled Salmon with Vegetables"
                    />
                </div>
                
                <div className="form-group">
                    <label className="form-label">Source</label>
                    <input
                        type="text"
                        className="form-input"
                        value={formData.source}
                        onChange={(e) => handleChange('source', e.target.value)}
                        placeholder="e.g., Joy of Cooking, page 234"
                    />
                </div>

                <div className="form-group">
                    <label className="form-label">Recipe URL</label>
                    <input
                        type="url"
                        className="form-input"
                        value={formData.url || ''}
                        onChange={(e) => handleChange('url', e.target.value)}
                        placeholder="https://example.com/recipe"
                    />
                </div>
                
                <div className="form-group">
                    <label className="form-label">Category *</label>
                    <div style={{ display: 'flex', gap: '0.75rem' }}>
                        <button
                            type="button"
                            className={`btn ${formData.category === 'healthy' ? 'btn-healthy' : 'btn-secondary'}`}
                            onClick={() => handleChange('category', 'healthy')}
                            style={{ flex: 1 }}
                        >
                            🥗 Healthy
                        </button>
                        <button
                            type="button"
                            className={`btn ${formData.category === 'comfort' ? 'btn-comfort' : 'btn-secondary'}`}
                            onClick={() => handleChange('category', 'comfort')}
                            style={{ flex: 1 }}
                        >
                            🍕 Comfort
                        </button>
                        <button
                            type="button"
                            className={`btn ${formData.category === 'side' ? 'btn-side' : 'btn-secondary'}`}
                            onClick={() => handleChange('category', 'side')}
                            style={{ flex: 1 }}
                        >
                            🍚 Side Dish
                        </button>
                    </div>
                </div>
                
                <div className="form-group">
                    <label className="form-label">Ingredients * (one per line)</label>
                    <textarea 
                        className="form-textarea"
                        value={formData.ingredients}
                        onChange={(e) => handleChange('ingredients', e.target.value)}
                        placeholder="2 cups flour&#10;1 cup sugar&#10;3 eggs&#10;1/2 cup butter"
                        rows="8"
                    />
                </div>
                
                <div className="form-group">
                    <label className="form-label">Instructions (optional)</label>
                    <textarea 
                        className="form-textarea"
                        value={formData.instructions}
                        onChange={(e) => handleChange('instructions', e.target.value)}
                        placeholder="Enter cooking instructions..."
                        rows="6"
                    />
                </div>
                
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <button 
                        type="button"
                        className="btn btn-secondary"
                        onClick={editingRecipe ? onCancelEdit : onCancel}
                        style={{ flex: 1 }}
                    >
                        Cancel
                    </button>
                    <button 
                        type="submit"
                        className="btn btn-primary"
                        style={{ flex: 1 }}
                    >
                        {editingRecipe ? 'Update Recipe' : 'Add Recipe'}
                    </button>
                </div>
            </form>
        </div>
    );
}

function SwapPicker({ dayIndex, currentWeek, recipes, onSelect, onClose }) {
    const currentMeal = currentWeek[dayIndex];
    const available = recipes.filter(r =>
        r.category === currentMeal.recipe.category &&
        !currentWeek.some(m => m.recipe.id === r.id)
    );

    const handlePickForMe = () => {
        if (available.length === 0) return;
        onSelect(dayIndex, available[Math.floor(Math.random() * available.length)]);
    };

    return (
        <div className="swap-picker-overlay" onClick={onClose}>
            <div className="swap-picker-modal" onClick={e => e.stopPropagation()}>
                <h3>Swap Meal</h3>
                <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
                    Currently: {currentMeal.recipe.name}
                </p>
                {available.length === 0 ? (
                    <p style={{ color: 'var(--text-secondary)', padding: '1rem 0', flex: 1 }}>
                        No other {currentMeal.recipe.category} recipes available to swap!
                    </p>
                ) : (
                    <div className="swap-option-list">
                        {available.map(recipe => (
                            <button
                                key={recipe.id}
                                className="swap-option"
                                onClick={() => onSelect(dayIndex, recipe)}
                            >
                                <span>{recipe.category === 'healthy' ? '🥗' : '🍕'}</span>
                                <span>{recipe.name}</span>
                            </button>
                        ))}
                    </div>
                )}
                <div style={{ display: 'flex', gap: '0.75rem', marginTop: available.length === 0 ? 'auto' : 0 }}>
                    <button className="btn btn-secondary" onClick={onClose} style={{ flex: 1 }}>
                        Cancel
                    </button>
                    {available.length > 0 && (
                        <button className="btn btn-primary" onClick={handlePickForMe} style={{ flex: 1 }}>
                            🎲 Pick for me
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

function SideDishPicker({ dayIndex, recipes, onSelect, onClose }) {
    const [query, setQuery] = useState('');
    const sideRecipes = recipes.filter(r => r.category === 'side');
    const q = query.toLowerCase().trim();
    const filtered = q === '' ? sideRecipes : sideRecipes.filter(r =>
        r.name.toLowerCase().includes(q) ||
        r.ingredients.toLowerCase().includes(q) ||
        (r.instructions || '').toLowerCase().includes(q)
    );

    return (
        <div className="swap-picker-overlay" onClick={onClose}>
            <div className="swap-picker-modal" onClick={e => e.stopPropagation()}>
                <h3>Add Side Dish</h3>
                <input
                    type="search"
                    className="form-input"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search side dishes…"
                    style={{ marginBottom: '1rem' }}
                    autoFocus
                />
                {sideRecipes.length === 0 ? (
                    <p style={{ color: 'var(--text-secondary)', padding: '0.5rem 0', flex: 1 }}>
                        No side dish recipes yet. Add some using the 🍚 Side Dish category!
                    </p>
                ) : filtered.length === 0 ? (
                    <p style={{ color: 'var(--text-tertiary)', padding: '0.5rem 0', flex: 1 }}>
                        No side dishes match "{query}"
                    </p>
                ) : (
                    <div className="swap-option-list">
                        {filtered.map(recipe => (
                            <button
                                key={recipe.id}
                                className="swap-option"
                                onClick={() => onSelect(dayIndex, recipe)}
                            >
                                <span>🍚</span>
                                <span>{recipe.name}</span>
                            </button>
                        ))}
                    </div>
                )}
                <button className="btn btn-secondary btn-full" onClick={onClose} style={{ marginTop: '0.75rem' }}>
                    Cancel
                </button>
            </div>
        </div>
    );
}

function StaplesManager({ staples, onAdd, onDelete }) {
    const [newStaple, setNewStaple] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        if (newStaple.trim()) {
            onAdd(newStaple.trim());
            setNewStaple('');
        }
    };

    return (
        <div>
            <div className="meal-plan-header">
                <h2>Staples</h2>
            </div>

            <div style={{
                background: 'var(--bg-tertiary)',
                padding: '1.5rem',
                borderRadius: 'var(--radius-lg)',
                marginBottom: '2rem',
                border: '2px solid var(--border)'
            }}>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                    Add ingredients you always have on hand. These will be separated in your shopping lists.
                </p>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-tertiary)' }}>
                    Examples: salt, pepper, olive oil, butter, garlic, onions, eggs
                </p>
            </div>

            <form onSubmit={handleSubmit} style={{ marginBottom: '2rem' }}>
                <div className="staples-form" style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                        type="text"
                        className="form-input"
                        value={newStaple}
                        onChange={(e) => setNewStaple(e.target.value)}
                        placeholder="e.g., olive oil, salt, garlic..."
                        style={{ flex: 1, marginBottom: 0 }}
                    />
                    <button type="submit" className="btn btn-primary">
                        Add Staple
                    </button>
                </div>
            </form>

            {staples.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-state-icon">🧂</div>
                    <h3 className="empty-state-title">No staples yet</h3>
                    <p className="empty-state-text">
                        Add ingredients you always keep in your kitchen
                    </p>
                </div>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                    gap: '0.75rem'
                }}>
                    {staples.map((staple, index) => (
                        <div
                            key={index}
                            style={{
                                background: 'var(--bg-secondary)',
                                border: '2px solid var(--border)',
                                borderRadius: 'var(--radius-md)',
                                padding: '0.75rem 1rem',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '0.5rem'
                            }}
                        >
                            <span>{staple}</span>
                            <button
                                onClick={() => onDelete(index)}
                                style={{
                                    background: 'none',
                                    border: 'none',
                                    cursor: 'pointer',
                                    fontSize: '1.2rem',
                                    color: 'var(--accent-comfort)',
                                    padding: '0.25rem'
                                }}
                            >
                                ×
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function SavedPlans({ savedPlans, onLoad, onDelete }) {
    if (savedPlans.length === 0) {
        return (
            <div>
                <div className="meal-plan-header">
                    <h2>Saved Plans</h2>
                </div>
                <div className="empty-state">
                    <div className="empty-state-icon">📋</div>
                    <h3 className="empty-state-title">No saved plans yet</h3>
                    <p className="empty-state-text">
                        Generate a meal plan and save it when you find a keeper!
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div>
            <div className="meal-plan-header">
                <h2>Saved Plans</h2>
            </div>

            <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem'
            }}>
                {savedPlans.map(plan => (
                    <div
                        key={plan.id}
                        style={{
                            background: 'var(--bg-secondary)',
                            border: '2px solid var(--border)',
                            borderRadius: 'var(--radius-lg)',
                            padding: '1.5rem'
                        }}
                    >
                        <div style={{ marginBottom: '1rem' }}>
                            <h3 style={{ marginBottom: '0.5rem' }}>{plan.name}</h3>
                            <div style={{
                                fontSize: '0.9rem',
                                color: 'var(--text-tertiary)'
                            }}>
                                {plan.plan.length} meals • Saved {new Date(plan.savedAt).toLocaleDateString()}
                            </div>
                        </div>

                        <div style={{
                            background: 'var(--bg-tertiary)',
                            padding: '1rem',
                            borderRadius: 'var(--radius-md)',
                            marginBottom: '1rem'
                        }}>
                            {plan.plan.map((meal, index) => (
                                <div
                                    key={index}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        padding: '0.5rem 0',
                                        borderBottom: index < plan.plan.length - 1 ? '1px solid var(--border)' : 'none'
                                    }}
                                >
                                    <span style={{
                                        fontSize: '1.2rem'
                                    }}>
                                        {meal.recipe.category === 'healthy' ? '🥗' : '🍕'}
                                    </span>
                                    <span style={{ flex: 1 }}>
                                        {meal.recipe.name}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                            <button
                                className="btn btn-primary"
                                onClick={() => onLoad(plan.id)}
                                style={{ flex: 1 }}
                            >
                                Load Plan
                            </button>
                            <button
                                className="btn btn-secondary"
                                onClick={() => onDelete(plan.id)}
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function LoginScreen({ onLogin }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password })
            });
            if (res.ok) {
                const { token } = await res.json();
                setToken(token);
                onLogin(true);
            } else {
                setError('Incorrect password');
                setLoading(false);
            }
        } catch (err) {
            setError('Connection error. Please try again.');
            setLoading(false);
        }
    };

    return (
        <div className="app login-screen">
            <Header />
            <div className="login-form-container">
                <form className="login-form" onSubmit={handleSubmit}>
                    <input
                        type="password"
                        className="form-input login-input"
                        placeholder="Password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        autoFocus
                    />
                    {error && <p className="login-error">{error}</p>}
                    <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={loading || !password}
                    >
                        {loading ? 'Signing in…' : 'Sign in'}
                    </button>
                </form>
            </div>
        </div>
    );
}

// Render the app
ReactDOM.render(<App />, document.getElementById('root'));
