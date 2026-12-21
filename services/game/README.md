# Game server

Node service that runs the simulation from `packages/sim` for every session and is the authority for it. Players' game tabs and the team lead's admin controls connect to it over secure WebSockets. Runs locally and in CI first, on AWS later. Not built yet: task M1-02 (issue #6).
