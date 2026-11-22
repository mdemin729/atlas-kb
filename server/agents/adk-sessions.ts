import type { BaseSessionService, Event, Session } from "@google/adk";
import { db, newId } from "../db.ts";

// Where the conversations of the Google ADK backend are kept, so that a chat goes on after the
// server restarts. ADK brings a session service for databases, but it needs an ORM and a database
// driver of its own; Atlas has a database already, and a session is a list of events.
//
// A session is stored as it happened: every event in full, in order, as the JSON ADK itself would
// store. What the context budget takes out of a long conversation is taken out of the copy a run
// works on, not out of the store, and is decided again when the session is read.
//
// Nothing is kept in memory: a run reads its session once, when it starts, and appends to it.
// Session state is not stored, because Atlas's agent has none.

const queries = {
  create: db.prepare("INSERT INTO adk_sessions (id, created_at) VALUES (?, ?)"),
  find: db.prepare("SELECT id, created_at FROM adk_sessions WHERE id = ?"),
  list: db.prepare("SELECT id, created_at FROM adk_sessions ORDER BY created_at"),
  remove: db.prepare("DELETE FROM adk_sessions WHERE id = ?"),
  events: db.prepare("SELECT event FROM adk_events WHERE session_id = ? ORDER BY rowid"),
  // An event that is appended twice replaces itself and keeps its place. An event of a session that
  // was deleted in the meantime (a chat removed while it was being answered) is not stored at all.
  append: db.prepare(`
    INSERT INTO adk_events (session_id, event_id, event)
    SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM adk_sessions WHERE id = ?1)
    ON CONFLICT (session_id, event_id) DO UPDATE SET event = excluded.event
  `),
  removeEvents: db.prepare("DELETE FROM adk_events WHERE session_id = ?"),
};

/** Removes a stored session. It needs nothing of ADK, so a chat can be deleted without loading it. */
export function deleteStoredSession(sessionId: string): void {
  queries.removeEvents.run(sessionId);
  queries.remove.run(sessionId);
}

/**
 * A session service for an ADK `Runner` that keeps sessions in the Atlas database. It takes the
 * class to extend as an argument, because ADK is loaded only when it is first used.
 */
export function createSessionStore(Base: typeof BaseSessionService): BaseSessionService {
  // Every session belongs to the one application and the one user the ADK backend runs as.
  const open = (request: { appName: string; userId: string }, id: string, createdAt: number, events: Event[]): Session => ({
    id,
    appName: request.appName,
    userId: request.userId,
    state: {},
    events,
    lastUpdateTime: events.at(-1)?.timestamp ?? createdAt,
  });

  class SessionStore extends Base {
    async createSession(request: Parameters<BaseSessionService["createSession"]>[0]): Promise<Session> {
      const id = request.sessionId?.trim() || newId();
      const now = Date.now();
      queries.create.run(id, now);
      return open(request, id, now, []);
    }

    async getSession(request: Parameters<BaseSessionService["getSession"]>[0]): Promise<Session | undefined> {
      const row = queries.find.get(request.sessionId) as { id: string; created_at: number } | undefined;
      if (!row) return undefined;
      const events = (queries.events.all(row.id) as { event: string }[]).map((stored) => JSON.parse(stored.event) as Event);
      return open(request, row.id, row.created_at, events);
    }

    async listSessions(request: Parameters<BaseSessionService["listSessions"]>[0]): ReturnType<BaseSessionService["listSessions"]> {
      const rows = queries.list.all() as { id: string; created_at: number }[];
      const sessions = rows.map((row) => open({ appName: request.appName, userId: request.userId ?? "" }, row.id, row.created_at, []));
      return { sessions, page: 1, limit: sessions.length, totalItems: sessions.length, totalPages: 1 };
    }

    async deleteSession(request: Parameters<BaseSessionService["deleteSession"]>[0]): Promise<void> {
      deleteStoredSession(request.sessionId);
    }

    override async appendEvent(request: Parameters<BaseSessionService["appendEvent"]>[0]): Promise<Event> {
      const event = await super.appendEvent(request); // adds it to the session the run holds
      if (event.partial) return event; // a piece of a streamed response; the whole one follows
      queries.append.run(request.session.id, event.id, JSON.stringify(event));
      request.session.lastUpdateTime = event.timestamp;
      return event;
    }
  }
  return new SessionStore();
}
