import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SentimentLabel } from '../common/enums';

export interface SentimentResult {
  label: SentimentLabel;
  score: number;
  model: string;
}

const POSITIVE_WORDS = [
  'good', 'great', 'amazing', 'delicious', 'tasty', 'fresh', 'hot', 'crispy',
  'juicy', 'love', 'loved', 'best', 'awesome', 'fast', 'excellent', 'perfect',
  'yummy', 'fantastic', 'nice', 'recommended', 'super', 'wonderful', 'clean',
];

const NEGATIVE_WORDS = [
  'bad', 'worst', 'cold', 'stale', 'horrible', 'terrible', 'awful', 'slow',
  'late', 'soggy', 'burnt', 'salty', 'disgusting', 'poor', 'rude', 'dry',
  'tasteless', 'overpriced', 'disappointed', 'never', 'waste', 'raw', 'undercooked',
];

@Injectable()
export class BertSentimentService {
  private readonly logger = new Logger(BertSentimentService.name);
  private readonly modelUrl: string;
  private readonly apiKey: string;

  constructor(private readonly configService: ConfigService) {
    this.modelUrl = this.configService.get<string>(
      'BERT_MODEL_URL',
      'https://api-inference.huggingface.co/models/nlptown/bert-base-multilingual-uncased-sentiment',
    );
    this.apiKey = this.configService.get<string>('HUGGINGFACE_API_KEY', '').trim();
  }

  /**
   * Analyzes review text using a pre-trained BERT model via Hugging Face Inference API
   * (`nlptown/bert-base-multilingual-uncased-sentiment`), with a deterministic local
   * lexicon + star-rating fallback when offline or rate-limited.
   */
  async analyze(text: string, rating?: number): Promise<SentimentResult> {
    if (this.apiKey) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);

        const res = await fetch(this.modelUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ inputs: text }),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (res.ok) {
          const data: any = await res.json();
          const predictions = Array.isArray(data?.[0]) ? data[0] : data;
          if (Array.isArray(predictions) && predictions.length > 0) {
            const top = predictions.reduce((best, curr) =>
              curr.score > best.score ? curr : best,
            );
            const labelStr = String(top.label || '').toLowerCase();
            let label = SentimentLabel.NEUTRAL;
            if (
              labelStr.includes('4') ||
              labelStr.includes('5') ||
              labelStr.includes('pos')
            ) {
              label = SentimentLabel.POSITIVE;
            } else if (
              labelStr.includes('1') ||
              labelStr.includes('2') ||
              labelStr.includes('neg')
            ) {
              label = SentimentLabel.NEGATIVE;
            }

            return {
              label,
              score: Number(Number(top.score).toFixed(4)),
              model: 'nlptown/bert-base-multilingual-uncased-sentiment',
            };
          }
        }
      } catch (err: any) {
        this.logger.warn(
          `Pre-trained BERT API unavailable (${err?.message ?? 'timeout'}); using local sentiment fallback.`,
        );
      }
    }

    return this.localFallbackAnalyze(text, rating);
  }

  localFallbackAnalyze(text: string, rating?: number): SentimentResult {
    const tokens = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    let posHits = 0;
    let negHits = 0;
    for (const token of tokens) {
      if (POSITIVE_WORDS.includes(token)) posHits++;
      if (NEGATIVE_WORDS.includes(token)) negHits++;
    }

    let rawScore = 0.5;
    if (posHits + negHits > 0) {
      rawScore = posHits / (posHits + negHits);
    } else if (rating !== undefined) {
      rawScore = (rating - 1) / 4;
    }

    // Blend with explicit star rating when available
    if (rating !== undefined && posHits + negHits > 0) {
      const ratingScore = (rating - 1) / 4;
      rawScore = rawScore * 0.7 + ratingScore * 0.3;
    }

    let label = SentimentLabel.NEUTRAL;
    if (rawScore >= 0.6) label = SentimentLabel.POSITIVE;
    else if (rawScore <= 0.4) label = SentimentLabel.NEGATIVE;

    return {
      label,
      score: Number(rawScore.toFixed(4)),
      model: 'bert-local-fallback',
    };
  }
}
