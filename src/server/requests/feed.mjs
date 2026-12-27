// Keep the verification secret and the private report record out of other students' responses.
export function getFeed({ all, get }, me, now) {
  const requests = all(
    `SELECT r.*,o.campusId,o.name,o.avatar,h.name helperName,h.avatar helperAvatar,
    COALESCE((SELECT SUM(points) FROM karma WHERE helper=r.owner),0) ownerKarma,
    COALESCE((SELECT SUM(points) FROM karma WHERE helper=r.helper),0) helperKarma,
    k.points awarded,
    CASE WHEN r.owner=? THEN v.stars END myRating,
    CASE WHEN r.owner=? THEN v.compliment END myCompliment,
    CASE WHEN (CASE WHEN r.returnRequestedAt IS NULL THEN r.owner ELSE r.helper END)=?
      AND c.expires>? AND c.failures<5 THEN c.code END handoffCode,
    CASE WHEN c.expires>? THEN c.expires END codeExpires,
    CASE WHEN c.failures>=5 THEN 1 ELSE 0 END codeLocked,
    EXISTS(SELECT 1 FROM reports p WHERE p.request=r.id AND p.reporter=? 
      AND p.subject=CASE WHEN r.owner=? THEN r.helper ELSE r.owner END) reported
    FROM requests r JOIN users o ON o.id=r.owner LEFT JOIN users h ON h.id=r.helper
    LEFT JOIN karma k ON k.request=r.id
    LEFT JOIN ratings v ON v.request=r.id
    LEFT JOIN handoffs c ON c.request=r.id
    WHERE o.campusId=? AND (r.state='open' OR r.owner=? OR r.helper=?) ORDER BY r.created DESC,r.id DESC`,
    me.id,
    me.id,
    me.id,
    now,
    now,
    me.id,
    me.id,
    me.campusId,
    me.id,
    me.id,
  );
  const reputation = get(
    'SELECT COUNT(*) verified,COALESCE(SUM(points),0) karma FROM karma WHERE helper=?',
    me.id,
  );
  const alerts = all(
    `SELECT * FROM alerts WHERE user=? AND (academicId IS NULL OR EXISTS (SELECT 1 FROM academic_connections WHERE id=alerts.academicId)) ORDER BY id DESC LIMIT 50`,
    me.id,
  );
  const messages = all(
    `SELECT m.* FROM messages m JOIN campus_requests r ON r.id=m.request
      WHERE r.campusId=? AND r.state='accepted' AND (r.owner=? OR r.helper=?) ORDER BY m.id`,
    me.campusId,
    me.id,
    me.id,
  );

  const replies = all(
    `SELECT i.*,u.name,u.avatar FROM item_replies i JOIN campus_requests r ON r.id=i.request
    JOIN users u ON u.id=i.author WHERE r.campusId=? AND (r.owner=? OR i.author=?)
    AND (r.state='open' OR (r.state='accepted' AND i.status='matched')) ORDER BY i.id DESC`,
    me.campusId,
    me.id,
    me.id,
  );
  return { requests, alerts, messages, reputation, replies };
}
