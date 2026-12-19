import { route } from '@/lib/http';
import { myReviews } from '@/services/reviews';

/** What the signed-in customer can rate (delivered items) and the reviews they wrote. */
export const GET = route({ auth: 'customer' }, ({ db, session }) => myReviews(db, session.customerId));
