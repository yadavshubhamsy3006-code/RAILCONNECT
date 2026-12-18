import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { query, withTransaction } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import { promoteEligibleWaitlist } from '../services/bookingService.js';

const router = Router();

router.get('/', authenticate, requireRoles('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim();
    const where = status ? 'WHERE w.status = ?' : '';
    const rows = await query<RowDataPacket[]>(
      `SELECT
        w.*,
        b.pnr,
        bp.passenger_name,
        bp.age,
        bp.gender,
        DATE_FORMAT(sc.journey_date, '%Y-%m-%d') AS journey_date,
        t.train_number,
        t.train_name
       FROM waitlist w
       INNER JOIN bookings b ON b.id = w.booking_id
       INNER JOIN booking_passengers bp ON bp.id = w.booking_passenger_id
       INNER JOIN schedules sc ON sc.id = w.schedule_id
       INNER JOIN trains t ON t.id = sc.train_id
       ${where}
       ORDER BY w.status ASC, w.schedule_id ASC, w.waitlist_position ASC`,
      status ? [status] : []
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/:scheduleId/promote', authenticate, requireRoles('ADMIN', 'STAFF'), async (req, res, next) => {
  try {
    const scheduleId = Number(req.params.scheduleId);
    const coachClass = String(req.body?.coachClass || '').trim().toUpperCase();
    if (!coachClass) throw new AppError('coachClass is required.', 400, 'VALIDATION_ERROR');

    const promotedCount = await withTransaction(async (conn) => {
      return promoteEligibleWaitlist(conn, scheduleId, coachClass);
    });

    res.json({
      success: true,
      promotedCount,
      message: promotedCount > 0
        ? `Promoted ${promotedCount} eligible waitlisted passenger(s).`
        : 'No seats currently available to promote waitlisted passengers.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
