import { Router } from 'express';
import type { RowDataPacket } from 'mysql2/promise';
import { query } from '../config/database.js';
import { authenticate, requireRoles } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, requireRoles('ADMIN', 'STAFF'));

router.get('/summary', async (_req, res, next) => {
  try {
    const revenueByTrain = await query<RowDataPacket[]>(
      'SELECT * FROM v_revenue_by_train ORDER BY net_revenue DESC'
    );
    const classDistribution = await query<RowDataPacket[]>(
      `SELECT coach_class, COUNT(*) AS booking_count, COALESCE(SUM(total_fare), 0) AS total_fare
       FROM bookings
       GROUP BY coach_class
       ORDER BY booking_count DESC`
    );
    const routeDemand = await query<RowDataPacket[]>(
      `SELECT
        CONCAT(src.station_code, ' -> ', dst.station_code) AS corridor,
        COUNT(*) AS trips,
        COALESCE(SUM(b.total_fare), 0) AS revenue
       FROM bookings b
       INNER JOIN stations src ON src.id = b.source_station_id
       INNER JOIN stations dst ON dst.id = b.destination_station_id
       GROUP BY corridor
       ORDER BY trips DESC
       LIMIT 10`
    );
    const cancellationStats = await query<RowDataPacket[]>(
      `SELECT
        COUNT(*) AS total_cancellations,
        COALESCE(SUM(cancellation_charge), 0) AS total_charges,
        COALESCE(SUM(refund_amount), 0) AS total_refunded
       FROM cancellations`
    );

    res.json({
      success: true,
      data: {
        revenueByTrain,
        classDistribution,
        routeDemand,
        cancellationStats: cancellationStats[0] || { total_cancellations: 0, total_charges: 0, total_refunded: 0 },
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
