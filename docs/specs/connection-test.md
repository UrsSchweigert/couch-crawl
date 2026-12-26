# Connection test (#124)

`/admin/check.html`: does the game, and does voice, get through this network on this computer? For team leads and their colleagues, so the answer is one plain sentence; under it stands a text for the IT department with every address and port. The result is neither sent nor stored.

## What is tested

| Part | Who | How |
| --- | --- | --- |
| Browser, graphics | everybody | what the game needs is there, by the same list as the game's own page; whether the graphics chip draws. In a browser that is too old nothing else is tested. Without WebRTC the game works and voice will not |
| The game's pictures | everybody | the smallest file arrives whole and unchanged |
| Download | everybody | speed of a large file, as seconds until the game is loaded |
| Account service | everybody | it answers |
| Frame rate | everybody, on request | opens `/play/?measure` (#121) in a new window, which tells its one line |
| Game connection | a signed-in lead | a secure WebSocket, 20 seconds of round trips |
| Voice, three ways | a signed-in lead | UDP 7882, TCP 7881 and TLS on 443, each alone: a real encrypted connection to the media server, in an empty room, without microphone or sound |

The lead needs a request or a session that is not over. The page says so to everybody else, and to a lead who has used up the day's tests when the next one is possible.

## How sure an answer is

- **Everything works:** the WebSocket held for 20 seconds and at least one way of voice stands, by the browser's own word on the way it took. Sound itself is not sent.
- **The game works, voice will not:** all three ways were tried and failed. If our server did not offer one, or voice did not start, it is "could not be tested". A fault of our media server that still opens rooms would look the same.
- **The game is blocked:** our account service reached the game server while this browser could not for 100 seconds; or HTTPS to it works and the WebSocket fails twice; or the pictures do not arrive or arrive changed.
- Anything else is said as it is: slow (over 250 ms), breaks off, could not be tested. Before a broken connection is called one, our account service is asked whether the server is still there. A server that is full, or does not take the ticket, says so with a code of its own.

## The server's part

- `GET /check` at the account service: how many are left and why there can be none. `POST /check` counts one, starts the server and gives a ticket (signed, 10 minutes, names nobody). `GET /check/<ticket>`: whether the service reaches the game server; it starts it again if not.
- 3 tests a day for each account, 6 in all. Kept for a day: the time of each, under a keyed hash of the address.
- The game server takes the ticket at the WebSocket `/check`: at most 5 at once, 5 minutes each; who has shown no ticket yet takes none of these places and has 3 seconds. It leads into no session and counts as no player. It does not reset the idle time, but the server is not switched off while a test runs.
- Every 5 minutes the account service's timer looks whether a server is up for a test only (a test in the last 40 minutes, no session on or within 45). It then tells the server, which counts as idle 10 minutes longer and stops about 20 minutes after its start. If that message does not arrive, the usual 30 minutes hold.
- From 15 minutes before a booked session until its end the same timer tells the server to stay (a signed `stay` in the same header), after which it reports at most 1700 seconds of idle time for 11 minutes. The time itself runs on, because the first start with voice reads from it whether somebody has arrived. Otherwise a server that a test had started half an hour before would stop just when the session begins: waking does nothing to a machine that runs.
