export interface BlockDetectionResult {
  blocked: boolean;
  status: 'blocked' | 'rate_limited' | null;
  reason: string | null;
}

const CAPTCHA_MARKERS = [
  'validatecaptcha',
  'type the characters you see in this image',
  'enter the characters you see below',
  "sorry, we just need to make sure you're not a robot",
  'are you a human',
  'recaptcha',
  'hcaptcha',
  'cf-turnstile',
  'access denied',
];

export function detectAccessBlock(httpStatus: number, html: string): BlockDetectionResult {
  if (httpStatus === 429) {
    return {
      blocked: true,
      status: 'rate_limited',
      reason: 'HTTP 429 Too Many Requests from marketplace',
    };
  }

  if (httpStatus === 403 || httpStatus === 503) {
    return {
      blocked: true,
      status: 'blocked',
      reason: `HTTP ${String(httpStatus)} returned by marketplace`,
    };
  }

  const lowerHtml = html.toLowerCase();
  for (const marker of CAPTCHA_MARKERS) {
    if (lowerHtml.includes(marker)) {
      return {
        blocked: true,
        status: 'blocked',
        reason: `Anti-bot or CAPTCHA challenge detected (${marker})`,
      };
    }
  }

  return { blocked: false, status: null, reason: null };
}
