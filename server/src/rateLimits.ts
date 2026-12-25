import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit'

type RateLimiterName = 'organizer' | 'publicEventLookup' | 'checkIn'

interface RateLimitSettings {
  windowMs: number
  limit: number
}

type RateLimitOverrides = Partial<Record<RateLimiterName, Partial<RateLimitSettings>>>

const defaultSettings: Record<RateLimiterName, RateLimitSettings> = {
  organizer: { windowMs: 15 * 60 * 1000, limit: 300 },
  publicEventLookup: { windowMs: 60 * 1000, limit: 600 },
  checkIn: { windowMs: 60 * 1000, limit: 120 },
}

const errorMessages: Record<RateLimiterName, string> = {
  organizer: 'Too many organizer API requests. Please try again later.',
  publicEventLookup: 'Too many event lookups. Please wait before trying again.',
  checkIn: 'Too many check-in attempts. Please wait before trying again.',
}

function createLimiter(name: RateLimiterName, settings: RateLimitSettings): RateLimitRequestHandler {
  return rateLimit({
    windowMs: settings.windowMs,
    limit: settings.limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: errorMessages[name] },
  })
}

export function createRateLimiters(overrides: RateLimitOverrides = {}) {
  return {
    organizer: createLimiter('organizer', { ...defaultSettings.organizer, ...overrides.organizer }),
    publicEventLookup: createLimiter(
      'publicEventLookup',
      { ...defaultSettings.publicEventLookup, ...overrides.publicEventLookup },
    ),
    checkIn: createLimiter('checkIn', { ...defaultSettings.checkIn, ...overrides.checkIn }),
  }
}
