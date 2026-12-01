import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'staging', 'production', 'test')
    .default('development'),
  APP_NAME: Joi.string().default('MobiGuard API'),
  PORT: Joi.number().port().default(3000),
  API_PREFIX: Joi.string().default('api/v1'),
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'debug', 'verbose')
    .default('info'),
  CORS_ORIGIN: Joi.string().default('http://localhost:5173'),

  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().port().default(5432),
  DB_USER: Joi.string().default('mobiguard'),
  DB_PASSWORD: Joi.string().allow('').default(''),
  DB_NAME: Joi.string().default('mobiguard'),
  DB_SSL: Joi.boolean().default(false),
  DATABASE_URL: Joi.string().allow('').default(''),
  DATABASE_URL_UNPOOLED: Joi.string().allow('').default(''),
  POSTGRES_URL: Joi.string().allow('').default(''),
  DB_LAZY_CONNECT: Joi.boolean().default(false),

  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').default(''),
  REDIS_URL: Joi.string().allow('').default(''),
  KV_URL: Joi.string().allow('').default(''),
  REDIS_LAZY_CONNECT: Joi.boolean().default(true),

  JWT_ACCESS_SECRET: Joi.when('NODE_ENV', {
    is: Joi.valid('production', 'staging'),
    then: Joi.string().min(32).required(),
    otherwise: Joi.string().allow('').default(''),
  }),
  JWT_REFRESH_SECRET: Joi.when('NODE_ENV', {
    is: Joi.valid('production', 'staging'),
    then: Joi.string().min(32).required(),
    otherwise: Joi.string().allow('').default(''),
  }),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
  OTP_EXPIRES_IN_SECONDS: Joi.number().integer().min(60).max(3600).default(600),
  OTP_DELIVERY_MODE: Joi.string().valid('sms', 'log').optional(),
  DEVICE_IDENTIFIER_ENCRYPTION_KEY: Joi.when('NODE_ENV', {
    is: Joi.valid('production', 'staging'),
    then: Joi.string().min(32).required(),
    otherwise: Joi.string().allow('').default(''),
  }),
  DEVICE_ACCESS_EXPIRES_IN: Joi.string().default('1h'),
  DEVICE_CHALLENGE_TTL_SECONDS: Joi.number()
    .integer()
    .min(30)
    .max(600)
    .default(120),
  LOCATION_MIN_INTERVAL_SECONDS: Joi.number()
    .integer()
    .min(0)
    .max(3600)
    .default(5),
  LOCATION_STALE_AFTER_SECONDS: Joi.number()
    .integer()
    .min(60)
    .max(86400)
    .default(900),
  PAYMENT_WEBHOOK_SECRET: Joi.when('NODE_ENV', {
    is: Joi.valid('production', 'staging'),
    then: Joi.string().min(32).required(),
    otherwise: Joi.string().allow('').default(''),
  }),
});
