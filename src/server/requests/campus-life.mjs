import { ended, spots } from '../../../public/shared/campus-life.js';
import { fail, field } from '../validation.mjs';
import { postLife } from './life-posts.mjs';

// The organizer and any friends already committed are counted in reserved.
// Only additional players who join in CampusHelp appear in life_players.
const summary = `SELECT p.id,p.host,p.kind,p.title,p.created,p.revision,p.closed,p.sport,p.level,p.place,
 p.availability,p.starts,p.capacity,p.reserved,p.hostel,p.deadline,u.name,u.avatar,m.status,
 (SELECT count(*) FROM life_players WHERE post=p.id AND status='joined') joined,
 (SELECT count(*) FROM poll_votes WHERE post=p.id) votes,
 v.choice myVote`;
const source = `FROM life_posts p JOIN users u ON u.id=p.host
 LEFT JOIN life_players m ON m.post=p.id AND m.user=?
 LEFT JOIN poll_votes v ON v.post=p.id AND v.user=?
 WHERE u.campusId=? AND (p.hostel IS NULL OR p.hostel=?)`;

export function createCampusLife({ get, all, run, transaction }, notify) {
  function details(p, me) {
    if (p.kind === 'poll') {
      const totals = all(
        'SELECT choice,count(*) total FROM poll_votes WHERE post=? GROUP BY choice',
        p.id,
      );
      p.choices = JSON.parse(p.choices).map((label, i) => ({
        label,
        count: totals.find((t) => t.choice === i)?.total ?? 0,
      }));
      return p;
    }
    delete p.choices;
    if (p.host === me.id)
      p.requests = all(
        `SELECT m.user,m.intro,u.name FROM life_players m JOIN users u ON u.id=m.user WHERE m.post=? AND m.status='pending'`,
        p.id,
      );
    if (p.host === me.id || p.status === 'joined') {
      p.players = all(
        `SELECT u.name FROM life_players m JOIN users u ON u.id=m.user WHERE m.post=? AND m.status='joined'`,
        p.id,
      );
      p.messages = all(
        `SELECT m.user,m.body,u.name FROM life_messages m JOIN users u ON u.id=m.user WHERE m.post=? ORDER BY m.id DESC LIMIT 80`,
        p.id,
      ).reverse();
    }
    return p;
  }
  function action(me, b, now) {
    const args = [me.id, me.id, me.campusId, me.hostel ?? null];
    if (b.action === 'list') {
      const since = Number.isSafeInteger(b.since) && b.since > 0 ? b.since : 0;
      return all(
        `${summary},substr(p.body,1,100) preview ${source} AND p.revision>? ORDER BY p.id DESC`,
        ...args,
        since,
      );
    }
    if (b.action === 'post') return transaction(() => ({ id: postLife(run, me, b, now) }));
    const { id } = b;
    if (!Number.isSafeInteger(id)) fail('Invalid post.');
    const notices = [];
    const result = transaction(() => {
      const p = get(`${summary},p.body,p.choices ${source} AND p.id=?`, ...args, id);
      if (!p) fail('Post unavailable.', 404);
      if (b.action === 'details') return details(p, me);
      const host = p.host === me.id;
      const partner = p.kind === 'partner';
      const alert = (user, text) => notices.push([user, id, text + ' · ' + p.title]);
      const requireHost = () => {
        if (!host) fail('Only the organizer can do that.', 403);
      };
      const players = () =>
        all("SELECT user FROM life_players WHERE post=? AND status='joined'", id);
      if (ended(p, now)) fail('This post is closed or the match has started.', 409);
      if (b.action === 'close') {
        requireHost();
        run('UPDATE life_posts SET closed=1 WHERE id=?', id);
        for (const row of all(
          "SELECT user FROM life_players WHERE post=? AND status<>'declined'",
          id,
        ))
          alert(row.user, partner ? 'Partner search closed' : 'Match cancelled');
      } else if (p.kind === 'poll') {
        if (
          b.action !== 'vote' ||
          !Number.isSafeInteger(b.choice) ||
          b.choice < 0 ||
          b.choice >= JSON.parse(p.choices).length
        )
          fail('Select a valid poll choice.');
        if (p.myVote !== null) fail('You already voted.', 409);
        run('INSERT INTO poll_votes(post,user,choice) VALUES(?,?,?)', id, me.id, b.choice);
      } else
        switch (b.action) {
          case 'join': {
            if (host || p.status || spots(p) <= 0)
              fail('You already responded or there are no spots left.', 409);
            const intro = partner ? field(b.intro, 'introduction', 300) : null;
            run(
              'INSERT INTO life_players VALUES(?,?,?,?)',
              id,
              me.id,
              partner ? 'pending' : 'joined',
              intro,
            );
            alert(p.host, me.name + (partner ? ' would like to play' : ' joined your match'));
            break;
          }
          case 'accept':
          case 'decline': {
            requireHost();
            const accept = b.action === 'accept';
            if (
              !partner ||
              !Number.isSafeInteger(b.user) ||
              spots(p) <= 0 ||
              !run(
                "UPDATE life_players SET status=? WHERE post=? AND user=? AND status='pending'",
                accept ? 'joined' : 'declined',
                id,
                b.user,
              ).changes
            )
              fail('Request unavailable.', 409);
            alert(b.user, accept ? 'Partner request accepted' : 'Partner request declined');
            if (accept) {
              for (const row of all(
                "SELECT user FROM life_players WHERE post=? AND status='pending'",
                id,
              ))
                alert(row.user, 'A partner has been found');
              run(
                "UPDATE life_players SET status='declined' WHERE post=? AND status='pending'",
                id,
              );
            }
            break;
          }
          case 'leave':
            if (!['pending', 'joined'].includes(p.status)) fail('You are not signed up.', 403);
            run('DELETE FROM life_players WHERE post=? AND user=?', id, me.id);
            if (p.status === 'joined') {
              if (partner) run('UPDATE life_posts SET closed=1 WHERE id=?', id);
              alert(p.host, me.name + ' left');
            }
            break;
          case 'message': {
            if ((!host && p.status !== 'joined') || (partner && spots(p) > 0))
              fail('Only confirmed players can chat.', 403);
            run(
              'INSERT INTO life_messages(post,user,body,created) VALUES(?,?,?,?)',
              id,
              me.id,
              field(b.body, 'message', 600),
              now,
            );
            for (const { user } of [{ user: p.host }, ...players()]) {
              if (
                user !== me.id &&
                !get(
                  'SELECT 1 FROM alerts WHERE lifeId=? AND user=? AND seen=0 AND created>?',
                  id,
                  user,
                  now - 300000,
                )
              )
                alert(user, 'New sports message');
            }
            break;
          }
          default:
            fail('Unknown sports action.');
        }
      run('UPDATE life_posts SET revision=(SELECT max(revision)+1 FROM life_posts) WHERE id=?', id);
      return { id };
    });
    for (const notice of notices) notify(...notice);
    return result;
  }
  return {
    action,
    version: (me) =>
      get(
        'SELECT coalesce(max(revision),0) version FROM campus_life WHERE campusId=? AND (hostel IS NULL OR hostel=?)',
        me.campusId,
        me.hostel ?? null,
      ).version,
  };
}
