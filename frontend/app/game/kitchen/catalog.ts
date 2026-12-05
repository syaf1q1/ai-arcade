// The ingredients on the Fridge Wars counter. Every `id` is a name the kitchen service accepts as-is
// (kitchen/rules.py CATALOG or SAFE_STAPLES), so what the bowl shows is exactly what gets submitted.
// No three.js here, so the 2D UI can use it without loading the 3D engine.
import { tr } from '~/utils/i18n'
export type Category = 'veg' | 'protein' | 'carbs' | 'season'
export interface Food { id: string; label: string; cat: Category; color: string }

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'veg', label: 'Vegetables' }, { id: 'protein', label: 'Protein' },
  { id: 'carbs', label: 'Carbs' }, { id: 'season', label: 'Seasoning & sauces' },
]

export const FOODS: Food[] = [
  { id: 'carrot', label: 'Carrot', cat: 'veg', color: '#f08a24' },
  { id: 'onion', label: 'Onion', cat: 'veg', color: '#c98bb0' },
  { id: 'tomato', label: 'Tomato', cat: 'veg', color: '#ef5350' },
  { id: 'cabbage', label: 'Cabbage', cat: 'veg', color: '#8fcf6a' },
  { id: 'mushroom', label: 'Mushroom', cat: 'veg', color: '#c9a27c' },
  { id: 'broccoli', label: 'Broccoli', cat: 'veg', color: '#3f8f3a' },
  { id: 'potato', label: 'Potato', cat: 'veg', color: '#c9995a' },
  { id: 'garlic', label: 'Garlic', cat: 'veg', color: '#efe8da' },
  { id: 'chili', label: 'Chili', cat: 'veg', color: '#d7261e' },
  { id: 'spinach', label: 'Spinach', cat: 'veg', color: '#2f7d32' },
  { id: 'bell pepper', label: 'Bell pepper', cat: 'veg', color: '#f2c12e' },
  { id: 'corn', label: 'Corn', cat: 'veg', color: '#f6d34a' },
  { id: 'chicken', label: 'Chicken', cat: 'protein', color: '#e8b98a' },
  { id: 'beef', label: 'Beef', cat: 'protein', color: '#a63a32' },
  { id: 'fish', label: 'Fish', cat: 'protein', color: '#f2a07b' },
  { id: 'shrimp', label: 'Shrimp', cat: 'protein', color: '#f47c4c' },
  { id: 'egg', label: 'Egg', cat: 'protein', color: '#f7efe0' },
  { id: 'tofu', label: 'Tofu', cat: 'protein', color: '#f3ead2' },
  { id: 'rice', label: 'Rice', cat: 'carbs', color: '#fbf7ee' },
  { id: 'noodles', label: 'Noodles', cat: 'carbs', color: '#f3cf6b' },
  { id: 'rice noodles', label: 'Rice noodles', cat: 'carbs', color: '#f4f0e6' },
  { id: 'pasta', label: 'Pasta', cat: 'carbs', color: '#f0c55a' },
  { id: 'bread', label: 'Bread', cat: 'carbs', color: '#c8833e' },
  { id: 'sweet potato', label: 'Sweet potato', cat: 'carbs', color: '#b8573a' },
  { id: 'soy sauce', label: 'Soy sauce', cat: 'season', color: '#3a2116' },
  { id: 'salt', label: 'Salt', cat: 'season', color: '#ffffff' },
  { id: 'black pepper', label: 'Black pepper', cat: 'season', color: '#2b2b2b' },
  { id: 'butter', label: 'Butter', cat: 'season', color: '#f7dc6f' },
  { id: 'vegetable oil', label: 'Cooking oil', cat: 'season', color: '#e9c46a' },
  { id: 'cheese', label: 'Cheese', cat: 'season', color: '#f4c430' },
  { id: 'coconut milk', label: 'Coconut milk', cat: 'season', color: '#f6f1e7' },
  { id: 'lime', label: 'Lime', cat: 'season', color: '#7cc142' },
]
export const FOOD = Object.fromEntries(FOODS.map((f) => [f.id, f])) as Record<string, Food>
export const MAX_INGREDIENTS = 12
export const ALLERGIES = ['peanut', 'dairy', 'egg', 'soy', 'wheat', 'shellfish', 'fish', 'sesame']
// Shown on the order card. The server makes the real decision; this is only a friendly early warning.
export const CONTAINS: Record<string, string[]> = {
  egg: ['egg'], noodles: ['wheat', 'egg'], 'soy sauce': ['soy', 'wheat'], tofu: ['soy'], butter: ['dairy'],
  cheese: ['dairy'], bread: ['wheat'], pasta: ['wheat'], shrimp: ['shellfish'], fish: ['fish'],
}
/** The ingredient's picture (public/art/fridge/ingredients, 128×128 WebP). Special orders get the plain jar. */
export const iconOf = (id: string) => {
  const f = FOOD[id] || FOOD[id.toLowerCase()]
  const name = !f ? 'unknown' : f.id === 'vegetable oil' ? 'cooking-oil' : f.id.replace(/ /g, '-')
  return `/art/fridge/ingredients/${name}.webp`
}
/** The served dish's picture (public/art/fridge/dishes, 512×512 WebP), chosen by the carb in the recipe's
 *  ingredient list (free text from the kitchen, e.g. "2 cups jasmine rice"). The first rule that matches wins. */
export const dishOf = (ingredients: string[]) => {
  const all = ingredients.join(' | ').toLowerCase()
  const has = (re: RegExp) => re.test(all)
  const name =
    has(/noodle|vermicelli|bihun|kway teow|\bmee\b|ramen|udon/) ? 'fish-rice-noodles'
    : has(/pasta|penne|spaghetti|macaroni|fusilli|linguine|fettuccine/) ? 'mushroom-pasta'
    : has(/\brice\b|\bnasi\b/) ? (has(/beef/) ? 'beef-rice-bowl' : 'fried-rice')
    : has(/potato|bread|toast/) ? 'chicken-potato-plate'
    // no carb: the closest picture to the main protein
    : has(/chicken/) ? 'chicken-potato-plate'
    : has(/beef/) ? 'beef-rice-bowl'
    : has(/fish/) ? 'fish-rice-noodles'
    : has(/shrimp|prawn/) ? 'fried-rice'
    : 'tofu-stir-fry'
  return `/art/fridge/dishes/${name}.webp`
}
/** The ingredient's name in the current language (special orders keep what the player typed). */
export const labelOf = (id: string) => FOOD[id] ? tr(FOOD[id].label) : id.replace(/\b\w/g, (c) => c.toUpperCase())
