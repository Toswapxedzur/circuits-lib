# Accounts, projects and publications

The Java web server serves `POST /api`. Both Vite development and preview proxy this path. Send one JSON object containing an `action` and its fields, with `Content-Type: application/json` and a matching browser `Origin`. Use same-origin credentials. Responses use JSON and `Cache-Control: no-store`. API errors have an `error` string. A request exceeding the HTTP limit may receive an empty 413 response.

A guest can browse, open a link and work locally. Guest requests create no server library files. Account storage is independent of live WebSocket rooms. A publication is a separate snapshot of one board. Saving or deleting the original project has no effect on that snapshot.

## Sessions and projects

| Action | Additional fields | Success |
| --- | --- | --- |
| `me` | None | `{user}`, with null for a guest |
| `signup`, `login` | `username`, `password` | `{user}` plus a new session cookie |
| `logout` | None | `{user:null}` and the session revoked |
| `list` | `user` | `{items:[{id,version,data}]}` |
| `save` | `user`, `id`, `version`, `data` | `{version}` |
| `remove` | `user`, `id`, `version` | `{ok:true}` |

Use the lowercase username returned by the server as `user` to guard against a different tab switching accounts. The session determines ownership. Usernames accept 3–32 ASCII letters, digits, underscores and hyphens. Passwords accept 8–256 UTF-16 code units. IDs are case-sensitive and accept 1–96 ASCII letters, digits, underscores and hyphens.

The editor validates the private project document in `data`. The server stores this JSON object without interpreting its branches or history. Send version 0 to create. To change or remove a project, use the last version returned by the server. On HTTP 409, preserve local work and fetch the latest copy before trying again.

## Sharing and assignments

| Action | Additional fields | Success |
| --- | --- | --- |
| `publish` | `user`, `id`, `board`, `visibility`, `permission`, `kind`, `description`, optional `source` | `{token}` for a new snapshot |
| `gallery` | Optional `author` | `{items:[Publication]}` for public snapshots |
| `mine` | `user` | `{items:[Publication]}` including the author's unlisted links |
| `get` | `token` | One `Publication` |
| `update` | `user`, `token`, `version`, `board` | `{version}` for an editable snapshot |
| `unpublish` | `user`, `token` | `{ok:true}` for the original author |
| `submit` | `user`, `token`, `board` | `{ok:true}`, replacing this student's previous answer |
| `submissions` | `user`, `token` | `{items:[{author,board}]}` for an assignment |

A publication contains `token`, `id`, `author`, `board`, `version`, `visibility`, `permission`, `kind`, `description` and an optional `source`. The server derives the author from the session. The ID is visible to recipients. Use a nonsecret project ID. Only a verified public publication token is retained as the remix source. No private history, room credentials or assignment responses are copied into the publication.

- **Visibility** accepts `public` or `unlisted`. Anyone with a link can read and copy the board. Keep unlisted tokens private. Use `/#share=<token>` for links. The 48 hexadecimal characters belong in the URL fragment and API body.
- **Permission** accepts `view`, `interact` or `edit`. Viewers and participants cannot overwrite the snapshot. Any signed-in holder of an edit link can update its board using the current version. A stale update returns HTTP 409.
- **Kind** accepts `design`, `challenge`, `lesson` or `assignment`. The editor may encode steps in the 2,000-character description. The assignment author can read all submissions. Other signed-in participants can read only their own. Withdrawing an assignment revokes the link and removes its submissions. Download needed work first.

## Storage and limits

Run one Java server per `CIRCUITSLIB_ROOMS` directory. Keep its `library/` subtree private and outside the static files. Account records, projects, publications and submissions are separate files replaced atomically. Password records use random 16-byte salts and the JDK's PBKDF2-HMAC-SHA256 with [600,000 iterations](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2). A restart invalidates sessions. The in-memory session limit is 4,096, with a 24-hour lifetime. Cookies are HttpOnly, SameSite Strict and scoped to `/api`, with Secure set for HTTPS origins.

Use a trusted HTTPS proxy outside loopback, preserve Host and Origin, and restrict registration and access at the proxy as appropriate. All requests from one proxy share the same rate limits. The service accepts up to 600 requests and 20 authentication attempts per peer IP per minute, and 10 authentication attempts per username per minute. Busy requests may return 503. Rate limits return 429.

A stored project can occupy up to 8 MiB. A publication or submission can occupy up to 2 MiB. Each collection has a 256-item and 32 MiB limit. A collection means one user's projects, all publications on the server or one assignment's submissions. Published boards also respect `CIRCUITSLIB_MAX_PARTS`.

Run the integration tests with `./gradlew --max-workers=2 :server:test --tests 'com.minecart.server.web.LibraryApiTest'` on JDK 21.
