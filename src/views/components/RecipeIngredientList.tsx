import type { RecipeIngredientRow } from '../../molecules/catalog/recipeIngredientRows.ts'
import { cls } from '../cls.ts'
import styles from './RecipeIngredientList.module.scss'

function alternativesSummary(count: number): string {
  if (count === 1) return 'Alternatives (1)'
  return `Alternatives (${count})`
}

export function RecipeIngredientList({ ingredients }: { ingredients: RecipeIngredientRow[] }) {
  if (ingredients.length === 0) return null
  return (
    <ul className={cls(styles, 'recipe-ingredient-list')}>
      {ingredients.map((ingredient, index) => {
        const alts = ingredient.alternatives?.filter(Boolean) ?? []
        const key = `${ingredient.name}-${ingredient.quantity}-${index}`
        return (
          <li className={cls(styles, 'recipe-ingredient-item')} key={key}>
            <div className={cls(styles, 'recipe-ingredient-row')}>
              <span className={cls(styles, 'recipe-ingredient-name')}>{ingredient.name}</span>
              <span
                className={cls(styles, 'recipe-ingredient-qty')}
                aria-label={`Quantity ${ingredient.quantity}`}
              >
                ×{ingredient.quantity}
              </span>
            </div>
            {alts.length > 0 ? (
              <details className={cls(styles, 'recipe-ingredient-alts')}>
                <summary>{alternativesSummary(alts.length)}</summary>
                <ul className={cls(styles, 'recipe-alternative-list')}>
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