# Abdallah El Belkasy

> He makes things start to finish, in Dubai: the rhythm game Riffspin, which he designed, built and released alone, the Rust control plane of E-Jam, an open-source test bench for network switches, Monitor Buddy, a desk screen with a face, and 3D prints.

Markdown copy of [abdaishere.com](https://abdaishere.com/). His friends call him AbdA.

## In short

- Based in Dubai, UAE (UTC+4). Speaks Arabic (native) and English (fluent).
- Makes games, desk gadgets and 3D prints. After dark he produces music.

## Things he made

### Riffspin (2026)

A rhythm arcade game he designed, coded, scored and released alone, in Godot 4 and GDScript. It is live on Google Play (since 13 November 2026) and also on itch.io, GameJolt and the web. There were 19 tagged releases between 23 September and 13 November 2026.

The engineering behind it:

- An audio engine that synthesises every note at runtime with 16 instruments, up to 12 notes at once. The game ships no music files.
- Continuous integration on GitHub Actions across six build targets, and gameplay bots that play 24 runs per pass with deliberate mistakes.
- 15 locales, with Arabic right-to-left layout covered by automated tests.
- A leaderboard backend on Supabase (PostgreSQL) with a monthly cup, server-side anti-cheat (score ceilings and run-code checks), a name filter, and block and report: 11 SQL migrations with automated tests.

- Game page: https://abdaishere.com/riffspin/
- Play in the browser: https://abdaishere.com/riffspin/play/
- Google Play: https://play.google.com/store/apps/details?id=com.polyball.game

### E-Jam (2023)

A distributed test bench that runs the RFC 2544 and RFC 2889 benchmarks on network switches. It was his Cairo University graduation project, built by a team of five developers, and it is open source under the MIT licence.

His part: Center Point, the control plane, written in Rust on Actix Web. It is a REST API that drives every stream, device and process through explicit state machines and reads the test statistics from Apache Kafka, decoding them with Avro schemas from a schema registry. He also built the Flutter admin client that configures tests and charts results live. He is the top contributor to the repository with 256 commits. The project is open source under the MIT licence.

- Case study: https://abdaishere.com/e-jam/
- Source: https://github.com/Abdaishere/E-Jam

### Monitor Buddy (2026)

A 1.47-inch ESP32-C6 desk screen with a face, on a 3D printed keyboard dock. It is his fork of Monitor-Buddy by IdefixRC (MIT): the base firmware, the web flasher and the printed holder are IdefixRC's work. His fork adds firmware that follows GitHub, Google Calendar and Claude Code, a laptop helper, AES-256-GCM sealed Wi-Fi, signed updates over the air, knock and shake gestures, and a two-part keyboard dock. It took eight docks before one stopped resetting the board.

- Write-up: https://abdaishere.com/prints/monitor-buddy/
- Source: https://github.com/Abdaishere/monitor-buddy

### Off the bed (2026)

Things he printed on a Creality K1 Max, most of them his own designs, written up the way they happened: a full-size 84 cm baseball bat printed in pieces on a printer whose box is 30 cm on every side, a Porsche Panamera desk sculpture in 44 slices, a black and copper arch to hang a friend's medal in, and three replacement parts for a toy gel blaster. A pink plastic toy AK, a display prop printed from stefano353's model, is written up too, without files. The files are released under CC BY-NC-SA 4.0, with base meshes credited to their designers.

- All prints: https://abdaishere.com/prints/

## In the open

He builds in the open. What can be taken and used:

- Monitor Buddy: firmware and laptop helper for a desk screen with a face. https://github.com/Abdaishere/monitor-buddy
- E-Jam: a test bench for network switches. https://github.com/Abdaishere/E-Jam
- The print files: the bat, the arch, the Panamera and the blaster parts. https://abdaishere.com/prints/
- More: https://github.com/Abdaishere

## How he works

- Start from the need, not the tool. Monitor Buddy is a fork: the face, the clock and the flasher were there, and he built what it took to make it follow his day.
- Make the wrong state impossible to reach. E-Jam's control plane moves every stream, device and process through an explicit state machine.
- Make releasing routine. Riffspin went out as 19 tagged releases in under two months, with CI across six build targets and gameplay bots that play 24 runs per pass.
- Measure the thing itself. A check of his once passed for three days while the browser build played no sound at all: https://abdaishere.com/notes/godot-web-silent-audio/

## Contact

- Email: abdallahemohmad2002@gmail.com
- GitHub: https://github.com/Abdaishere
- YouTube: https://www.youtube.com/@abdaizhere
- itch.io: https://abdaishere.itch.io
