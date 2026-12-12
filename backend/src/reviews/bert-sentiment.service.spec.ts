import { ConfigService } from '@nestjs/config';
import { BertSentimentService } from './bert-sentiment.service';
import { SentimentLabel } from '../common/enums';

describe('BertSentimentService', () => {
  let service: BertSentimentService;

  beforeEach(() => {
    const config = {
      get: (_key: string, defaultVal?: string) => defaultVal ?? '',
    } as unknown as ConfigService;
    service = new BertSentimentService(config);
  });

  it('classifies positive reviews as POSITIVE', async () => {
    const result = await service.analyze(
      'Delicious juicy burger, super fresh and amazing fast delivery!',
      5,
    );
    expect(result.label).toBe(SentimentLabel.POSITIVE);
    expect(result.score).toBeGreaterThanOrEqual(0.6);
  });

  it('classifies negative reviews as NEGATIVE', async () => {
    const result = await service.analyze(
      'Terrible cold food, soggy fries and horrible late service.',
      1,
    );
    expect(result.label).toBe(SentimentLabel.NEGATIVE);
    expect(result.score).toBeLessThanOrEqual(0.4);
  });

  it('handles neutral text using star rating gracefully', async () => {
    const result = await service.analyze('Standard portion size.', 3);
    expect(result.label).toBe(SentimentLabel.NEUTRAL);
  });
});
