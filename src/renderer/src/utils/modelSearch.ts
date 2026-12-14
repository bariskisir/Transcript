export interface ModelSearchField {
  value?: string | null
  weight: number
  allowAbbreviation?: boolean
}

const normalizeSearchSegment = (value: string): string =>
  value.toLowerCase().replace(/[\s._:/\\-]+/g, '')

const getSearchTokens = (value: string): string[] =>
  value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^a-zA-Z0-9]+/)
    .flatMap((segment) => segment.match(/[a-zA-Z]+|\d+/g) ?? [])
    .map((segment) => segment.toLowerCase())

const getTokenInitials = (value: string): string =>
  getSearchTokens(value)
    .map((token) => token[0])
    .join('')

const getOrderedCharacterMatchSpan = (keyword: string, text: string): number | null => {
  if (!keyword) return null
  let keywordIndex = 0
  let startIndex = -1
  for (let textIndex = 0; textIndex < text.length; textIndex += 1) {
    if (text[textIndex] === keyword[keywordIndex]) {
      if (startIndex === -1) startIndex = textIndex
      keywordIndex += 1
    }
    if (keywordIndex === keyword.length) return textIndex - startIndex + 1
  }
  return null
}

const getKeywordMatchScore = (keyword: string, fields: ModelSearchField[]): number | null => {
  const normalizedKeyword = normalizeSearchSegment(keyword)
  if (!normalizedKeyword) return null
  let bestScore: number | null = null

  for (const field of fields) {
    if (!field.value) continue
    const text = field.value.toLowerCase()
    const textIndex = text.indexOf(keyword)
    if (textIndex !== -1) {
      const score = field.weight * 100 + textIndex
      bestScore = bestScore === null ? score : Math.min(bestScore, score)
    }

    const normalizedText = normalizeSearchSegment(field.value)
    const normalizedIndex = normalizedText.indexOf(normalizedKeyword)
    if (normalizedIndex !== -1) {
      const score = 1000 + field.weight * 100 + normalizedIndex
      bestScore = bestScore === null ? score : Math.min(bestScore, score)
    }

    if (field.allowAbbreviation) {
      const tokenInitials = getTokenInitials(field.value)
      const tokenInitialsIndex = tokenInitials.indexOf(normalizedKeyword)
      if (tokenInitialsIndex !== -1) {
        const score = 1500 + field.weight * 100 + tokenInitialsIndex
        bestScore = bestScore === null ? score : Math.min(bestScore, score)
      }

      const abbreviationSpan = getOrderedCharacterMatchSpan(normalizedKeyword, normalizedText)
      if (abbreviationSpan !== null) {
        const score = 2000 + field.weight * 100 + abbreviationSpan
        bestScore = bestScore === null ? score : Math.min(bestScore, score)
      }
    }
  }

  return bestScore
}

export const getSearchMatchScore = (
  keywords: string,
  fields: ModelSearchField[],
): number | null => {
  const normalizedKeywords = keywords.toLowerCase().split(/\s+/).filter(Boolean)
  if (normalizedKeywords.length === 0) return 0
  let totalScore = 0
  for (const keyword of normalizedKeywords) {
    const keywordScore = getKeywordMatchScore(keyword, fields)
    if (keywordScore === null) return null
    totalScore += keywordScore
  }
  return totalScore
}
