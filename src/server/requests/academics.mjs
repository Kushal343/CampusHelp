import { fail, field } from '../validation.mjs';
import { saveAcademicPost } from './academic-posts.mjs';
import { full } from '../../../public/shared/academics.js';

const summary = `SELECT p.id,p.author,p.kind,p.course,p.title,p.created,p.closed,p.revision,p.capacity,
 p.availability,p.mode,p.teamType,p.skills,
 u.name,u.avatar,m.status,
 (SELECT count(*) FROM academic_members WHERE post=p.id AND status='joined') memberCount`;
const source = `FROM academic_connections p JOIN users u ON u.id=p.author
 LEFT JOIN academic_members m ON m.post=p.id AND m.user=?`;

export function createAcademics(storage, notify) {
  const { get, all, run, transaction } = storage;
  function details(p, user) {
    const result = { post: p };
    if (p.author === user)
      result.applications = all(
        `SELECT m.user,m.intro,u.name,u.avatar FROM academic_members m
     JOIN users u ON u.id=m.user WHERE post=? AND status='pending'`,
        p.id,
      );
    if (p.status === 'joined') {
      result.members = all(
        `SELECT m.user,u.name,u.avatar FROM academic_members m
       JOIN users u ON u.id=m.user WHERE post=? AND status='joined'`,
        p.id,
      );
      result.messages = all(
        `SELECT c.user,c.body,c.created,u.name FROM academic_messages c
       JOIN users u ON u.id=c.user WHERE post=? ORDER BY c.id DESC LIMIT 80`,
        p.id,
      ).reverse();
    }
    return result;
  }
  function action(me, b, now) {
    const user = me.id;
    if (b.action === 'list') {
      const since = Number.isSafeInteger(b.since) && b.since > 0 ? b.since : 0;
      const rows = all(
        `${summary},substr(p.body,1,140) preview
     ${source} WHERE u.campusId=? AND p.closed=0 AND p.revision>? ORDER BY p.id DESC`,
        user,
        me.campusId,
        since,
      );
      // A removed post only needs an ID to clear the cached card.
      if (since)
        rows.push(
          ...all(
            'SELECT id,closed FROM campus_academics WHERE campusId=? AND closed=1 AND revision>?',
            me.campusId,
            since,
          ),
        );
      return rows;
    }
    if (b.action === 'post')
      return transaction(() => ({ id: saveAcademicPost(storage, user, b, now) }));
    const id = b.id;
    if (!Number.isSafeInteger(id)) fail('Invalid post.');
    const alerts = [];
    const result = transaction(() => {
      const p = get(
        `${summary},p.body ${source} WHERE p.id=? AND u.campusId=?`,
        user,
        id,
        me.campusId,
      );
      if (!p || p.closed) fail('This post is no longer available.', 404);
      const owner = p.author === user;
      const joined = p.status === 'joined';
      const pair = p.kind === 'partner';
      const requireOwner = () => {
        if (!owner) fail('Only the author can do that.', 403);
      };
      const alert = (recipient, text) => alerts.push([recipient, id, text + ' · ' + p.title]);
      const rejectPending = () => {
        for (const m of all(
          "SELECT user FROM academic_members WHERE post=? AND status='pending'",
          id,
        ))
          alert(m.user, 'No more places available');
        run("UPDATE academic_members SET status='declined' WHERE post=? AND status='pending'", id);
      };
      const room = () => {
        if (full(p)) fail('No places left.', 409);
      };
      switch (b.action) {
        case 'details':
          return details(p, user);
        case 'close':
          requireOwner();
          run('UPDATE academic_posts SET closed=1 WHERE id=?', id);
          for (const m of all(
            "SELECT user FROM academic_members WHERE post=? AND user<>? AND status<>'declined'",
            id,
            user,
          ))
            alert(m.user, 'The host closed this post');
          break;
        case 'join': {
          room();
          if (owner || p.status) fail('You already responded to this post.', 409);
          const intro = field(b.intro, 'introduction', 350);
          run('INSERT INTO academic_members VALUES(?,?,?,?)', id, user, 'pending', intro);
          alert(p.author, me.name + ' sent a request');
          break;
        }
        case 'accept':
        case 'decline': {
          requireOwner();
          room();
          const accept = b.action === 'accept';
          if (
            !Number.isSafeInteger(b.user) ||
            !run(
              "UPDATE academic_members SET status=? WHERE post=? AND user=? AND status='pending'",
              accept ? 'joined' : 'declined',
              id,
              b.user,
            ).changes
          )
            fail('Request unavailable.', 409);
          alert(b.user, accept ? 'Your request was accepted' : 'Your request was declined');
          if (accept && p.memberCount + 1 >= p.capacity) rejectPending();
          break;
        }
        case 'leave':
          if (owner || !['pending', 'joined'].includes(p.status))
            fail('You cannot leave this post.', 403);
          run('DELETE FROM academic_members WHERE post=? AND user=?', id, user);
          if (joined) {
            if (pair) run('UPDATE academic_posts SET closed=1 WHERE id=?', id);
            alert(p.author, me.name + ' left');
          }
          break;
        case 'message': {
          if (!joined || (pair && !full(p))) fail('Join first to send messages.', 403);
          const body = field(b.body, 'message', 600);
          run(
            'INSERT INTO academic_messages(post,user,body,created) VALUES(?,?,?,?)',
            id,
            user,
            body,
            now,
          );
          for (const m of all(
            "SELECT user FROM academic_members WHERE post=? AND status='joined' AND user<>?",
            id,
            user,
          )) {
            if (
              !get(
                'SELECT 1 FROM alerts WHERE academicId=? AND user=? AND seen=0 AND created>?',
                id,
                m.user,
                now - 300000,
              )
            )
              alert(m.user, 'New study message');
          }
          break;
        }
        default:
          fail('Unknown academic action.');
      }
      run(
        'UPDATE academic_posts SET revision=(SELECT max(revision)+1 FROM academic_posts) WHERE id=?',
        id,
      );
      return { id };
    });
    for (const args of alerts) notify(...args);
    return result;
  }
  return {
    action,
    version: (me) =>
      get(
        'SELECT coalesce(max(revision),0) version FROM campus_academics WHERE campusId=?',
        me.campusId,
      ).version,
  };
}
