# ROBOBATTLE

A 3D Billy the Robot platform fighter by Peaceland. Play as Billy, Bob, Lily or Eree in Etty Foundry or Eree’s Treetops. Fight a CPU at three difficulty levels or challenge one friend on your home network.

## iPad without a computer

Open the browser release in Safari. Under **Two Players**, choose **Share this iPad** for two touch-control sets. The fighter selected in the main menu is Player 1, and **Rival / P2** picks Player 2.

**Pair two iPads:** Open the GitHub Pages game on both iPads on the same Wi-Fi. One player taps **Create Code** and tells their friend the five digits. Their friend taps **Enter Code**, then shows or reads the four check words. The host only taps **Allow friend** if the words match. Both pick their fighters, agree on an arena, and press **Ready**. The invitation lookup goes online; the game itself uses a local-only data channel with no gameplay relay, STUN, TURN, or matchmaking. Codes expire in two minutes and accept one approved guest.

## Optional computer-hosted play

Extract the project ZIP. On a computer with [Node.js LTS](https://nodejs.org/) installed, open **START WINDOWS.cmd** or **START MAC.command**. For two players, both devices should open the printed Wi-Fi address on the same home network. One selects **Wi-Fi Battle → Host match**; the other enters the room code. Keep the host open. See **WIFI SETUP.txt** for iPad and firewall tips. There are no public game servers, accounts, port forwarding, or Internet matchmaking.

Use touch controls or **A/D or arrows** to move, **Space** to double-jump, **Shift** to guard, and **J/K/L/I** for the four attacks. Higher damage makes you easier to launch. Each fighter starts with three stocks. The upper move can also recover you in the air once per jump sequence.

This project has no npm dependencies to install. Run npm test with Node.js 20+ to check the simulation and local rooms. Three.js is vendored with its license. Character art belongs to Peaceland. No Nintendo assets are included.
