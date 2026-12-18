import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { requestLogger } from './middleware/requestLogger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import stationsRouter from './routes/stations.js';
import trainsRouter from './routes/trains.js';
import routesRouter from './routes/routes.js';
import schedulesRouter from './routes/schedules.js';
import coachesRouter from './routes/coaches.js';
import seatsRouter from './routes/seats.js';
import passengersRouter from './routes/passengers.js';
import bookingsRouter from './routes/bookings.js';
import paymentsRouter from './routes/payments.js';
import cancellationsRouter from './routes/cancellations.js';
import waitlistRouter from './routes/waitlist.js';
import adminRouter from './routes/admin.js';
import reportsRouter from './routes/reports.js';
import sqlRouter from './routes/sql.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Please try again shortly.' },
    },
  });

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/stations', stationsRouter);
  app.use('/api/trains', trainsRouter);
  app.use('/api/routes', routesRouter);
  app.use('/api/schedules', schedulesRouter);
  app.use('/api/coaches', coachesRouter);
  app.use('/api/seats', seatsRouter);
  app.use('/api/passengers', passengersRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/cancellations', cancellationsRouter);
  app.use('/api/waitlist', waitlistRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/sql', sqlRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
