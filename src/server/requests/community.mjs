import { compliments, achievements } from '../../../public/shared/community.js';
import { fail } from '../validation.mjs';

function mondayIST(now) {
  const offset = 330 * 60000;
  const local = new Date(now + offset);
  local.setUTCHours(0, 0, 0, 0);
  local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
  return local.getTime() - offset;
}

export function createCommunity({ get, run, all }) {
  function rate(me, { id, stars, compliment = null }, now) {
    if (!Number.isSafeInteger(id) || !Number.isInteger(stars) || stars < 1 || stars > 5)
      fail('Choose one to five stars.');
    if (compliment !== null && !compliments.includes(compliment))
      fail('Choose a listed compliment.');
    const verified = get(
      `SELECT 1 FROM requests r JOIN karma k ON k.request=r.id AND k.helper=r.helper
      WHERE r.id=? AND r.owner=? AND r.state='completed' AND r.owner<>r.helper AND r.itemDate IS NULL`,
      id,
      me.id,
    );
    if (!verified) fail('Only the requester can rate a verified handoff.', 403);
    const result = run(
      'INSERT INTO ratings(request,stars,compliment,created) VALUES(?,?,?,?) ON CONFLICT(request) DO NOTHING',
      id,
      stars,
      compliment,
      now,
    );
    if (!result.changes) fail('You already rated this handoff.', 409);
    return { ok: true };
  }

  function membership(me, { listed }) {
    if (typeof listed !== 'boolean') fail('Choose whether to join the leaderboard.');
    if (listed) run('INSERT OR IGNORE INTO leaderboard_members(user) VALUES(?)', me.id);
    else run('DELETE FROM leaderboard_members WHERE user=?', me.id);
    return { ok: true };
  }
  function isListed(id) {
    return !!get('SELECT 1 FROM leaderboard_members WHERE user=?', id);
  }

  // Resolve a profile from an already visible request, or from explicit leaderboard membership.
  function profile(me, { request, user }) {
    let id = me.id;
    if (request !== undefined) {
      if (!Number.isSafeInteger(request)) fail('Choose a request.');
      const row = get(
        `SELECT owner,helper FROM campus_requests WHERE id=? AND campusId=? AND
        (state='open' OR owner=? OR helper=?)`,
        request,
        me.campusId,
        me.id,
        me.id,
      );
      if (!row) fail('Profile unavailable.', 404);
      id = row.owner === me.id ? (row.helper ?? me.id) : row.owner;
    } else if (user !== undefined) {
      if (
        !Number.isSafeInteger(user) ||
        !isListed(user) ||
        !get('SELECT 1 FROM karma WHERE helper=?', user)
      )
        fail('Profile unavailable.', 404);
      id = user;
    }
    const person = get('SELECT name,avatar FROM users WHERE id=? AND campusId=?', id, me.campusId);
    if (!person) fail('Profile unavailable.', 404);
    const stats = get(
      `SELECT COUNT(*) verified, COALESCE(SUM(k.points),0) karma,
      COUNT(DISTINCT r.owner) students,COUNT(DISTINCT r.category) categories,
      COUNT(r.poolId) pooled,COUNT(r.borrowedAt) loans,
      COUNT(v.stars) ratings,ROUND(AVG(v.stars),1) average
      FROM karma k JOIN requests r ON r.id=k.request
      LEFT JOIN ratings v ON v.request=k.request WHERE k.helper=?`,
      id,
    );
    const praise = all(
      `SELECT v.compliment,COUNT(*) total FROM ratings v JOIN karma k ON k.request=v.request
      WHERE k.helper=? AND v.compliment IS NOT NULL GROUP BY v.compliment ORDER BY total DESC, v.compliment`,
      id,
    );
    const badges = achievements.filter((b) => stats[b.key] >= b.target).map((b) => b.title);
    const self = id === me.id;
    return {
      person,
      self,
      verified: stats.verified,
      karma: stats.karma,
      ratings: stats.ratings,
      average: stats.average,
      praise,
      badges,
      ...(self ? { progress: stats, listed: isListed(id) } : {}),
    };
  }

  function leaderboard(me, { period }, now) {
    if (!['week', 'all'].includes(period)) fail('Choose a ranking period.');
    const since = period === 'week' ? mondayIST(now) : 0;
    const rows = all(
      `WITH totals AS (
      SELECT k.helper user, SUM(k.points) points, COUNT(*) verified
      FROM karma k JOIN leaderboard_members l ON l.user=k.helper
      JOIN users member ON member.id=k.helper WHERE member.campusId=? AND k.awarded>=? AND k.awarded<=? GROUP BY k.helper
    ), ranked AS (
      SELECT *,RANK() OVER(ORDER BY points DESC) position FROM totals
    )
    SELECT r.*,u.name,u.avatar FROM ranked r JOIN users u ON u.id=r.user
    WHERE r.position<=10 OR r.user=? ORDER BY r.position,u.name,u.id`,
      me.campusId,
      since,
      now,
      me.id,
    );
    return { period, rows, listed: isListed(me.id) };
  }
  return { rate, membership, profile, leaderboard };
}
