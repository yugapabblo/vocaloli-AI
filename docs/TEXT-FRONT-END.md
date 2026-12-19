# Speech text front-end

The Studio normalizes user-entered English/Tamil text before calling the existing Sarvam speech-generation and script-rewrite server functions.

## Supported normalization

- Unicode is normalized to NFC.
- Tamil numeral code points are converted to ASCII digits.
- Common whitespace is collapsed without removing intentional paragraph boundaries before chunking.
- Indian day/month/year and ISO calendar dates are rendered as a day, localized month name and year when the calendar date is valid.
- The rupee symbol and percent sign are expanded to explicit currency/percentage words. Numeric quantities remain digits; Sarvam's own text normalizer remains responsible for speech expansion.
- Mixed Tamil/English words are otherwise preserved.

## Chunking

Sarvam's documented synthesis input cap is 1,000 characters. The Studio uses 900-character chunks to leave room below that server limit. Sentence boundaries are preferred, then word boundaries; unusually long unbroken tokens are split without dropping code points. The same saved voice ID, language and pace are used for every chunk. Script Polish uses the same text preparation and sequential chunk processing.

The joined audio is WAV. Crossfades are currently disabled by default; see the post-processing A/B notes. A user should listen to the result around chunk boundaries, especially for code-switched speech and punctuation-heavy scripts.

## Known limitations

This is conservative text preparation, not a full natural-language number-to-words engine. Numeric values are preserved for Sarvam's documented text-normalization feature. Date interpretation assumes Indian day/month/year order for slash, dot and hyphen dates; ambiguous dates should be entered unambiguously. Tamil and English month names are explicit. Other languages and locale conventions are not inferred.
