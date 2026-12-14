import type { TranslationProvider, TranslationTargetLanguage } from '@shared/translation'
import type BingTranslateService from './BingTranslateService'
import type GoogleTranslateService from './GoogleTranslateService'

export default class TranslationProviderService {
  public constructor(
    private readonly google: GoogleTranslateService,
    private readonly bing: BingTranslateService,
  ) {}

  public translate(
    provider: TranslationProvider,
    sentence: string,
    sourceLanguage: string,
    targetLanguage: TranslationTargetLanguage,
  ): Promise<string> {
    if (provider === 'bing') return this.bing.translate(sentence, sourceLanguage, targetLanguage)
    return this.google.translate(sentence, sourceLanguage, targetLanguage)
  }
}
