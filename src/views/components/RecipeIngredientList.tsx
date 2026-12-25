import type { RecipeIngredientRow } from '../../molecules/catalog/recipeIngredientRows.ts'

function alternativesSummary(count: number): string {
  if (count === 1) return 'Alternatives (1)'
  return `Alternatives (${count})`
}

export function RecipeIngredientList({ ingredients }: { ingredients: RecipeIngredientRow[] }) {
  if (ingredients.length === 0) return null
  return (
    <ul className="recipe-ingredient-list">
      {ingredients.map((ingredient, index) => {
        const alts = ingredient.alternatives?.filter(Boolean) ?? []
        const key = `${ingredient.name}-${ingredient.quantity}-${index}`
        return (
          <li className="recipe-ingredient-item" key={key}>
            <div className="recipe-ingredient-row">
              <span className="recipe-ingredient-name">{ingredient.name}</span>
              <span className="recipe-ingredient-qty" aria-label={`Quantity ${ingredient.quantity}`}>
                ×{ingredient.quantity}
              </span>
            </div>
            {alts.length > 0 ? (
              <details className="recipe-ingredient-alts">
                <summary>{alternativesSummary(alts.length)}</summary>
                <ul className="recipe-alternative-list">
                  {alts.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}