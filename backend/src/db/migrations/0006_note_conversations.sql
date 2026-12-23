-- Notes & edits: each note starts its own conversation, and a note can quote the passage it is about.
-- Until now every lesson had one thread; each earlier note becomes a conversation with its reply.

ALTER TABLE chat_messages ADD COLUMN quote TEXT;

CREATE TEMP TABLE note_of AS
SELECT m.id AS message_id,
  (SELECT n.id FROM chat_messages n
   WHERE n.thread_id = m.thread_id AND n.role = 'user'
     AND (n.created_at < m.created_at OR (n.created_at = m.created_at AND n.id <= m.id))
   ORDER BY n.created_at DESC, n.id DESC LIMIT 1) AS note_id
FROM chat_messages m;

INSERT INTO chat_threads (id, lesson_id, created_at)
SELECT n.id, t.lesson_id, n.created_at
FROM chat_messages n JOIN chat_threads t ON t.id = n.thread_id
WHERE n.role = 'user';

UPDATE chat_messages SET thread_id = (SELECT note_id FROM note_of WHERE message_id = chat_messages.id)
WHERE (SELECT note_id FROM note_of WHERE message_id = chat_messages.id) IS NOT NULL;

UPDATE chat_threads SET archived_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE archived_at IS NULL AND NOT EXISTS (SELECT 1 FROM chat_messages m WHERE m.thread_id = chat_threads.id);

DROP TABLE note_of;
